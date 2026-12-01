import { mount, flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import axios from 'axios';
import Billing from './admin-facturacion.vue';
vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({}) }));
vi.mock('@/shared/config/store/account-store', () => ({ useAccountStore: () => ({ account: {}, logout: vi.fn() }) }));
let wrapper: ReturnType<typeof mount>;
beforeEach(() => { vi.resetAllMocks(); vi.useFakeTimers(); });
afterEach(() => { wrapper?.unmount(); vi.useRealTimers(); });
async function select(readings: any[] = []) {
  vi.mocked(axios.get).mockImplementation(async (url: any) => ({ data: url === 'api/mobile/tariff' ? { rate: 500, fixedCharge: 5000 } : url === 'api/people' ? [{ id: 23, fullName: 'Test User' }] : readings }));
  wrapper = mount(Billing, { global: { stubs: { 'font-awesome-icon': true, RouterLink: { template: '<a><slot /></a>' } } } });
  await flushPromises();
  await wrapper.get('.input-with-search input').setValue('Test');
  await vi.advanceTimersByTimeAsync(310); await flushPromises();
  await wrapper.get('.search-dropdown-item').trigger('click'); await flushPromises();
}
it('saves an explicit initial reading without billing, then uses it as the baseline', async () => {
  await select();
  expect(wrapper.get('.billing-actions button').text()).toContain('Guardar lectura inicial');
  expect(wrapper.find('.preview-content').exists()).toBe(false);
  await wrapper.get('input[type=date]').setValue('2026-11-01');
  await wrapper.get('input[type=number]').setValue('0');
  vi.mocked(axios.post).mockResolvedValueOnce({ data: { meterId: 99, waterMeasure: 0, readingDate: '2026-11-01' } });
  await wrapper.get('.billing-actions button').trigger('click'); await flushPromises();
  expect(axios.post).toHaveBeenCalledWith('api/mobile/sync/push', expect.objectContaining({ previousMeterId: null, waterMeasure: 0 }));
  expect(wrapper.text()).toContain('Lectura inicial guardada sin generar factura');
  await wrapper.get('input[type=number]').setValue('1');
  await wrapper.get('.billing-actions button').trigger('click'); await flushPromises();
  expect(axios.post).toHaveBeenCalledTimes(1);
  expect(wrapper.text()).toContain('debe ser posterior');
  await wrapper.get('input[type=date]').setValue('2026-11-30');
  vi.mocked(axios.post).mockResolvedValueOnce({ data: { invoiceId: 10 } });
  await wrapper.get('.billing-actions button').trigger('click'); await flushPromises();
  expect(axios.post).toHaveBeenLastCalledWith('api/mobile/capture-billing', expect.objectContaining({ previousMeterId: 99, waterMeasure: 1 }));
});
it('retries an uncertain initial reading with the same operation identifier', async () => {
  await select(); await wrapper.get('input[type=number]').setValue('12');
  vi.mocked(axios.post).mockRejectedValueOnce(new Error('offline'));
  await wrapper.get('.billing-actions button').trigger('click'); await flushPromises();
  const first = vi.mocked(axios.post).mock.calls[0][1];
  vi.mocked(axios.post).mockResolvedValueOnce({ data: { meterId: 98, waterMeasure: 12, readingDate: '2026-11-30' } });
  await wrapper.get('.billing-actions button').trigger('click'); await flushPromises();
  expect(vi.mocked(axios.post).mock.calls[1][1]).toEqual(first);
});
it('keeps the existing billing flow for users who already have readings', async () => {
  await select([{ id: 8, waterMeasure: 5, readingDate: '2026-10-01' }]);
  expect(wrapper.get('.billing-actions button').text()).toContain('Generar Factura');
  expect(wrapper.get('input[readonly]').element.value).toBe('5');
});
