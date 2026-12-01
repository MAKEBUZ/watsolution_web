import { AiService } from './ai.service';

describe('Session-aware assistant', () => {
  const invoices = [
    { id: 3, issueDate: '2026-11-30', status: 'PENDING', amountDue: '11000', consumptionM3: '12' },
    { id: 2, issueDate: '2026-10-31', status: 'PAID', amountDue: '10000', consumptionM3: '10' },
  ];
  let people: any;
  let bills: any;
  let service: AiService;
  beforeEach(() => {
    people = { findOne: jest.fn().mockResolvedValue({ id: 23, fullName: 'Dylan' }) };
    bills = { find: jest.fn().mockResolvedValue(invoices) };
    service = new AiService(bills, people, {} as any);
  });
  it('scopes private data to session even when a different document is supplied', async () => {
    await service.chat(7, 'Facturas de 123456789');
    expect(people.findOne).toHaveBeenCalledWith({ where: { userId: '7' } });
    expect(bills.find).toHaveBeenCalledWith(expect.objectContaining({ where: { person: { id: 23 } } }));
  });
  it('answers balance, paid invoices and consumption differently', async () => {
    expect((await service.chat(7, 'Cuánto debo')).reply).toContain('$11.000 COP');
    const paid = (await service.chat(7, 'Qué facturas he pagado')).reply;
    expect(paid).toContain('$10.000 COP');
    expect(paid).not.toContain('Factura #3');
    const consumption = (await service.chat(7, 'Entender mi consumo')).reply;
    expect(consumption).toContain('12 m³');
    expect(consumption).toContain('10 m³');
  });
  it('uses all invoices to calculate debt, including more than twenty', async () => {
    bills.find.mockResolvedValue(Array.from({ length: 25 }, (_, id) => ({ ...invoices[0], id, amountDue: '1000' })));
    expect((await service.chat(7, 'saldo')).reply).toContain('$25.000 COP');
    expect(bills.find.mock.calls[0][0].take).toBeUndefined();
  });
  it.each(['Cómo puedo pagar', 'Dónde pagar mi factura'])('explains payment for %s', async message => {
    expect((await service.chat(7, message)).reply).toContain('Bold');
    expect(bills.find).not.toHaveBeenCalled();
  });
  it('uses the support phone without email for users and admins', async () => {
    for (const reply of [(await service.chat(7, 'correo de soporte')).reply, (await service.adminChat('contacto')).reply]) {
      expect(reply).toContain('3152161210');
      expect(reply).not.toContain('@');
    }
  });
  it('does not invent data for missing subscribers or empty histories', async () => {
    people.findOne.mockResolvedValueOnce(null);
    expect((await service.chat(8, 'saldo')).reply).toContain('no tiene un suscriptor');
    bills.find.mockResolvedValue([]);
    expect((await service.chat(7, 'consumo')).reply).toContain('no tienes consumo');
    expect((await service.chat(7, 'saldo')).reply).toContain('no tienes facturas pendientes');
  });
  it('lets administrators explicitly select a subscriber', async () => {
    await service.adminChat('saldo de 1085262404');
    expect(people.findOne).toHaveBeenCalledWith({ where: { documentNumber: '1085262404' } });
  });
  it('offers supported questions instead of repeating billing for unrelated prompts', async () => {
    expect((await service.chat(7, 'hola')).reply).toContain('Volver a preguntar');
  });
});
