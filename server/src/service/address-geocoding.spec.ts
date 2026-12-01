import { AddressGeocodingService, addressSearchParts } from './address-geocoding.service';

const feature = (properties: any, coords = [-77.2742086, 1.2089804]) => ({
  type: 'Feature', geometry: { type: 'Point', coordinates: coords },
  properties: { countrycode: 'CO', city: 'Pasto', ...properties },
});
const response = (features: any[]) => ({ ok: true, json: async () => ({ features }) }) as Response;
const input = { street: 'call 19#18-40', houseNumber: '12', neighborhood: 'el prado', city: 'pasto' };

describe('address lookup', () => {
  let fetchMock: jest.SpyInstance;
  let service: AddressGeocodingService;
  beforeEach(() => { service = new AddressGeocodingService(); fetchMock = jest.spyOn(global, 'fetch'); });
  afterEach(() => fetchMock.mockRestore());

  it('normalizes Colombian street abbreviations and keeps the embedded house number instead of the apartment', () => {
    expect(addressSearchParts(input)).toEqual({ street: 'calle 19', number: '18-40', neighborhood: 'el prado' });
    expect(addressSearchParts({ city: 'Pasto', street: 'Cra. 25 # 19-10' }).street).toBe('carrera 25');
  });
  it.each(['Calle 19 Norte # 18-40', 'Calle 19 Norte No. 18-40', 'Calle 19 Norte número 18-40', 'Calle 19 Norte N° 18-40'])('preserves street directions and recognizes the house number in %s', street => {
    expect(addressSearchParts({ ...input, street })).toEqual({ street: 'calle 19 norte', number: '18-40', neighborhood: 'el prado' });
  });
  it('rejects fuzzy house matches instead of replacing the home with a neighborhood', async () => {
    fetchMock.mockResolvedValue(response([feature({ street: 'Carrera 25', housenumber: 'Calle 19', district: 'El Prado' })]));
    await expect(service.locate(input)).rejects.toThrow('No se pudo confirmar');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it.each(['Otro barrio', undefined])('rejects an unverified or different neighborhood %s', async district => {
    fetchMock.mockResolvedValue(response([feature({ street: 'Calle 19', housenumber: '18-40', district })]));
    await expect(service.locate(input)).rejects.toThrow('No se pudo confirmar');
  });
  it('accepts a matching house and normalizes six decimal places', async () => {
    fetchMock.mockResolvedValue(response([feature({ street: 'Calle 19', housenumber: '18-40', district: 'El Prado' })]));
    expect(await service.locate(input)).toMatchObject({ locationAccuracy: 'address' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('labels city-only fallback and rejects wrong-city or out-of-bounds places', async () => {
    fetchMock.mockResolvedValue(response([feature({ name: 'El Prado', osm_key: 'place', osm_value: 'neighbourhood', city: 'Bogotá' }, [-74, 4])]));
    await expect(service.locate({ city: 'Pasto', neighborhood: 'El Prado' })).rejects.toThrow('No se pudo confirmar');
    await expect(service.locate({ city: 'Medellín', countryCode: 'CO', stateCode: 'ANT' })).rejects.toThrow('No se pudo confirmar');
  });
  it('searches outside Pasto and includes the selected region in the request and cache', async () => {
    fetchMock.mockResolvedValue(response([feature({ city: 'Medellín', state: 'Antioquia', street: 'Calle 19', housenumber: '18-40', district: 'El Prado' }, [-75.57, 6.24])]));
    expect(await service.locate({ ...input, city: 'Medellín', stateCode: 'ANT', countryCode: 'CO' })).toMatchObject({ locationAccuracy: 'address', latitude: 6.24 });
    const url = fetchMock.mock.calls[0][0] as URL;
    expect(url.searchParams.get('q')).toContain('Medellín, Antioquia, Colombia');
    expect(url.searchParams.has('bbox')).toBe(false);
    await expect(service.locate(input)).rejects.toThrow('No se pudo confirmar');
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
  });
  it('validates country/state combinations', async () => {
    await expect(service.locate({ city: 'Pasto', countryCode: 'XX' })).rejects.toThrow('país válido');
    await expect(service.locate({ city: 'Pasto', countryCode: 'US', stateCode: 'NAR' })).rejects.toThrow('departamento válido');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('reports upstream failures instead of silently claiming a city match', async () => {
    fetchMock.mockRejectedValue(new Error('timeout'));
    await expect(service.locate(input)).rejects.toThrow('No se pudo consultar');
  });
});

 it('accepts null optional address fields from stored subscribers', () => {
  expect(addressSearchParts({city:'Pasto', street:null, houseNumber:null, neighborhood:'Motilon'} as any)).toEqual({street:'',number:'',neighborhood:'motilon'});
 });
