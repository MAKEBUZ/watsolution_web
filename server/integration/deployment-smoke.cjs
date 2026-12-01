// Run only against the restored deployment-check database, using the release image.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
require('reflect-metadata');
const { DataSource } = require('typeorm');
const { ormConfig } = require('../dist/orm.config');
const { Person } = require('../dist/domain/person.entity');
const { Address } = require('../dist/domain/address.entity');
const { Invoice } = require('../dist/domain/invoice.entity');
const { ActivityLog } = require('../dist/domain/activity-log.entity');
const { User } = require('../dist/domain/user.entity');
const { Testimonial } = require('../dist/domain/testimonial.entity');
const { AdminStatsService } = require('../dist/service/admin-stats.service');
const { BoldService } = require('../dist/service/bold.service');
const { AddressService } = require('../dist/service/address.service');
const { AddressGeocodingService } = require('../dist/service/address-geocoding.service');
const { PersonService } = require('../dist/service/person.service');
(async () => {
  assert.equal(new URL(process.env.DATABASE_URL).pathname, '/ws_release_20261130');
  assert.ok(process.env.BOLD_API_KEY && process.env.BOLD_SECRET_KEY, 'Bold configuration must be present');
  const db = await new DataSource({ ...ormConfig(), synchronize: false, migrationsRun: false }).initialize();
  const runner = db.createQueryRunner();
  await runner.startTransaction();
  try {
    const manager = runner.manager;
    const testimonials = manager.getRepository(Testimonial);
    const testimonial = await testimonials.save({ name: 'Release smoke', role: '', company: '', text: 'Transactional permission check', published: false, position: 0 });
    assert.ok(await testimonials.findOneBy({ id: testimonial.id }));
    await testimonials.update(testimonial.id, { text: 'Updated permission check' });
    await testimonials.delete(testimonial.id);
    const people = manager.getRepository(Person);
    const invoices = manager.getRepository(Invoice);
    const now = Date.now();
    const person = await new PersonService(people, new AddressService(manager.getRepository(Address), new AddressGeocodingService())).createWithAccount({
      fullName: 'Release smoke', documentNumber: `RELEASE-${now}`, phone: '0000000000',
      email: `release-${now}@example.test`, neighborhood: 'Juanoy Alto', street: 'Carrera 45', houseNumber: '20-71',
      city: 'Pasto', countryCode: 'CO', country: 'Colombia', stateCode: 'NAR', state: 'Nariño',
      latitude: 1.2136547, longitude: -77.2811234, locationAccuracy: 'manual',
    }, 'release-check');
    const stored = await manager.getRepository(Address).findOneByOrFail({ id: person.address.id });
    assert.equal(stored.stateCode, 'NAR');
    assert.equal(Number(stored.latitude), 1.2136547);
    assert.equal(stored.locationAccuracy, 'manual');
    const invoice = await invoices.save({ person, issueDate: '2026-11-01', dueDate: '2026-11-30', consumptionM3: 10, amountDue: 25000, status: 'PENDING' });
    const map = new AdminStatsService(null, invoices, null, people, null);
    let marker = (await map.getSubscriberMap()).find(p => p.id === person.id);
    assert.equal(marker.pendingCount, 1);
    assert.equal(marker.pendingAmount, 25000);
    assert.equal(marker.locationAccuracy, 'manual');
    const bold = new BoldService(invoices, manager.getRepository(ActivityLog), manager.getRepository(User), { send: async () => {} });
    const order = await bold.getHashForInvoice(invoice.id);
    assert.equal(order.amount, 25000);
    assert.equal(order.hash, crypto.createHash('sha256').update(`${order.boldOrderId}25000COP${process.env.BOLD_SECRET_KEY}`).digest('hex'));
    assert.equal((await bold.getHashForInvoice(invoice.id)).boldOrderId, order.boldOrderId);
    const payload = { type: 'SALE_APPROVED', data: { metadata: { reference: order.boldOrderId }, payment_id: `RELEASE-${now}`, amount: { currency: 'COP', total: 25000 } } };
    const bytes = Buffer.from(JSON.stringify(payload));
    await assert.rejects(bold.processWebhook(payload, bytes, '0'.repeat(64)));
    const signature = crypto.createHmac('sha256', process.env.BOLD_SECRET_KEY).update(bytes.toString('base64')).digest('hex');
    await bold.processWebhook(payload, bytes, signature);
    await bold.processWebhook(payload, bytes, signature);
    assert.equal((await invoices.findOneByOrFail({ id: invoice.id })).status, 'PAID');
    marker = (await map.getSubscriberMap()).find(p => p.id === person.id);
    assert.equal(marker.pendingCount, 0);
    assert.equal(marker.paidCount, 1);
    assert.equal((await bold.processResult(invoice.id, order.boldOrderId)).invoiceStatus, 'PAID');
    console.log('PASS: testimonial runtime permissions, regional address creation, seven decimals, subscriber map, Bold hash, signature rejection, payment idempotency and debt clearing; all changes rolled back.');
  } finally {
    await runner.rollbackTransaction();
    await runner.release();
    await db.destroy();
  }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
