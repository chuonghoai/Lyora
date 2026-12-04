import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAvatarUrlToSupportConversations1732000012000 implements MigrationInterface {
  name = 'AddAvatarUrlToSupportConversations1732000012000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "support_conversations"
      ADD COLUMN IF NOT EXISTS "avatar_url" VARCHAR(500) NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "support_conversations"
      DROP COLUMN IF EXISTS "avatar_url";
    `);
  }
}
