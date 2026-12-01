import { mount, flushPromises } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import axios from 'axios';
import News from './centro-noticias.vue';
vi.mock('axios', () => ({ default: { get: vi.fn() } }));
it('shows at most ten announcements and resets the page when filtering', async () => {
  vi.mocked(axios.get).mockResolvedValue({ data: Array.from({ length: 23 }, (_, i) => ({ id: i, title: `Anuncio ${i}`, category: 'INSTITUCIONAL' })) });
  const wrapper = mount(News, { global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } } });
  await flushPromises(); expect(wrapper.findAll('.cn-card')).toHaveLength(10);
  const next = () => wrapper.findAll('button').find(b => b.text() === 'Siguiente')!;
  await next().trigger('click'); expect(wrapper.findAll('.cn-card')).toHaveLength(10);
  await next().trigger('click'); expect(wrapper.findAll('.cn-card')).toHaveLength(3);
  await wrapper.get('input').setValue('Anuncio 0'); expect(wrapper.findAll('.cn-card')).toHaveLength(1);
  expect(wrapper.get('.cn-card').text()).toContain('Anuncio 0'); wrapper.unmount();
});
