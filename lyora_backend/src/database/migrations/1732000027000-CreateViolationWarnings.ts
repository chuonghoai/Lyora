import { MigrationInterface, QueryRunner } from 'typeorm';

/** Cảnh cáo vi phạm gửi tới người bị báo cáo sau khi Quản trị viên xử lý. */
export class CreateViolationWarnings1732000027000 implements MigrationInterface {
  name = 'CreateViolationWarnings1732000027000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "violation_warnings" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "userId" UUID NOT NULL,
        "targetType" VARCHAR(16) NOT NULL,
        "postId" UUID NULL,
        "postExcerpt" TEXT NULL,
        "action" VARCHAR(16) NOT NULL,
        "accountLocked" BOOLEAN NOT NULL DEFAULT false,
        "reasons" VARCHAR[] NOT NULL DEFAULT '{}',
        "note" TEXT NOT NULL,
        "issuedById" UUID NULL,
        "readAt" TIMESTAMP WITH TIME ZONE NULL,
        CONSTRAINT "FK_violation_warnings_userId" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_violation_warnings_user_createdAt" ON "violation_warnings" ("userId", "createdAt");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_violation_warnings_post" ON "violation_warnings" ("postId");`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "violation_warnings";`);
  }
}
