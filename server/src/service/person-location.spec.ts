import { PersonService } from './person.service';
import { AddressService } from './address.service';
import { Address } from '../domain/address.entity';
import { User } from '../domain/user.entity';
import { Person } from '../domain/person.entity';

jest.mock('../security/password-util', () => ({ encodePassword: jest.fn(async () => 'test-hash') }));
it('persists geocoded coordinates and their accuracy in the registration transaction', async () => {
  const savedAddress = jest.fn(async value => ({ ...value, id: 91 }));
  const manager = { query: jest.fn(async () => []), getRepository: (entity: unknown) => entity === Address ? { save: savedAddress } : entity === User ? {
    exists: jest.fn(async () => false), save: jest.fn(async value => ({ ...value, id: 2 })),
  } : { save: jest.fn(async value => ({ ...value, id: 3 })) } };
  const transaction = jest.fn(async (_level, run) => run(manager));
  const locate = jest.fn(async () => ({ latitude: 1.21467, longitude: -77.27865, locationAccuracy: 'address' }));
  const addresses = new AddressService({} as any, { locate } as any);
  const service = new PersonService({ manager: { transaction } } as any, addresses);
  const result = await service.createWithAccount({fullName:'Test',documentNumber:'TEST',phone:'3001234567',email:'test@example.test',city:'Pasto',neighborhood:'Juanoy Alto'}, 'admin');
  expect(locate).toHaveBeenCalledTimes(1);
  expect(savedAddress).toHaveBeenCalledWith(expect.objectContaining({latitude:1.21467,longitude:-77.27865,locationAccuracy:'address'}));
  expect(result.address).toMatchObject({id:91,latitude:1.21467,longitude:-77.27865});
  expect(transaction).toHaveBeenCalledTimes(1);
});
it('does not create accounts when the address cannot be located', async () => {
  const transaction = jest.fn();
  const addresses = new AddressService({} as any, { locate: jest.fn(async () => { throw Error('No se encontró la dirección'); }) } as any);
  const service = new PersonService({manager:{transaction}} as any, addresses);
  await expect(service.createWithAccount({fullName:'Test',documentNumber:'TEST',phone:'3001234567',email:'test@example.test',city:'Invalid',neighborhood:'Unknown'},'admin')).rejects.toThrow('No se encontró');
  expect(transaction).not.toHaveBeenCalled();
});
it('does not persist broad references as confirmed homes', async () => {
  const addresses = new AddressService({} as any, { locate: async () => ({latitude:1.2,longitude:-77.2,locationAccuracy:'city'}) } as any);
  await expect(addresses.prepareLocation({city:'Pasto',neighborhood:'Juanoy',latitude:1.2,longitude:-77.2,locationAccuracy:'city'} as any)).rejects.toThrow('Confirma la ubicación exacta');
});
