<script setup lang="ts">
import { onMounted, onUnmounted, ref, useId, watch } from 'vue';
import axios from 'axios';
import type { IAddress } from '@/shared/model/address.model';

interface Region {
  code: string;
  name: string;
}
interface City {
  name: string;
  latitude: number | null;
  longitude: number | null;
}
const props = defineProps<{ address: IAddress }>();
const emit = defineEmits<{ change: [patch: Partial<IAddress>] }>();
const id = useId();
const countries = ref<Region[]>([]);
const states = ref<Region[]>([]);
const cities = ref<City[]>([]);
const loading = ref(false);
const error = ref('');
const manualCity = ref(false);
let revision = 0;
onUnmounted(() => {
  revision++;
});
const cleared = { latitude: null, longitude: null, locationAccuracy: null };

async function load(level: 'countries' | 'states' | 'cities') {
  const current = ++revision;
  loading.value = true;
  error.value = '';
  try {
    if (level === 'countries') {
      const { data } = await axios.get<Region[]>('/api/addresses/countries');
      if (current !== revision) return;
      countries.value = data;
    }
    const country = props.address.countryCode;
    if (!country) return;
    if (level !== 'cities') {
      const { data } = await axios.get<Region[]>(`/api/addresses/countries/${encodeURIComponent(country)}/states`);
      if (current !== revision) return;
      states.value = data;
    }
    const state = props.address.stateCode;
    if (!state) return;
    const { data } = await axios.get<City[]>(
      `/api/addresses/countries/${encodeURIComponent(country)}/states/${encodeURIComponent(state)}/cities`,
    );
    if (current === revision) cities.value = data;
  } catch {
    if (current === revision)
      error.value = 'No se pudo cargar el catálogo de ubicaciones. Reintenta o conserva la dirección y marca el punto en el mapa.';
  } finally {
    if (current === revision) loading.value = false;
  }
}

function countryChanged(event: Event) {
  const country = countries.value.find(item => item.code === (event.target as HTMLSelectElement).value);
  manualCity.value = false;
  states.value = [];
  cities.value = [];
  emit('change', {
    ...cleared,
    countryCode: country?.code || '',
    country: country?.name || '',
    stateCode: '',
    state: '',
    city: '',
    neighborhood: '',
    street: '',
    houseNumber: '',
  });
  // Parent updates the address synchronously through the change event.
  void load('states');
}
function stateChanged(event: Event) {
  const state = states.value.find(item => item.code === (event.target as HTMLSelectElement).value);
  manualCity.value = false;
  cities.value = [];
  emit('change', {
    ...cleared,
    stateCode: state?.code || '',
    state: state?.name || '',
    city: '',
    neighborhood: '',
    street: '',
    houseNumber: '',
  });
  void load('cities');
}
function cityChanged(event: Event) {
  const selected = (event.target as HTMLSelectElement).value;
  if (selected === '__manual') manualCity.value = true;
  const name = selected === '__manual' ? '' : selected;
  const city = cities.value.find(item => item.name === name);
  emit('change', {
    ...cleared,
    city: name,
    neighborhood: '',
    street: '',
    houseNumber: '',
    ...(city?.latitude != null && city?.longitude != null
      ? { latitude: city.latitude, longitude: city.longitude, locationAccuracy: 'city' as const }
      : {}),
  });
}
function detailChanged(field: 'neighborhood' | 'street' | 'houseNumber', event: Event) {
  emit('change', { ...cleared, [field]: (event.target as HTMLInputElement).value });
}
function initialize() {
  states.value = [];
  cities.value = [];
  manualCity.value = false;
  // Only infer the region for the application's known legacy default.
  if (!props.address.countryCode && (!props.address.city || /^(san juan de )?pasto$/i.test(props.address.city.trim()))) {
    emit('change', { countryCode: 'CO', country: 'Colombia', stateCode: 'NAR', state: 'Nariño' });
  }
  void load('countries');
}
onMounted(initialize);
watch(() => props.address, initialize);
</script>

<template>
  <fieldset class="address-fields">
    <legend>Dirección</legend>
    <div class="region-grid">
      <label :for="`${id}-country`"
        >País
        <select :id="`${id}-country`" :value="address.countryCode || ''" required @change="countryChanged">
          <option value="" disabled>Selecciona un país</option>
          <option v-for="country in countries" :key="country.code" :value="country.code">{{ country.name }}</option>
        </select>
      </label>
      <label :for="`${id}-state`"
        >Estado / Departamento
        <select
          :id="`${id}-state`"
          :value="address.stateCode || ''"
          :disabled="!address.countryCode || !states.length"
          @change="stateChanged"
        >
          <option value="">
            {{ address.countryCode && !loading && !states.length ? 'Sin estados en el catálogo' : 'Selecciona un estado/departamento' }}
          </option>
          <option v-for="state in states" :key="state.code" :value="state.code">{{ state.name }}</option>
        </select>
      </label>
      <label :for="`${id}-city`"
        >Ciudad / Municipio *
        <select v-if="cities.length && !manualCity" :id="`${id}-city`" :value="address.city || ''" required @change="cityChanged">
          <option value="">Selecciona una ciudad</option>
          <option v-if="address.city && !cities.some(city => city.name === address.city)" :value="address.city">
            {{ address.city }} (registrada)
          </option>
          <option value="__manual">Otra ciudad / localidad…</option>
          <option v-for="city in cities" :key="city.name" :value="city.name">{{ city.name }}</option>
        </select>
        <input
          v-else
          :id="`${id}-city`"
          :value="address.city"
          :disabled="loading"
          placeholder="Ciudad / municipio"
          required
          @input="cityChanged"
        />
      </label>
    </div>
    <p v-if="loading" role="status">Cargando ubicaciones…</p>
    <p v-else-if="!cities.length">Si la localidad no aparece en el catálogo, escribe su nombre y selecciona el punto en el mapa.</p>
    <p v-if="error" role="alert">{{ error }} <button type="button" @click="load('countries')">Reintentar</button></p>
    <div class="region-grid details">
      <label :for="`${id}-neighborhood`"
        >Barrio / Urbanización *
        <input
          :id="`${id}-neighborhood`"
          :value="address.neighborhood"
          placeholder="Barrio"
          required
          @input="detailChanged('neighborhood', $event)"
        />
      </label>
      <label :for="`${id}-street`"
        >Calle / Carrera
        <input :id="`${id}-street`" :value="address.street" placeholder="Ej: Calle 12 # 34" @input="detailChanged('street', $event)" />
      </label>
      <label :for="`${id}-number`"
        >N° Casa / Apto
        <input
          :id="`${id}-number`"
          :value="address.houseNumber"
          placeholder="Ej: Casa 5 / Apto 301"
          @input="detailChanged('houseNumber', $event)"
        />
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
.address-fields {
  border: 0;
  padding: 0;
  margin: 0 0 20px;
  min-width: 0;
}
legend {
  font-size: 18px;
  font-weight: 600;
}
.region-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.details {
  margin-top: 14px;
}
label {
  display: grid;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
}
input,
select {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 10px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  background: white;
  color: #183d3d;
}
p {
  font-size: 13px;
  margin: 8px 0;
}
[role='alert'] {
  color: #b91c1c;
}
@media (max-width: 640px) {
  .region-grid {
    grid-template-columns: 1fr;
  }
}
</style>
