import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddReplyToMessageIdToMessages1732000014000 implements MigrationInterface {
  name = 'AddReplyToMessageIdToMessages1732000014000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "messages"
      ADD COLUMN IF NOT EXISTS "reply_to_message_id" UUID NULL REFERENCES "messages"("id") ON DELETE SET NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_messages_reply_to_message_id"
      ON "messages" ("reply_to_message_id")
      WHERE "reply_to_message_id" IS NOT NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_messages_reply_to_message_id";
    `);

    await queryRunner.query(`
      ALTER TABLE "messages"
      DROP COLUMN IF EXISTS "reply_to_message_id";
    `);
  }
}
