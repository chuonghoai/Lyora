import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCommunityGroupsTables1732000021000 implements MigrationInterface {
  name = 'CreateCommunityGroupsTables1732000021000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "groups_privacy_enum" AS ENUM ('PUBLIC', 'PRIVATE');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "groups_joinpolicy_enum" AS ENUM ('OPEN', 'APPROVAL_REQUIRED', 'QUESTIONS_REQUIRED');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "group_members_role_enum" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "group_members_status_enum" AS ENUM ('PENDING', 'APPROVED', 'INVITED');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "posts_groupapprovalstatus_enum" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "groups" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "name" VARCHAR(120) NOT NULL,
        "description" TEXT NOT NULL DEFAULT '',
        "avatarUrl" VARCHAR(500) NULL,
        "coverUrl" VARCHAR(500) NULL,
        "privacy" "groups_privacy_enum" NOT NULL DEFAULT 'PUBLIC',
        "joinPolicy" "groups_joinpolicy_enum" NOT NULL DEFAULT 'OPEN',
        "requirePostApproval" BOOLEAN NOT NULL DEFAULT false,
        "joinQuestions" JSONB NOT NULL DEFAULT '[]',
        "rules" JSONB NOT NULL DEFAULT '[]',
        "creatorId" UUID NOT NULL,
        "membersCount" INTEGER NOT NULL DEFAULT 1,
        "postsCount" INTEGER NOT NULL DEFAULT 0,
        "isLocked" BOOLEAN NOT NULL DEFAULT false,
        "lockedReason" VARCHAR(500) NULL,
        "lockedAt" TIMESTAMP WITH TIME ZONE NULL,
        "lockedById" UUID NULL,
        CONSTRAINT "FK_groups_creatorId_users" FOREIGN KEY ("creatorId") REFERENCES "users"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_groups_createdAt" ON "groups" ("createdAt");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_groups_name" ON "groups" ("name");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_groups_privacy" ON "groups" ("privacy");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_groups_creatorId" ON "groups" ("creatorId");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_groups_isLocked" ON "groups" ("isLocked");`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "group_members" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "groupId" UUID NOT NULL,
        "userId" UUID NOT NULL,
        "role" "group_members_role_enum" NOT NULL DEFAULT 'MEMBER',
        "status" "group_members_status_enum" NOT NULL DEFAULT 'APPROVED',
        "joinAnswers" JSONB NULL,
        "invitedById" UUID NULL,
        "reviewedById" UUID NULL,
        "reviewedAt" TIMESTAMP WITH TIME ZONE NULL,
        "joinedAt" TIMESTAMP WITH TIME ZONE NULL,
        CONSTRAINT "FK_group_members_groupId_groups" FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_group_members_userId_users" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_group_members_groupId" ON "group_members" ("groupId");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_group_members_userId" ON "group_members" ("userId");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_group_members_group_status_created" ON "group_members" ("groupId", "status", "createdAt");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_group_members_user_status" ON "group_members" ("userId", "status");`,
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_group_members_active_pair"
      ON "group_members" ("groupId", "userId")
      WHERE "deletedAt" IS NULL;
    `);

    await queryRunner.query(`
      ALTER TABLE "posts"
      ADD COLUMN IF NOT EXISTS "groupId" UUID NULL,
      ADD COLUMN IF NOT EXISTS "groupApprovalStatus" "posts_groupapprovalstatus_enum" NULL,
      ADD COLUMN IF NOT EXISTS "groupRejectionReason" VARCHAR(500) NULL,
      ADD COLUMN IF NOT EXISTS "groupReviewedById" UUID NULL,
      ADD COLUMN IF NOT EXISTS "groupReviewedAt" TIMESTAMP WITH TIME ZONE NULL,
      ADD COLUMN IF NOT EXISTS "groupPinnedAt" TIMESTAMP WITH TIME ZONE NULL;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "posts"
        ADD CONSTRAINT "FK_posts_groupId_groups"
        FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE CASCADE;
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_posts_groupId" ON "posts" ("groupId");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_posts_group_feed" ON "posts" ("groupId", "groupApprovalStatus", "groupPinnedAt", "createdAt");`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_posts_group_feed";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_posts_groupId";`);
    await queryRunner.query(
      `ALTER TABLE "posts" DROP CONSTRAINT IF EXISTS "FK_posts_groupId_groups";`,
    );
    await queryRunner.query(`
      ALTER TABLE "posts"
      DROP COLUMN IF EXISTS "groupPinnedAt",
      DROP COLUMN IF EXISTS "groupReviewedAt",
      DROP COLUMN IF EXISTS "groupReviewedById",
      DROP COLUMN IF EXISTS "groupRejectionReason",
      DROP COLUMN IF EXISTS "groupApprovalStatus",
      DROP COLUMN IF EXISTS "groupId";
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_group_members_active_pair";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_group_members_user_status";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_group_members_group_status_created";`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_group_members_userId";`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_group_members_groupId";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "group_members";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_groups_isLocked";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_groups_creatorId";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_groups_privacy";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_groups_name";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_groups_createdAt";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "groups";`);

    await queryRunner.query(
      `DROP TYPE IF EXISTS "posts_groupapprovalstatus_enum";`,
    );
    await queryRunner.query(`DROP TYPE IF EXISTS "group_members_status_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "group_members_role_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "groups_joinpolicy_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "groups_privacy_enum";`);
  }
}
