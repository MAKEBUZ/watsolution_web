import { BillingService } from './billing.service';
import { Meter } from '../domain/meter.entity';
import { Invoice } from '../domain/invoice.entity';
it('generates a fixed-charge invoice for an already confirmed first reading', async () => {
  const meter = { id: 9, person: { id: 7 }, waterMeasure: 350, readingDate: '2026-12-01' };
  const meters = { findOne: jest.fn().mockResolvedValueOnce(meter).mockResolvedValueOnce(meter).mockResolvedValueOnce(null) };
  const invoices = { findOne: jest.fn().mockResolvedValue(null), save: jest.fn(async x => ({ ...x, id: 10 })) };
  const manager = { getRepository: type => type === Meter ? meters : type === Invoice ? invoices : null };
  const service = new BillingService({ transaction: async fn => fn(manager) } as any);
  const result = await service.generate('admin', { personId: 7, meterId: 9, rate: 500, fixedCharge: 5000 } as any);
  expect(result).toMatchObject({ amountDue: 5000, consumptionM3: 0, meter: { id: 9 } });
});
