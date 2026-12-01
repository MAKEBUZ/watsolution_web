import { DataSource, Table } from 'typeorm';
import { AddressRegion1794441600000 } from './1794441600000-AddressRegion';

it('adds region fields to an existing database without changing saved addresses and can run twice', async () => {
  const db = new DataSource({ type: 'sqlite', database: ':memory:', entities: [], synchronize: false });
  await db.initialize();
  const runner = db.createQueryRunner();
  try {
    await runner.createTable(
      new Table({
        name: 'address',
        columns: [
          { name: 'id', type: 'integer', isPrimary: true },
          { name: 'city', type: 'varchar' },
        ],
      }),
    );
    await runner.query("INSERT INTO address (id, city) VALUES (1, 'Pasto')");
    const migration = new AddressRegion1794441600000();
    await migration.up(runner);
    await migration.up(runner);
    expect(await runner.query('SELECT * FROM address')).toEqual([
      { id: 1, city: 'Pasto', country_code: null, country: null, state_code: null, state: null },
    ]);
    await runner.query("UPDATE address SET country_code = 'CO', country = 'Colombia', state_code = 'NAR', state = 'Nariño' WHERE id = 1");
    expect((await runner.query('SELECT * FROM address'))[0]).toMatchObject({ city: 'Pasto', state_code: 'NAR' });
  } finally {
    await runner.release();
    await db.destroy();
  }
});
