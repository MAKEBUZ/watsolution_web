<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import axios from 'axios';
import AddressLocator from './address-locator.vue';
import type { IPerson } from '@/shared/model/person.model';
import type { IAddress } from '@/shared/model/address.model';

const props = defineProps<{ person: IPerson }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const dialog = ref<HTMLDialogElement>();
const locator = ref<InstanceType<typeof AddressLocator>>();
const address = ref<IAddress | null>(null);
const loading = ref(true);
const saving = ref(false);
const error = ref('');
let disposed = false;
const summary = computed(() => {
  const a = address.value ?? props.person.address;
  return a ? [a.street, a.houseNumber, a.neighborhood, a.city].filter(Boolean).join(', ') : 'Sin dirección registrada';
});
function close() {
  if (saving.value) return;
  dialog.value?.close();
  emit('close');
}
async function save() {
  if (saving.value || !address.value || !locator.value) return;
  saving.value = true;
  error.value = '';
  try {
    if (!await locator.value.locateIfNeeded()) return;
    await axios.put(`/api/addresses/${address.value.id}`, address.value);
    emit('saved');
    saving.value = false;
    close();
  } catch {
    error.value = 'No se pudo guardar la ubicación. Intenta de nuevo.';
  } finally { saving.value = false; }
}
onMounted(async () => {
  dialog.value?.showModal();
  try {
    if (!props.person.address?.id) {
      error.value = 'Este usuario no tiene dirección registrada. Agrégala desde la acción Editar.';
      return;
    }
    const { data } = await axios.get<IAddress>(`/api/addresses/${props.person.address.id}`);
    if (!disposed) address.value = data;
  } catch {
    if (!disposed) error.value = 'No se pudo cargar la dirección. Cierra y vuelve a intentar.';
  } finally { if (!disposed) loading.value = false; }
});
onUnmounted(() => { disposed = true; });
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="user-location-dialog" aria-labelledby="user-location-title" @cancel.prevent="close">
      <header class="user-location-dialog__header">
        <div class="user-location-dialog__identity">
          <h2 id="user-location-title">Ubicación de {{ person.fullName }}</h2>
          <p>{{ summary }}</p>
        </div>
        <button type="button" :disabled="saving" autofocus @click="close">Cerrar</button>
      </header>
      <div class="user-location-dialog__body" :aria-busy="loading">
        <p v-if="loading" role="status">Cargando dirección…</p>
        <p v-if="error" role="alert" class="user-location-dialog__error">{{ error }}</p>
        <AddressLocator v-if="address" ref="locator" :address="address" @select="location => Object.assign(address!, location)" />
      </div>
      <footer class="user-location-dialog__footer">
        <button type="button" :disabled="saving" @click="close">Cancelar</button>
        <button type="button" class="user-location-dialog__save" :disabled="loading || saving || !address" @click="save">{{ saving ? 'Guardando…' : 'Guardar ubicación' }}</button>
      </footer>
    </dialog>
  </Teleport>
</template>

<style scoped>
.user-location-dialog { position: fixed; inset: 0; margin: auto; box-sizing: border-box; width: min(960px, calc(100vw - 32px)); max-width: none; max-height: 90vh; max-height: 90dvh; padding: 0; border: 1px solid #d5e4df; border-radius: 18px; color: #183d3d; background: white; overflow: hidden; box-shadow: 0 24px 80px #0f172a33; }
.user-location-dialog[open] { display: flex; flex-direction: column; }
.user-location-dialog::backdrop { background: #0f172a80; }
.user-location-dialog__header { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; padding: 24px; border-bottom: 1px solid #e2e8f0; flex: 0 0 auto; }
.user-location-dialog__identity { min-width: 0; overflow-wrap: anywhere; }
.user-location-dialog h2 { margin: 0; font-size: 22px; line-height: 1.3; }
.user-location-dialog p { margin: 8px 0 0; color: #64748b; font-size: 14px; line-height: 1.5; }
.user-location-dialog__body { min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 0 24px 24px; }
.user-location-dialog__footer { display: flex; justify-content: flex-end; gap: 12px; flex-wrap: wrap; padding: 16px 24px; border-top: 1px solid #e2e8f0; flex: 0 0 auto; }
.user-location-dialog button { flex-shrink: 0; padding: 10px 16px; border: 1px solid #adc9c1; border-radius: 8px; background: white; color: #183d3d; cursor: pointer; font: inherit; font-size: 14px; }
.user-location-dialog button:disabled { cursor: default; opacity: .6; }
.user-location-dialog .user-location-dialog__save { background: #176f63; color: white; }
.user-location-dialog .user-location-dialog__error { color: #b91c1c; }
@media (max-width: 600px) {
  .user-location-dialog { width: calc(100vw - 16px); max-height: calc(100dvh - 24px); }
  .user-location-dialog__header { padding: 16px; gap: 12px; }
  .user-location-dialog h2 { font-size: 18px; }
  .user-location-dialog__body { padding: 0 16px 16px; }
  .user-location-dialog__footer { padding: 12px 16px; }
}
</style>
