import { OnModuleDestroy } from '@nestjs/common';
import { OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit, WebSocketGateway } from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { verify } from 'jsonwebtoken';
import { AuthService } from '../../service/auth.service';
import { jwtSettings } from '../../security/jwt-settings';
import { Payload } from '../../security/payload.interface';

export function simulatedTelemetry(sequence: number, now = new Date()) {
  const phase = now.getTime() / 15000;
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    source: 'simulation', simulated: true, sequence, measuredAt: now.toISOString(), intervalMs: 3000,
    pressureBar: round(2.8 + .4 * Math.sin(phase)),
    tankPercent: round(62 + 18 * Math.sin(phase / 3)),
    waterQuality: { ph: round(7.3 + .2 * Math.sin(phase / 2)), turbidityNtu: round(.8 + .6 * Math.sin(phase / 4)), chlorineMgL: round(.5 + .2 * Math.cos(phase / 3)) },
  };
}

@WebSocketGateway({ namespace: '/telemetry-demo', path: '/api/telemetry/socket.io', transports: ['websocket'] })
export class TelemetryDemoGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  private clients = new Map<string, { socket: Socket; timer: ReturnType<typeof setInterval> }>();
  constructor(private readonly auth: AuthService) {}
  afterInit(server: Namespace) {
    server.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth?.token;
        if (typeof token !== 'string' || token.length > 8192) throw new Error();
        const payload = verify(token, jwtSettings.secret, { algorithms: ['HS256'], issuer: jwtSettings.issuer, audience: jwtSettings.audience }) as Payload & { exp: number };
        const user = await this.auth.validateUser(payload);
        if (!user?.authorities?.includes('ROLE_ADMIN')) throw new Error();
        socket.data.telemetrySession = payload;
        next();
      } catch { next(new Error('Sesión administrativa requerida')); }
    });
  }
  handleConnection(socket: Socket) {
    let sequence = 0;
    let sending = false;
    const send = async () => {
      if (sending || !socket.connected) return;
      sending = true;
      try {
        const payload = socket.data.telemetrySession;
        if (!payload || payload.exp * 1000 <= Date.now() || !(await this.auth.validateUser(payload))?.authorities?.includes('ROLE_ADMIN')) {
          socket.emit('telemetry-session-expired'); socket.disconnect(true); return;
        }
        if (socket.connected) socket.emit('telemetry-snapshot', simulatedTelemetry(++sequence));
      } catch { socket.disconnect(true); }
      finally { sending = false; }
    };
    this.clients.set(socket.id, { socket, timer: setInterval(() => { void send(); }, 3000) });
    void send();
  }
  handleDisconnect(socket: Socket) {
    const client = this.clients.get(socket.id);
    if (client) clearInterval(client.timer);
    this.clients.delete(socket.id);
  }
  onModuleDestroy() {
    for (const { socket, timer } of this.clients.values()) { clearInterval(timer); socket.disconnect(true); }
    this.clients.clear();
  }
}
