/* global window, document */
// Isolated browser check: uses the real catalog and map component, no database or accounts.
// Run after `npm run build:prod -w server`.
const { chromium } = require('playwright');
const { writeFile, unlink } = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { LocationCatalogService } = require('../dist/service/location-catalog.service');

(async () => {
  const { createServer } = await import('vite');
  const root = path.resolve(__dirname, '../../client');
  const filename = `address-check-${process.pid}.html`;
  const fixture = path.join(root, 'src', filename);
  let vite;
  let browser;
  try {
    await writeFile(
      fixture,
      `<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"></div><script type="module">
      import { createApp, h, reactive } from 'vue';
      import AddressLocator from '/app/shared/map/address-locator.vue';
      const address = reactive({ city: 'Pasto' });
      window.testAddress = address;
      createApp({ setup: () => () => h(AddressLocator, { address, onSelect: patch => Object.assign(address, patch) }) }).mount('#app');
    </script></html>`,
    );
    vite = await createServer({
      configFile: path.join(root, 'vite.config.mts'),
      server: { port: 9011, strictPort: true },
      logLevel: 'error',
    });
    await vite.listen();
    browser = await chromium.launch({
      headless: true,
      ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}),
    });
    const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const catalog = new LocationCatalogService();
    await page.route('**/api/addresses/countries**', async route => {
      const parts = new URL(route.request().url()).pathname.split('/');
      const data =
        parts.length === 4 ? catalog.countries() : parts.length === 6 ? catalog.states(parts[4]) : catalog.cities(parts[4], parts[6]);
      await route.fulfill({ json: data });
    });
    // Deterministic upstream outage verifies that a manual point remains selectable.
    await page.route('**/api/addresses/locate', route =>
      route.fulfill({ status: 503, json: { message: 'Proveedor temporalmente no disponible.' } }),
    );
    await page.goto(`http://127.0.0.1:9011/${filename}`);
    await page.getByLabel('Ciudad / Municipio').selectOption('Pasto');
    assert.equal((await page.evaluate(() => window.testAddress)).locationAccuracy, 'city');
    await page.getByLabel('Estado / Departamento').selectOption('ANT');
    await page.getByLabel('Ciudad / Municipio').selectOption('Medellín');
    const selected = await page.evaluate(() => window.testAddress);
    assert.equal(selected.state, 'Antioquia');
    assert.ok(selected.latitude > 6 && selected.latitude < 7);
    await page.locator('.subscriber-pin').waitFor();
    await page.getByLabel('Barrio / Urbanización').fill('Centro');
    await page.getByLabel('Calle / Carrera').fill('Calle 19 # 18-40');
    assert.equal((await page.evaluate(() => window.testAddress)).latitude, null);
    await page.getByRole('button', { name: 'Ubicar con la dirección', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Proveedor temporalmente' }).waitFor();
    await page.locator('.map-canvas').click({ position: { x: 240, y: 120 } });
    assert.equal((await page.evaluate(() => window.testAddress)).locationAccuracy, 'manual');
    await page.getByLabel('País').selectOption('US');
    await page.getByLabel('Estado / Departamento').selectOption('CA');
    await page.getByLabel('Ciudad / Municipio').selectOption('Los Angeles');
    assert.equal((await page.evaluate(() => window.testAddress)).countryCode, 'US');
    assert.ok((await page.evaluate(() => window.testAddress)).longitude < -118);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    assert.deepEqual(errors, []);
    console.log(
      'PASS: country/state/city selectors, Medellín and Los Angeles map points, stale coordinate clearing, manual selection after provider failure, mobile layout. No records saved.',
    );
  } finally {
    await browser?.close();
    await vite?.close();
    await unlink(fixture).catch(() => {});
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
