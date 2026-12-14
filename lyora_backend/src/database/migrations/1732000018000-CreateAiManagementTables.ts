import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAiManagementTables1732000018000 implements MigrationInterface {
  name = 'CreateAiManagementTables1732000018000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_feature_settings" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "scope" VARCHAR(32) NOT NULL DEFAULT 'GLOBAL',
        "aiChatEnabled" BOOLEAN NOT NULL DEFAULT true,
        "aiChatHistoryLimit" INTEGER NOT NULL DEFAULT 14,
        "aiChatMaxOutputTokens" INTEGER NOT NULL DEFAULT 1536,
        "postSuggestionEnabled" BOOLEAN NOT NULL DEFAULT true,
        "postSuggestionDailyQuotaPerUser" INTEGER NOT NULL DEFAULT 30,
        "postModerationEnabled" BOOLEAN NOT NULL DEFAULT true,
        "postModerationFailMode" VARCHAR(16) NOT NULL DEFAULT 'FAIL_CLOSED',
        "postTaggingEnabled" BOOLEAN NOT NULL DEFAULT true,
        "postTaggingBatchSize" INTEGER NOT NULL DEFAULT 20,
        "feedRankingEnabled" BOOLEAN NOT NULL DEFAULT true,
        "updatedById" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "updatedNote" VARCHAR(300) NULL
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ai_feature_settings_scope_active"
      ON "ai_feature_settings" ("scope")
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_usage_logs" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "feature" VARCHAR(32) NOT NULL,
        "status" VARCHAR(24) NOT NULL,
        "errorCode" VARCHAR(48) NULL,
        "provider" VARCHAR(32) NOT NULL DEFAULT 'gemini',
        "modelName" VARCHAR(80) NULL,
        "isFallback" BOOLEAN NOT NULL DEFAULT false,
        "latencyMs" INTEGER NULL,
        "promptTokens" INTEGER NULL,
        "outputTokens" INTEGER NULL,
        "totalTokens" INTEGER NULL,
        "userId" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "actorRole" VARCHAR(16) NULL,
        "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_usage_logs_created_at"
      ON "ai_usage_logs" ("createdAt")
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_usage_logs_feature_created"
      ON "ai_usage_logs" ("feature", "createdAt")
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_usage_logs_status_created"
      ON "ai_usage_logs" ("status", "createdAt")
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_usage_logs_user_created"
      ON "ai_usage_logs" ("userId", "createdAt")
      WHERE "userId" IS NOT NULL AND "deletedAt" IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_usage_logs_user_created";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_usage_logs_status_created";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_usage_logs_feature_created";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_usage_logs_created_at";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_usage_logs";`);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_ai_feature_settings_scope_active";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_feature_settings";`);
  }
}
