<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { loadGoogleMaps, GOOGLE_MAP_FAILURE } from './google-maps-loader';
import { coordinates, locationDescription, paymentState, type SubscriberLocation } from './subscriber-map.model';
const props = defineProps<{ people?: SubscriberLocation[]; editable?: boolean; latitude?: number | string | null; longitude?: number | string | null; locationAccuracy?: string | null; line?: [number, number][] }>();
const emit = defineEmits<{ select: [latitude: number, longitude: number]; error: [message: string] }>();
const host = ref<HTMLElement>(); const loading = ref(true);
let sdk: any, map: any, info: any, polyline: any;
let markers: any[] = []; let disposed = false; let fitted = false;
function failed() { loading.value = false; emit('error', 'Google Maps no está disponible. Revisa la facturación y los permisos de la llave.'); }
function render() {
  if (!map || disposed) return;
  info?.close(); markers.forEach(m => { m.map = null; }); markers = [];
  polyline?.setMap(null);
  if (props.editable) {
    const point = coordinates(props.latitude, props.longitude);
    if (point) { const position = { lat: point[0], lng: point[1] }; markers.push(new sdk.marker.AdvancedMarkerElement({map,position,title:'Ubicación seleccionada'})); map.setCenter(position); map.setZoom(props.locationAccuracy === 'city' ? 12 : 17); }
    return;
  }
  const groups = new Map<string, SubscriberLocation[]>();
  for (const p of props.people ?? []) { const point=coordinates(p.latitude,p.longitude); if (!point) continue; const key=point.join(','); groups.set(key,[...(groups.get(key)??[]),p]); }
  const bounds = new sdk.LatLngBounds();
  for (const group of groups.values()) {
    const p=group[0]; const position={lat:Number(p.latitude),lng:Number(p.longitude)}; bounds.extend(position);
    const button=document.createElement('button'); button.type='button';
    const state=paymentState({pendingCount:group.reduce((n,p)=>n+p.pendingCount,0),paidCount:group.reduce((n,p)=>n+p.paidCount,0)});
    button.textContent=group.length>1?String(group.length):'●';
    button.setAttribute('aria-label',group.length>1?`${group.length} suscriptores`:p.fullName);
    Object.assign(button.style,{background:state.color,color:'white',border:'3px solid white',borderRadius:'50%',minWidth:'36px',height:'36px',cursor:'pointer',fontWeight:'700'});
    const marker=new sdk.marker.AdvancedMarkerElement({map,position,content:button,title:p.fullName});
    marker.addListener('click',()=>{
      const content=document.createElement('div'); Object.assign(content.style,{maxHeight:'280px',overflowY:'auto',maxWidth:'300px'});
      for (const person of group) {const block=document.createElement('section');const name=document.createElement('strong');name.textContent=person.fullName;block.append(name);for(const text of [person.address,locationDescription(person.locationAccuracy),paymentState(person).label]){const line=document.createElement('p');line.textContent=text;block.append(line);}content.append(block);}
      info.setContent(content); info.open({map,anchor:marker});
    }); markers.push(marker);
  }
  if (props.line?.length) polyline=new sdk.Polyline({map,path:props.line.map(([lng,lat])=>({lat,lng})),strokeColor:'#176b61',strokeWeight:5});
  if (!fitted && groups.size) { map.fitBounds(bounds,50);sdk.event.addListenerOnce(map,'idle',()=>{if(map.getZoom()>17)map.setZoom(17)}); fitted=true; }
}
onMounted(async()=>{
 window.addEventListener(GOOGLE_MAP_FAILURE,failed);
 try {sdk=await loadGoogleMaps();if(disposed)return;map=new sdk.Map(host.value,{center:{lat:1.2136,lng:-77.2811},zoom:13,mapId:'DEMO_MAP_ID',gestureHandling:'greedy',mapTypeControl:true,streetViewControl:true}); info=new sdk.InfoWindow();if(props.editable)map.addListener('click',(e:any)=>emit('select',e.latLng.lat(),e.latLng.lng()));loading.value=false;render();} catch { if(!disposed)failed(); }
});
watch(()=>[props.people,props.latitude,props.longitude,props.locationAccuracy,props.line],render,{deep:true});
onUnmounted(()=>{disposed=true;window.removeEventListener(GOOGLE_MAP_FAILURE,failed);markers.forEach(m=>{m.map=null});polyline?.setMap(null);info?.close();if(map)sdk.event.clearInstanceListeners(map);});
</script>
<template><div class="google-map-frame"><p v-if="loading" role="status">Cargando Google Maps…</p><div ref="host" class="google-map-canvas" aria-label="Google Maps: viviendas" /></div></template>
<style scoped>.google-map-frame{position:relative}.google-map-frame>p{position:absolute;z-index:1;background:white;padding:10px}.google-map-canvas{height:540px;min-height:300px;border-radius:18px;overflow:hidden;border:1px solid #ccded4}</style>
