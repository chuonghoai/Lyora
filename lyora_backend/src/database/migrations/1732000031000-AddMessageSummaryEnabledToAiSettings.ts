import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMessageSummaryEnabledToAiSettings1732000031000
  implements MigrationInterface
{
  name = 'AddMessageSummaryEnabledToAiSettings1732000031000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ai_feature_settings"
      ADD COLUMN IF NOT EXISTS "messageSummaryEnabled" BOOLEAN NOT NULL DEFAULT true;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ai_feature_settings"
      DROP COLUMN IF EXISTS "messageSummaryEnabled";
    `);
  }
}
