import { CensusOptionalIdentity1796083200000 } from './migrations/1796083200000-CensusOptionalIdentity';
import { AddressRegion1794441600000 } from './migrations/1794441600000-AddressRegion';
import { AddressLocationAccuracy1793836800000 } from './migrations/1793836800000-AddressLocationAccuracy';
import { AddressCoordinates1793750400000 } from './migrations/1793750400000-AddressCoordinates';
import { WhatsappAccounts1792819200000 } from './migrations/1792819200000-WhatsappAccounts';
import { Testimonial } from './domain/testimonial.entity';
import { AdminExperience1792882800000 } from './migrations/1792882800000-AdminExperience';
import { AuthSession } from './domain/auth-session.entity';
import { AccountMfa } from './domain/account-mfa.entity';
import { BillingTariff } from './domain/billing-tariff.entity';
import { FieldSecurity1792796400000 } from './migrations/1792796400000-FieldSecurity';
import { MobileOperation } from './domain/mobile-operation.entity';
import { SecureMobile1791158400000 } from './migrations/1791158400000-SecureMobile';
import { Logger } from '@nestjs/common';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

const ormLogger = new Logger('OrmConfig');
import { SeedUsersRoles1570200490072 } from './migrations/1570200490072-SeedUsersRoles';
import { CreateTables1570200270081 } from './migrations/1570200270081-CreateTables';
import { AddInvoiceRateFields1747000000000 } from './migrations/1747000000000-AddInvoiceRateFields';
import { FixInvoiceColumns1747000000001 } from './migrations/1747000000001-FixInvoiceColumns';
import { AddBoldFieldsToInvoice1748000000000 } from './migrations/1748000000000-AddBoldFieldsToInvoice';
import { AddDocumentEmbeddings1749000000001 } from './migrations/1749000000001-AddDocumentEmbeddings';
import { User } from './domain/user.entity';
import { Authority } from './domain/authority.entity';
import { Address } from './domain/address.entity';
import { Person } from './domain/person.entity';
import { Meter } from './domain/meter.entity';
import { Invoice } from './domain/invoice.entity';
import { Noticia } from './domain/noticia.entity';
import { Reporte } from './domain/reporte.entity';
import { ActivityLog } from './domain/activity-log.entity';
import { Notification } from './domain/notification.entity';
import { AddNotifications1749100000000 } from './migrations/1749100000000-AddNotifications';
// jhipster-needle-add-entity-to-ormconfig-imports - JHipster will add code here, do not remove

function ormConfig(): TypeOrmModuleOptions {
  let ormconfig: TypeOrmModuleOptions;
  const backendEnv = process.env.BACKEND_ENV || 'prod';

  if (backendEnv === 'local') {
    // Dedicated Docker sandbox: deliberately ignores deployment database URLs.
    ormconfig = {
      name: 'default', type: 'postgres', driver: require('pg'),
      host: 'postgres-local', port: 5432,
      database: 'ws_local', username: 'ws_local', password: 'ws_local_only',
      ssl: false, logging: false,
    };
  } else if (backendEnv === 'prod') {
    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl) {
      ormLogger.error('DATABASE_URL is required in the private server environment.');
    } else {
      ormLogger.log('Database configuration loaded');
    }
    ormconfig = {
      name: 'default',
      type: 'postgres',
      // typeorm fails to auto load driver due to workspaces resolution
      driver: require('pg'),
      url: dbUrl,
      logging: false,
    };
  } else if (backendEnv === 'test') {
    ormconfig = {
      name: 'default',
      type: 'sqlite',
      // typeorm fails to auto load driver due to workspaces resolution
      driver: require('sqlite3'),
      database: ':memory:',
      logging: true,
    };
  } else if (backendEnv === 'dev') {
    const dbUrl = process.env.DATABASE_PUBLIC_URL;
    ormLogger.log('Database configuration loaded');
    ormconfig = {
      name: 'default',
      type: 'postgres',
      // typeorm fails to auto load driver due to workspaces resolution
      driver: require('pg'),
      url: dbUrl,
      ssl: { rejectUnauthorized: true },
      logging: false,
    };
  } else {
    ormconfig = {
      name: 'default',
      type: 'sqlite',
      // typeorm fails to auto load driver due to workspaces resolution
      driver: require('sqlite3'),
      database: `${__dirname}../../target/db/sqlite-dev-db.sql`,
      logging: true,
    };
  }

  return {
    synchronize: backendEnv === 'test',
    migrationsRun: backendEnv === 'test',
    entities: [
      Testimonial,
      AuthSession,
      AccountMfa,
      BillingTariff,
      MobileOperation,
      User,
      Authority,
      Address,
      Person,
      Meter,
      Invoice,
      Noticia,
      Reporte,
      ActivityLog,
      Notification,
      // jhipster-needle-add-entity-to-ormconfig-entities - JHipster will add code here, do not remove
    ],
    migrations: [
      CensusOptionalIdentity1796083200000,
      CreateTables1570200270081,
      SeedUsersRoles1570200490072,
      AddInvoiceRateFields1747000000000,
      FixInvoiceColumns1747000000001,
      AddBoldFieldsToInvoice1748000000000,
      AddDocumentEmbeddings1749000000001,
      AddNotifications1749100000000,
      SecureMobile1791158400000,
      AddressCoordinates1793750400000,
      AddressLocationAccuracy1793836800000,
      AddressRegion1794441600000,
      FieldSecurity1792796400000,
      AdminExperience1792882800000,
      WhatsappAccounts1792819200000,
      // jhipster-needle-add-migration-to-ormconfig-migrations - JHipster will add code here, do not remove
    ],
    autoLoadEntities: true,
    ...ormconfig,
  };
}

export { ormConfig };
