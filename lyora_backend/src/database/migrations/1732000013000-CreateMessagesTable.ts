import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMessagesTable1732000013000 implements MigrationInterface {
  name = 'CreateMessagesTable1732000013000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "messages" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "conversation_scope" VARCHAR(16) NOT NULL,
        "social_conversation_id" UUID NULL REFERENCES "conversations"("id") ON DELETE CASCADE,
        "support_conversation_id" UUID NULL REFERENCES "support_conversations"("id") ON DELETE CASCADE,
        "sender_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "type" VARCHAR(16) NOT NULL,
        "content" TEXT NOT NULL DEFAULT '',
        "attachments" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "shared_post_id" UUID NULL REFERENCES "posts"("id") ON DELETE SET NULL,
        "shared_post_url" VARCHAR(500) NULL,
        "client_message_id" VARCHAR(100) NULL,
        CONSTRAINT "CHK_messages_scope_conversation" CHECK (
          ("conversation_scope" = 'SOCIAL' AND "social_conversation_id" IS NOT NULL AND "support_conversation_id" IS NULL)
          OR
          ("conversation_scope" = 'SUPPORT' AND "support_conversation_id" IS NOT NULL AND "social_conversation_id" IS NULL)
        )
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_messages_social_conv_created"
      ON "messages" ("social_conversation_id", "createdAt" DESC, "id" DESC)
      WHERE "social_conversation_id" IS NOT NULL AND "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_messages_support_conv_created"
      ON "messages" ("support_conversation_id", "createdAt" DESC, "id" DESC)
      WHERE "support_conversation_id" IS NOT NULL AND "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_messages_social_type_created"
      ON "messages" ("social_conversation_id", "type", "createdAt" DESC)
      WHERE "social_conversation_id" IS NOT NULL AND "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_messages_support_type_created"
      ON "messages" ("support_conversation_id", "type", "createdAt" DESC)
      WHERE "support_conversation_id" IS NOT NULL AND "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_messages_sender_client_msg_id"
      ON "messages" ("sender_id", "client_message_id")
      WHERE "client_message_id" IS NOT NULL AND "deletedAt" IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_messages_sender_client_msg_id";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_messages_support_type_created";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_messages_social_type_created";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_messages_support_conv_created";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_messages_social_conv_created";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "messages";`);
  }
}
