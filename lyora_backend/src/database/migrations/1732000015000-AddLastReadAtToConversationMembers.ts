import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddLastReadAtToConversationMembers1732000015000 implements MigrationInterface {
  name = 'AddLastReadAtToConversationMembers1732000015000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "conversation_members"
      ADD COLUMN IF NOT EXISTS "last_read_at" TIMESTAMP WITH TIME ZONE NULL;
    `);

    await queryRunner.query(`
      ALTER TABLE "support_conversation_members"
      ADD COLUMN IF NOT EXISTS "last_read_at" TIMESTAMP WITH TIME ZONE NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "support_conversation_members"
      DROP COLUMN IF EXISTS "last_read_at";
    `);

    await queryRunner.query(`
      ALTER TABLE "conversation_members"
      DROP COLUMN IF EXISTS "last_read_at";
    `);
  }
}
