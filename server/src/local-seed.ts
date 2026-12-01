import { FieldSecurity1792796400000 } from './migrations/1792796400000-FieldSecurity';
import { WhatsappAccounts1792819200000 } from './migrations/1792819200000-WhatsappAccounts';
import { AdminExperience1792882800000 } from './migrations/1792882800000-AdminExperience';
import { AddressRegion1794441600000 } from './migrations/1794441600000-AddressRegion';
import { AddressLocationAccuracy1793836800000 } from './migrations/1793836800000-AddressLocationAccuracy';
import { AddressCoordinates1793750400000 } from './migrations/1793750400000-AddressCoordinates';
import 'reflect-metadata';
import { DataSource, DataSourceOptions } from 'typeorm';
import { hash } from 'bcrypt';
import { ormConfig } from './orm.config';
import { SecureMobile1791158400000 } from './migrations/1791158400000-SecureMobile';
import { User } from './domain/user.entity';
import { Authority } from './domain/authority.entity';
import { Address } from './domain/address.entity';
import { Person } from './domain/person.entity';
import { Meter } from './domain/meter.entity';
import { Invoice } from './domain/invoice.entity';
import { Noticia } from './domain/noticia.entity';
import { Reporte } from './domain/reporte.entity';
import { Notification } from './domain/notification.entity';
import { ActivityLog } from './domain/activity-log.entity';
import { PersonStatus } from './domain/enumeration/person-status';
import { InvoiceStatus } from './domain/enumeration/invoice-status';
import { NoticiaCategory } from './domain/enumeration/noticia-category';
import { NoticiaStatus } from './domain/enumeration/noticia-status';
import { ReporteType } from './domain/enumeration/reporte-type';
import { ReporteStatus } from './domain/enumeration/reporte-status';
import { ActivityAction } from './domain/enumeration/activity-action';

async function seed() {
  if (process.env.BACKEND_ENV !== 'local') throw new Error('Seed is restricted to the local Docker profile.');
  const db = new DataSource({ ...ormConfig(), synchronize: false, migrationsRun: false } as DataSourceOptions);
  await db.initialize();
  try {
    const [{ marker }] = await db.query("SELECT to_regclass('public.local_seed') AS marker");
    if (marker) {
      const runner = db.createQueryRunner();
      try { await new FieldSecurity1792796400000().up(runner); if (!await runner.hasTable('whatsapp_link')) await new WhatsappAccounts1792819200000().up(runner); await new AdminExperience1792882800000().up(runner); await new AddressCoordinates1793750400000().up(runner); await new AddressLocationAccuracy1793836800000().up(runner); await new AddressRegion1794441600000().up(runner); } finally { await runner.release(); }
      console.log('Local fixtures already loaded; preserving existing data.');
      return;
    }
    const [{ count }] = await db.query("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'");
    if (Number(count) !== 0) throw new Error('Refusing to seed a non-empty unmarked database. Use a fresh local Docker volume.');
    // Only the new, fixed-target sandbox is synchronized. Historical migrations are not run.
    await db.transaction(async manager => {
      const runner = manager.queryRunner!;
      await db.synchronize();
      await new SecureMobile1791158400000().up(runner);
      await new FieldSecurity1792796400000().up(runner);
      if (!await runner.hasTable('whatsapp_link')) await new WhatsappAccounts1792819200000().up(runner);
      await new AdminExperience1792882800000().up(runner);
      const roles = await manager.save(Authority, ['ROLE_ADMIN', 'ROLE_USER', 'ROLE_OPERATOR'].map(name => ({ name })));
      const password = await hash('LocalTesting2026!', 10);
      const users: Record<string, User> = {};
      for (const [login, role] of [['admin', 'ROLE_ADMIN'], ['operador', 'ROLE_OPERATOR'], ['suscriptor', 'ROLE_USER']]) {
        users[login] = await manager.save(User, {
          login, password, email: `${login}@example.test`, firstName: login, lastName: 'Pruebas',
          activated: true, langKey: 'es', createdBy: 'local-seed',
          authorities: roles.filter(r => r.name === role || r.name === 'ROLE_USER'),
        });
      }
      const now = new Date();
      const date = (months: number, day: number) => {
        const value = new Date(now.getFullYear(), now.getMonth() + months, day, 12);
        return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
      };
      let pendingInvoice: Invoice;
      for (let i = 0; i < 6; i++) {
        const address = await manager.save(Address, {
          neighborhood: ['Centro', 'La Esperanza', 'El Jardín'][i % 3], city: 'Pasto',
          // Synthetic demo locations, not verified subscriber residences.
          latitude: [1.2136, 1.2211, 1.2058, 1.2286, 1.2168, 1.2024][i],
          longitude: [-77.2811, -77.2855, -77.2778, -77.2892, -77.2735, -77.2841][i],
          street: `Calle ${10 + i}`, houseNumber: `${20 + i}-15`,
        });
        const person = await manager.save(Person, {
          fullName: ['Ana Pruebas', 'Luis Ejemplo', 'María Demo', 'Carlos Pruebas', 'Lucía Ejemplo', 'Pedro Demo'][i],
          documentNumber: `TEST-100${i}`, subscriberNumber: `LOCAL-00${i + 1}`,
          email: `persona${i + 1}@example.test`, address, stratum: 1 + i % 3,
          status: i === 5 ? PersonStatus.INACTIVE : PersonStatus.ACTIVE,
          userId: i === 0 ? String(users.suscriptor.id) : null,
          assignedOperatorId: users.operador.id, createdAt: now,
          greenPoints: 20 + i * 10, savingsPercent: 5 + i,
        });
        let cumulative = 100 + i * 20;
        for (let month = -6; month <= 0; month++) {
          const consumption = 10 + i + (month + 6) % 4;
          cumulative += consumption;
          const meter = await manager.save(Meter, {
            person, address, waterMeasure: cumulative, readingDate: date(month, 1), createdAt: now,
            observation: 'Lectura sintética para pruebas locales',
          });
          if (month === -6) continue;
          const status = month < -1 ? InvoiceStatus.PAID : i === 5 ? InvoiceStatus.CANCELLED : InvoiceStatus.PENDING;
          const invoice = await manager.save(Invoice, {
            person, meter, issueDate: date(month, 2), dueDate: date(month, 28), consumptionM3: consumption,
            ratePerM3: 1800, fixedCharge: 6000, subsidyPercent: 0, additionalCharges: 0,
            amountDue: consumption * 1800 + 6000, status, createdAt: now,
          });
          if (i === 0 && month === 0) pendingInvoice = invoice;
        }
        await manager.save(Reporte, {
          person, type: i % 2 ? ReporteType.RECLAMACION : ReporteType.FUGA,
          status: [ReporteStatus.PENDING, ReporteStatus.IN_PROGRESS, ReporteStatus.RESOLVED][i % 3],
          description: `Reporte de prueba ${i + 1}: revisión del servicio de agua.`, createdAt: now,
        });
      }
      for (const [title, category] of [
        ['Bienvenido al entorno de pruebas', NoticiaCategory.INSTITUCIONAL],
        ['Mantenimiento programado de ejemplo', NoticiaCategory.OPERATIVO],
        ['Aviso de servicio simulado', NoticiaCategory.URGENTE],
      ] as const) {
        await manager.save(Noticia, { title, category, summary: 'Contenido sintético para revisión local.',
          content: 'Esta noticia pertenece exclusivamente al entorno de testing de WatSolution.',
          status: NoticiaStatus.ACTIVE, publishDate: date(0, 1) });
      }
      await manager.save(Notification, { userLogin: 'suscriptor', type: 'invoice.created', title: 'Factura de prueba disponible',
        message: 'Puedes revisar tu factura y el historial de consumo.', invoiceId: pendingInvoice.id, read: false });
      await manager.save(ActivityLog, { action: ActivityAction.SISTEMA, description: 'Datos sintéticos locales cargados.', createdAt: now });
      await manager.query('CREATE TABLE local_seed (version integer PRIMARY KEY, created_at timestamptz DEFAULT now())');
      await manager.query('INSERT INTO local_seed (version) VALUES (1)');
    });
    console.log('Local fixtures loaded: 3 users, 6 subscribers, 42 readings, 36 invoices, 6 reports, 3 news items.');
  } finally { await db.destroy(); }
}
seed().catch(error => { console.error(error); process.exitCode = 1; });
