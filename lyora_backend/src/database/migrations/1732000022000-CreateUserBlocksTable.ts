import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserBlocksTable1732000022000 implements MigrationInterface {
  name = 'CreateUserBlocksTable1732000022000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "user_blocks" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "blocker_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "blocked_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "CK_user_blocks_no_self_block" CHECK ("blocker_id" != "blocked_id")
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_user_blocks_blocker_blocked_active"
      ON "user_blocks" ("blocker_id", "blocked_id")
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_user_blocks_blocker_id"
      ON "user_blocks" ("blocker_id");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_user_blocks_blocked_id"
      ON "user_blocks" ("blocked_id");
    `);

    // Di trú an toàn các bản ghi BLOCKED cũ trong friendships (nếu có) sang bảng user_blocks độc lập
    await queryRunner.query(`
      INSERT INTO "user_blocks" ("blocker_id", "blocked_id", "createdAt", "updatedAt")
      SELECT f."user_id", f."friend_id", f."createdAt", f."updatedAt"
      FROM "friendships" f
      WHERE f."status" = 'BLOCKED'
        AND f."deletedAt" IS NULL
        AND f."user_id" != f."friend_id"
        AND NOT EXISTS (
          SELECT 1
          FROM "user_blocks" ub
          WHERE ub."blocker_id" = f."user_id"
            AND ub."blocked_id" = f."friend_id"
            AND ub."deletedAt" IS NULL
        );
    `);

    await queryRunner.query(`
      DELETE FROM "friendships"
      WHERE "status" = 'BLOCKED';
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_blocks" CASCADE;`);
  }
}
