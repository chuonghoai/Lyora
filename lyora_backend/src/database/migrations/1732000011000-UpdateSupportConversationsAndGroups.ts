import { MigrationInterface, QueryRunner } from 'typeorm';

export class UpdateSupportConversationsAndGroups1732000011000 implements MigrationInterface {
  name = 'UpdateSupportConversationsAndGroups1732000011000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE
        constraint_name_var text;
      BEGIN
        SELECT c.conname INTO constraint_name_var
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
        WHERE t.relname = 'support_requests'
          AND c.contype = 'u'
          AND a.attname = 'conversation_id'
        LIMIT 1;

        IF constraint_name_var IS NOT NULL THEN
          EXECUTE format('ALTER TABLE "support_requests" DROP CONSTRAINT IF EXISTS %I', constraint_name_var);
        END IF;
      END $$;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_support_requests_conversation"
      ON "support_requests" ("conversation_id");
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_support_conversations_related_entity";
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_support_conversations_related_entity"
      ON "support_conversations" ("related_entity_type", "related_entity_id")
      WHERE "related_entity_type" = 'POST_APPEAL' AND "related_entity_id" IS NOT NULL AND "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_support_conversations_support_client_admin"
      ON "support_conversations" ("client_id", "primary_admin_id")
      WHERE "type" = 'SUPPORT' AND "client_id" IS NOT NULL AND "primary_admin_id" IS NOT NULL AND "deletedAt" IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_support_conversations_support_client_admin";
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_support_conversations_related_entity";
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_support_conversations_related_entity"
      ON "support_conversations" ("related_entity_type", "related_entity_id")
      WHERE "related_entity_type" IS NOT NULL AND "related_entity_id" IS NOT NULL AND "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_support_requests_conversation";
    `);
  }
}
