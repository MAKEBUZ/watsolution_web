import { BadRequestException, Injectable } from '@nestjs/common';
import { Country, State, City } from 'country-state-city';

@Injectable()
export class LocationCatalogService {
  countries() {
    const names = new Intl.DisplayNames(['es'], { type: 'region' });
    return Country.getAllCountries()
      .map(country => ({ code: country.isoCode, name: names.of(country.isoCode) || country.name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  states(country: string) {
    if (!Country.getCountryByCode(country)) throw new BadRequestException('Selecciona un país válido.');
    return State.getStatesOfCountry(country)
      .map(state => ({ code: state.isoCode, name: state.name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  cities(country: string, state: string) {
    if (!State.getStateByCodeAndCountry(state, country)) throw new BadRequestException('Selecciona un estado/departamento válido.');
    return City.getCitiesOfState(country, state)
      .map(city => ({
        name: city.name,
        latitude: city.latitude ? Number(city.latitude) : null,
        longitude: city.longitude ? Number(city.longitude) : null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }
}
