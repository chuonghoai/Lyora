import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePlatformActivityHourlyAndReactionIndex1732000020000 implements MigrationInterface {
  name = 'CreatePlatformActivityHourlyAndReactionIndex1732000020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "platform_activity_hourly" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "date_key" VARCHAR(10) NOT NULL,
        "hour" SMALLINT NOT NULL,
        "peak_concurrent_users" INTEGER NOT NULL DEFAULT 0,
        "peak_concurrent_connections" INTEGER NOT NULL DEFAULT 0,
        "total_requests" INTEGER NOT NULL DEFAULT 0,
        "realtime_events" INTEGER NOT NULL DEFAULT 0,
        "unique_active_users" INTEGER NOT NULL DEFAULT 0
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_platform_activity_hourly_date_hour"
      ON "platform_activity_hourly" ("date_key", "hour");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_platform_activity_hourly_date_key"
      ON "platform_activity_hourly" ("date_key");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_post_reactions_created_at_post_id"
      ON "post_reactions" ("createdAt", "postId");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_post_reactions_created_at_post_id";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_platform_activity_hourly_date_key";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_platform_activity_hourly_date_hour";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "platform_activity_hourly";`);
  }
}
