<script setup lang="ts">
import { ref } from 'vue';
import GoogleMap from './google-map.vue';
import type { SubscriberLocation } from './subscriber-map.model';
const props=defineProps<{people?:SubscriberLocation[];editable?:boolean;latitude?:number|string|null;longitude?:number|string|null;locationAccuracy?:string|null;line?:[number,number][]}>();
const emit=defineEmits<{select:[latitude:number,longitude:number]}>();
const alternative=ref(false);const error=ref('');
function failed(message:string){error.value=message;alternative.value=true;}
</script>
<template>
 <section class="map-provider">
  <p v-if="error" role="status">{{ error }} Se muestra el mapa alternativo para mantener las viviendas disponibles.</p>
  <button type="button" class="provider-toggle" @click="alternative=!alternative">{{alternative?'Mostrar Google Maps':'Mostrar mapa alternativo'}}</button>
  <GoogleMap v-if="!alternative" v-bind="props" @select="(lat,lng)=>emit('select',lat,lng)" @error="failed" />
  <slot v-else />
 </section>
</template>
<style scoped>.provider-toggle{margin-bottom:10px;padding:8px 12px;border:1px solid #ccded4;border-radius:8px;background:white;color:#176b61}.map-provider>p{font-size:14px;color:#805500}</style>
