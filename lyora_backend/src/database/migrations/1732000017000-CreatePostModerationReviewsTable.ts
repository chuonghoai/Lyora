import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePostModerationReviewsTable1732000017000 implements MigrationInterface {
  name = 'CreatePostModerationReviewsTable1732000017000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "post_moderation_reviews" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "actionType" VARCHAR(16) NOT NULL DEFAULT 'CREATE',
        "targetPostId" UUID NULL REFERENCES "posts"("id") ON DELETE SET NULL,
        "publishedPostId" UUID NULL REFERENCES "posts"("id") ON DELETE SET NULL,
        "authorId" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "content" TEXT NOT NULL DEFAULT '',
        "visibility" VARCHAR(16) NOT NULL DEFAULT 'PUBLIC',
        "media" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "taggedUserIds" JSONB NULL,
        "authorNote" TEXT NULL,
        "aiSeverity" VARCHAR(16) NOT NULL DEFAULT 'MEDIUM',
        "aiCategories" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "aiSummary" VARCHAR(300) NOT NULL DEFAULT '',
        "aiExplanation" TEXT NOT NULL DEFAULT '',
        "aiModel" VARCHAR(80) NULL,
        "isTechnicalFallback" BOOLEAN NOT NULL DEFAULT false,
        "status" VARCHAR(16) NOT NULL DEFAULT 'PENDING',
        "reviewedById" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "reviewedAt" TIMESTAMP WITH TIME ZONE NULL,
        "adminNote" TEXT NULL
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_post_moderation_reviews_status_created"
      ON "post_moderation_reviews" ("status", "createdAt")
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_post_moderation_reviews_author_created"
      ON "post_moderation_reviews" ("authorId", "createdAt")
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_post_moderation_reviews_target_post"
      ON "post_moderation_reviews" ("targetPostId")
      WHERE "targetPostId" IS NOT NULL AND "deletedAt" IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_post_moderation_reviews_target_post";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_post_moderation_reviews_author_created";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_post_moderation_reviews_status_created";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "post_moderation_reviews";`);
  }
}
