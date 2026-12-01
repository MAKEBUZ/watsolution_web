import { LocationCatalogService } from './location-catalog.service';
import { AddressService } from './address.service';

describe('location catalog and address persistence', () => {
  const catalog = new LocationCatalogService();
  it('provides countries, their states and cities with map coordinates', () => {
    expect(catalog.countries()).toContainEqual({ code: 'CO', name: 'Colombia' });
    expect(catalog.states('CO')).toContainEqual({ code: 'NAR', name: 'Nariño' });
    expect(catalog.cities('CO', 'NAR')).toContainEqual({ name: 'Pasto', latitude: 1.21467, longitude: -77.27865 });
    expect(catalog.cities('US', 'CA').some(city => city.name === 'Los Angeles')).toBe(true);
    expect(catalog.cities('CO', 'ANT').some(city => city.name === 'Medellín')).toBe(true);
  });
  it('rejects invalid regions instead of mixing cities from different countries', () => {
    expect(() => catalog.states('XX')).toThrow('país válido');
    expect(() => catalog.cities('US', 'NAR')).toThrow('departamento válido');
  });
  it('preserves region fields through both create and update mappers', async () => {
    const save = jest.fn(value => Promise.resolve(value));
    const service = new AddressService({ save, existsBy: jest.fn(async () => true) } as any, { locate: jest.fn(async () => ({ latitude: 1.21467, longitude: -77.27865, locationAccuracy: 'city' })) } as any);
    const address = { city: 'Pasto', neighborhood: 'Centro', country: 'Colombia', countryCode: 'CO', state: 'Nariño', stateCode: 'NAR' };
    expect(await service.save(address)).toMatchObject(address);
    expect(await service.update({ ...address, id: 1 })).toMatchObject(address);
    expect(save).toHaveBeenCalledTimes(2);
  });
});
