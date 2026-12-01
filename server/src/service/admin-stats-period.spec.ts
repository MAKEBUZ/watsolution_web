import { AdminStatsService } from './admin-stats.service';
function fixture() {
  const q: any = { select: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), getRawOne: jest.fn().mockResolvedValue({ total: '10500' }) };
  const accounts = { count: jest.fn() };
  const people = { count: jest.fn().mockResolvedValue(17) };
  return { q, accounts, people, service: new AdminStatsService(accounts as any, { createQueryBuilder: () => q } as any, null, people as any, null) };
}
it('counts active subscribers, not portal accounts, and bounds both sides of the selected month', async () => {
  const f = fixture();
  expect((await f.service.getStats('2026-11')).activeUsers).toBe(17);
  expect(f.accounts.count).not.toHaveBeenCalled();
  expect(f.people.count).toHaveBeenCalledWith({ where: { status: 'ACTIVE' } });
  expect(f.q.andWhere).toHaveBeenCalledWith('i.issue_date >= :from', { from: '2026-11-01' });
  expect(f.q.andWhere).toHaveBeenCalledWith('i.issue_date < :to', { to: '2026-12-01' });
});
it('rejects invalid periods and handles the December year boundary', async () => {
  const f = fixture();
  await expect(f.service.getStats('2026-13')).rejects.toThrow();
  await f.service.getStats('2026-12');
  expect(f.q.andWhere).toHaveBeenCalledWith('i.issue_date < :to', { to: '2027-01-01' });
  expect((await f.service.getChartData('2026-11')).monthlyRevenue.map(p => p.month)).toEqual(['Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov']);
});
it('uses the Colombia month when UTC has already crossed midnight', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-01T02:00:00Z'));
  try { const f = fixture(); await f.service.getStats(); expect(f.q.andWhere).toHaveBeenCalledWith('i.issue_date >= :from', { from: '2026-11-01' }); }
  finally { jest.useRealTimers(); }
});

it('includes paid invoices and consumption from every period in the accumulated view, including Bold test invoices', async () => {
  const f = fixture();
  const result = await f.service.getStats('all');
  expect(result.monthlyRevenue).toBe(10500);
  expect(f.q.where).toHaveBeenCalledWith('i.status = :status', { status: 'PAID' });
  expect(f.q.where).toHaveBeenCalledWith('m.status != :cancelled', { cancelled: 'CANCELLED' });
  expect(f.q.andWhere).not.toHaveBeenCalled();
});
