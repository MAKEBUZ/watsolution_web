import { mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import MapProvider from './map-provider.vue';
vi.mock('./google-map.vue',()=>({default:{name:'GoogleMap',props:['people'],emits:['error','select'],template:'<div class="google-stub" />'}}));
it('starts with Google and keeps the existing map hidden until requested',async()=>{
 const wrapper=mount(MapProvider,{props:{people:[]},slots:{default:'<div class="legacy">Mapa existente</div>'}});
 expect(wrapper.find('.google-stub').exists()).toBe(true);expect(wrapper.find('.legacy').exists()).toBe(false);
 await wrapper.get('.provider-toggle').trigger('click');expect(wrapper.find('.legacy').exists()).toBe(true);
 wrapper.unmount();
});
it('recovers the existing map after Google rejects the demo key and explains the fallback',async()=>{
 const wrapper=mount(MapProvider,{slots:{default:'<div class="legacy">Mapa existente</div>'}});
 wrapper.findComponent({name:'GoogleMap'}).vm.$emit('error','Facturación no habilitada');await wrapper.vm.$nextTick();
 expect(wrapper.find('.legacy').exists()).toBe(true);expect(wrapper.text()).toContain('Facturación no habilitada');
 wrapper.unmount();
});
it('forwards manual Google map selection to the location editor',async()=>{
 const wrapper=mount(MapProvider,{props:{editable:true}});wrapper.findComponent({name:'GoogleMap'}).vm.$emit('select',1.2,-77.2);
 expect(wrapper.emitted('select')).toEqual([[1.2,-77.2]]);wrapper.unmount();
});
