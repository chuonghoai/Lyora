import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePostCommentReactionsTable1732000008000 implements MigrationInterface {
  name = 'CreatePostCommentReactionsTable1732000008000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'post_comment_reactions_type_enum'
        ) THEN
          CREATE TYPE "post_comment_reactions_type_enum" AS ENUM (
            'LIKE',
            'LOVE',
            'HAHA',
            'WOW',
            'SAD',
            'ANGRY'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "post_comment_reactions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMPTZ NULL,
        "commentId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        "type" "post_comment_reactions_type_enum" NOT NULL DEFAULT 'LIKE',
        CONSTRAINT "PK_post_comment_reactions_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_post_comment_reactions_comment" FOREIGN KEY ("commentId") REFERENCES "post_comments"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_post_comment_reactions_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_post_comment_reactions_comment_user"
        ON "post_comment_reactions" ("commentId", "userId");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_post_comment_reactions_comment_type_created"
        ON "post_comment_reactions" ("commentId", "type", "createdAt");
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name = 'post_comments'
        ) THEN
          ALTER TABLE "post_comments"
            ADD COLUMN IF NOT EXISTS "reactionsCount" INTEGER NOT NULL DEFAULT 0;
        END IF;
      END
      $$;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name = 'post_comments'
        ) THEN
          ALTER TABLE "post_comments"
            DROP COLUMN IF EXISTS "reactionsCount";
        END IF;
      END
      $$;
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_post_comment_reactions_comment_type_created";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_post_comment_reactions_comment_user";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "post_comment_reactions";`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "post_comment_reactions_type_enum";`,
    );
  }
}
