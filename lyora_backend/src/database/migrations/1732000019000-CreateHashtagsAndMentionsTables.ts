import { MigrationInterface, QueryRunner } from 'typeorm';
import { extractHashtags } from '../../modules/hashtags/utils/social-text.util';

export class CreateHashtagsAndMentionsTables1732000019000 implements MigrationInterface {
  name = 'CreateHashtagsAndMentionsTables1732000019000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "hashtags" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "name" VARCHAR(60) NOT NULL,
        "normalized_name" VARCHAR(60) NOT NULL,
        "slug" VARCHAR(60) NOT NULL,
        "status" VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
        "is_featured" BOOLEAN NOT NULL DEFAULT false,
        "moderation_reason" VARCHAR(500) NULL,
        "moderated_by_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
        "moderated_at" TIMESTAMP WITH TIME ZONE NULL
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_hashtags_normalized_name"
      ON "hashtags" ("normalized_name");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_hashtags_slug"
      ON "hashtags" ("slug");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_hashtags_status"
      ON "hashtags" ("status");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_hashtags_is_featured"
      ON "hashtags" ("is_featured");
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "post_hashtags" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "post_id" UUID NOT NULL REFERENCES "posts"("id") ON DELETE CASCADE,
        "hashtag_id" UUID NOT NULL REFERENCES "hashtags"("id") ON DELETE CASCADE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_post_hashtags_post_hashtag"
      ON "post_hashtags" ("post_id", "hashtag_id");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_post_hashtags_hashtag_created"
      ON "post_hashtags" ("hashtag_id", "created_at" DESC);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "post_mentions" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "post_id" UUID NOT NULL REFERENCES "posts"("id") ON DELETE CASCADE,
        "mentioned_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "display_name" VARCHAR(150) NOT NULL,
        "offset" INTEGER NOT NULL,
        "length" INTEGER NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_post_mentions_post_id"
      ON "post_mentions" ("post_id");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_post_mentions_mentioned_user_id"
      ON "post_mentions" ("mentioned_user_id");
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "comment_mentions" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "comment_id" UUID NOT NULL REFERENCES "post_comments"("id") ON DELETE CASCADE,
        "mentioned_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "display_name" VARCHAR(150) NOT NULL,
        "offset" INTEGER NOT NULL,
        "length" INTEGER NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_comment_mentions_comment_id"
      ON "comment_mentions" ("comment_id");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_comment_mentions_mentioned_user_id"
      ON "comment_mentions" ("mentioned_user_id");
    `);

    await queryRunner.query(`
      ALTER TABLE "post_moderation_reviews"
      ADD COLUMN IF NOT EXISTS "mentions" JSONB NULL;
    `);

    // Backfill hashtag từ các bài viết hiện có chứa ký tự '#'
    const existingPosts = (await queryRunner.query(`
      SELECT "id", "content"
      FROM "posts"
      WHERE "deletedAt" IS NULL AND "content" LIKE '%#%';
    `)) as Array<{ id: string; content: string }>;

    for (const post of existingPosts) {
      const tags = extractHashtags(post.content ?? '');
      for (const tag of tags) {
        await queryRunner.query(
          `
          INSERT INTO "hashtags" ("name", "normalized_name", "slug", "status", "is_featured")
          VALUES ($1, $2, $3, 'ACTIVE', false)
          ON CONFLICT ("normalized_name") DO NOTHING;
          `,
          [tag.name, tag.normalizedName, tag.slug],
        );

        const rows = (await queryRunner.query(
          `SELECT "id" FROM "hashtags" WHERE "normalized_name" = $1 LIMIT 1;`,
          [tag.normalizedName],
        )) as Array<{ id: string }>;

        if (rows[0]?.id) {
          await queryRunner.query(
            `
            INSERT INTO "post_hashtags" ("post_id", "hashtag_id")
            VALUES ($1, $2)
            ON CONFLICT ("post_id", "hashtag_id") DO NOTHING;
            `,
            [post.id, rows[0].id],
          );
        }
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "post_moderation_reviews"
      DROP COLUMN IF EXISTS "mentions";
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_comment_mentions_mentioned_user_id";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_comment_mentions_comment_id";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "comment_mentions";`);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_post_mentions_mentioned_user_id";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_post_mentions_post_id";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "post_mentions";`);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_post_hashtags_hashtag_created";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_post_hashtags_post_hashtag";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "post_hashtags";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_hashtags_is_featured";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_hashtags_status";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_hashtags_slug";`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_hashtags_normalized_name";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "hashtags";`);
  }
}
