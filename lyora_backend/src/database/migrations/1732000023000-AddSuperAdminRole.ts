import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSuperAdminRole1732000023000 implements MigrationInterface {
  name = 'AddSuperAdminRole1732000023000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "users_role_enum" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';`,
    );
  }

  public async down(): Promise<void> {
    // PostgreSQL không hỗ trợ xóa trực tiếp giá trị khỏi kiểu ENUM một cách an toàn.
    // Giữ no-op để tránh làm hỏng dữ liệu hoặc yêu cầu recreate bảng phụ thuộc.
  }
}
