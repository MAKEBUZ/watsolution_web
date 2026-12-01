import 'reflect-metadata';
import { AddressCoordinates1793750400000 } from './migrations/1793750400000-AddressCoordinates';
import { AddressLocationAccuracy1793836800000 } from './migrations/1793836800000-AddressLocationAccuracy';
import { DataSource } from 'typeorm';
import { AddressRegion1794441600000 } from './migrations/1794441600000-AddressRegion';

// Apply only the reviewed address migrations; do not run historical schema synchronization.
async function main() {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error('Set MIGRATION_DATABASE_URL for the target PostgreSQL database.');
  const db = new DataSource({
    type: 'postgres',
    url,
    synchronize: false,
    migrationsRun: false,
    logging: false,
    migrations: [AddressCoordinates1793750400000, AddressLocationAccuracy1793836800000, AddressRegion1794441600000],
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
