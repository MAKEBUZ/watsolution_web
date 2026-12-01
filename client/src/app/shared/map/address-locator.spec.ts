vi.mock('./map-provider.vue', () => ({ default: { template: '<div><slot /></div>' } }));
import { mount, flushPromises } from '@vue/test-utils';
import { reactive } from 'vue';
import { describe, it, expect, vi, afterEach } from 'vitest';
import axios from 'axios';
import AddressLocator from './address-locator.vue';
import type { IAddress } from '@/shared/model/address.model';

vi.mock('axios', () => ({ default: { post: vi.fn() } }));
vi.mock('./address-fields.vue', () => ({ default: { template: '<div />' } }));
vi.mock('./pasto-map.vue', () => ({ default: { template: '<button class="pick" @click="$emit(\'select\', 1.21, -77.28)">Seleccionar vivienda</button>' } }));
const result = { latitude: 1.20898, longitude: -77.274209, locationAccuracy: 'neighborhood', label: 'El Prado, Pasto — referencia del barrio' };
function form() {
  const address = reactive<IAddress>({ city: 'Pasto', street: 'call 19#18-40', houseNumber: '12', neighborhood: 'el prado' });
  const wrapper = mount(AddressLocator, { props: { address, onSelect: location => Object.assign(address, location) } });
  return { wrapper, address };
}
afterEach(() => vi.clearAllMocks());
describe('address location without coordinate entry', () => {
  it('uses the address automatically and explains approximate neighborhood results', async () => {
    vi.mocked(axios.post).mockResolvedValue({ data: result });
    const { wrapper, address } = form();
    await flushPromises();
    expect(address.latitude).toBeUndefined();
    expect(wrapper.text()).toContain('La búsqueda no confirmó la vivienda');
    expect(wrapper.find('input').exists()).toBe(false);
    expect(axios.post).toHaveBeenCalledWith('/api/addresses/locate', expect.objectContaining({ street: 'call 19#18-40', neighborhood: 'el prado', city: 'Pasto' }));
    wrapper.unmount();
  });
  it('keeps a manual map selection when an older lookup finishes', async () => {
    let finish!: (value: any) => void;
    vi.mocked(axios.post).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const { wrapper, address } = form();
    await wrapper.find('.pick').trigger('click');
    finish({ data: result });
    await flushPromises();
    expect(address).toMatchObject({ latitude: 1.21, longitude: -77.28, locationAccuracy: 'manual' });
    wrapper.unmount();
  });
  it('discards a result if the written address changed during the lookup', async () => {
    let finish!: (value: any) => void;
    vi.mocked(axios.post).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const { wrapper, address } = form();
    address.neighborhood = 'Otro barrio';
    await wrapper.vm.$nextTick();
    finish({ data: result });
    await flushPromises();
    expect(address.latitude).toBeUndefined();
    wrapper.unmount();
  });
  it('shows a provider failure and keeps direct map selection available', async () => {
    vi.mocked(axios.post).mockRejectedValue(new Error('offline'));
    const { wrapper } = form();
    await flushPromises();
    expect(wrapper.find('[role="alert"]').text()).toContain('No se pudo buscar');
    expect(wrapper.find('.pick').exists()).toBe(true);
    wrapper.unmount();
  });
});
