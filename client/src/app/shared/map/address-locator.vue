<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import axios from 'axios';
import type { IAddress, LocationAccuracy } from '@/shared/model/address.model';
import PastoMap from './pasto-map.vue';
import MapProvider from './map-provider.vue';
import AddressFields from './address-fields.vue';
import { confirmedLocation, locationDescription } from './subscriber-map.model';
const props = defineProps<{ address: IAddress }>();
const emit = defineEmits<{ select: [location: Partial<IAddress>] }>();
const busy = ref(false);
const error = ref('');
const resultLabel = ref('');
const signature = computed(() => JSON.stringify([props.address.street, props.address.houseNumber, props.address.neighborhood, props.address.city, props.address.countryCode, props.address.stateCode]));
const hasLocation = computed(() => confirmedLocation(props.address));
let generation = 0;
let task: Promise<boolean> | undefined;
let disposed = false;
watch(signature, () => { generation++; error.value = ''; resultLabel.value = ''; }, { flush: 'sync' });
onUnmounted(() => { disposed = true; generation++; });

function manualSelect(latitude: number, longitude: number) {
  generation++;
  error.value = '';
  resultLabel.value = '';
  emit('select', { latitude, longitude, locationAccuracy: 'manual' });
}
function locate(): Promise<boolean> {
  if (task) return task;
  if (!props.address.city?.trim()) { error.value = 'Completa la ciudad para buscar la dirección.'; return Promise.resolve(false); }
  const requestGeneration = ++generation;
  busy.value = true;
  error.value = '';
  const { street, houseNumber, neighborhood, city, countryCode, country, stateCode, state } = props.address;
  task = (async () => {
    try {
      const { data } = await axios.post<{ latitude: number; longitude: number; locationAccuracy: LocationAccuracy; label: string }>('/api/addresses/locate', { street, houseNumber, neighborhood, city, countryCode, country, stateCode, state });
      if (disposed || generation !== requestGeneration) return false;
      if (!confirmedLocation(data)) { error.value = 'La búsqueda no confirmó la vivienda. Selecciona su ubicación exacta en el mapa.'; return false; }
      emit('select', { latitude: data.latitude, longitude: data.longitude, locationAccuracy: data.locationAccuracy });
      resultLabel.value = data.label;
      return true;
    } catch (cause: any) {
      if (!disposed && generation === requestGeneration) error.value = typeof cause.response?.data?.message === 'string' ? cause.response.data.message : 'No se pudo buscar la dirección. Reintenta o marca la vivienda directamente en el mapa.';
      return false;
    } finally { busy.value = false; task = undefined; }
  })();
  return task;
}
async function locateIfNeeded() { return hasLocation.value || await locate(); }
defineExpose({ locateIfNeeded });
onMounted(() => { if (!hasLocation.value && props.address.city && (props.address.street || props.address.neighborhood)) void locate(); });
</script>

<template>
  <section class="address-locator" aria-label="Ubicar dirección">
    <AddressFields :address="address" @change="patch => emit('select', patch)" />
    <div class="lookup-header">
      <div><h3>Ubicación de la dirección</h3><p>Selecciona país, departamento y ciudad; completa la dirección para buscarla. No necesitas escribir coordenadas.</p></div>
      <button type="button" :disabled="busy" @click="locate">{{ busy ? 'Buscando dirección…' : 'Ubicar con la dirección' }}</button>
    </div>
    <p v-if="busy" role="status">Buscando una coincidencia de calle, número y barrio.</p>
    <p v-if="!hasLocation && !busy">Vivienda pendiente de confirmar. Las referencias de ciudad, barrio o calle no se guardan como ubicación exacta.</p>
    <p v-if="error" role="alert" class="lookup-error">{{ error }}</p>
    <div v-if="hasLocation" class="lookup-result" role="status">
      <strong>{{ locationDescription(address.locationAccuracy) }}</strong>
      <span v-if="resultLabel">{{ resultLabel }}</span>
      <span v-if="['neighborhood', 'street', 'city'].includes(address.locationAccuracy ?? '')">Esta referencia no confirma la vivienda. Selecciona su ubicación exacta.</span>
    </div>
    <MapProvider editable :latitude="address.latitude" :longitude="address.longitude" :location-accuracy="address.locationAccuracy" @select="manualSelect"><PastoMap editable :latitude="address.latitude" :longitude="address.longitude" :location-accuracy="address.locationAccuracy" @select="manualSelect" /></MapProvider>
    <small>Búsqueda: Photon · datos © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a></small>
  </section>
</template>

<style scoped>
.address-locator { margin: 18px 0; }
.lookup-header { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; justify-content: space-between; }
h3 { font-size: 18px; margin-bottom: 6px; } p, small { font-size: 13px; color: #475569; }
button { padding: 10px 16px; border: 1px solid #adc9c1; background: #176f63; color: white; border-radius: 8px; cursor: pointer; }
button:disabled { opacity: .65; }
.lookup-result { display: grid; gap: 5px; padding: 12px; margin: 12px 0; background: #edf6f3; border-radius: 8px; font-size: 13px; }
.lookup-error { color: #b91c1c; } small { display: block; margin-top: 8px; }
</style>
