// Disposable PostgreSQL only. Meta requests are intercepted; no real messages.
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createBillingFixture } from './billing-fixture';
import { WhatsappAccounts1792819200000 } from '../src/migrations/1792819200000-WhatsappAccounts';
import { FieldBillingService } from '../src/service/field-billing.service';
import { MobileService } from '../src/service/mobile.service';
import { WhatsappWorkerService } from '../src/service/whatsapp-worker.service';
import { WhatsappTemplateService } from '../src/service/whatsapp-template.service';
import { WhatsappAccountService } from '../src/service/whatsapp-account.service';
import { Person } from '../src/domain/person.entity';
import { Meter } from '../src/domain/meter.entity';
import { Invoice } from '../src/domain/invoice.entity';
import { PersonStatus } from '../src/domain/enumeration/person-status';

async function main() {
  const fixture = await createBillingFixture();
  const { db } = fixture;
  const savedFetch = global.fetch;
  const sent: any[] = [];
  Object.assign(process.env, {
    WHATSAPP_ENABLED: 'true',
    WHATSAPP_ASSISTANT_ENABLED: 'true',
    WHATSAPP_NOTIFICATIONS_ENABLED: 'true',
    WHATSAPP_GRAPH_VERSION: 'v23.0',
    WHATSAPP_PHONE_NUMBER_ID: '10001',
    WHATSAPP_BUSINESS_ACCOUNT_ID: '20001',
    WHATSAPP_ACCESS_TOKEN: 'synthetic',
    WHATSAPP_APP_SECRET: 'synthetic',
    WHATSAPP_VERIFY_TOKEN: 'synthetic-verification-token-32-characters',
    WHATSAPP_TEMPLATE_CREATED: 'test_created',
    WHATSAPP_TEMPLATE_DUE: '',
    WHATSAPP_TEMPLATE_PAID: '',
    WHATSAPP_TEMPLATE_LANGUAGE: 'es',
  });
  global.fetch = async (url, options) => {
    assert(String(url).startsWith('https://graph.facebook.com/'));
    if (String(url).includes('/message_templates?'))
      return new Response(
        JSON.stringify({
          data: [{ name: 'test_created', status: 'APPROVED', category: 'UTILITY', language: 'es' }],
        }),
        { status: 200 },
      );
    sent.push(JSON.parse(String(options?.body)));
    return new Response(JSON.stringify({ messages: [{ id: `wamid.synthetic.${sent.length}` }] }), { status: 200 });
  };
  try {
    const q = db.createQueryRunner();
    try {
      await new WhatsappAccounts1792819200000().up(q);
    } finally {
      await q.release();
    }
    await db.query(
      `INSERT INTO jhi_user(id,login,email,password,activated) VALUES(1,'synthetic','synthetic@example.invalid','unused',true)`,
    );
    const person = await db
      .getRepository(Person)
      .save({ fullName: 'Synthetic subscriber', documentNumber: randomUUID(), status: PersonStatus.ACTIVE, userId: '1' });
    // The TypeORM property and physical owner column are deliberately verified by the worker.
    await db.query('UPDATE person SET user_id=$1 WHERE id=$2', ['1', person.id]);
    const previous = await db.getRepository(Meter).save({ person, waterMeasure: 100, readingDate: '2026-01-01' });
    const templates = new WhatsappTemplateService();
    assert.equal(await templates.ready(), false);
    assert.equal(await templates.readyAny(), true);
    assert.equal(await templates.readyFor('invoice.created'), true);
    assert.equal(await templates.readyFor('invoice.paid'), false);
    await db.query(
      `INSERT INTO whatsapp_link(id,user_id,person_id,phone,expires_at) VALUES($1,1,$2,'573000000001',now()+interval '1 day')`,
      [randomUUID(), person.id],
    );
    await new WhatsappAccountService(db, templates).preferences(1, true);
    const billing = new FieldBillingService(db, new MobileService(db));
    const actor = { id: 1, login: 'synthetic', authorities: ['ROLE_ADMIN'] } as any;
    const command = {
      operationId: randomUUID(),
      personId: person.id,
      previousMeterId: previous.id,
      waterMeasure: 110,
      readingDate: '2026-01-02',
      billing: { rate: 100, fixedCharge: 5000, subsidy: 0, surcharges: 0 },
    };
    const first = await billing.capture(actor, command);
    assert.deepEqual(await billing.capture(actor, command), first);
    assert.equal(await db.getRepository(Invoice).count(), 1);
    assert.equal((await db.query('SELECT * FROM whatsapp_invoice_event')).length, 1);
    const worker = new WhatsappWorkerService(db, templates);
    await worker.tick();
    await worker.tick();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].template.name, 'test_created');
    assert.equal(sent[0].to, '573000000001');
    assert.equal((await db.query("SELECT * FROM whatsapp_outbox WHERE state='sent'")).length, 1);
    console.log('PASS mobile capture + replay create one invoice and one new-invoice notification with only its template configured');
    await assert.rejects(() => billing.capture(actor, { ...command, waterMeasure: 111 }));
    await worker.tick();
    assert.equal(sent.length, 1);
    console.log('PASS conflicting mobile replay sends no extra message');
    const eventsBefore = (await db.query('SELECT * FROM whatsapp_invoice_event')).length;
    await assert.rejects(() =>
      db.transaction(async manager => {
        await manager
          .getRepository(Invoice)
          .save({ person, issueDate: new Date(), dueDate: new Date(), consumptionM3: 1, amountDue: 100, status: 'PENDING' as any });
        throw new Error('rollback fixture');
      }),
    );
    assert.equal((await db.query('SELECT * FROM whatsapp_invoice_event')).length, eventsBefore);
    console.log('PASS rolled-back invoices produce no notification event');
    await new WhatsappAccountService(db, templates).preferences(1, false);
    await billing.capture(actor, {
      ...command,
      operationId: randomUUID(),
      previousMeterId: first.meterId,
      waterMeasure: 120,
      readingDate: '2026-01-03',
    });
    await worker.tick();
    assert.equal(sent.length, 1);
    console.log('PASS subscriber without notification consent receives no message');
    // A queued job is rechecked against its own approval before delivery.
    await new WhatsappAccountService(db, templates).preferences(1, true);
    await billing.capture(actor, {
      ...command,
      operationId: randomUUID(),
      previousMeterId: (await db.getRepository(Meter).findOne({ where: {}, order: { id: 'DESC' } }))!.id,
      waterMeasure: 130,
      readingDate: '2026-01-04',
    });
    await worker.scheduleNotifications();
    global.fetch = async () =>
      new Response(JSON.stringify({ data: [{ name: 'test_created', status: 'PENDING', category: 'UTILITY', language: 'es' }] }), {
        status: 200,
      });
    await new WhatsappWorkerService(db, new WhatsappTemplateService()).tick();
    assert.equal(sent.length, 1);
    assert.equal((await db.query("SELECT * FROM whatsapp_outbox WHERE state='cancelled'")).length, 1);
    console.log('PASS approval revoked before delivery prevents sending');
  } finally {
    global.fetch = savedFetch;
    await fixture.close();
  }
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
