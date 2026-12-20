import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMessageReactionsTable1732000025000 implements MigrationInterface {
  name = 'CreateMessageReactionsTable1732000025000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "message_reactions" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "message_id" UUID NOT NULL REFERENCES "messages"("id") ON DELETE CASCADE,
        "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "type" VARCHAR(16) NOT NULL,
        "count" INTEGER NOT NULL DEFAULT 1,
        CONSTRAINT "CHK_message_reactions_type" CHECK (
          "type" IN ('LIKE', 'LOVE', 'HAHA', 'WOW', 'SAD', 'ANGRY')
        ),
        CONSTRAINT "CHK_message_reactions_count" CHECK (
          "count" >= 1 AND "count" <= 50
        )
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_message_reactions_msg_user_type"
      ON "message_reactions" ("message_id", "user_id", "type")
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_message_reactions_msg_updated"
      ON "message_reactions" ("message_id", "updatedAt" DESC)
      WHERE "deletedAt" IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_message_reactions_msg_updated";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_message_reactions_msg_user_type";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "message_reactions";`);
  }
}
