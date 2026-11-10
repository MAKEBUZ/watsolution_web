import { AddressService } from './address.service';

describe('address coordinates', () => {
  const save = jest.fn(async value => value);
  const service = new AddressService({ save } as any);
  beforeEach(() => save.mockClear());

  it.each([{ latitude: 1.213654 }, { latitude: 100, longitude: -77 }, { latitude: null, longitude: -77 }, { latitude: '', longitude: '' }])('rejects incomplete or invalid locations %j', async location => {
    await expect(service.save({ neighborhood: 'Centro', city: 'Pasto', ...location } as any)).rejects.toThrow('latitud y longitud');
    expect(save).not.toHaveBeenCalled();
  });
  it('keeps all six decimals when updating a house location', async () => {
    const address = { id: 1, neighborhood: 'Centro', city: 'Pasto', latitude: 1.213654, longitude: -77.281123 };
    expect(await service.update(address)).toMatchObject(address);
  });
  it('allows a subscriber to remain explicitly unlocated', async () => {
    expect(await service.save({ neighborhood: 'Centro', city: 'Pasto', latitude: null, longitude: null })).toMatchObject({ latitude: null, longitude: null });
  });
});
