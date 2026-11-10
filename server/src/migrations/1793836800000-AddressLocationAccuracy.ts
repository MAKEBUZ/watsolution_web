import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';
export class AddressLocationAccuracy1793836800000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!await queryRunner.hasColumn('address', 'location_accuracy')) {
      await queryRunner.addColumn('address', new TableColumn({ name: 'location_accuracy', type: 'varchar', isNullable: true }));
    }
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('address', 'location_accuracy');
  }
}
