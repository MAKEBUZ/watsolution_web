// Local UI check; no subscriber or address records are saved.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://localhost:9002/login');
    await page.locator('#username').fill('admin');
    await page.locator('#password').fill('LocalTesting2026!');
    await page.locator('.auth-privacy__check').check();
    await page.locator('.auth-submit').click();
    await page.waitForURL(/admin/);
    await page.goto('http://localhost:9002/admin/usuarios');
    await page.getByRole('button', { name: 'Nuevo Usuario', exact: true }).click();
    await page.getByPlaceholder('Barrio', { exact: true }).fill('el prado');
    await page.getByPlaceholder('Ciudad', { exact: true }).fill('pasto');
    await page.getByPlaceholder('Ej: Calle 12 # 34', { exact: true }).fill('call 19#18-40');
    await page.getByPlaceholder('Ej: Casa 5 / Apto 301', { exact: true }).fill('12');
    const lookup = page.waitForResponse(r => r.url().endsWith('/api/addresses/locate'));
    await page.getByRole('button', { name: 'Ubicar con la dirección', exact: true }).click();
    const response = await lookup;
    assert.equal(response.status(), 201);
    const result = await response.json();
    assert.equal(result.locationAccuracy, 'neighborhood');
    assert.match(result.label, /El Prado/);
    await page.getByText('Ubicación aproximada del barrio; vivienda sin confirmar', { exact: true }).waitFor();
    assert.equal(await page.locator('.address-locator input').count(), 0);
    assert.equal(await page.locator('#person-latitude, #person-longitude').count(), 0);
    assert.equal(await page.locator('.map-canvas.compact .subscriber-pin').count(), 1);
    await page.locator('.map-canvas.compact').click({ position: { x: 150, y: 120 } });
    await page.getByText('Ubicación seleccionada en el mapa', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    assert.deepEqual(errors, []);
    console.log('PASS: screenshot address resolves to El Prado, approximation is visible, no coordinate inputs, click-to-refine works; no records saved.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
