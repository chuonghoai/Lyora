import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateConversationMessageSummariesTable1732000028000
  implements MigrationInterface
{
  name = 'CreateConversationMessageSummariesTable1732000028000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "conversation_members"
      ADD COLUMN IF NOT EXISTS "last_unread_checkpoint_at" TIMESTAMP WITH TIME ZONE NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "conversation_message_summaries" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "conversation_id" UUID NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE,
        "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "anchor_message_id" UUID NULL REFERENCES "messages"("id") ON DELETE SET NULL,
        "anchor_message_created_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "from_message_id" UUID NULL REFERENCES "messages"("id") ON DELETE SET NULL,
        "from_message_created_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "message_count" INTEGER NOT NULL,
        "summary_scope" VARCHAR(16) NOT NULL,
        "title" VARCHAR(160) NOT NULL,
        "overview" TEXT NOT NULL,
        "key_points" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "action_items" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "participants_summary" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "model_name" VARCHAR(80) NULL,
        CONSTRAINT "CHK_conv_msg_summaries_scope" CHECK (
          "summary_scope" IN ('UNREAD', 'LAST_24H')
        ),
        CONSTRAINT "CHK_conv_msg_summaries_count" CHECK (
          "message_count" >= 1
        )
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_conv_msg_summaries_conv_owner_anchor"
      ON "conversation_message_summaries" ("conversation_id", "owner_id", "anchor_message_created_at" ASC)
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_conv_msg_summaries_conv_owner_anchor_msg"
      ON "conversation_message_summaries" ("conversation_id", "owner_id", "anchor_message_id")
      WHERE "deletedAt" IS NULL AND "anchor_message_id" IS NOT NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_conv_msg_summaries_conv_owner_anchor_msg";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_conv_msg_summaries_conv_owner_anchor";`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "conversation_message_summaries";`,
    );
    await queryRunner.query(`
      ALTER TABLE "conversation_members"
      DROP COLUMN IF EXISTS "last_unread_checkpoint_at";
    `);
  }
}
