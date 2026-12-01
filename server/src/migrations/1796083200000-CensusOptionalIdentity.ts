import { MigrationInterface, QueryRunner } from 'typeorm';

// Missing census values remain NULL; never invent identities or delivery addresses.
export class CensusOptionalIdentity1796083200000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE person ALTER COLUMN document_number DROP NOT NULL');
    await q.query('ALTER TABLE jhi_user ALTER COLUMN email DROP NOT NULL');
  }

  async down(q: QueryRunner): Promise<void> {
    // Deliberately fails if incomplete census records still exist, preserving their data.
    await q.query('ALTER TABLE person ALTER COLUMN document_number SET NOT NULL');
    await q.query('ALTER TABLE jhi_user ALTER COLUMN email SET NOT NULL');
  }
}
