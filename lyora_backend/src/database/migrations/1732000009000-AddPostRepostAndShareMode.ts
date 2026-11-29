import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPostRepostAndShareMode1732000009000 implements MigrationInterface {
  name = 'AddPostRepostAndShareMode1732000009000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        CREATE TYPE "post_shares_sharemode_enum" AS ENUM ('FEED', 'LINK');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END
      $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "post_shares"
      ADD COLUMN IF NOT EXISTS "shareMode" "post_shares_sharemode_enum" NOT NULL DEFAULT 'LINK';
    `);

    await queryRunner.query(`
      ALTER TABLE "post_shares"
      ADD COLUMN IF NOT EXISTS "sharedPostCopyId" uuid;
    `);

    await queryRunner.query(`
      ALTER TABLE "posts"
      ADD COLUMN IF NOT EXISTS "sharedPostId" uuid;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint
          WHERE conname = 'FK_posts_sharedPostId'
        ) THEN
          ALTER TABLE "posts"
          ADD CONSTRAINT "FK_posts_sharedPostId"
          FOREIGN KEY ("sharedPostId") REFERENCES "posts"("id") ON DELETE SET NULL;
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_posts_sharedPostId"
      ON "posts" ("sharedPostId");
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_posts_sharedPostId";`);
    await queryRunner.query(`
      ALTER TABLE "posts" DROP CONSTRAINT IF EXISTS "FK_posts_sharedPostId";
    `);
    await queryRunner.query(`
      ALTER TABLE "posts" DROP COLUMN IF EXISTS "sharedPostId";
    `);
    await queryRunner.query(`
      ALTER TABLE "post_shares" DROP COLUMN IF EXISTS "sharedPostCopyId";
    `);
    await queryRunner.query(`
      ALTER TABLE "post_shares" DROP COLUMN IF EXISTS "shareMode";
    `);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "post_shares_sharemode_enum";`,
    );
  }
}
