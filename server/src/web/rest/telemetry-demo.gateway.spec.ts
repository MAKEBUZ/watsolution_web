import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { io, Socket } from 'socket.io-client';
import { sign } from 'jsonwebtoken';
import { TelemetryDemoGateway, simulatedTelemetry } from './telemetry-demo.gateway';
import { AuthService } from '../../service/auth.service';
import { jwtSettings } from '../../security/jwt-settings';
const auth = { validateUser: jest.fn(async (p: any) => ({ authorities: p.authorities })) };
@Module({ providers: [TelemetryDemoGateway, { provide: AuthService, useValue: auth }] })
class DemoTestModule {}
const token = (role: string) => sign({ id: 1, username: 'test', authorities: [role] }, jwtSettings.secret, { algorithm: 'HS256', issuer: jwtSettings.issuer, audience: jwtSettings.audience, expiresIn: '1m' });
function event(socket: Socket, name: string): Promise<any> { return new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error('Timed out: ' + name)), 8000); socket.once(name, data => { clearTimeout(timer); resolve(data); }); }); }
it('keeps every synthetic measurement bounded and explicitly marked', () => {
  for (let i = 0; i < 500; i++) {
    const s = simulatedTelemetry(i, new Date(i * 3000));
    expect(s.source).toBe('simulation'); expect(s.simulated).toBe(true);
    expect(s.pressureBar).toBeGreaterThanOrEqual(2.4); expect(s.pressureBar).toBeLessThanOrEqual(3.2);
    expect(s.tankPercent).toBeGreaterThanOrEqual(44); expect(s.tankPercent).toBeLessThanOrEqual(80);
    expect(s.waterQuality.ph).toBeGreaterThanOrEqual(7.1); expect(s.waterQuality.ph).toBeLessThanOrEqual(7.5);
  }
});
it('streams real WebSocket frames, reconnects, rejects non-admins and cleans up', async () => {
  const app = await NestFactory.create(DemoTestModule, { logger: false });
  await app.listen(0, '127.0.0.1');
  const port = app.getHttpServer().address().port;
  const create = (credential?: string) => io(`http://127.0.0.1:${port}/telemetry-demo`, { path: '/api/telemetry/socket.io', transports: ['websocket'], autoConnect: false, reconnection: false, auth: { token: credential } });
  const sockets: Socket[] = [];
  try {
    for (const credential of [undefined, token('ROLE_USER')]) { const s = create(credential); sockets.push(s); const denied = event(s, 'connect_error'); s.connect(); expect((await denied).message).toContain('Sesión administrativa'); s.disconnect(); }
    const s = create(token('ROLE_ADMIN')); sockets.push(s);
    let next = event(s, 'telemetry-snapshot'); s.connect(); const first = await next;
    const second = await event(s, 'telemetry-snapshot');
    expect(first.simulated).toBe(true); expect(second.sequence).toBe(first.sequence + 1); expect(second.measuredAt).not.toBe(first.measuredAt);
    expect(s.io.engine.transport.name).toBe('websocket');
    s.disconnect(); next = event(s, 'telemetry-snapshot'); s.connect(); expect((await next).sequence).toBe(1);
    auth.validateUser.mockResolvedValueOnce({ authorities: [] });
    const expired = event(s, 'telemetry-session-expired'); await expired;
  } finally { sockets.forEach(s => s.disconnect()); await app.close(); }
}, 20000);
