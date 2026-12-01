import { mount, flushPromises } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import axios from 'axios';
import Result from './invoice-payment-result.vue';
vi.mock('axios', () => ({ default: { get: vi.fn() } }));
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { invoiceId: '30' }, query: { 'bold-order-id': 'stored-order' } }), useRouter: () => ({ push: vi.fn() }) }));
let wrapper: ReturnType<typeof mount>;
afterEach(() => { wrapper?.unmount(); vi.resetAllMocks(); });
it('allows verification again after pending and displays the confirmed result', async () => {
  vi.mocked(axios.get).mockResolvedValueOnce({ data: { boldStatus: 'NO_TRANSACTION_FOUND', invoiceStatus: 'PENDING' } });
  wrapper = mount(Result); await flushPromises();
  expect(wrapper.text()).toContain('Pago pendiente de confirmación');
  expect(wrapper.text()).not.toContain('NO_TRANSACTION_FOUND');
  vi.mocked(axios.get).mockResolvedValueOnce({ data: { boldStatus: 'APPROVED', invoiceStatus: 'PAID' } });
  await wrapper.get('.result-actions button').trigger('click'); await flushPromises();
  expect(wrapper.text()).toContain('¡Pago Exitoso!');
  expect(axios.get).toHaveBeenCalledTimes(2);
});
it('offers retry when the provider cannot be consulted', async () => {
  vi.mocked(axios.get).mockRejectedValueOnce(new Error('unavailable'));
  wrapper = mount(Result); await flushPromises();
  expect(wrapper.text()).toContain('Error al verificar');
  vi.mocked(axios.get).mockResolvedValueOnce({ data: { boldStatus: 'PENDING', invoiceStatus: 'PENDING' } });
  await wrapper.get('.result-actions button').trigger('click'); await flushPromises();
  expect(wrapper.text()).toContain('Pago pendiente de confirmación');
});
