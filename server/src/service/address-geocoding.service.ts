import { Country, State, City } from 'country-state-city';
import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';

export type LocationAccuracy = 'address' | 'street' | 'neighborhood' | 'city' | 'manual';
export interface GeocodingAddress { street?: string; houseNumber?: string; neighborhood?: string; city: string; countryCode?: string; country?: string; stateCode?: string; state?: string; }
export interface GeocodingResult { latitude: number; longitude: number; locationAccuracy: LocationAccuracy; label: string; }

export function normalizeLocation(value: string | null | undefined = '') {
  return (value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
export function normalizeStreet(value = '') {
  return normalizeLocation(value)
    .replace(/^(?:call|calle|cll|cl)\.?\s*(?=\d)/, 'calle ')
    .replace(/^(?:carrera|cra|kra|cr|kr)\.?\s*(?=\d)/, 'carrera ')
    .replace(/^(?:avenida|av|avda)\.?\s+/, 'avenida ');
}
export function addressSearchParts(address: GeocodingAddress) {
  // Require a number after the separator: "No" must not split "Norte".
  const [street, embeddedNumber] = normalizeStreet(address.street).split(/\s*(?:#|\b(?:numero|num\.?|no\.?|n[°º]))\s*(?=\d)/);
  // A number already included in the street takes priority over an apartment/unit.
  return { street: street.trim(), number: (embeddedNumber || address.houseNumber || '').trim(), neighborhood: normalizeLocation(address.neighborhood).replace(/^barrio\s+/, '') };
}

interface SearchContext { countryCode: string; country: string; state: string; city: string; latitude?: number; longitude?: number; }

@Injectable()
export class AddressGeocodingService {
  private cache = new Map<string, { expires: number; result: GeocodingResult }>();
  private queue: Promise<unknown> = Promise.resolve();
  private lastRequest = 0;
  private pending = new Map<string, Promise<GeocodingResult>>();

  async locate(address: GeocodingAddress): Promise<GeocodingResult> {
    if (!address.city?.trim()) throw new BadRequestException('Selecciona una ciudad.');
    const countryCode = address.countryCode || 'CO';
    const country = Country.getCountryByCode(countryCode);
    if (!country) throw new BadRequestException('Selecciona un país válido.');
    const state = address.stateCode ? State.getStateByCodeAndCountry(address.stateCode, countryCode) : undefined;
    if (address.stateCode && !state) throw new BadRequestException('Selecciona un estado/departamento válido.');
    const cityName = normalizeLocation(address.city) === 'san juan de pasto' ? 'Pasto' : address.city.trim();
    const candidates = state ? City.getCitiesOfState(countryCode, state.isoCode) : City.getCitiesOfCountry(countryCode);
    const cities = candidates.filter(city => normalizeLocation(city.name) === normalizeLocation(cityName));
    const city = cities.length === 1 ? cities[0] : undefined;
    const context = { countryCode, country: country.name, state: state?.name || address.state || '', city: cityName,
      latitude: city?.latitude ? Number(city.latitude) : undefined, longitude: city?.longitude ? Number(city.longitude) : undefined };
    const parts = addressSearchParts(address);
    const key = JSON.stringify([parts, context]);
    const cached = this.cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.result;
    if (this.pending.has(key)) return this.pending.get(key)!;
    if (this.pending.size >= 20) throw new ServiceUnavailableException('Hay varias búsquedas en curso. Intenta de nuevo en unos segundos.');
    const task = this.search(parts, context).then(result => {
      if (this.cache.size >= 1000) this.cache.delete(this.cache.keys().next().value);
      this.cache.set(key, { result, expires: Date.now() + 86400000 });
      return result;
    }).finally(() => this.pending.delete(key));
    this.pending.set(key, task);
    return task;
  }

  private async search(parts: ReturnType<typeof addressSearchParts>, context: SearchContext): Promise<GeocodingResult> {
    const region = [context.city, context.state, context.country].filter(Boolean).join(', ');
    if (parts.street && parts.number) {
      const features = await this.request(`${parts.street} ${parts.number}, ${region}`, context);
      const match = features.find(feature => {
        const p = feature.properties;
        return normalizeStreet(p.street) === parts.street &&
          normalizeLocation(p.housenumber).replace(/\s/g, '') === normalizeLocation(parts.number).replace(/\s/g, '');
      });
      if (match) return this.result(match, 'address', `${parts.street} # ${parts.number}, ${region}`);
    }
    if (parts.neighborhood) {
      const features = await this.request(`${parts.neighborhood}, ${region}`, context);
      const match = features.find(feature => {
        const p = feature.properties;
        return normalizeLocation(p.name).replace(/^barrio\s+/, '') === parts.neighborhood &&
          p.osm_key === 'place' && ['neighbourhood', 'suburb', 'quarter'].includes(p.osm_value);
      });
      if (match) return this.result(match, 'neighborhood', `${match.properties.name}, ${region} — referencia del barrio`);
    }
    if (parts.street) {
      const features = await this.request(`${parts.street}, ${region}`, context);
      const match = features.find(feature => feature.properties.type === 'street' && normalizeStreet(feature.properties.name) === parts.street);
      if (match) return this.result(match, 'street', `${match.properties.name}, ${region} — referencia de la vía`);
    }
    // This is explicitly a city reference, never a claimed house-level match.
    if (Number.isFinite(context.latitude) && Number.isFinite(context.longitude)) {
      return { latitude: context.latitude!, longitude: context.longitude!, locationAccuracy: 'city', label: `${region} — referencia de la ciudad; vivienda sin confirmar` };
    }
    const cities = await this.request(region, context);
    const city = cities.find(feature => ['city', 'town', 'village', 'municipality'].includes(feature.properties.osm_value) && normalizeLocation(feature.properties.name) === normalizeLocation(context.city));
    if (city) return this.result(city, 'city', `${region} — referencia de la ciudad; vivienda sin confirmar`);
    throw new BadRequestException('No se encontró la dirección. Selecciona la vivienda directamente en el mapa.');
  }

  private result(feature: any, locationAccuracy: LocationAccuracy, label: string): GeocodingResult {
    return { latitude: Number(feature.geometry.coordinates[1].toFixed(6)), longitude: Number(feature.geometry.coordinates[0].toFixed(6)), locationAccuracy, label };
  }

  private request(query: string, context: SearchContext): Promise<any[]> {
    // Shared process queue: no autocomplete, no polling and at most one request/sec.
    const task = this.queue.then(async () => {
      const wait = 1100 - (Date.now() - this.lastRequest);
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
      this.lastRequest = Date.now();
      const url = new URL(process.env.GEOCODING_PHOTON_URL || 'https://photon.komoot.io/api/');
      const params = new URLSearchParams({ q: query, limit: '10' });
      if (Number.isFinite(context.latitude) && Number.isFinite(context.longitude)) {
        params.set('lat', String(context.latitude));
        params.set('lon', String(context.longitude));
      }
      url.search = params.toString();
      try {
        const response = await fetch(url, { headers: { 'User-Agent': 'WatSolution/1.0 (address lookup)' }, signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error('Geocoding unavailable');
        const data = await response.json() as { features?: unknown };
        if (!Array.isArray(data.features)) throw new Error('Invalid geocoding response');
        return data.features.filter((feature: any) => {
          const [lng, lat] = feature.geometry?.coordinates ?? [];
          const p = feature.properties;
          return feature.geometry?.type === 'Point' && p && p.countrycode?.toUpperCase() === context.countryCode &&
            Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 &&
            [p.city, p.name].some(name => normalizeLocation(name) === normalizeLocation(context.city)) &&
            (!context.state || !p.state || normalizeLocation(p.state) === normalizeLocation(context.state));
        });
      } catch {
        throw new ServiceUnavailableException('No se pudo consultar la dirección. Intenta de nuevo o selecciona la vivienda con un clic en el mapa.');
      }
    });
    this.queue = task.catch(() => undefined);
    return task;
  }
}
