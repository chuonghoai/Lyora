import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { In, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import { ADMIN_ROLES } from '../../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { NotificationType } from '../../notifications/entities/notification.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import { User } from '../../users/entities/user.entity';
import { UsersService } from '../../users/users.service';
import {
  AccountAppealCredentialsDto,
  AdminAccountAppealsQueryDto,
  ApproveAccountAppealDto,
  CreateAccountAppealDto,
  RejectAccountAppealDto,
} from '../dto/account-appeal.dto';
import { AccountAppeal } from '../entities/account-appeal.entity';
import { AccountAppealStatus } from '../enums/report.enums';
import type {
  AccountAppealResponse,
  AdminAccountAppealResponse,
  PaginatedAdminAccountAppeals,
} from '../interfaces/report.interface';
import { ReportsService } from './reports.service';

const INVALID_CREDENTIALS_MESSAGE = 'Email hoặc mật khẩu không chính xác';

@Injectable()
export class AccountAppealsService {
  private readonly logger = new Logger(AccountAppealsService.name);

  constructor(
    @InjectRepository(AccountAppeal)
    private readonly accountAppealRepository: Repository<AccountAppeal>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly usersService: UsersService,
    private readonly reportsService: ReportsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ---------------------------------------------------------------------------
  // Người dùng bị khóa (không cần đăng nhập, xác thực bằng email + mật khẩu)
  // ---------------------------------------------------------------------------

  async submit(dto: CreateAccountAppealDto): Promise<AccountAppealResponse> {
    const user = await this.verifyLockedUser(dto);

    const pending = await this.accountAppealRepository.findOne({
      where: { userId: user.id, status: AccountAppealStatus.PENDING },
    });
    if (pending) {
      throw new ConflictException(
        'Bạn đã gửi khiếu nại và đang chờ Quản trị viên xem xét',
      );
    }

    try {
      const saved = await this.accountAppealRepository.save(
        this.accountAppealRepository.create({
          userId: user.id,
          lockReasonSnapshot: user.lockReason ?? null,
          lockedAtSnapshot: user.lockedAt ?? null,
          reason: dto.reason.trim(),
          status: AccountAppealStatus.PENDING,
        }),
      );
      await this.notifyAdminsAboutAppeal(user);
      void this.reportsService.broadcastPendingCount();
      return this.toResponse(saved);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException(
          'Bạn đã gửi khiếu nại và đang chờ Quản trị viên xem xét',
        );
      }
      throw error;
    }
  }

  /** Khiếu nại gần nhất kể từ lần bị khóa hiện tại (null nếu chưa gửi). */
  async getLatest(
    dto: AccountAppealCredentialsDto,
  ): Promise<AccountAppealResponse | null> {
    const user = await this.verifyLockedUser(dto);
    const latest = await this.accountAppealRepository.findOne({
      where: { userId: user.id },
      order: { createdAt: 'DESC' },
    });
    if (!latest) return null;
    // Khiếu nại của lần khóa trước (đã được mở khóa rồi lại bị khóa) không còn ý nghĩa.
    if (user.lockedAt && latest.createdAt.getTime() < user.lockedAt.getTime()) {
      return null;
    }
    return this.toResponse(latest);
  }

  private async verifyLockedUser(
    dto: AccountAppealCredentialsDto,
  ): Promise<User> {
    const user = await this.usersService.findByEmail(dto.email, true);
    if (!user?.passwordHash) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }
    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }
    if (user.isActive) {
      throw new BadRequestException(
        'Tài khoản của bạn đang hoạt động bình thường, không cần khiếu nại',
      );
    }
    return user;
  }

  // ---------------------------------------------------------------------------
  // Quản trị viên
  // ---------------------------------------------------------------------------

  async list(
    query: AdminAccountAppealsQueryDto,
  ): Promise<PaginatedAdminAccountAppeals> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const status = query.status ?? AccountAppealStatus.PENDING;

    const qb = this.accountAppealRepository
      .createQueryBuilder('appeal')
      .innerJoinAndSelect('appeal.user', 'user')
      .leftJoinAndSelect('appeal.resolvedBy', 'resolvedBy');
    if (status !== 'ALL') {
      qb.andWhere('appeal.status = :status', { status });
    }
    const keyword = query.search?.trim();
    if (keyword) {
      qb.andWhere(
        '(user.fullName ILIKE :keyword OR user.email ILIKE :keyword OR appeal.reason ILIKE :keyword)',
        { keyword: `%${keyword}%` },
      );
    }
    qb.orderBy(
      status === AccountAppealStatus.PENDING
        ? 'appeal.createdAt'
        : 'appeal.updatedAt',
      status === AccountAppealStatus.PENDING ? 'ASC' : 'DESC',
    )
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const violationCounts = await this.reportsService.countViolationsByOwner(
      rows.map((row) => row.userId),
    );

    return {
      items: rows.map((row) =>
        this.toAdminResponse(row, violationCounts.get(row.userId) ?? 0),
      ),
      meta: new PaginationMetaDto(page, limit, total),
    };
  }

  async approve(
    adminUser: AuthenticatedUser,
    appealId: string,
    dto: ApproveAccountAppealDto,
  ): Promise<AdminAccountAppealResponse> {
    const appeal = await this.getPendingOrThrow(appealId);
    await this.usersService.unlockUser(adminUser, appeal.userId);

    appeal.status = AccountAppealStatus.APPROVED;
    appeal.adminNote = dto.note?.trim() || null;
    appeal.resolvedById = adminUser.id;
    appeal.resolvedAt = new Date();
    await this.accountAppealRepository.save(appeal);

    try {
      await this.notificationsService.createModerationNotice({
        recipientId: appeal.userId,
        actorId: adminUser.id,
        type: NotificationType.ACCOUNT_APPEAL_APPROVED,
        title: 'Khiếu nại tài khoản của bạn đã được chấp nhận',
        description: `Quản trị viên đã xem xét và mở khóa tài khoản của bạn.${
          appeal.adminNote ? ` Ghi chú: ${appeal.adminNote}` : ''
        } Vui lòng tuân thủ tiêu chuẩn cộng đồng của Lyora.`,
        targetPath: '/me',
      });
    } catch (error) {
      this.logger.warn(
        `Không gửi được thông báo mở khóa cho ${appeal.userId}: ${(error as Error).message}`,
      );
    }

    void this.reportsService.broadcastPendingCount();
    return this.getAdminDetail(appeal.id);
  }

  async reject(
    adminUser: AuthenticatedUser,
    appealId: string,
    dto: RejectAccountAppealDto,
  ): Promise<AdminAccountAppealResponse> {
    const appeal = await this.getPendingOrThrow(appealId);
    appeal.status = AccountAppealStatus.REJECTED;
    appeal.adminNote = dto.note.trim();
    appeal.resolvedById = adminUser.id;
    appeal.resolvedAt = new Date();
    await this.accountAppealRepository.save(appeal);
    void this.reportsService.broadcastPendingCount();
    // Người dùng vẫn bị khóa nên xem kết quả + lý do ngay ở màn hình đăng nhập.
    return this.getAdminDetail(appeal.id);
  }

  private async notifyAdminsAboutAppeal(user: User): Promise<void> {
    try {
      const admins = await this.userRepository.find({
        select: { id: true },
        where: { role: In([...ADMIN_ROLES]), isActive: true },
      });
      await Promise.all(
        admins.map((admin) =>
          this.notificationsService.createModerationNotice({
            recipientId: admin.id,
            actorId: user.id,
            type: NotificationType.ACCOUNT_APPEAL_SUBMITTED,
            title: 'Có khiếu nại tài khoản bị khóa mới',
            description:
              `${user.fullName} đã gửi khiếu nại xin mở khóa tài khoản.`.slice(
                0,
                500,
              ),
            targetPath: '/admin/reports?tab=account-appeals',
          }),
        ),
      );
    } catch (error) {
      this.logger.warn(
        `Không gửi được thông báo khiếu nại mới cho quản trị viên: ${(error as Error).message}`,
      );
    }
  }

  private async getPendingOrThrow(appealId: string): Promise<AccountAppeal> {
    const appeal = await this.accountAppealRepository.findOne({
      where: { id: appealId },
    });
    if (!appeal) {
      throw new NotFoundException('Không tìm thấy khiếu nại tài khoản');
    }
    if (appeal.status !== AccountAppealStatus.PENDING) {
      throw new BadRequestException('Khiếu nại này đã được xử lý trước đó');
    }
    return appeal;
  }

  private async getAdminDetail(
    appealId: string,
  ): Promise<AdminAccountAppealResponse> {
    const appeal = await this.accountAppealRepository.findOne({
      where: { id: appealId },
      relations: { user: true, resolvedBy: true },
    });
    if (!appeal) {
      throw new NotFoundException('Không tìm thấy khiếu nại tài khoản');
    }
    const counts = await this.reportsService.countViolationsByOwner([
      appeal.userId,
    ]);
    return this.toAdminResponse(appeal, counts.get(appeal.userId) ?? 0);
  }

  private toResponse(appeal: AccountAppeal): AccountAppealResponse {
    return {
      id: appeal.id,
      status: appeal.status,
      reason: appeal.reason,
      lockReasonSnapshot: appeal.lockReasonSnapshot ?? null,
      lockedAtSnapshot: appeal.lockedAtSnapshot
        ? appeal.lockedAtSnapshot.toISOString()
        : null,
      adminNote: appeal.adminNote ?? null,
      createdAt: appeal.createdAt.toISOString(),
      resolvedAt: appeal.resolvedAt ? appeal.resolvedAt.toISOString() : null,
    };
  }

  private toAdminResponse(
    appeal: AccountAppeal,
    violationCount: number,
  ): AdminAccountAppealResponse {
    const user = appeal.user;
    return {
      ...this.toResponse(appeal),
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        avatarUrl: user.avatarUrl ?? null,
        isActive: user.isActive,
        lockReason: user.lockReason ?? null,
        lockedAt: user.lockedAt ? user.lockedAt.toISOString() : null,
      },
      resolvedBy: appeal.resolvedBy
        ? {
            id: appeal.resolvedBy.id,
            fullName: appeal.resolvedBy.fullName,
            avatarUrl: appeal.resolvedBy.avatarUrl ?? null,
          }
        : null,
      violationCount,
    };
  }
}
