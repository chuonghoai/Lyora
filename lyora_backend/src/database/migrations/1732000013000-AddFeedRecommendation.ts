import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bảng tin đề xuất (task #2):
 * - Cột chủ đề AI trên posts + trạng thái job gắn chủ đề.
 * - Index lấy ứng viên bảng tin.
 * - Bảng post_feedback cho nút "Ẩn bài viết này".
 */
export class AddFeedRecommendation1732000013000 implements MigrationInterface {
  name = 'AddFeedRecommendation1732000013000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        CREATE TYPE "posts_topicsstatus_enum" AS ENUM ('PENDING', 'DONE', 'SKIPPED', 'FAILED');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END
      $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "posts"
      ADD COLUMN IF NOT EXISTS "topics" text[] NOT NULL DEFAULT '{}',
      ADD COLUMN IF NOT EXISTS "topicsStatus" "posts_topicsstatus_enum" NOT NULL DEFAULT 'PENDING',
      ADD COLUMN IF NOT EXISTS "topicsAttempts" integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS "contentHash" varchar(64);
    `);

    // Bài cũ hơn 30 ngày không còn vào bảng tin đề xuất nên không tốn lượt gọi AI.
    // Bài nội dung quá ngắn (chỉ ảnh/emoji) cũng bỏ qua.
    await queryRunner.query(`
      UPDATE "posts"
      SET "topicsStatus" = 'SKIPPED'
      WHERE "topicsStatus" = 'PENDING'
        AND ("createdAt" < now() - interval '30 days' OR char_length(btrim("content")) < 15);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_posts_topicsStatus" ON "posts" ("topicsStatus");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_posts_feed_candidates"
      ON "posts" ("moderationStatus", "visibility", "createdAt");
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        CREATE TYPE "post_feedback_type_enum" AS ENUM ('HIDE');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "post_feedback" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE,
        "userId" uuid NOT NULL,
        "postId" uuid NOT NULL,
        "type" "post_feedback_type_enum" NOT NULL DEFAULT 'HIDE',
        CONSTRAINT "PK_post_feedback_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_post_feedback_userId" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_post_feedback_postId" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE
      );
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_post_feedback_userId" ON "post_feedback" ("userId");
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_post_feedback_user_post_type"
      ON "post_feedback" ("userId", "postId", "type");
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "post_feedback";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "post_feedback_type_enum";`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_posts_feed_candidates";`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_posts_topicsStatus";`);
    await queryRunner.query(`
      ALTER TABLE "posts"
      DROP COLUMN IF EXISTS "contentHash",
      DROP COLUMN IF EXISTS "topicsAttempts",
      DROP COLUMN IF EXISTS "topicsStatus",
      DROP COLUMN IF EXISTS "topics";
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "posts_topicsstatus_enum";`);
  }
}
