import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSupportConversationsTables1732000010000 implements MigrationInterface {
  name = 'CreateSupportConversationsTables1732000010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "support_conversations" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "type" VARCHAR(24) NOT NULL,
        "subject" VARCHAR(200) NOT NULL,
        "status" VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
        "client_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "related_entity_type" VARCHAR(40) NULL,
        "related_entity_id" UUID NULL,
        "direct_pair_key" VARCHAR(80) NULL,
        "created_by" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "primary_admin_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "closed_at" TIMESTAMP WITH TIME ZONE NULL
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_support_conversations_related_entity"
      ON "support_conversations" ("related_entity_type", "related_entity_id")
      WHERE "related_entity_type" IS NOT NULL AND "related_entity_id" IS NOT NULL AND "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_support_conversations_admin_direct_pair"
      ON "support_conversations" ("direct_pair_key")
      WHERE "type" = 'ADMIN_DIRECT' AND "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_support_conversations_type_status"
      ON "support_conversations" ("type", "status", "updatedAt" DESC);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_support_conversations_client"
      ON "support_conversations" ("client_id")
      WHERE "client_id" IS NOT NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "support_conversation_members" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "conversation_id" UUID NOT NULL REFERENCES "support_conversations"("id") ON DELETE CASCADE,
        "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "member_role" VARCHAR(24) NOT NULL,
        "joined_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "added_by" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "left_at" TIMESTAMP WITH TIME ZONE NULL,
        "is_active" BOOLEAN NOT NULL DEFAULT true,
        CONSTRAINT "UQ_support_conv_members_conv_user" UNIQUE ("conversation_id", "user_id")
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_support_conv_members_user_active"
      ON "support_conversation_members" ("user_id", "is_active");
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "support_requests" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "client_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "title" VARCHAR(160) NOT NULL,
        "description" TEXT NOT NULL,
        "category" VARCHAR(40) NOT NULL,
        "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        "primary_admin_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "conversation_id" UUID NULL UNIQUE REFERENCES "support_conversations"("id") ON DELETE SET NULL,
        "accepted_at" TIMESTAMP WITH TIME ZONE NULL,
        "resolved_at" TIMESTAMP WITH TIME ZONE NULL,
        "closed_at" TIMESTAMP WITH TIME ZONE NULL
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_support_requests_client_created"
      ON "support_requests" ("client_id", "createdAt" DESC);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_support_requests_status_created"
      ON "support_requests" ("status", "createdAt" DESC);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_support_requests_primary_admin"
      ON "support_requests" ("primary_admin_id");
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "support_request_histories" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "request_id" UUID NULL REFERENCES "support_requests"("id") ON DELETE CASCADE,
        "conversation_id" UUID NULL REFERENCES "support_conversations"("id") ON DELETE CASCADE,
        "actor_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "action" VARCHAR(40) NOT NULL,
        "detail" VARCHAR(500) NOT NULL,
        "metadata" JSONB NULL
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_support_histories_request"
      ON "support_request_histories" ("request_id", "createdAt" DESC);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_support_histories_conv"
      ON "support_request_histories" ("conversation_id", "createdAt" DESC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS "support_request_histories" CASCADE;`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "support_requests" CASCADE;`);
    await queryRunner.query(
      `DROP TABLE IF EXISTS "support_conversation_members" CASCADE;`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "support_conversations" CASCADE;`,
    );
  }
}
