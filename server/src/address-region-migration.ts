import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { AddressRegion1794441600000 } from './migrations/1794441600000-AddressRegion';

// Add only the region columns; do not run historical schema synchronization.
async function main() {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error('Set MIGRATION_DATABASE_URL for the target PostgreSQL database.');
  const db = new DataSource({
    type: 'postgres',
    url,
    synchronize: false,
    migrationsRun: false,
    logging: false,
    migrations: [AddressRegion1794441600000],
    migrationsTableName: 'watsolution_address_migrations',
    ssl: process.env.MIGRATION_TLS === 'required' ? { rejectUnauthorized: true } : undefined,
  });
  await db.initialize();
  try {
    const completed = await db.runMigrations({ transaction: 'all' });
    console.log('Address region migration:', completed.length ? 'applied' : 'already current');
  } finally {
    await db.destroy();
  }
}
main().catch(() => {
  console.error('Address region migration failed. Check MIGRATION_DATABASE_URL, connectivity and database permissions.');
  process.exitCode = 1;
});
