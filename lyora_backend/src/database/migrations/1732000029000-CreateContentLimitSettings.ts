import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateContentLimitSettings1732000029000 implements MigrationInterface {
  name = 'CreateContentLimitSettings1732000029000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "content_limit_settings" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE NULL,
        "scope" VARCHAR(32) NOT NULL DEFAULT 'GLOBAL',
        "isUnlimited" BOOLEAN NOT NULL DEFAULT false,
        "postMaxFiles" INTEGER NOT NULL DEFAULT 8,
        "postMaxFileSizeMb" INTEGER NOT NULL DEFAULT 25,
        "messageMaxFiles" INTEGER NOT NULL DEFAULT 8,
        "messageMaxFileSizeMb" INTEGER NOT NULL DEFAULT 25,
        "profileImageMaxSizeMb" INTEGER NOT NULL DEFAULT 5,
        "groupImageMaxSizeMb" INTEGER NOT NULL DEFAULT 10,
        "postMaxCharacters" INTEGER NOT NULL DEFAULT 5000,
        "commentMaxCharacters" INTEGER NOT NULL DEFAULT 1000,
        "messageMaxCharacters" INTEGER NOT NULL DEFAULT 5000,
        "updatedById" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_content_limit_settings_scope_active"
      ON "content_limit_settings" ("scope")
      WHERE "deletedAt" IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_content_limit_settings_scope_active";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "content_limit_settings";`);
  }
}
