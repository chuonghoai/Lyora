import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { ADMIN_ROLES, isAdminRole } from '../../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { NotificationType } from '../../notifications/entities/notification.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { Post } from '../../posts/entities/post.entity';
import { PostModerationStatus } from '../../posts/enums/post.enums';
import { PostsService } from '../../posts/posts.service';
import { AdminPostsService } from '../../posts/services/admin-posts.service';
import { User } from '../../users/entities/user.entity';
import { UsersService } from '../../users/users.service';
import {
  AdminReportCaseQueryDto,
  AdminReportsQueryDto,
  ResolveReportCaseDto,
} from '../dto/admin-reports.dto';
import { CreateReportDto } from '../dto/create-report.dto';
import { AccountAppeal } from '../entities/account-appeal.entity';
import { Report } from '../entities/report.entity';
import {
  AccountAppealStatus,
  ReportAction,
  ReportReason,
  ReportStatus,
  REPORT_REASON_LABELS,
  ReportTargetType,
} from '../enums/report.enums';
import type {
  AdminReportCaseDetailResponse,
  AdminReportCaseResponse,
  AdminReportItemResponse,
  AdminReportPendingCountResponse,
  AdminReportStatisticsResponse,
  MyReportResponse,
  PaginatedAdminReportCases,
  ReportTargetPostInfo,
  ReportTargetUserInfo,
  ReportUserSummary,
} from '../interfaces/report.interface';
import {
  toWarningExcerpt,
  ViolationWarningsService,
} from './violation-warnings.service';

/** Sự kiện realtime gửi Quản trị viên khi số việc chờ xử lý thay đổi. */
export const MODERATION_PENDING_EVENT = 'moderation.pending.updated';
/** Sự kiện realtime gửi người vi phạm khi nhận cảnh cáo mới. */
export const VIOLATION_WARNING_EVENT = 'violation.warning.created';

const MIN_ACTION_NOTE_LENGTH = 10;

const ACTION_LABELS: Record<ReportAction, string> = {
  [ReportAction.NONE]: 'không áp dụng xử lý',
  [ReportAction.WARN]: 'gửi cảnh cáo',
  [ReportAction.HIDE_POST]: 'ẩn bài viết',
  [ReportAction.REMOVE_POST]: 'gỡ bỏ bài viết',
  [ReportAction.LOCK_USER]: 'khóa tài khoản',
};

const ALLOWED_ACTIONS: Record<ReportTargetType, ReadonlySet<string>> = {
  [ReportTargetType.POST]: new Set([
    'DISMISS',
    ReportAction.WARN,
    ReportAction.HIDE_POST,
    ReportAction.REMOVE_POST,
  ]),
  [ReportTargetType.USER]: new Set([
    'DISMISS',
    ReportAction.WARN,
    ReportAction.LOCK_USER,
  ]),
};

function summarizeExcerpt(content: string | null | undefined): string {
  const normalized = (content ?? '').replace(/\s+/g, ' ').trim();
  if (!normalized) return 'bài viết đính kèm phương tiện';
  if (normalized.length <= 60) return `"${normalized}"`;
  return `"${normalized.slice(0, 57)}..."`;
}

function toUserSummary(
  user: User | null | undefined,
  includeEmail = false,
): ReportUserSummary | null {
  if (!user) return null;
  return {
    id: user.id,
    fullName: user.fullName,
    ...(includeEmail ? { email: user.email } : {}),
    avatarUrl: user.avatarUrl ?? null,
  };
}

function caseKey(targetType: ReportTargetType, targetId: string): string {
  return `${targetType}:${targetId}`;
}

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    @InjectRepository(Report)
    private readonly reportRepository: Repository<Report>,
    @InjectRepository(AccountAppeal)
    private readonly accountAppealRepository: Repository<AccountAppeal>,
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly postsService: PostsService,
    private readonly adminPostsService: AdminPostsService,
    private readonly usersService: UsersService,
    private readonly notificationsService: NotificationsService,
    private readonly violationWarningsService: ViolationWarningsService,
    @Optional()
    private readonly realtimeGateway?: RealtimeGateway,
  ) {}

  // ---------------------------------------------------------------------------
  // Phía người dùng
  // ---------------------------------------------------------------------------

  async createReport(
    currentUser: AuthenticatedUser,
    dto: CreateReportDto,
  ): Promise<MyReportResponse> {
    if (isAdminRole(currentUser.role)) {
      throw new BadRequestException(
        'Quản trị viên xử lý vi phạm trực tiếp trên trang quản trị, không cần gửi báo cáo',
      );
    }

    const { ownerId: targetOwnerId, label: targetLabel } =
      await this.resolveTargetOwner(currentUser, dto);

    const existing = await this.reportRepository.findOne({
      where: {
        reporterId: currentUser.id,
        targetType: dto.targetType,
        targetId: dto.targetId,
        status: ReportStatus.PENDING,
      },
    });
    if (existing) {
      throw new ConflictException(
        dto.targetType === ReportTargetType.POST
          ? 'Bạn đã báo cáo bài viết này, Quản trị viên đang xem xét'
          : 'Bạn đã báo cáo tài khoản này, Quản trị viên đang xem xét',
      );
    }

    const description = dto.description?.trim() || null;
    if (dto.reason === ReportReason.OTHER && !description) {
      throw new BadRequestException(
        'Vui lòng mô tả rõ vi phạm khi chọn "Lý do khác"',
      );
    }

    let saved: Report;
    try {
      saved = await this.reportRepository.save(
        this.reportRepository.create({
          reporterId: currentUser.id,
          targetType: dto.targetType,
          targetId: dto.targetId,
          targetOwnerId,
          reason: dto.reason,
          description,
          status: ReportStatus.PENDING,
          action: null,
          ownerLocked: false,
        }),
      );
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException(
          'Bạn đã gửi báo cáo này rồi, Quản trị viên đang xem xét',
        );
      }
      throw error;
    }

    await this.notifyAdminsAboutNewReport(currentUser, dto, targetLabel);
    void this.broadcastPendingCount();

    return this.toMyReport(saved);
  }

  async getMyReports(
    currentUser: AuthenticatedUser,
    query: PaginationQueryDto,
  ): Promise<{ items: MyReportResponse[]; meta: PaginationMetaDto }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const [rows, total] = await this.reportRepository.findAndCount({
      where: { reporterId: currentUser.id },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      items: rows.map((row) => this.toMyReport(row)),
      meta: new PaginationMetaDto(page, limit, total),
    };
  }

  private async resolveTargetOwner(
    currentUser: AuthenticatedUser,
    dto: CreateReportDto,
  ): Promise<{ ownerId: string; label: string }> {
    if (dto.targetType === ReportTargetType.POST) {
      // findOne kiểm tra luôn quyền xem (riêng tư, bạn bè, chặn, nhóm kín...).
      const post = await this.postsService.findOne(currentUser, dto.targetId);
      if (post.author.id === currentUser.id) {
        throw new BadRequestException(
          'Bạn không thể báo cáo bài viết của chính mình',
        );
      }
      if (post.moderationStatus === PostModerationStatus.HIDDEN) {
        throw new BadRequestException('Bài viết này đã bị ẩn do vi phạm');
      }
      return {
        ownerId: post.author.id,
        label: `bài viết ${summarizeExcerpt(post.content)} của ${post.author.fullName}`,
      };
    }

    if (dto.targetId === currentUser.id) {
      throw new BadRequestException(
        'Bạn không thể báo cáo tài khoản của chính mình',
      );
    }
    const target = await this.userRepository.findOne({
      where: { id: dto.targetId },
    });
    if (!target) {
      throw new NotFoundException('Không tìm thấy tài khoản cần báo cáo');
    }
    if (isAdminRole(target.role)) {
      throw new BadRequestException(
        'Không thể báo cáo tài khoản quản trị viên',
      );
    }
    if (!target.isActive) {
      throw new BadRequestException(
        'Tài khoản này đã bị khóa, bạn không cần báo cáo thêm',
      );
    }
    return { ownerId: target.id, label: `tài khoản ${target.fullName}` };
  }

  private async notifyAdminsAboutNewReport(
    currentUser: AuthenticatedUser,
    dto: CreateReportDto,
    targetLabel: string,
  ): Promise<void> {
    try {
      const [reporter, admins] = await Promise.all([
        this.userRepository.findOne({
          select: { id: true, fullName: true },
          where: { id: currentUser.id },
        }),
        this.userRepository.find({
          select: { id: true },
          where: { role: In([...ADMIN_ROLES]), isActive: true },
        }),
      ]);
      const reporterName =
        reporter?.fullName?.trim() || currentUser.email || 'Người dùng Lyora';
      const tab = dto.targetType === ReportTargetType.POST ? 'posts' : 'users';
      const title =
        dto.targetType === ReportTargetType.POST
          ? 'Có báo cáo bài viết vi phạm mới'
          : 'Có báo cáo tài khoản vi phạm mới';
      const description = `${reporterName} đã báo cáo ${targetLabel}. Lý do: ${REPORT_REASON_LABELS[dto.reason]}.`;
      await Promise.all(
        admins.map((admin) =>
          this.notificationsService.createModerationNotice({
            recipientId: admin.id,
            actorId: currentUser.id,
            type: NotificationType.REPORT_SUBMITTED,
            title,
            description: description.slice(0, 500),
            targetPath: `/admin/reports?tab=${tab}`,
          }),
        ),
      );
    } catch (err) {
      this.logger.warn(
        `Không thể gửi thông báo báo cáo mới cho quản trị viên: ${(err as Error).message}`,
      );
    }
  }

  /** Số việc chờ xử lý trên trang "Báo cáo & Kiểm duyệt" (dùng cho badge ở sidebar). */
  async getPendingCount(): Promise<AdminReportPendingCountResponse> {
    const [rows, appeals] = await Promise.all([
      this.reportRepository
        .createQueryBuilder('report')
        .select('report.targetType', 'targetType')
        .addSelect('COUNT(DISTINCT report.targetId)', 'cases')
        .where('report.status = :status', { status: ReportStatus.PENDING })
        .groupBy('report.targetType')
        .getRawMany<{ targetType: ReportTargetType; cases: string }>(),
      this.accountAppealRepository.count({
        where: { status: AccountAppealStatus.PENDING },
      }),
    ]);
    const byType = new Map(
      rows.map((row) => [row.targetType, Number(row.cases) || 0]),
    );
    const posts = byType.get(ReportTargetType.POST) ?? 0;
    const users = byType.get(ReportTargetType.USER) ?? 0;
    return { posts, users, appeals, total: posts + users + appeals };
  }

  /** Đẩy số việc chờ xử lý mới nhất tới mọi Quản trị viên đang online. */
  async broadcastPendingCount(): Promise<void> {
    if (!this.realtimeGateway) return;
    try {
      const counts = await this.getPendingCount();
      this.realtimeGateway.emitToAdmins(MODERATION_PENDING_EVENT, counts);
    } catch (err) {
      this.logger.warn(
        `Không thể cập nhật số báo cáo chờ xử lý realtime: ${(err as Error).message}`,
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Phía quản trị
  // ---------------------------------------------------------------------------

  async getStatistics(): Promise<AdminReportStatisticsResponse> {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [pendingRows, pendingAccountAppeals, resolvedLast7Days] =
      await Promise.all([
        this.reportRepository
          .createQueryBuilder('report')
          .select('report.targetType', 'targetType')
          .addSelect('COUNT(DISTINCT report.targetId)', 'cases')
          .addSelect('COUNT(*)', 'reports')
          .where('report.status = :status', { status: ReportStatus.PENDING })
          .groupBy('report.targetType')
          .getRawMany<{
            targetType: ReportTargetType;
            cases: string;
            reports: string;
          }>(),
        this.accountAppealRepository.count({
          where: { status: AccountAppealStatus.PENDING },
        }),
        this.reportRepository.count({
          where: {
            status: Not(ReportStatus.PENDING),
            resolvedAt: MoreThanOrEqual(sevenDaysAgo),
          },
        }),
      ]);

    const byType = new Map(pendingRows.map((row) => [row.targetType, row]));
    const pendingPost = byType.get(ReportTargetType.POST);
    const pendingUser = byType.get(ReportTargetType.USER);
    return {
      pendingPostCases: Number(pendingPost?.cases ?? 0),
      pendingUserCases: Number(pendingUser?.cases ?? 0),
      pendingReports:
        Number(pendingPost?.reports ?? 0) + Number(pendingUser?.reports ?? 0),
      pendingAccountAppeals,
      resolvedLast7Days,
    };
  }

  async getCases(
    query: AdminReportsQueryDto,
  ): Promise<PaginatedAdminReportCases> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const status = query.status ?? ReportStatus.PENDING;

    const qb = this.reportRepository
      .createQueryBuilder('report')
      .leftJoinAndSelect('report.resolvedBy', 'resolvedBy')
      .orderBy('report.createdAt', 'DESC');
    if (status !== 'ALL') {
      qb.andWhere('report.status = :status', { status });
    }
    if (query.targetType && query.targetType !== 'ALL') {
      qb.andWhere('report.targetType = :targetType', {
        targetType: query.targetType,
      });
    }
    const reports = await qb.getMany();

    let groups = this.groupIntoCases(reports);
    if (query.reason) {
      groups = groups.filter((group) =>
        group.some((report) => report.reason === query.reason),
      );
    }

    const hydrated = await this.hydrateCases(groups);
    const keyword = query.search?.trim().toLowerCase();
    const filtered = keyword
      ? hydrated.filter((item) =>
          [
            item.owner?.fullName,
            item.owner?.email,
            item.post?.content,
            item.latestDescription,
          ].some((text) => (text ?? '').toLowerCase().includes(keyword)),
        )
      : hydrated;

    const items = filtered.slice((page - 1) * limit, page * limit);
    return {
      items,
      meta: new PaginationMetaDto(page, limit, filtered.length),
    };
  }

  async getCaseDetail(
    query: AdminReportCaseQueryDto,
  ): Promise<AdminReportCaseDetailResponse> {
    const reports = await this.reportRepository.find({
      where: { targetType: query.targetType, targetId: query.targetId },
      relations: { reporter: true, resolvedBy: true },
      order: { createdAt: 'DESC' },
    });
    if (reports.length === 0) {
      throw new NotFoundException('Không tìm thấy báo cáo cho đối tượng này');
    }

    // Ưu tiên hiển thị vụ đang chờ; nếu đã xử lý hết thì lấy lần xử lý gần nhất.
    const pending = reports.filter((r) => r.status === ReportStatus.PENDING);
    const headGroup =
      pending.length > 0
        ? pending
        : reports.filter((r) => r.status === reports[0].status);
    const [summary] = await this.hydrateCases([headGroup]);

    return {
      ...summary,
      reports: reports.map((report) => this.toAdminReportItem(report)),
    };
  }

  async resolveCase(
    adminUser: AuthenticatedUser,
    dto: ResolveReportCaseDto,
  ): Promise<AdminReportCaseDetailResponse> {
    if (!ALLOWED_ACTIONS[dto.targetType].has(dto.action)) {
      throw new BadRequestException(
        dto.targetType === ReportTargetType.POST
          ? 'Báo cáo bài viết chỉ hỗ trợ: bỏ qua, cảnh cáo, ẩn hoặc gỡ bài'
          : 'Báo cáo tài khoản chỉ hỗ trợ: bỏ qua, cảnh cáo hoặc khóa tài khoản',
      );
    }

    const pending = await this.reportRepository.find({
      where: {
        targetType: dto.targetType,
        targetId: dto.targetId,
        status: ReportStatus.PENDING,
      },
    });
    if (pending.length === 0) {
      throw new BadRequestException(
        'Không còn báo cáo nào đang chờ xử lý cho đối tượng này',
      );
    }

    const isDismiss = dto.action === 'DISMISS';
    const note = dto.note?.trim() || null;
    const shouldLockOwner =
      dto.action === ReportAction.LOCK_USER ||
      (dto.targetType === ReportTargetType.POST &&
        !isDismiss &&
        Boolean(dto.lockOwner));

    if (!isDismiss && (!note || note.length < MIN_ACTION_NOTE_LENGTH)) {
      throw new BadRequestException(
        `Vui lòng nhập lý do xử lý tối thiểu ${MIN_ACTION_NOTE_LENGTH} ký tự (gửi kèm thông báo cho người vi phạm)`,
      );
    }

    const ownerId = pending[0].targetOwnerId;
    const action = isDismiss ? ReportAction.NONE : (dto.action as ReportAction);

    // 1) Áp dụng hình thức xử lý lên đối tượng vi phạm.
    if (action === ReportAction.HIDE_POST) {
      await this.adminPostsService.hidePost(adminUser, dto.targetId, {
        reason: note!,
      });
    } else if (action === ReportAction.REMOVE_POST) {
      await this.adminPostsService.removePost(adminUser, dto.targetId, {
        reason: note!,
      });
    }

    let ownerLocked = false;
    if (shouldLockOwner) {
      const owner = await this.userRepository.findOne({
        where: { id: ownerId },
      });
      if (owner?.isActive) {
        await this.usersService.lockUser(adminUser, ownerId, { reason: note! });
      }
      ownerLocked = true;
    }

    // Lưu cảnh cáo cho người vi phạm (họ xem lại ở màn hình "Cảnh cáo vi phạm").
    if (!isDismiss) {
      const warning = await this.recordWarning(
        adminUser,
        dto,
        pending,
        action,
        ownerLocked,
        note!,
      );
      if (action === ReportAction.WARN) {
        await this.sendWarning(adminUser, dto, ownerId, note!, warning?.id);
      }
      if (warning) {
        this.realtimeGateway?.emitToUser(ownerId, VIOLATION_WARNING_EVENT, {
          id: warning.id,
          action,
          postId: warning.postId ?? null,
        });
      }
    }

    // 2) Đóng toàn bộ báo cáo đang chờ của đối tượng này.
    const now = new Date();
    await this.reportRepository.update(
      { id: In(pending.map((report) => report.id)) },
      {
        status: isDismiss ? ReportStatus.DISMISSED : ReportStatus.RESOLVED,
        action,
        ownerLocked,
        resolutionNote: note,
        resolvedById: adminUser.id,
        resolvedAt: now,
      },
    );

    // 3) Báo kết quả cho người đã báo cáo (không lộ ghi chú nội bộ).
    await this.notifyReporters(
      adminUser,
      dto.targetType,
      pending,
      action,
      ownerLocked,
    );

    void this.broadcastPendingCount();

    return this.getCaseDetail({
      targetType: dto.targetType,
      targetId: dto.targetId,
    });
  }

  private async recordWarning(
    adminUser: AuthenticatedUser,
    dto: ResolveReportCaseDto,
    pending: Report[],
    action: ReportAction,
    accountLocked: boolean,
    note: string,
  ) {
    try {
      let postExcerpt: string | null = null;
      if (dto.targetType === ReportTargetType.POST) {
        const post = await this.postRepository.findOne({
          select: { id: true, content: true },
          where: { id: dto.targetId },
          withDeleted: true,
        });
        postExcerpt = toWarningExcerpt(post?.content);
      }
      return await this.violationWarningsService.create({
        userId: pending[0].targetOwnerId,
        targetType: dto.targetType,
        postId: dto.targetType === ReportTargetType.POST ? dto.targetId : null,
        postExcerpt,
        action,
        accountLocked,
        reasons: pending.map((report) => report.reason),
        note,
        issuedById: adminUser.id,
      });
    } catch (err) {
      this.logger.warn(
        `Không thể lưu cảnh cáo vi phạm: ${(err as Error).message}`,
      );
      return null;
    }
  }

  /** Số vụ vi phạm đã bị xử lý của từng chủ sở hữu (dùng chung cho khiếu nại tài khoản). */
  async countViolationsByOwner(
    ownerIds: string[],
  ): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    const uniqueIds = [...new Set(ownerIds)];
    if (uniqueIds.length === 0) return result;
    const rows = await this.reportRepository
      .createQueryBuilder('report')
      .select('report.targetOwnerId', 'ownerId')
      .addSelect(
        `COUNT(DISTINCT (report."targetType" || ':' || report."targetId"))`,
        'count',
      )
      .where('report.targetOwnerId IN (:...ownerIds)', { ownerIds: uniqueIds })
      .andWhere('report.status = :resolved', {
        resolved: ReportStatus.RESOLVED,
      })
      .groupBy('report.targetOwnerId')
      .getRawMany<{ ownerId: string; count: string }>();
    for (const row of rows) {
      result.set(row.ownerId, Number(row.count) || 0);
    }
    return result;
  }

  private async sendWarning(
    adminUser: AuthenticatedUser,
    dto: ResolveReportCaseDto,
    ownerId: string,
    note: string,
    warningId?: string,
  ): Promise<void> {
    let subject = 'Tài khoản của bạn';
    const targetPath = warningId ? `/warnings?id=${warningId}` : '/warnings';
    if (dto.targetType === ReportTargetType.POST) {
      const post = await this.postRepository.findOne({
        where: { id: dto.targetId },
        withDeleted: true,
      });
      subject = `Bài viết ${summarizeExcerpt(post?.content)} của bạn`;
    }
    await this.notificationsService.createModerationNotice({
      recipientId: ownerId,
      actorId: adminUser.id,
      type: NotificationType.ACCOUNT_WARNED,
      title: 'Bạn nhận được cảnh cáo từ Quản trị viên',
      description: `${subject} bị báo cáo và được xác nhận có dấu hiệu vi phạm tiêu chuẩn cộng đồng. Lý do: ${note}. Nếu tiếp tục vi phạm, tài khoản có thể bị khóa.`,
      targetPath,
    });
  }

  private async notifyReporters(
    adminUser: AuthenticatedUser,
    targetType: ReportTargetType,
    reports: Report[],
    action: ReportAction,
    ownerLocked: boolean,
  ): Promise<void> {
    const reporterIds = [
      ...new Set(reports.map((report) => report.reporterId)),
    ];
    const targetLabel =
      targetType === ReportTargetType.POST ? 'bài viết' : 'tài khoản';
    const isDismiss = action === ReportAction.NONE;
    const actions = [ACTION_LABELS[action]];
    if (ownerLocked && action !== ReportAction.LOCK_USER) {
      actions.push(ACTION_LABELS[ReportAction.LOCK_USER]);
    }

    for (const reporterId of reporterIds) {
      try {
        await this.notificationsService.createModerationNotice({
          recipientId: reporterId,
          actorId: adminUser.id,
          type: isDismiss
            ? NotificationType.REPORT_DISMISSED
            : NotificationType.REPORT_RESOLVED,
          title: isDismiss
            ? `Báo cáo ${targetLabel} của bạn đã được xem xét`
            : `Báo cáo ${targetLabel} của bạn đã được xử lý`,
          description: isDismiss
            ? `Quản trị viên chưa phát hiện vi phạm tiêu chuẩn cộng đồng ở ${targetLabel} bạn báo cáo. Cảm ơn bạn đã góp phần giữ Lyora an toàn.`
            : `Cảm ơn bạn đã báo cáo. Quản trị viên đã ${actions.join(' và ')} đối với ${targetLabel} vi phạm.`,
          targetPath: null,
        });
      } catch (error) {
        this.logger.warn(
          `Không gửi được thông báo kết quả báo cáo cho ${reporterId}: ${(error as Error).message}`,
        );
      }
    }
  }

  private groupIntoCases(reports: Report[]): Report[][] {
    const groups = new Map<string, Report[]>();
    for (const report of reports) {
      const key = `${caseKey(report.targetType, report.targetId)}:${report.status}`;
      const list = groups.get(key) ?? [];
      list.push(report);
      groups.set(key, list);
    }
    return Array.from(groups.values()).sort((a, b) => {
      const aPending = a[0].status === ReportStatus.PENDING;
      const bPending = b[0].status === ReportStatus.PENDING;
      if (aPending !== bPending) return aPending ? -1 : 1;
      if (aPending) {
        if (b.length !== a.length) return b.length - a.length;
        return b[0].createdAt.getTime() - a[0].createdAt.getTime();
      }
      return (
        (b[0].resolvedAt?.getTime() ?? 0) - (a[0].resolvedAt?.getTime() ?? 0)
      );
    });
  }

  private async hydrateCases(
    groups: Report[][],
  ): Promise<AdminReportCaseResponse[]> {
    if (groups.length === 0) return [];

    const postIds = groups
      .filter((g) => g[0].targetType === ReportTargetType.POST)
      .map((g) => g[0].targetId);
    const ownerIds = [...new Set(groups.map((g) => g[0].targetOwnerId))];

    const [posts, owners, violationCounts] = await Promise.all([
      postIds.length > 0
        ? this.postRepository.find({
            where: { id: In(postIds) },
            withDeleted: true,
          })
        : Promise.resolve([] as Post[]),
      this.userRepository.find({ where: { id: In(ownerIds) } }),
      this.countViolationsByOwner(ownerIds),
    ]);
    const postMap = new Map(posts.map((post) => [post.id, post]));
    const ownerMap = new Map(owners.map((owner) => [owner.id, owner]));

    return groups.map((group) => {
      const head = group[0]; // báo cáo mới nhất (đã sắp xếp DESC)
      const oldest = group[group.length - 1];
      const reasonCounts = new Map<ReportReason, number>();
      for (const report of group) {
        reasonCounts.set(
          report.reason,
          (reasonCounts.get(report.reason) ?? 0) + 1,
        );
      }
      const latestWithDescription = group.find((r) => r.description?.trim());
      const post =
        head.targetType === ReportTargetType.POST
          ? postMap.get(head.targetId)
          : undefined;
      const owner = ownerMap.get(head.targetOwnerId);

      return {
        key: caseKey(head.targetType, head.targetId),
        targetType: head.targetType,
        targetId: head.targetId,
        status: head.status,
        reportCount: group.length,
        reasons: Array.from(reasonCounts.entries())
          .map(([reason, count]) => ({ reason, count }))
          .sort((a, b) => b.count - a.count),
        firstReportedAt: oldest.createdAt.toISOString(),
        latestReportedAt: head.createdAt.toISOString(),
        latestDescription: latestWithDescription?.description ?? null,
        owner: owner ? this.toTargetUserInfo(owner) : null,
        post: post ? this.toTargetPostInfo(post) : null,
        ownerViolationCount: violationCounts.get(head.targetOwnerId) ?? 0,
        resolution:
          head.status === ReportStatus.PENDING
            ? null
            : {
                action: head.action ?? null,
                ownerLocked: Boolean(head.ownerLocked),
                note: head.resolutionNote ?? null,
                resolvedAt: head.resolvedAt
                  ? head.resolvedAt.toISOString()
                  : null,
                resolvedBy: toUserSummary(head.resolvedBy),
              },
      };
    });
  }

  private toTargetUserInfo(user: User): ReportTargetUserInfo {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      avatarUrl: user.avatarUrl ?? null,
      isActive: user.isActive,
      lockReason: user.lockReason ?? null,
      lockedAt: user.lockedAt ? user.lockedAt.toISOString() : null,
    };
  }

  private toTargetPostInfo(post: Post): ReportTargetPostInfo {
    return {
      id: post.id,
      content: post.content ?? '',
      media: Array.isArray(post.media) ? post.media : [],
      visibility: post.visibility,
      moderationStatus: post.moderationStatus,
      moderationReason: post.moderationReason ?? null,
      isDeleted: Boolean(post.deletedAt),
      isSharedPost: Boolean(post.sharedPostId),
      createdAt: post.createdAt.toISOString(),
    };
  }

  private toMyReport(report: Report): MyReportResponse {
    return {
      id: report.id,
      targetType: report.targetType,
      targetId: report.targetId,
      reason: report.reason,
      description: report.description ?? null,
      status: report.status,
      action: report.action ?? null,
      ownerLocked: Boolean(report.ownerLocked),
      resolutionNote: null,
      createdAt: report.createdAt.toISOString(),
      resolvedAt: report.resolvedAt ? report.resolvedAt.toISOString() : null,
    };
  }

  private toAdminReportItem(report: Report): AdminReportItemResponse {
    return {
      ...this.toMyReport(report),
      resolutionNote: report.resolutionNote ?? null,
      reporter: toUserSummary(report.reporter, true) ?? {
        id: report.reporterId,
        fullName: 'Người dùng',
        avatarUrl: null,
      },
      resolvedBy: toUserSummary(report.resolvedBy),
    };
  }
}
