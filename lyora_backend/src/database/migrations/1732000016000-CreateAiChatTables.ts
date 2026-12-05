import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAiChatTables1732000016000 implements MigrationInterface {
  name = 'CreateAiChatTables1732000016000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_conversations" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "last_read_at" TIMESTAMP WITH TIME ZONE NULL
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ai_conversations_user_active"
      ON "ai_conversations" ("user_id")
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_messages" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "ai_conversation_id" UUID NOT NULL REFERENCES "ai_conversations"("id") ON DELETE CASCADE,
        "sender_role" VARCHAR(16) NOT NULL,
        "type" VARCHAR(16) NOT NULL,
        "content" TEXT NOT NULL DEFAULT '',
        "attachments" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "shared_post_id" UUID NULL REFERENCES "posts"("id") ON DELETE SET NULL,
        "shared_post_url" VARCHAR(500) NULL,
        "reply_to_message_id" UUID NULL REFERENCES "ai_messages"("id") ON DELETE SET NULL,
        "client_message_id" VARCHAR(100) NULL,
        "status" VARCHAR(16) NOT NULL DEFAULT 'COMPLETED',
        "model_name" VARCHAR(80) NULL,
        "latency_ms" INTEGER NULL,
        CONSTRAINT "CHK_ai_messages_sender_role" CHECK ("sender_role" IN ('USER', 'ASSISTANT')),
        CONSTRAINT "CHK_ai_messages_type" CHECK ("type" IN ('TEXT', 'IMAGE', 'AUDIO', 'POST')),
        CONSTRAINT "CHK_ai_messages_status" CHECK ("status" IN ('COMPLETED', 'STOPPED', 'ERROR'))
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_messages_conv_created"
      ON "ai_messages" ("ai_conversation_id", "createdAt" DESC, "id" DESC)
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_messages_conv_type_created"
      ON "ai_messages" ("ai_conversation_id", "type", "createdAt" DESC)
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ai_messages_conv_client_msg_id"
      ON "ai_messages" ("ai_conversation_id", "client_message_id")
      WHERE "client_message_id" IS NOT NULL AND "deletedAt" IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_ai_messages_conv_client_msg_id";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_messages_conv_type_created";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_messages_conv_created";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_messages";`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_ai_conversations_user_active";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_conversations";`);
  }
}
