import { AddressService } from './address.service';

describe('address coordinates', () => {
  const save = jest.fn(async value => value);
  const service = new AddressService({ save, existsBy: jest.fn(async () => true) } as any);
  beforeEach(() => save.mockClear());

  it.each([{ latitude: 1.213654 }, { latitude: 100, longitude: -77 }, { latitude: null, longitude: -77 }, { latitude: '', longitude: '' }])('rejects incomplete or invalid locations %j', async location => {
    await expect(service.save({ neighborhood: 'Centro', city: 'Pasto', ...location } as any)).rejects.toThrow('latitud y longitud');
    expect(save).not.toHaveBeenCalled();
  });
  it('keeps region, precision and all seven decimals when updating a house location', async () => {
    const address = { id: 1, neighborhood: 'Centro', city: 'Pasto', countryCode: 'CO', stateCode: 'NAR', locationAccuracy: 'manual', latitude: 1.2136547, longitude: -77.2811234 };
    expect(await service.update(address)).toMatchObject(address);
  });
  it('allows a subscriber to remain explicitly unlocated', async () => {
    expect(await service.save({ neighborhood: 'Centro', city: 'Pasto', latitude: null, longitude: null })).toMatchObject({ latitude: null, longitude: null });
  });
});
