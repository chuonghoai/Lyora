import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Báo cáo vi phạm (bài viết / tài khoản), khiếu nại tài khoản bị khóa và lưu bài viết.
 */
export class CreateReportsAppealsAndBookmarks1732000024000 implements MigrationInterface {
  name = 'CreateReportsAppealsAndBookmarks1732000024000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "reports" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "reporterId" UUID NOT NULL,
        "targetType" VARCHAR(16) NOT NULL,
        "targetId" UUID NOT NULL,
        "targetOwnerId" UUID NOT NULL,
        "reason" VARCHAR(40) NOT NULL,
        "description" TEXT NULL,
        "status" VARCHAR(16) NOT NULL DEFAULT 'PENDING',
        "action" VARCHAR(16) NULL,
        "ownerLocked" BOOLEAN NOT NULL DEFAULT false,
        "resolutionNote" TEXT NULL,
        "resolvedById" UUID NULL,
        "resolvedAt" TIMESTAMP WITH TIME ZONE NULL,
        CONSTRAINT "FK_reports_reporterId" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_reports_targetOwnerId" FOREIGN KEY ("targetOwnerId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_reports_resolvedById" FOREIGN KEY ("resolvedById") REFERENCES "users"("id") ON DELETE SET NULL
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reports_reporterId" ON "reports" ("reporterId");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reports_targetOwnerId" ON "reports" ("targetOwnerId");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reports_target" ON "reports" ("targetType", "targetId", "status");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reports_status_createdAt" ON "reports" ("status", "createdAt");`,
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_reports_pending_reporter_target"
      ON "reports" ("reporterId", "targetType", "targetId")
      WHERE "status" = 'PENDING' AND "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "account_appeals" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "userId" UUID NOT NULL,
        "lockReasonSnapshot" VARCHAR(500) NULL,
        "lockedAtSnapshot" TIMESTAMP WITH TIME ZONE NULL,
        "reason" TEXT NOT NULL,
        "status" VARCHAR(16) NOT NULL DEFAULT 'PENDING',
        "adminNote" TEXT NULL,
        "resolvedById" UUID NULL,
        "resolvedAt" TIMESTAMP WITH TIME ZONE NULL,
        CONSTRAINT "FK_account_appeals_userId" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_account_appeals_resolvedById" FOREIGN KEY ("resolvedById") REFERENCES "users"("id") ON DELETE SET NULL
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_account_appeals_userId" ON "account_appeals" ("userId");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_account_appeals_status_createdAt" ON "account_appeals" ("status", "createdAt");`,
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_account_appeals_pending_user"
      ON "account_appeals" ("userId")
      WHERE "status" = 'PENDING' AND "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "post_bookmarks" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "userId" UUID NOT NULL,
        "postId" UUID NOT NULL,
        CONSTRAINT "FK_post_bookmarks_userId" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_post_bookmarks_postId" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE
      );
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_post_bookmarks_user_post" ON "post_bookmarks" ("userId", "postId");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_post_bookmarks_userId_createdAt" ON "post_bookmarks" ("userId", "createdAt");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_post_bookmarks_postId" ON "post_bookmarks" ("postId");`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "post_bookmarks" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "account_appeals" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "reports" CASCADE;`);
  }
}
