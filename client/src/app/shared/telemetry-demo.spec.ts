import { mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import Telemetry from './telemetry-demo.vue';
const fake = vi.hoisted(() => ({ listeners: {} as Record<string, any>, disconnect: vi.fn(), removeAllListeners: vi.fn(), connect: vi.fn() }));
vi.mock('socket.io-client', () => ({ io: () => ({ ...fake, on: (name: string, fn: any) => { fake.listeners[name] = fn; } }) }));
vi.mock('@/shared/config/web-session', () => ({ getAccessToken: () => 'token', refreshAccessToken: vi.fn().mockResolvedValue(undefined) }));
it('shows simulated values, marks stale readings, rejects real-labelled payloads and cleans up', async () => {
  vi.useFakeTimers(); const w = mount(Telemetry);
  try {
    expect(w.text()).toContain('Simulación'); expect(w.text()).toContain('No provienen de sensores');
    fake.listeners.connect();
    const sample = { source: 'simulation', simulated: true, sequence: 1, measuredAt: new Date().toISOString(), pressureBar: 2.8, tankPercent: 62, waterQuality: { ph: 7.3, turbidityNtu: .8, chlorineMgL: .5 } };
    fake.listeners['telemetry-snapshot'](sample); await w.vm.$nextTick(); expect(w.get('[data-cy=pressure]').text()).toContain('2,8');
    fake.listeners['telemetry-snapshot']({ ...sample, source: 'sensor', pressureBar: 99 }); await w.vm.$nextTick(); expect(w.get('[data-cy=pressure]').text()).not.toContain('99');
    await vi.advanceTimersByTimeAsync(11000); expect(w.text()).toContain('Sin actualización reciente');
    fake.listeners.disconnect(); await w.vm.$nextTick(); expect(w.text()).toContain('Sin conexión');
  } finally { w.unmount(); expect(fake.disconnect).toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0); vi.useRealTimers(); }
});
