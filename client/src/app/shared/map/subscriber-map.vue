<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import axios from 'axios';
import PastoMap from './pasto-map.vue';
import AddressLocator from './address-locator.vue';
import type { IAddress } from '@/shared/model/address.model';
import { coordinates, paymentState, type SubscriberLocation } from './subscriber-map.model';
const props = defineProps<{ revision?: number }>();
const people = ref<SubscriberLocation[]>([]);
const loading = ref(false);
const error = ref('');
const filter = ref('all');
const search = ref('');
const updated = ref('');
const locating = ref<SubscriberLocation | null>(null);
const locatingAddress = ref<IAddress | null>(null);
const locator = ref<InstanceType<typeof AddressLocator> | null>(null);
const dialog = ref<HTMLDialogElement>();
const locateError = ref('');
const savingLocation = ref(false);
const needsLocation = computed(() => people.value.filter(p => !coordinates(p.latitude, p.longitude) || ['street', 'neighborhood', 'city'].includes(p.locationAccuracy ?? '')));
async function openLocator(person: SubscriberLocation) {
  if (!person.addressId) { error.value = 'Este usuario no tiene dirección. Agrégala desde Editar usuario.'; return; }
  locating.value = person;
  locatingAddress.value = null;
  locateError.value = '';
  await nextTick();
  dialog.value?.showModal();
  try {
    const { data } = await axios.get<IAddress>(`/api/addresses/${person.addressId}`);
    if (locating.value?.id === person.id) locatingAddress.value = data;
  } catch { locateError.value = 'No se pudo cargar la dirección. Cierra y vuelve a intentar.'; }
}
function closeLocator() { dialog.value?.close(); locating.value = null; locatingAddress.value = null; }
async function saveLocation() {
  if (!locatingAddress.value || !locator.value) return;
  savingLocation.value = true;
  locateError.value = '';
  try {
    if (!await locator.value.locateIfNeeded()) return;
    await axios.put(`/api/addresses/${locatingAddress.value.id}`, locatingAddress.value);
    closeLocator();
    await reload();
  } catch { locateError.value = 'No se pudo guardar la ubicación. Intenta de nuevo.'; }
  finally { savingLocation.value = false; }
}
let timer: ReturnType<typeof setInterval>;
let disposed = false;
const located = computed(() => people.value.filter(p => coordinates(p.latitude, p.longitude)));
const missing = computed(() => people.value.length - located.value.length);
const visible = computed(() => located.value.filter(p =>
  (filter.value === 'all' || paymentState(p).key === filter.value) &&
  `${p.fullName} ${p.subscriberNumber ?? ''} ${p.address}`.toLocaleLowerCase('es').includes(search.value.toLocaleLowerCase('es'))));
async function reload() {
  if (loading.value || disposed) return;
  loading.value = true;
  try {
    const { data } = await axios.get<SubscriberLocation[]>('/api/admin/subscriber-map');
    if (disposed) return;
    people.value = data;
    error.value = '';
    updated.value = new Date().toLocaleTimeString('es-CO');
  } catch {
    if (!disposed) error.value = 'No se pudieron actualizar los pagos. La información anterior puede estar desactualizada.';
  } finally { loading.value = false; }
}
function refreshVisible() { if (!document.hidden) void reload(); }
watch(() => props.revision, reload);
onMounted(() => {
  void reload();
  timer = setInterval(refreshVisible, 30000);
  window.addEventListener('focus', refreshVisible);
});
onUnmounted(() => { disposed = true; clearInterval(timer); window.removeEventListener('focus', refreshVisible); });
</script>

<template>
  <section class="subscriber-map" aria-labelledby="subscriber-map-title">
    <header>
      <div><h2 id="subscriber-map-title">Suscriptores en Pasto</h2><p>Ubicación de viviendas y estado de sus facturas · Nariño, Colombia</p></div>
      <button type="button" :disabled="loading" @click="reload">{{ loading ? 'Actualizando…' : 'Actualizar pagos' }}</button>
    </header>
    <div class="legend">
      <span><i class="red"></i>Rojo: facturas pendientes</span>
      <span><i class="green"></i>Verde: facturas pagadas</span>
      <span><i class="gray"></i>Gris: sin facturas vigentes</span>
    </div>
    <div class="filters">
      <input v-model="search" aria-label="Buscar suscriptor en el mapa" placeholder="Buscar nombre, suscriptor o dirección" />
      <select v-model="filter" aria-label="Filtrar mapa por pago"><option value="all">Todos los pagos</option><option value="pending">Con pendientes</option><option value="paid">Pagadas</option><option value="empty">Sin facturas vigentes</option></select>
    </div>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
    <p v-if="people.some(p => p.demo)">Los usuarios de prueba tienen ubicaciones de demostración; no representan viviendas verificadas.</p>
    <PastoMap :people="visible" />
    <p class="summary" aria-live="polite">{{ visible.length }} de {{ people.length }} suscriptores en el mapa. {{ missing }} sin ubicar.<span v-if="updated"> Actualizado a las {{ updated }}. Se revisa cada 30 segundos.</span></p>
    <div v-if="needsLocation.length" class="location-list">
      <h3>Direcciones por ubicar o confirmar</h3>
      <div v-for="person in needsLocation" :key="person.id" class="location-row">
        <div><strong>{{ person.fullName }}</strong><p>{{ person.address || 'Sin dirección registrada' }}</p></div>
        <button type="button" @click="openLocator(person)">{{ coordinates(person.latitude, person.longitude) ? 'Afinar ubicación' : 'Ubicar con dirección' }}</button>
      </div>
    </div>
    <dialog v-if="locating" ref="dialog" class="location-dialog" @cancel.prevent="closeLocator">
      <header><h2>Ubicar: {{ locating.fullName }}</h2><button type="button" @click="closeLocator">Cerrar</button></header>
      <p>{{ locating.address }}</p>
      <p v-if="!locatingAddress && !locateError" role="status">Cargando dirección…</p>
      <AddressLocator v-if="locatingAddress" ref="locator" :address="locatingAddress" @select="location => Object.assign(locatingAddress!, location)" />
      <p v-if="locateError" role="alert" class="error">{{ locateError }}</p>
      <button type="button" :disabled="savingLocation || !locatingAddress" @click="saveLocation">{{ savingLocation ? 'Guardando…' : 'Guardar ubicación' }}</button>
    </dialog>
    <p v-if="!loading && !error && !people.length">Todavía no hay suscriptores registrados.</p>
  </section>
</template>

<style scoped>
.subscriber-map { padding: 24px; margin-bottom: 24px; background: white; border: 1px solid #e2e8f0; border-radius: 16px; }
header { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; }
h2 { font-size: 21px; margin: 0 0 6px; color: #0f172a; }
p { font-size: 13px; color: #64748b; }
button, input, select { padding: 10px 14px; border: 1px solid #cbd5e1; border-radius: 8px; background: white; color: #334155; }
button { cursor: pointer; } button:disabled { opacity: .6; }
.legend, .filters { display: flex; flex-wrap: wrap; gap: 16px; margin: 16px 0; }
.legend span { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; }
i { width: 10px; height: 10px; border-radius: 50%; } .red { background: #dc2626; } .green { background: #15803d; } .gray { background: #64748b; }
input { flex: 1; min-width: 180px; } .summary { margin-top: 12px; } .error { color: #b91c1c; }
.location-list { margin-top: 20px; } .location-list h3 { font-size: 16px; }
.location-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 0; border-top: 1px solid #e2e8f0; }
.location-row p { margin-bottom: 0; }
.location-dialog { border: 1px solid #cbd5e1; border-radius: 16px; padding: 24px; width: min(760px, 94vw); max-height: 90vh; overflow: auto; color: #183d3d; }
.location-dialog::backdrop { background: #0f172a80; }
</style>
