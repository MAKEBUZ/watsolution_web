<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { io, type Socket } from 'socket.io-client';
import { Gauge, Droplets, Waves } from 'lucide-vue-next';
import { getAccessToken, refreshAccessToken } from '@/shared/config/web-session';
interface Snapshot {
  source: 'simulation'; simulated: true; sequence: number; measuredAt: string;
  pressureBar: number; tankPercent: number;
  waterQuality: { ph: number; turbidityNtu: number; chlorineMgL: number };
}
const snapshot = ref<Snapshot | null>(null);
const connection = ref('Conectando…');
const connected = ref(false);
const now = ref(Date.now());
let receivedAt = 0;
let socket: Socket;
let timer: ReturnType<typeof setInterval>;
let disposed = false;
let refreshing = false;
const stale = computed(() => !connected.value || !snapshot.value || now.value - receivedAt > 10000);
const format = (value: number) => value.toLocaleString('es-CO', { maximumFractionDigits: 2 });
async function reconnect() {
  if (refreshing || disposed) return;
  refreshing = true;
  connection.value = 'Reconectando…';
  try {
    socket.disconnect();
    await refreshAccessToken();
    if (!disposed) socket.connect();
  } catch { if (!disposed) connection.value = 'No se pudo conectar. Reintenta con una sesión activa.'; }
  finally { refreshing = false; }
}
onMounted(() => {
  socket = io('/telemetry-demo', { path: '/api/telemetry/socket.io', transports: ['websocket'],
    auth: callback => callback({ token: getAccessToken() }), reconnectionDelay: 1000, reconnectionDelayMax: 5000 });
  socket.on('connect', () => { connected.value = true; connection.value = 'Conectado · datos cada 3 segundos'; });
  socket.on('disconnect', () => { connected.value = false; connection.value = 'Sin conexión · esperando reconexión'; });
  socket.on('connect_error', () => { connected.value = false; connection.value = 'Conexión no disponible'; });
  socket.on('telemetry-session-expired', () => { void reconnect(); });
  socket.on('telemetry-snapshot', (data: Snapshot) => {
    const values = [data?.pressureBar, data?.tankPercent, data?.waterQuality?.ph, data?.waterQuality?.turbidityNtu, data?.waterQuality?.chlorineMgL];
    if (data?.source !== 'simulation' || data.simulated !== true || !values.every(Number.isFinite) || data.tankPercent < 0 || data.tankPercent > 100 || !Number.isFinite(Date.parse(data.measuredAt))) return;
    snapshot.value = data; receivedAt = Date.now(); now.value = receivedAt;
  });
  timer = setInterval(() => { now.value = Date.now(); }, 1000);
});
onUnmounted(() => { disposed = true; clearInterval(timer); socket?.removeAllListeners(); socket?.disconnect(); });
</script>
<template>
  <section class="telemetry-card" aria-label="Estado del sistema simulado">
    <header><h3>Estado del Sistema</h3><span class="simulation-badge">Simulación</span></header>
    <p class="simulation-note">Datos de demostración. No provienen de sensores ni certifican la calidad del agua.</p>
    <p class="connection" role="status">{{ connection }}</p>
    <p v-if="snapshot && stale" class="stale" role="status">Sin actualización reciente. Se muestra la última muestra simulada.</p>
    <div class="metric"><h4><Gauge :size="18" /> Presión de red</h4><strong data-cy="pressure">{{ snapshot ? format(snapshot.pressureBar) : '—' }} <small>bar</small></strong></div>
    <div class="metric"><h4><Droplets :size="18" /> Calidad del agua</h4>
      <dl><div><dt>pH</dt><dd data-cy="ph">{{ snapshot ? format(snapshot.waterQuality.ph) : '—' }}</dd></div>
      <div><dt>Turbidez</dt><dd>{{ snapshot ? format(snapshot.waterQuality.turbidityNtu) : '—' }} NTU</dd></div>
      <div><dt>Cloro residual</dt><dd>{{ snapshot ? format(snapshot.waterQuality.chlorineMgL) : '—' }} mg/L</dd></div></dl>
    </div>
    <div class="metric"><h4><Waves :size="18" /> Nivel del tanque</h4><strong data-cy="tank">{{ snapshot ? format(snapshot.tankPercent) : '—' }} <small>%</small></strong>
      <progress v-if="snapshot" max="100" :value="snapshot.tankPercent" aria-label="Nivel simulado del tanque" />
    </div>
    <p v-if="snapshot" class="timestamp">Última muestra: {{ new Date(snapshot.measuredAt).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota' }) }} · #{{ snapshot.sequence }}</p>
    <button v-if="stale" type="button" :disabled="refreshing" @click="reconnect">Reconectar simulación</button>
  </section>
</template>
<style scoped>
.telemetry-card { padding:24px; background:#fffdf5; border:1px solid #ccded4; border-radius:20px; color:#143e43; }
header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; } h3 { font-size:18px; margin:0; }
.simulation-badge { font-size:12px; padding:5px 10px; border-radius:20px; background:#fef3c7; color:#92400e; font-weight:700; }
.simulation-note,.timestamp { font-size:12px; color:#64748b; line-height:1.6; } .connection { font-size:13px; } .stale { font-size:13px; color:#92400e; }
.metric { padding:16px 0; border-top:1px solid #e2e8f0; } h4 { display:flex; align-items:center; gap:8px; font-size:14px; margin:0 0 12px; }
strong { font-size:28px; } small { font-size:16px; font-weight:400; } dl { margin:0; } dl div { display:flex; justify-content:space-between; gap:8px; padding:5px 0; } dd { margin:0; font-weight:600; } dt,dd { font-size:13px; }
progress { display:block; width:100%; height:14px; margin-top:12px; accent-color:#176b61; } button { border:1px solid #bdd3cb; border-radius:8px; background:white; color:#176b61; padding:10px; cursor:pointer; }
</style>
