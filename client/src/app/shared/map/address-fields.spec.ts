import { mount, flushPromises } from '@vue/test-utils';
import { reactive } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import axios from 'axios';
import AddressFields from './address-fields.vue';
import type { IAddress } from '@/shared/model/address.model';

vi.mock('axios', () => ({ default: { get: vi.fn() } }));
const countries = [
  { code: 'CO', name: 'Colombia' },
  { code: 'US', name: 'Estados Unidos' },
];
function catalog(url: string) {
  if (url.endsWith('/cities')) return [{ name: 'Pasto', latitude: 1.21467, longitude: -77.27865 }];
  if (url.endsWith('/CO/states'))
    return [
      { code: 'NAR', name: 'Nariño' },
      { code: 'ANT', name: 'Antioquia' },
    ];
  if (url.endsWith('/US/states')) return [{ code: 'CA', name: 'California' }];
  return countries;
}
function form(initial: IAddress = { city: 'Pasto', neighborhood: 'Centro', latitude: 1.2, longitude: -77.2, locationAccuracy: 'manual' }) {
  const address = reactive(initial);
  const wrapper = mount(AddressFields, { props: { address, onChange: patch => Object.assign(address, patch) } });
  return { address, wrapper };
}
afterEach(() => vi.resetAllMocks());
describe('cascading address selectors', () => {
  it('loads legacy Pasto without losing its saved point, then clears dependent fields on country change', async () => {
    vi.mocked(axios.get).mockImplementation(async url => ({ data: catalog(url) }));
    const { address, wrapper } = form();
    await flushPromises();
    expect(address).toMatchObject({ countryCode: 'CO', stateCode: 'NAR', city: 'Pasto', latitude: 1.2, locationAccuracy: 'manual' });
    expect(wrapper.findAll('select')).toHaveLength(3);
    await wrapper.findAll('select')[0].setValue('US');
    await flushPromises();
    expect(address).toMatchObject({ countryCode: 'US', stateCode: '', city: '', neighborhood: '', latitude: null, longitude: null });
    expect(wrapper.findAll('select')[1].text()).toContain('California');
    expect(wrapper.findAll('select')[1].text()).not.toContain('Nariño');
    wrapper.unmount();
  });
  it('selects a city reference and invalidates it when the street changes', async () => {
    vi.mocked(axios.get).mockImplementation(async url => ({ data: catalog(url) }));
    const { address, wrapper } = form();
    await flushPromises();
    await wrapper.findAll('select')[2].setValue('Pasto');
    expect(address).toMatchObject({ latitude: 1.21467, longitude: -77.27865, locationAccuracy: 'city' });
    await wrapper.get('input[placeholder="Ej: Calle 12 # 34"]').setValue('Calle 19');
    expect(address).toMatchObject({ latitude: null, longitude: null, locationAccuracy: null, street: 'Calle 19' });
    wrapper.unmount();
  });
  it('ignores stale state responses after a second country selection', async () => {
    let finish!: (value: any) => void;
    vi.mocked(axios.get).mockImplementation(async url =>
      url.endsWith('/US/states')
        ? new Promise(resolve => {
            finish = resolve;
          })
        : { data: catalog(url) },
    );
    const { wrapper } = form();
    await flushPromises();
    await wrapper.findAll('select')[0].setValue('US');
    await wrapper.findAll('select')[0].setValue('CO');
    await flushPromises();
    finish({ data: [{ code: 'CA', name: 'California' }] });
    await flushPromises();
    expect(wrapper.findAll('select')[1].text()).toContain('Nariño');
    expect(wrapper.findAll('select')[1].text()).not.toContain('California');
    wrapper.unmount();
  });
  it('reloads selectors when an asynchronously fetched address replaces the form', async () => {
    vi.mocked(axios.get).mockImplementation(async url => ({ data: catalog(url) }));
    const { wrapper } = form();
    await flushPromises();
    const saved = reactive<IAddress>({
      countryCode: 'US',
      country: 'Estados Unidos',
      stateCode: 'CA',
      state: 'California',
      city: 'Los Angeles',
      latitude: 34,
      longitude: -118,
    });
    await wrapper.setProps({ address: saved });
    await flushPromises();
    expect(wrapper.findAll('select')[0].element.value).toBe('US');
    expect(wrapper.findAll('select')[1].element.value).toBe('CA');
    expect(saved.latitude).toBe(34);
    expect(axios.get).toHaveBeenCalledWith('/api/addresses/countries/US/states/CA/cities');
    wrapper.unmount();
  });
  it('preserves unknown legacy addresses during catalog failure and supports retry', async () => {
    vi.mocked(axios.get).mockRejectedValueOnce(new Error('offline'));
    const { wrapper, address } = form({ city: 'Localidad antigua', neighborhood: 'Centro', latitude: 4, longitude: -74 });
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('No se pudo cargar');
    expect(address).toMatchObject({ city: 'Localidad antigua', latitude: 4, longitude: -74 });
    vi.mocked(axios.get).mockResolvedValue({ data: countries });
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    wrapper.unmount();
  });
});
