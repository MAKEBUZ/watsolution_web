import { InvoiceService } from './invoice.service';
import { Invoice } from '../domain/invoice.entity';
import { InvoiceController } from '../web/rest/invoice.controller';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '../security/guards/roles.guard';
function fixture(status = 'PENDING') {
  const row: any = { id: 7, status, amountDue: 5000, consumptionM3: 2, person: { userId: '10' } };
  const audit = { save: jest.fn() };
  const repo: any = { findOne: jest.fn(async () => row), save: jest.fn(), manager: { transaction: async (fn: any) => fn({ getRepository: (entity: any) => entity === Invoice ? repo : audit }) } };
  const notifications = { send: jest.fn().mockResolvedValue(undefined) };
  const service = new InvoiceService(repo, audit as any, { findOne: jest.fn().mockResolvedValue({ login: 'subscriber' }) } as any, notifications as any);
  return { row, repo, audit, notifications, service };
}
it('records one manual payment and notification, preserving amounts on repeated requests', async () => {
  const f = fixture();
  await f.service.markPaid(7, 'admin'); await f.service.markPaid(7, 'admin');
  expect(f.row.status).toBe('PAID'); expect(f.row.amountDue).toBe(5000);
  expect(f.repo.findOne).toHaveBeenCalledWith({ where: { id: 7 }, lock: { mode: 'pessimistic_write' } });
  expect(f.audit.save).toHaveBeenCalledTimes(1);
  expect(f.audit.save).toHaveBeenCalledWith(expect.objectContaining({ reference: 'FAC-7', amount: 5000, description: 'Pago manual registrado por admin' }));
  expect(f.notifications.send).toHaveBeenCalledTimes(1);
});
it('rejects cancelled or missing invoices without recording a payment', async () => {
  const f = fixture('CANCELLED'); await expect(f.service.markPaid(7, 'admin')).rejects.toThrow();
  f.repo.findOne.mockResolvedValue(null); await expect(f.service.markPaid(7, 'admin')).rejects.toThrow();
  expect(f.audit.save).not.toHaveBeenCalled();
});
it('allows only administrators to mark an invoice as paid', () => {
  const guard = new RolesGuard(new Reflector());
  for (const role of ['ROLE_ADMIN', 'ROLE_USER', 'ROLE_OPERATOR']) {
    expect(guard.canActivate({ getClass: () => InvoiceController, getHandler: () => InvoiceController.prototype.markPaid,
      switchToHttp: () => ({ getRequest: () => ({ user: { authorities: [role] } }) }) } as any)).toBe(role === 'ROLE_ADMIN');
  }
});
