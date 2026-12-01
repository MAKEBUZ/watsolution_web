import { geocodingAddress, RoutesService } from './routes.service';

describe('Colombian geocoding address', () => {
  it.each(['Cra 45 No 20-16', 'Cra. 45 # 20-16', 'Carrera 45 Nº 20-16', 'CR 45 Nro. 20 - 16'])(
    'normalizes %s without dropping the neighborhood', street => {
      expect(geocodingAddress({ street, neighborhood: 'Barrio de prueba', city: 'Pasto' }))
        .toBe('Carrera 45 # 20-16, Barrio de prueba, Pasto, Colombia');
    },
  );
  it('joins separate street and house number without a comma or duplicated number', () => {
    expect(geocodingAddress({ street: 'Cra 45', houseNumber: 'No 20-16', city: 'Pasto' }))
      .toBe('Carrera 45 # 20-16, Pasto, Colombia');
    expect(geocodingAddress({ street: 'Cra 45 No 20-16', houseNumber: '20-16', city: 'Pasto' }))
      .toBe('Carrera 45 # 20-16, Pasto, Colombia');
  });
  it('preserves Norte and the original record', () => {
    const address = { street: 'Cl 10 Norte No. 5-20', neighborhood: 'Norte', city: 'Pasto' };
    expect(geocodingAddress(address)).toBe('Calle 10 Norte # 5-20, Norte, Pasto, Colombia');
    expect(address.street).toBe('Cl 10 Norte No. 5-20');
  });
  it('rejects city centroids and labels street-only matches as approximate', async () => {
    const service = new RoutesService({ getRepository: () => ({ findOne: async () => ({
      address: { street: 'Cra 45 No 20-16', city: 'Pasto' },
    }) }) } as any);
    const provider = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => [
      { display_name: 'Pasto', place_rank: 14, address: { city: 'Pasto' }, lat: '1.2', lon: '-77.2' },
      { display_name: 'Carrera 45, Pandiaco, Pasto', place_rank: 26, address: { road: 'Carrera 45' }, lat: '1.23', lon: '-77.28' },
    ] } as any);
    try {
      const results = await service.geocode(1);
      expect(results).toHaveLength(1);
      expect(results[0].label).toBe('Calle aproximada, número no confirmado: Carrera 45, Pandiaco, Pasto');
      const url = provider.mock.calls[0][0] as URL;
      expect(url.searchParams.get('q')).toBe('Carrera 45 # 20-16, Pasto, Colombia');
      expect(url.searchParams.get('addressdetails')).toBe('1');
    } finally { provider.mockRestore(); }
  });
});
