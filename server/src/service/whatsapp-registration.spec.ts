import { enrollRegistration, registrationPhone, REGISTRATION_CONSENT } from './whatsapp-registration';
it.each(['3001234567', '+57 300 123 4567', '573001234567'])('normalizes %s', value => {
  expect(registrationPhone(value)).toBe('573001234567');
});
it.each(['', '000', 'tel 3001234567', '573001', '0000000000'])('rejects invalid phone %s', value => {
  expect(() => registrationPhone(value)).toThrow();
});
it('enrolls notifications with an administrative source and no backdated consent', async () => {
  const query=jest.fn(async()=>[]);
  await enrollRegistration({query} as any,20,23,'573001234567');
  expect(query).toHaveBeenLastCalledWith(expect.stringContaining('true,now()'),expect.arrayContaining([20,23,'573001234567',REGISTRATION_CONSENT]));
});
it('does not enroll a phone belonging to another account', async () => {
  const query=jest.fn(async(sql:string)=>sql.startsWith('SELECT id')?[{id:'occupied'}]:[]);
  await expect(enrollRegistration({query} as any,20,23,'573001234567')).rejects.toThrow('otra cuenta');
  expect(query.mock.calls.some(([sql])=>sql.includes('INSERT INTO'))).toBe(false);
});
