import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTodoOptimizationsSchema1732000030000 implements MigrationInterface {
  name = 'AddTodoOptimizationsSchema1732000030000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. User Follows (Mục 10)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "user_follows" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "follower_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "following_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_user_follows_not_self" CHECK ("follower_id" != "following_id")
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_user_follows_pair_active"
      ON "user_follows" ("follower_id", "following_id")
      WHERE "deletedAt" IS NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_user_follows_follower_id"
      ON "user_follows" ("follower_id");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_user_follows_following_id"
      ON "user_follows" ("following_id");
    `);

    // 2. Message Recall (Mục 3)
    await queryRunner.query(`
      ALTER TABLE "messages"
      ADD COLUMN IF NOT EXISTS "is_recalled" BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "recalled_at" TIMESTAMP WITH TIME ZONE NULL;
    `);

    // 3. Conversations: AI summary toggle/pending & join approval (Mục 12, 16)
    await queryRunner.query(`
      ALTER TABLE "conversations"
      ADD COLUMN IF NOT EXISTS "ai_summary_enabled" BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "ai_summary_pending_action" VARCHAR(16) NULL,
      ADD COLUMN IF NOT EXISTS "ai_summary_requested_by_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS "ai_summary_requested_at" TIMESTAMP WITH TIME ZONE NULL,
      ADD COLUMN IF NOT EXISTS "require_join_approval" BOOLEAN NOT NULL DEFAULT false;
    `);

    // 4. Conversation Bans (Mục 14)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "conversation_bans" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "conversation_id" UUID NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE,
        "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "banned_by_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "reason" VARCHAR(500) NULL
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_conversation_bans_conv_user_active"
      ON "conversation_bans" ("conversation_id", "user_id")
      WHERE "deletedAt" IS NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_conversation_bans_conv"
      ON "conversation_bans" ("conversation_id");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_conversation_bans_user"
      ON "conversation_bans" ("user_id");
    `);

    // 5. Conversation Join Requests / Blocked Consent Invitations (Mục 15-Chat, 16)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "conversation_join_requests" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "conversation_id" UUID NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE,
        "target_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "invited_by_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "status" VARCHAR(24) NOT NULL DEFAULT 'PENDING_APPROVAL',
        "blocked_conflict_user_ids" JSONB NOT NULL DEFAULT '[]',
        "reviewed_by_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "reviewed_at" TIMESTAMP WITH TIME ZONE NULL
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_conv_join_req_conv_status"
      ON "conversation_join_requests" ("conversation_id", "status");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_conv_join_req_target_status"
      ON "conversation_join_requests" ("target_user_id", "status");
    `);

    // 6. Support Request Attachments (Mục 17)
    await queryRunner.query(`
      ALTER TABLE "support_requests"
      ADD COLUMN IF NOT EXISTS "attachments" JSONB NOT NULL DEFAULT '[]';
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "support_requests"
      DROP COLUMN IF EXISTS "attachments";
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_conv_join_req_target_status";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_conv_join_req_conv_status";`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "conversation_join_requests";`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_conversation_bans_user";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_conversation_bans_conv";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_conversation_bans_conv_user_active";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "conversation_bans";`);

    await queryRunner.query(`
      ALTER TABLE "conversations"
      DROP COLUMN IF EXISTS "require_join_approval",
      DROP COLUMN IF EXISTS "ai_summary_requested_at",
      DROP COLUMN IF EXISTS "ai_summary_requested_by_id",
      DROP COLUMN IF EXISTS "ai_summary_pending_action",
      DROP COLUMN IF EXISTS "ai_summary_enabled";
    `);

    await queryRunner.query(`
      ALTER TABLE "messages"
      DROP COLUMN IF EXISTS "recalled_at",
      DROP COLUMN IF EXISTS "is_recalled";
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_user_follows_following_id";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_user_follows_follower_id";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_user_follows_pair_active";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "user_follows";`);
  }
}
