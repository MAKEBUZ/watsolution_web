import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';

export type LocationAccuracy = 'address' | 'street' | 'neighborhood' | 'city' | 'manual';
export interface GeocodingAddress { street?: string; houseNumber?: string; neighborhood?: string; city: string; }
export interface GeocodingResult { latitude: number; longitude: number; locationAccuracy: LocationAccuracy; label: string; }

export function normalizeLocation(value = '') {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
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

@Injectable()
export class AddressGeocodingService {
  private cache = new Map<string, { expires: number; result: GeocodingResult }>();
  private queue: Promise<unknown> = Promise.resolve();
  private lastRequest = 0;
  private pending = new Map<string, Promise<GeocodingResult>>();

  async locate(address: GeocodingAddress): Promise<GeocodingResult> {
    if (!['pasto', 'san juan de pasto'].includes(normalizeLocation(address.city))) {
      throw new BadRequestException('La búsqueda de direcciones está disponible para Pasto. Puedes ubicar otras ciudades directamente en el mapa.');
    }
    const parts = addressSearchParts(address);
    const key = JSON.stringify(parts);
    const cached = this.cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.result;
    if (this.pending.has(key)) return this.pending.get(key)!;
    if (this.pending.size >= 20) throw new ServiceUnavailableException('Hay varias búsquedas en curso. Intenta de nuevo en unos segundos.');
    const task = this.search(parts).then(result => {
      if (this.cache.size >= 1000) this.cache.delete(this.cache.keys().next().value);
      this.cache.set(key, { result, expires: Date.now() + 86400000 });
      return result;
    }).finally(() => this.pending.delete(key));
    this.pending.set(key, task);
    return task;
  }

  private async search(parts: ReturnType<typeof addressSearchParts>): Promise<GeocodingResult> {
    if (parts.street && parts.number) {
      const features = await this.request(`${parts.street} ${parts.number}, Pasto, Colombia`);
      const match = features.find(feature => {
        const p = feature.properties;
        return normalizeStreet(p.street) === parts.street &&
          normalizeLocation(p.housenumber).replace(/\s/g, '') === normalizeLocation(parts.number).replace(/\s/g, '');
      });
      if (match) return this.result(match, 'address', `${parts.street} # ${parts.number}, Pasto`);
    }
    if (parts.neighborhood) {
      const features = await this.request(`${parts.neighborhood}, Pasto, Colombia`);
      const match = features.find(feature => {
        const p = feature.properties;
        return normalizeLocation(p.name).replace(/^barrio\s+/, '') === parts.neighborhood &&
          p.osm_key === 'place' && ['neighbourhood', 'suburb', 'quarter'].includes(p.osm_value);
      });
      if (match) return this.result(match, 'neighborhood', `${match.properties.name}, Pasto — referencia del barrio`);
    }
    if (parts.street) {
      const features = await this.request(`${parts.street}, Pasto, Colombia`);
      const match = features.find(feature => feature.properties.type === 'street' && normalizeStreet(feature.properties.name) === parts.street);
      if (match) return this.result(match, 'street', `${match.properties.name}, Pasto — referencia de la vía`);
    }
    // This is explicitly a city reference, never a claimed house-level match.
    return { latitude: 1.2136, longitude: -77.2811, locationAccuracy: 'city', label: 'Pasto — referencia de la ciudad; vivienda sin confirmar' };
  }

  private result(feature: any, locationAccuracy: LocationAccuracy, label: string): GeocodingResult {
    return { latitude: Number(feature.geometry.coordinates[1].toFixed(6)), longitude: Number(feature.geometry.coordinates[0].toFixed(6)), locationAccuracy, label };
  }

  private request(query: string): Promise<any[]> {
    // Shared process queue: no autocomplete, no polling and at most one request/sec.
    const task = this.queue.then(async () => {
      const wait = 1100 - (Date.now() - this.lastRequest);
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
      this.lastRequest = Date.now();
      const url = new URL(process.env.GEOCODING_PHOTON_URL || 'https://photon.komoot.io/api/');
      url.search = new URLSearchParams({ q: query, limit: '5', lat: '1.2136', lon: '-77.2811', bbox: '-77.4,1.1,-77.15,1.35' }).toString();
      try {
        const response = await fetch(url, { headers: { 'User-Agent': 'WatSolution/1.0 (Pasto address lookup)' }, signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error('Geocoding unavailable');
        const data = await response.json() as { features?: unknown };
        if (!Array.isArray(data.features)) throw new Error('Invalid geocoding response');
        return data.features.filter((feature: any) => {
          const [lng, lat] = feature.geometry?.coordinates ?? [];
          const p = feature.properties;
          return feature.geometry?.type === 'Point' && p && p.countrycode === 'CO' &&
            Number.isFinite(lat) && Number.isFinite(lng) && lat >= 1.1 && lat <= 1.35 && lng >= -77.4 && lng <= -77.15 &&
            (!p.city || normalizeLocation(p.city).includes('pasto'));
        });
      } catch {
        throw new ServiceUnavailableException('No se pudo consultar la dirección. Intenta de nuevo o selecciona la vivienda con un clic en el mapa.');
      }
    });
    this.queue = task.catch(() => undefined);
    return task;
  }
}
