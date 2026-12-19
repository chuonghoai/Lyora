import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Gợi ý bạn bè xung quanh & có điểm chung:
 * - Bổ sung tọa độ gần đúng opt-in (~1 km), mã tỉnh/thành chuẩn hóa và cột sở thích hồ sơ AI trên bảng users.
 * - Tạo bảng friend_suggestion_feedback lưu trạng thái gỡ gợi ý (30 ngày).
 */
export class AddFriendSuggestionsAndGeoSignals1732000021000 implements MigrationInterface {
  name = 'AddFriendSuggestionsAndGeoSignals1732000021000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        CREATE TYPE "users_profile_interest_status_enum" AS ENUM ('PENDING', 'DONE', 'SKIPPED', 'FAILED');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END
      $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "geo_lat" double precision,
      ADD COLUMN IF NOT EXISTS "geo_lng" double precision,
      ADD COLUMN IF NOT EXISTS "geo_city_slug" varchar(80),
      ADD COLUMN IF NOT EXISTS "geo_updated_at" TIMESTAMP WITH TIME ZONE,
      ADD COLUMN IF NOT EXISTS "is_nearby_discoverable" boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "profile_interest_topics" text[] NOT NULL DEFAULT '{}',
      ADD COLUMN IF NOT EXISTS "profile_org_tags" text[] NOT NULL DEFAULT '{}',
      ADD COLUMN IF NOT EXISTS "profile_interest_status" "users_profile_interest_status_enum" NOT NULL DEFAULT 'PENDING',
      ADD COLUMN IF NOT EXISTS "profile_interest_hash" varchar(64),
      ADD COLUMN IF NOT EXISTS "profile_interest_attempts" integer NOT NULL DEFAULT 0;
    `);

    // Bỏ qua các hồ sơ không có bio/workplace/education để tránh gọi AI lãng phí
    await queryRunner.query(`
      UPDATE "users"
      SET "profile_interest_status" = 'SKIPPED'
      WHERE "profile_interest_status" = 'PENDING'
        AND char_length(btrim(COALESCE("bio", '') || COALESCE("workplace", '') || COALESCE("education", ''))) < 6;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_users_geo_city_slug"
      ON "users" ("geo_city_slug");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_users_is_nearby_discoverable"
      ON "users" ("is_nearby_discoverable");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_users_profile_interest_status"
      ON "users" ("profile_interest_status");
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        CREATE TYPE "friend_suggestion_feedback_action_enum" AS ENUM ('DISMISSED');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "friend_suggestion_feedback" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE,
        "user_id" uuid NOT NULL,
        "target_user_id" uuid NOT NULL,
        "action" "friend_suggestion_feedback_action_enum" NOT NULL DEFAULT 'DISMISSED',
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "PK_friend_suggestion_feedback_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_friend_suggestion_feedback_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_friend_suggestion_feedback_target" FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_friend_suggestion_feedback_pair"
      ON "friend_suggestion_feedback" ("user_id", "target_user_id");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_friend_suggestion_feedback_user_expires"
      ON "friend_suggestion_feedback" ("user_id", "expires_at");
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_friend_suggestion_feedback_user_expires";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_friend_suggestion_feedback_pair";`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "friend_suggestion_feedback";`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "friend_suggestion_feedback_action_enum";`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_users_profile_interest_status";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_users_is_nearby_discoverable";`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_users_geo_city_slug";`);

    await queryRunner.query(`
      ALTER TABLE "users"
      DROP COLUMN IF EXISTS "profile_interest_attempts",
      DROP COLUMN IF EXISTS "profile_interest_hash",
      DROP COLUMN IF EXISTS "profile_interest_status",
      DROP COLUMN IF EXISTS "profile_org_tags",
      DROP COLUMN IF EXISTS "profile_interest_topics",
      DROP COLUMN IF EXISTS "is_nearby_discoverable",
      DROP COLUMN IF EXISTS "geo_updated_at",
      DROP COLUMN IF EXISTS "geo_city_slug",
      DROP COLUMN IF EXISTS "geo_lng",
      DROP COLUMN IF EXISTS "geo_lat";
    `);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "users_profile_interest_status_enum";`,
    );
  }
}
