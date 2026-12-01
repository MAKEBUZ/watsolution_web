import { createHmac } from 'crypto';
import { BoldService } from './bold.service';
import { InvoiceStatus } from '../domain/enumeration/invoice-status';

describe('Payment evidence', () => {
  const original = process.env.BOLD_SECRET_KEY;
  const originalApi = process.env.BOLD_API_KEY;
  beforeEach(() => { process.env.BOLD_API_KEY = 'test-merchant'; });
  afterEach(() => { jest.restoreAllMocks(); if (originalApi === undefined) delete process.env.BOLD_API_KEY; else process.env.BOLD_API_KEY=originalApi; });
  afterEach(() => { if (original === undefined) delete process.env.BOLD_SECRET_KEY; else process.env.BOLD_SECRET_KEY = original; });
  function fixture() {
    const invoice = { id: 1, boldOrderId: 'test-order', amountDue: '100.00', status: InvoiceStatus.PENDING };
    const repo = { findOne: jest.fn(async () => invoice), save: jest.fn(async value => value), manager: { transaction: jest.fn(async fn => fn({getRepository: () => repo})) } };
    const service = new BoldService(repo as any, {} as any, {} as any, {} as any);
    return { service, repo, invoice };
  }
  it('settles once using authenticated provider evidence and validates the merchant request', async () => {
    const fetcher=jest.spyOn(global,'fetch').mockResolvedValue({ok:true,json:async()=>({reference_id:'test-order',payment_status:'APPROVED',total:100,transaction_id:'verified-id'})} as any);
    const f=fixture();
    expect(await f.service.processResult(1,'test-order')).toEqual({boldStatus:'APPROVED',invoiceStatus:InvoiceStatus.PAID});
    expect(fetcher).toHaveBeenCalledWith('https://payments.api.bold.co/v2/payment-voucher/test-order',expect.objectContaining({headers:{Authorization:'x-api-key test-merchant'},redirect:'error'}));
    expect(await f.service.processResult(1,'test-order')).toEqual({boldStatus:'APPROVED',invoiceStatus:InvoiceStatus.PAID});
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(f.repo.manager.transaction).toHaveBeenCalledTimes(1);
  });
  it.each([
    {reference_id:'other'}, {total:1}, {total:'100'}, {currency:'USD'}, {transaction_id:null},
  ])('rejects mismatched provider evidence %j', async patch => {
    jest.spyOn(global,'fetch').mockResolvedValue({ok:true,json:async()=>({reference_id:'test-order',payment_status:'APPROVED',total:100,transaction_id:'verified-id',...patch})} as any);
    const f=fixture();await expect(f.service.processResult(1,'test-order')).rejects.toThrow();expect(f.repo.save).not.toHaveBeenCalled();
  });
  it('keeps the invoice pending when Bold is unavailable', async () => {
    jest.spyOn(global,'fetch').mockRejectedValue(new Error('offline'));
    const f=fixture();await expect(f.service.processResult(1,'test-order')).rejects.toThrow('No se pudo consultar');expect(f.repo.save).not.toHaveBeenCalled();
  });
  it.each(['REJECTED','FAILED','VOIDED','PROCESSING','PENDING'])('does not settle a %s payment', async payment_status => {
    jest.spyOn(global,'fetch').mockResolvedValue({ok:true,json:async()=>({reference_id:'test-order',payment_status})} as any);
    const f=fixture();expect((await f.service.processResult(1,'test-order')).boldStatus).toBe(payment_status);expect(f.repo.save).not.toHaveBeenCalled();
  });
  it('fails closed without the verification key', async () => {
    delete process.env.BOLD_SECRET_KEY; const f=fixture();
    await expect(f.service.processWebhook({}, Buffer.from('{}'), '')).rejects.toThrow(); expect(f.repo.manager.transaction).not.toHaveBeenCalled();
  });
  it('rejects a modified raw body', async () => {
    process.env.BOLD_SECRET_KEY='synthetic-test-key'; const f=fixture();
    const signature=createHmac('sha256','synthetic-test-key').update(Buffer.from('{}').toString('base64')).digest('hex');
    await expect(f.service.processWebhook({},Buffer.from('{ }'),signature)).rejects.toThrow();
  });
  it('rejects a valid signature with the wrong invoice amount', async () => {
    process.env.BOLD_SECRET_KEY='synthetic-test-key'; const f=fixture();
    const body={type:'SALE_APPROVED',data:{payment_id:'synthetic',metadata:{reference:'test-order'},amount:{currency:'COP',total:1}}};
    const raw=Buffer.from(JSON.stringify(body));const signature=createHmac('sha256','synthetic-test-key').update(raw.toString('base64')).digest('hex');
    await expect(f.service.processWebhook(body,raw,signature)).rejects.toThrow('Payment amount mismatch'); expect(f.repo.save).not.toHaveBeenCalled();
  });
  it('never accepts an unrelated order from a browser redirect', async () => {
    const f=fixture(); await expect(f.service.processResult(1,'other')).rejects.toThrow(); expect(f.repo.save).not.toHaveBeenCalled();
  });
  it('does not mark an invoice paid from a browser result request', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({ok:true,json:async()=>({reference_id:'test-order',payment_status:'NO_TRANSACTION_FOUND'})} as any);
    const f=fixture(); expect(await f.service.processResult(1,'test-order')).toEqual({boldStatus:'NO_TRANSACTION_FOUND',invoiceStatus:InvoiceStatus.PENDING}); expect(f.repo.save).not.toHaveBeenCalled();
  });
});
