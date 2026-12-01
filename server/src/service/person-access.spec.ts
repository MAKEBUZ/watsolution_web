import { PersonService } from './person.service';
import { User } from '../domain/user.entity';
import { Address } from '../domain/address.entity';
import { comparePassword } from '../security/password-util';

it('creates an active subscriber whose initial password is the identification, preserving leading zeros', async () => {
  let account: any;
  const manager = { query: jest.fn(async () => []), getRepository: (entity: unknown) => ({
    exists: async () => false,
    save: async (value: any) => {
      if (entity === User) account = { ...value, id: 2 };
      return { ...value, id: entity === Address ? 91 : entity === User ? 2 : 3 };
    },
  }) };
  const service = new PersonService({ manager: { transaction: async (_level: string, run: any) => run(manager) } } as any,
    { prepareLocation: async (dto: any) => dto } as any);
  const result = await service.createWithAccount({ fullName: 'Test', documentNumber: ' 0012345678 ', phone: '3001234567',
    email: 'TEST@example.test', city: 'Pasto', neighborhood: 'Juanoy', latitude: 1.2, longitude: -77.2 }, 'admin');
  expect(account).toMatchObject({ activated: true, login: 'test@example.test', authorities: [{ name: 'ROLE_USER' }] });
  expect(account.password).not.toBe('0012345678');
  expect(await comparePassword('0012345678', account.password)).toBe(true);
  expect(await comparePassword('12345678', account.password)).toBe(false);
  expect(result.documentNumber).toBe('0012345678');
  expect(JSON.stringify(result)).not.toContain(account.password);
});

it.each(['   ', 'ñ'.repeat(40)])('rejects an unusable identification before creating records', async documentNumber => {
  const transaction = jest.fn();
  const prepareLocation = jest.fn();
  const service = new PersonService({ manager: { transaction } } as any, { prepareLocation } as any);
  await expect(service.createWithAccount({ documentNumber } as any, 'admin')).rejects.toThrow('Invalid document number');
  expect(prepareLocation).not.toHaveBeenCalled();
  expect(transaction).not.toHaveBeenCalled();
});

it('uses identification as login without inventing an email when none is supplied', async () => {
  let account: any;
  const manager = { query: jest.fn(async () => []), getRepository: (entity: unknown) => ({
    exists: async () => false,
    save: async (value: any) => {
      if (entity === User) account = { ...value, id: 2 };
      return { ...value, id: entity === Address ? 91 : entity === User ? 2 : 3 };
    },
  }) };
  const service = new PersonService({ manager: { transaction: async (_level: string, run: any) => run(manager) } } as any,
    { prepareLocation: async (dto: any) => dto } as any);
  const result = await service.createWithAccount({ fullName: 'Censo', documentNumber: '0012345678', phone: '3001234567',
    city: 'Pasto', neighborhood: 'Juanoy' }, 'admin');
  expect(account).toMatchObject({ activated: true, login: '0012345678', email: null });
  expect(await comparePassword('0012345678', account.password)).toBe(true);
  expect(result.email).toBeNull();
});
