<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { PASTO_CENTER, coordinates, paymentState, locationDescription, type SubscriberLocation } from './subscriber-map.model';

const props = defineProps<{
  people?: SubscriberLocation[];
  editable?: boolean;
  locationAccuracy?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
}>();
const emit = defineEmits<{ select: [latitude: number, longitude: number] }>();
const container = ref<HTMLElement>();
const tileError = ref(false);
let map: L.Map | undefined;
let markers: L.LayerGroup;
let resizeObserver: ResizeObserver;
let fittedPeople = false;

function renderMarkers() {
  if (!map) return;
  markers.clearLayers();
  if (props.editable) {
    const position = coordinates(props.latitude, props.longitude);
    if (position) {
      L.marker(position, { icon: pin('#2563eb'), title: 'Dirección seleccionada' }).addTo(markers);
      map.setView(position, props.locationAccuracy === 'city' ? 12 : props.locationAccuracy === 'neighborhood' ? 15 : 17);
    }
    return;
  }
  const groups = new Map<string, SubscriberLocation[]>();
  for (const person of props.people ?? []) {
    const position = coordinates(person.latitude, person.longitude);
    if (!position) continue;
    const key = position.join(',');
    groups.set(key, [...(groups.get(key) ?? []), person]);
  }
  for (const group of groups.values()) {
    const first = group[0];
    const position = coordinates(first.latitude, first.longitude)!;
    const popup = document.createElement('div');
    popup.style.maxHeight = '280px';
    popup.style.overflowY = 'auto';
    const title = document.createElement('strong');
    title.textContent = group.length > 1 ? `${group.length} suscriptores comparten esta referencia` : 'Vivienda';
    popup.append(title);
    for (const person of group) {
      const block = document.createElement('section');
      block.style.borderTop = '1px solid #ddd';
      const name = document.createElement('strong');
      name.textContent = person.fullName;
      block.append(name);
      for (const text of [`Suscriptor: ${person.subscriberNumber || person.id}`, person.address,
        locationDescription(person.locationAccuracy), paymentState(person).label]) {
        const line = document.createElement('p'); line.textContent = text; block.append(line);
      }
      popup.append(block);
    }
    const state = paymentState({ pendingCount: group.reduce((n,p) => n+p.pendingCount,0), paidCount: group.reduce((n,p) => n+p.paidCount,0) });
    const marker = L.marker(position, { icon: pin(state.color, state.key), title: group.length > 1 ? `${group.length} suscriptores` : first.fullName });
    if (group.length > 1) marker.bindTooltip(String(group.length), { permanent: true, direction: 'top' });
    marker.bindPopup(popup).addTo(markers);
  }
  if (!fittedPeople && (props.people ?? []).some(person => coordinates(person.latitude, person.longitude))) {
    showAll();
    fittedPeople = true;
  }
}

function pin(color: string, state = 'selected') {
  return L.divIcon({
    className: `subscriber-pin subscriber-pin--${state}`,
    html: `<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true"><path d="M15 39S1 23 1 15a14 14 0 1 1 28 0c0 8-14 24-14 24Z" fill="${color}" stroke="white" stroke-width="2"/><circle cx="15" cy="15" r="5" fill="white"/></svg>`,
    iconSize: [30, 40], iconAnchor: [15, 40], popupAnchor: [0, -36],
  });
}
function centerPasto() {
  const selected = coordinates(props.latitude, props.longitude);
  map?.setView(selected ?? PASTO_CENTER, props.editable && selected && props.locationAccuracy !== 'city' ? 17 : 13);
}
function showAll() {
  const positions = (props.people ?? []).map(p => coordinates(p.latitude, p.longitude)).filter((p): p is [number, number] => p !== null);
  if (positions.length) map?.fitBounds(L.latLngBounds(positions), { padding: [35, 35], maxZoom: 16 });
}

onMounted(() => {
  map = L.map(container.value!, { scrollWheelZoom: true, touchZoom: true, keyboard: true, zoomAnimation: false }).setView(coordinates(props.latitude, props.longitude) ?? PASTO_CENTER, props.editable ? 16 : 13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
    referrerPolicy: 'strict-origin-when-cross-origin',
  }).on('tileerror', () => { tileError.value = true; }).addTo(map);
  markers = L.layerGroup().addTo(map);
  if (props.editable) map.on('click', event => emit('select', Number(event.latlng.lat.toFixed(6)), Number(event.latlng.lng.toFixed(6))));
  resizeObserver = new ResizeObserver(() => map?.invalidateSize());
  resizeObserver.observe(container.value!);
  renderMarkers();
});
watch(() => [props.people, props.latitude, props.longitude, props.locationAccuracy], renderMarkers, { deep: true });
onUnmounted(() => { resizeObserver?.disconnect(); map?.stop(); map?.remove(); map = undefined; });
</script>

<template>
  <div class="pasto-map">
    <div class="pasto-map-tools">
      <button type="button" @click="centerPasto">{{ editable ? 'Centrar ubicación' : 'Centrar en Pasto' }}</button>
      <button v-if="!editable" type="button" @click="showAll">Ver todas las ubicaciones</button>
      <span v-if="editable">Haz clic en la ubicación exacta de la vivienda.</span>
    </div>
    <div ref="container" class="map-canvas" :class="{ compact: editable }" role="region" aria-label="Mapa de direcciones"></div>
    <p v-if="tileError" role="status">No se pudo cargar parte del mapa. Revisa tu conexión y vuelve a abrirlo.</p>
  </div>
</template>

<style scoped>
.map-canvas { height: 440px; width: 100%; border-radius: 12px; z-index: 0; background: #e8eef1; }
.map-canvas.compact { height: 280px; }
.pasto-map-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 12px; }
.pasto-map-tools button { background: white; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px; color: #334155; cursor: pointer; }
.pasto-map-tools span, p { font-size: 13px; color: #475569; }
</style>
