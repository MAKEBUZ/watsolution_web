import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddressCoordinates1793750400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query('ALTER TABLE address ALTER COLUMN latitude TYPE numeric(10,6), ALTER COLUMN longitude TYPE numeric(10,6)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    // Refuse to silently discard confirmed house-level locations on rollback.
    const [row] = await queryRunner.query('SELECT COUNT(*) AS count FROM address WHERE latitude <> round(latitude, 2) OR longitude <> round(longitude, 2)');
    if (Number(row.count) > 0) throw new Error('Cannot reduce coordinate precision while precise locations are stored.');
    await queryRunner.query('ALTER TABLE address ALTER COLUMN latitude TYPE numeric(10,2), ALTER COLUMN longitude TYPE numeric(10,2)');
  }
}
