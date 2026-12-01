import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddressRegion1794441600000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    for (const name of ['country_code', 'country', 'state_code', 'state']) {
      if (!(await queryRunner.hasColumn('address', name))) {
        await queryRunner.addColumn('address', new TableColumn({ name, type: 'varchar', isNullable: true }));
      }
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const name of ['state', 'state_code', 'country', 'country_code']) await queryRunner.dropColumn('address', name);
  }
}
