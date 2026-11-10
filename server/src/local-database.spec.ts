import { ormConfig } from './orm.config';

describe('Local Docker database isolation', () => {
  const original = { ...process.env };
  afterEach(() => { process.env = { ...original }; });

  it('ignores deployment URLs and never enables automatic schema changes', () => {
    process.env.BACKEND_ENV = 'local';
    process.env.DATABASE_URL = 'postgresql://remote:secret@production.invalid/live';
    process.env.DATABASE_PUBLIC_URL = process.env.DATABASE_URL;
    const config = ormConfig();
    expect(config).toMatchObject({ type: 'postgres', host: 'postgres-local', database: 'ws_local',
      username: 'ws_local', ssl: false, synchronize: false, migrationsRun: false });
    expect(config).not.toHaveProperty('url');
  });

  it('retains certificate verification for remote development', () => {
    process.env.BACKEND_ENV = 'dev';
    process.env.DATABASE_PUBLIC_URL = 'postgresql://remote:secret@development.invalid/dev';
    expect(ormConfig()).toMatchObject({ url: process.env.DATABASE_PUBLIC_URL,
      ssl: { rejectUnauthorized: true }, synchronize: false, migrationsRun: false });
  });
});
