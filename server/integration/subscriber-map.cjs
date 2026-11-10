// Run inside the local app container: BACKEND_ENV=local node /app/server/integration/subscriber-map.cjs
// The transaction rolls back all test records and payment changes.
const assert = require('node:assert/strict');
require('reflect-metadata');
const { DataSource } = require('typeorm');
const { ormConfig } = require('../dist/orm.config');
const { AdminStatsService } = require('../dist/service/admin-stats.service');
const { Person } = require('../dist/domain/person.entity');
const { Address } = require('../dist/domain/address.entity');
const { Invoice } = require('../dist/domain/invoice.entity');

(async () => {
  assert.equal(process.env.BACKEND_ENV, 'local', 'This check only targets the isolated local database');
  const db = await new DataSource({ ...ormConfig(), synchronize: false, migrationsRun: false }).initialize();
  const runner = db.createQueryRunner();
  await runner.startTransaction();
  try {
    const people = runner.manager.getRepository(Person);
    const invoices = runner.manager.getRepository(Invoice);
    const address = await runner.manager.getRepository(Address).save({ neighborhood: 'Prueba transaccional', city: 'Pasto', latitude: 1.213654, longitude: -77.281123, locationAccuracy: 'neighborhood' });
    const person = await people.save({ status: 'ACTIVE', fullName: '<script>Prueba de mapa</script>', documentNumber: `MAP-${Date.now()}`, address });
    const service = new AdminStatsService(null, invoices, null, people, null);
    const find = async () => (await service.getSubscriberMap()).find(p => p.id === person.id);
    let marker = await find();
    assert.equal(marker.latitude, 1.213654);
    assert.equal(marker.longitude, -77.281123);
    assert.equal(marker.locationAccuracy, 'neighborhood', 'approximation must survive storage and map responses');
    assert.equal(marker.pendingCount, 0);
    assert.equal(marker.paidCount, 0);
    const base = { person, issueDate: '2026-01-01', dueDate: '2026-02-01', consumptionM3: 10, amountDue: 25000 };
    const pending = await invoices.save({ ...base, status: 'PENDING' });
    await invoices.save({ ...base, issueDate: '2026-03-01', status: 'PAID' });
    await invoices.save({ ...base, status: 'CANCELLED', amountDue: 999999 });
    marker = await find();
    assert.equal(marker.pendingCount, 1, 'older pending invoices remain red');
    assert.equal(marker.paidCount, 1);
    assert.equal(marker.pendingAmount, 25000, 'cancelled amounts must not be debt');
    await invoices.update(pending.id, { status: 'PAID' });
    marker = await find();
    assert.equal(marker.pendingCount, 0, 'last payment clears the red status');
    assert.equal(marker.paidCount, 2);
    assert.equal(marker.pendingAmount, 0);
    await people.save({ status: 'ACTIVE', fullName: 'Sin dirección', documentNumber: `MAP-EMPTY-${Date.now()}` });
    const unlocated = (await service.getSubscriberMap()).find(p => p.fullName === 'Sin dirección');
    assert.equal(unlocated.latitude, null);
    assert.equal(unlocated.longitude, null);
    console.log('PASS: precise locations, older debt, cancelled bills, last payment, missing addresses (PostgreSQL).');
  } finally {
    await runner.rollbackTransaction();
    await runner.release();
    await db.destroy();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
