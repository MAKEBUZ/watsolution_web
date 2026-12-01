// Real UI/layout regression with isolated HTTP fixtures; never writes production data.
const { chromium } = require('playwright');
const { writeFile, unlink } = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { LocationCatalogService } = require('../dist/service/location-catalog.service');
(async () => {
 const { createServer } = await import('vite');
 const root=path.resolve(__dirname,'../../client');
 const name=`location-dialog-check-${process.pid}.html`;
 const fixture=path.join(root,'src',name);
 let vite,browser;
 const address={id:91,city:'Pasto',countryCode:'CO',country:'Colombia',stateCode:'NAR',state:'Nariño',neighborhood:'Juanoy Alto',street:'Carrera 45',houseNumber:'20-71',latitude:1.23,longitude:-77.28,locationAccuracy:'manual'};
 const person={id:13,fullName:'Prueba ubicación Juanoy Alto',subscriberNumber:'TEST-13',documentNumber:'TEST-13',status:'ACTIVE',address};
 try {
 await writeFile(fixture,`<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font-family:Arial,sans-serif}*{box-sizing:border-box}</style></head><body><div id="app"></div><script type="module">
 import {createApp} from 'vue';import {createPinia} from 'pinia';import {createRouter,createWebHistory} from 'vue-router';
 import Users from '/app/views/admin/admin-usuarios.vue';
 import '/app/components/mapcn/route-map.vue';
 const names=['AdminResumen','AdminActividad','AdminUsuarios','AdminFacturacion','AdminNoticias','AdminWhatsapp','AdminTestimonios','AdminRecorridos','Notificaciones','PortalDashboard'];
 const router=createRouter({history:createWebHistory(),routes:[{path:'/${name}',component:Users},...names.map((name,i)=>({path:'/fixture/'+i,name,component:Users}))]});
 createApp(Users).use(createPinia()).use(router).component('font-awesome-icon',{template:'<span></span>'}).mount('#app');
 </script></body></html>`);
 vite=await createServer({configFile:path.join(root,'vite.config.mts'),server:{port:9012,strictPort:true},logLevel:'error'});await vite.listen();
 browser=await chromium.launch({headless:true});
 const catalog=new LocationCatalogService();
 for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
  const page=await browser.newPage({viewport});const errors=[];const writes=[];
  page.on('pageerror',e=>errors.push(e.stack));
  await page.route('**/api/**',async route=>{
   const r=route.request();const p=new URL(r.url()).pathname;let data=[];
   if(p==='/api/people')data=[person];
   else if(p==='/api/admin/subscriber-map')data=[];
   else if(p==='/api/addresses/91'){
    if(r.method()==='PUT'){writes.push(r.postDataJSON());data=writes.at(-1);}else data=address;
   }else if(p==='/api/addresses/countries')data=catalog.countries();
   else if(p==='/api/addresses/countries/CO/states')data=catalog.states('CO');
   else if(p==='/api/addresses/countries/CO/states/NAR/cities')data=catalog.cities('CO','NAR');
   await route.fulfill({json:data,headers:{'x-total-count':'1'}});
  });
  await page.goto(`http://localhost:9012/${name}`);
  assert.equal(await page.getByText('Direcciones por ubicar o confirmar').count(),0);
  await page.getByRole('button',{name:'Ubicación de '+person.fullName,exact:true}).click();
  const dialog=page.getByRole('dialog');await dialog.waitFor();
  await dialog.getByLabel('Barrio / Urbanización').waitFor();
  const box=await dialog.boundingBox();
  assert.ok(Math.abs(box.x+box.width/2-viewport.width/2)<2,'dialog horizontally centered');
  assert.ok(Math.abs(box.y+box.height/2-viewport.height/2)<2,'dialog vertically centered');
  assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=viewport.width+1&&box.y+box.height<=viewport.height+1,'dialog within viewport');
  const layout=await dialog.evaluate(el=>{
   const b=el.querySelector('.user-location-dialog__body');const h=el.querySelector('header').getBoundingClientRect();const f=el.querySelector('footer').getBoundingClientRect();const tools=el.querySelector('.pasto-map-tools');
   return {overflow:b.scrollWidth>b.clientWidth+1,toolsPosition:getComputedStyle(tools).position,bodyTop:b.getBoundingClientRect().top,headerBottom:h.bottom,bodyBottom:b.getBoundingClientRect().bottom,footerTop:f.top};
  });
  assert.equal(layout.overflow,false,'no horizontal overflow');assert.equal(layout.toolsPosition,'static','route CSS cannot move controls');
  assert.ok(layout.bodyTop>=layout.headerBottom-1&&layout.bodyBottom<=layout.footerTop+1,'header/body/footer do not overlap');
  await page.screenshot({path:`/tmp/ws-location-${viewport.width}.png`});
  await dialog.getByRole('button',{name:'Guardar ubicación',exact:true}).click();
  await dialog.waitFor({state:'detached'});assert.equal(writes.length,1);assert.equal(writes[0].id,91);assert.equal(writes[0].locationAccuracy,'manual');
  await page.getByRole('button',{name:'Ubicación de '+person.fullName,exact:true}).click();await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'detached'});assert.equal(writes.length,1,'cancel does not save');
  await page.waitForTimeout(350); // Catch delayed Leaflet animation callbacks after closing.
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('PASS: user action opens centered dialog; desktop/mobile, route-style collision, no overflow, save and Escape; no production writes.');
 } finally {await browser?.close();await vite?.close();await unlink(fixture).catch(()=>{});}
})().catch(e=>{console.error(e);process.exitCode=1});
