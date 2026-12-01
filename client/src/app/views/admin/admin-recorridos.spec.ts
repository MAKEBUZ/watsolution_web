vi.mock('@/shared/map/map-provider.vue', () => ({ default: { template: '<div><slot /></div>' } }));
import { mount, flushPromises } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import axios from 'axios';
import Routes from './admin-recorridos.vue';
vi.mock('@/core/layout/admin-shell.vue', () => ({ default: { template: '<div><slot /></div>' } }));
vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));
vi.mock('@/components/mapcn/route-map.vue', () => ({ default: { name: 'RouteMap', props: ['stops', 'line'], template: '<div />' } }));
let wrapper: ReturnType<typeof mount>;
afterEach(() => { wrapper?.unmount(); vi.resetAllMocks(); });
it('keeps every saved location while the list changes page, search or planned stops', async () => {
  const locations = Array.from({ length: 17 }, (_, i) => ({ id: i + 1, fullName: `User ${i + 1}`, locationAccuracy: i === 12 ? 'street' : 'manual', latitude: i < 13 ? 1.21 + i / 1000 : null, longitude: -77.28 }));
  vi.mocked(axios.get).mockImplementation(async (url: any, config: any) => url === '/api/admin/subscriber-map'
    ? { data: locations.map(p => ({ ...p })) }
    : { data: locations.slice(config.params.page ? 8 : 0, config.params.page ? 16 : 8).map(p => ({ ...p, address: { latitude: p.latitude, longitude: p.longitude, locationAccuracy: p.locationAccuracy } })), headers: { 'x-total-count': '17' } });
  wrapper = mount(Routes, { global: { stubs: { AdminShell: { template: '<div><slot /></div>' }, Pagination: { name: 'Pagination', template: '<button @click="$emit(\'change\', 1)">Next</button>' } } } });
  await flushPromises();
  const stops = () => wrapper.findComponent({ name: 'RouteMap' }).props('stops');
  expect(stops()).toHaveLength(13);
  expect(stops()[12]).toMatchObject({ id: 13, latitude: locations[12].latitude });
  await wrapper.findComponent({ name: 'Pagination' }).trigger('click'); await flushPromises();
  expect(stops()).toHaveLength(13);
  await wrapper.get('.search input').setValue('User 17'); await wrapper.get('.search').trigger('submit'); await flushPromises();
  expect(stops()).toHaveLength(13);
  await wrapper.findAll('input[type=checkbox]')[0].setValue(true);
  await wrapper.findAll('input[type=checkbox]')[1].setValue(true);
  vi.mocked(axios.post).mockResolvedValue({ data: { stops: [{ personId: 2 }, { personId: 1 }], geometry: { coordinates: [] }, distance: 0, duration: 0 } });
  await wrapper.get('.primary').trigger('click'); await flushPromises();
  expect(stops()).toHaveLength(13);
  expect(stops().slice(0, 2).map((p: any) => p.id)).toEqual([2, 1]);
  locations[12].latitude = 1.25;
  window.dispatchEvent(new Event('focus')); await flushPromises();
  expect(stops().find((p: any) => p.id === 13).latitude).toBe(1.25);
});
