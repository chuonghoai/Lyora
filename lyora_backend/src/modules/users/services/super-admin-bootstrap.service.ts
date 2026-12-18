import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { UserRole } from '../../../common/enums/role.enum';
import { User } from '../entities/user.entity';

const BCRYPT_SALT_ROUNDS = 10;

const DEFAULT_SUPER_ADMIN = {
  email: 'superadmin@gmail.com',
  rawPassword: '123456',
  fullName: 'Quản Trị Viên Tối Cao',
  role: UserRole.SUPER_ADMIN,
  isActive: true,
  phoneNumber: '0901000000',
  bio: 'Quản trị viên tối cao nền tảng cộng đồng Lyora.',
  location: 'TP. Hồ Chí Minh',
} as const;

@Injectable()
export class SuperAdminBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SuperAdminBootstrapService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.ensureDefaultSuperAdmin();
  }

  /**
   * Tự động khởi tạo tài khoản Super Admin mặc định nếu chưa tồn tại trong DB.
   * Không ghi đè mật khẩu hay thông tin nếu tài khoản đã được tạo trước đó.
   */
  async ensureDefaultSuperAdmin(): Promise<void> {
    try {
      const existing = await this.userRepository.findOne({
        where: { email: DEFAULT_SUPER_ADMIN.email },
        withDeleted: true,
      });

      if (existing) {
        this.logger.debug(
          `Tài khoản Super Admin mặc định (${DEFAULT_SUPER_ADMIN.email}) đã tồn tại, bỏ qua khởi tạo.`,
        );
        return;
      }

      const passwordHash = await bcrypt.hash(
        DEFAULT_SUPER_ADMIN.rawPassword,
        BCRYPT_SALT_ROUNDS,
      );

      const superAdmin = this.userRepository.create({
        email: DEFAULT_SUPER_ADMIN.email,
        passwordHash,
        fullName: DEFAULT_SUPER_ADMIN.fullName,
        role: DEFAULT_SUPER_ADMIN.role,
        isActive: DEFAULT_SUPER_ADMIN.isActive,
        isOnline: false,
        lockReason: null,
        lockedAt: null,
        phoneNumber: DEFAULT_SUPER_ADMIN.phoneNumber,
        bio: DEFAULT_SUPER_ADMIN.bio,
        location: DEFAULT_SUPER_ADMIN.location,
      });

      await this.userRepository.save(superAdmin);
      this.logger.log(
        `Đã tự động khởi tạo tài khoản Super Admin mặc định (${DEFAULT_SUPER_ADMIN.email}).`,
      );
    } catch (error) {
      const errorCode =
        (error as { code?: string; driverError?: { code?: string } })?.code ??
        (error as { driverError?: { code?: string } })?.driverError?.code;

      if (errorCode === '23505') {
        this.logger.debug(
          `Tài khoản Super Admin mặc định (${DEFAULT_SUPER_ADMIN.email}) đã được khởi tạo bởi tiến trình khác.`,
        );
        return;
      }

      this.logger.error(
        'Không thể tự động khởi tạo tài khoản Super Admin mặc định. Kiểm tra kết nối DB và migration SUPER_ADMIN.',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
