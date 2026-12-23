import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserRole } from '../../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { NotificationType } from '../../notifications/entities/notification.entity';
import { PostModerationStatus } from '../../posts/enums/post.enums';
import {
  AccountAppealStatus,
  ReportAction,
  ReportReason,
  ReportStatus,
  ReportTargetType,
} from '../enums/report.enums';
import { AccountAppealsService } from './account-appeals.service';
import { ReportsService } from './reports.service';

const reporter: AuthenticatedUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'reporter@lyora.vn',
  role: UserRole.CLIENT,
};
const admin: AuthenticatedUser = {
  id: '99999999-9999-4999-8999-999999999999',
  email: 'admin@lyora.vn',
  role: UserRole.ADMIN,
};
const AUTHOR_ID = '22222222-2222-4222-8222-222222222222';
const POST_ID = '33333333-3333-4333-8333-333333333333';

function createRepoMock() {
  return {
    findOne: jest.fn(),
    find: jest.fn().mockResolvedValue([]),
    findAndCount: jest.fn(),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn((v: unknown) => v),
    save: jest.fn((v: Record<string, unknown>) =>
      Promise.resolve({
        id: 'generated-id',
        createdAt: new Date('2026-12-16T00:00:00Z'),
        ...v,
      }),
    ),
    update: jest.fn().mockResolvedValue(undefined),
    createQueryBuilder: jest.fn(() => {
      const qb: Record<string, jest.Mock> = {};
      for (const m of [
        'select',
        'addSelect',
        'where',
        'andWhere',
        'groupBy',
        'leftJoinAndSelect',
        'innerJoinAndSelect',
        'orderBy',
        'skip',
        'take',
      ]) {
        qb[m] = jest.fn(() => qb);
      }
      qb.getRawMany = jest.fn().mockResolvedValue([]);
      qb.getMany = jest.fn().mockResolvedValue([]);
      qb.getManyAndCount = jest.fn().mockResolvedValue([[], 0]);
      return qb;
    }),
  };
}

function setup() {
  const reportRepo = createRepoMock();
  const appealRepo = createRepoMock();
  const postRepo = createRepoMock();
  const userRepo = createRepoMock();
  const postsService = { findOne: jest.fn() };
  const adminPostsService = {
    hidePost: jest.fn().mockResolvedValue(undefined),
    removePost: jest.fn().mockResolvedValue(undefined),
  };
  const usersService = {
    lockUser: jest.fn().mockResolvedValue(undefined),
    unlockUser: jest.fn().mockResolvedValue(undefined),
    findByEmail: jest.fn(),
  };
  const notificationsService = {
    createModerationNotice: jest.fn().mockResolvedValue(undefined),
  };
  const violationWarningsService = {
    create: jest.fn((v: Record<string, unknown>) =>
      Promise.resolve({ id: 'warning-1', ...v }),
    ),
  };
  const realtimeGateway = {
    emitToAdmins: jest.fn(),
    emitToUser: jest.fn(),
  };

  const reportsService = new ReportsService(
    reportRepo as never,
    appealRepo as never,
    postRepo as never,
    userRepo as never,
    postsService as never,
    adminPostsService as never,
    usersService as never,
    notificationsService as never,
    violationWarningsService as never,
    realtimeGateway as never,
  );
  const appealsService = new AccountAppealsService(
    appealRepo as never,
    userRepo as never,
    usersService as never,
    reportsService,
    notificationsService as never,
  );

  return {
    reportRepo,
    appealRepo,
    postRepo,
    userRepo,
    postsService,
    adminPostsService,
    usersService,
    notificationsService,
    violationWarningsService,
    realtimeGateway,
    reportsService,
    appealsService,
  };
}

describe('ReportsService', () => {
  it('tạo báo cáo bài viết và lưu tác giả là chủ sở hữu', async () => {
    const ctx = setup();
    ctx.postsService.findOne.mockResolvedValue({
      id: POST_ID,
      author: { id: AUTHOR_ID },
      moderationStatus: PostModerationStatus.ACTIVE,
    });
    ctx.reportRepo.findOne.mockResolvedValue(null);

    const result = await ctx.reportsService.createReport(reporter, {
      targetType: ReportTargetType.POST,
      targetId: POST_ID,
      reason: ReportReason.SPAM,
    });

    expect(ctx.postsService.findOne).toHaveBeenCalledWith(reporter, POST_ID);
    expect(ctx.reportRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        reporterId: reporter.id,
        targetOwnerId: AUTHOR_ID,
        status: ReportStatus.PENDING,
      }),
    );
    expect(result.status).toBe(ReportStatus.PENDING);
  });

  it('không cho báo cáo bài viết của chính mình', async () => {
    const ctx = setup();
    ctx.postsService.findOne.mockResolvedValue({
      id: POST_ID,
      author: { id: reporter.id },
      moderationStatus: PostModerationStatus.ACTIVE,
    });

    await expect(
      ctx.reportsService.createReport(reporter, {
        targetType: ReportTargetType.POST,
        targetId: POST_ID,
        reason: ReportReason.SPAM,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('không cho báo cáo trùng khi báo cáo cũ còn chờ xử lý', async () => {
    const ctx = setup();
    ctx.userRepo.findOne.mockResolvedValue({
      id: AUTHOR_ID,
      role: UserRole.CLIENT,
      isActive: true,
    });
    ctx.reportRepo.findOne.mockResolvedValue({ id: 'old-report' });

    await expect(
      ctx.reportsService.createReport(reporter, {
        targetType: ReportTargetType.USER,
        targetId: AUTHOR_ID,
        reason: ReportReason.IMPERSONATION,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('không cho báo cáo tài khoản quản trị viên', async () => {
    const ctx = setup();
    ctx.userRepo.findOne.mockResolvedValue({
      id: AUTHOR_ID,
      role: UserRole.ADMIN,
      isActive: true,
    });

    await expect(
      ctx.reportsService.createReport(reporter, {
        targetType: ReportTargetType.USER,
        targetId: AUTHOR_ID,
        reason: ReportReason.HARASSMENT,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('bắt buộc mô tả khi chọn lý do khác', async () => {
    const ctx = setup();
    ctx.userRepo.findOne.mockResolvedValue({
      id: AUTHOR_ID,
      role: UserRole.CLIENT,
      isActive: true,
    });
    ctx.reportRepo.findOne.mockResolvedValue(null);

    await expect(
      ctx.reportsService.createReport(reporter, {
        targetType: ReportTargetType.USER,
        targetId: AUTHOR_ID,
        reason: ReportReason.OTHER,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('ẩn bài viết, khóa tác giả và báo kết quả cho từng người báo cáo', async () => {
    const ctx = setup();
    const pending = [
      {
        id: 'r1',
        reporterId: 'reporter-a',
        targetType: ReportTargetType.POST,
        targetId: POST_ID,
        targetOwnerId: AUTHOR_ID,
        reason: ReportReason.SCAM,
        status: ReportStatus.PENDING,
      },
      {
        id: 'r2',
        reporterId: 'reporter-b',
        targetType: ReportTargetType.POST,
        targetId: POST_ID,
        targetOwnerId: AUTHOR_ID,
        reason: ReportReason.SCAM,
        status: ReportStatus.PENDING,
      },
    ];
    ctx.reportRepo.find.mockResolvedValueOnce(pending);
    ctx.userRepo.findOne.mockResolvedValue({ id: AUTHOR_ID, isActive: true });
    const spyDetail = jest
      .spyOn(ctx.reportsService, 'getCaseDetail')
      .mockResolvedValue({} as never);

    await ctx.reportsService.resolveCase(admin, {
      targetType: ReportTargetType.POST,
      targetId: POST_ID,
      action: ReportAction.HIDE_POST,
      note: 'Nội dung lừa đảo chiếm đoạt tài sản',
      lockOwner: true,
    });

    expect(ctx.adminPostsService.hidePost).toHaveBeenCalledWith(
      admin,
      POST_ID,
      {
        reason: 'Nội dung lừa đảo chiếm đoạt tài sản',
      },
    );
    expect(ctx.usersService.lockUser).toHaveBeenCalledWith(admin, AUTHOR_ID, {
      reason: 'Nội dung lừa đảo chiếm đoạt tài sản',
    });
    expect(ctx.reportRepo.update).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        status: ReportStatus.RESOLVED,
        action: ReportAction.HIDE_POST,
        ownerLocked: true,
        resolvedById: admin.id,
      }),
    );
    expect(
      ctx.notificationsService.createModerationNotice,
    ).toHaveBeenCalledTimes(2);
    expect(
      ctx.notificationsService.createModerationNotice,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: 'reporter-a',
        type: NotificationType.REPORT_RESOLVED,
      }),
    );
    expect(spyDetail).toHaveBeenCalled();
    expect(ctx.violationWarningsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: AUTHOR_ID,
        postId: POST_ID,
        action: ReportAction.HIDE_POST,
        accountLocked: true,
        reasons: [ReportReason.SCAM, ReportReason.SCAM],
      }),
    );
    expect(ctx.realtimeGateway.emitToUser).toHaveBeenCalledWith(
      AUTHOR_ID,
      'violation.warning.created',
      expect.objectContaining({ id: 'warning-1', postId: POST_ID }),
    );
  });

  it('cảnh cáo tác giả: lưu cảnh cáo và thông báo dẫn tới màn hình cảnh cáo', async () => {
    const ctx = setup();
    ctx.reportRepo.find.mockResolvedValueOnce([
      {
        id: 'r1',
        reporterId: 'reporter-a',
        targetType: ReportTargetType.POST,
        targetId: POST_ID,
        targetOwnerId: AUTHOR_ID,
        reason: ReportReason.SPAM,
        status: ReportStatus.PENDING,
      },
    ]);
    ctx.postRepo.findOne.mockResolvedValue({
      id: POST_ID,
      content: 'Mua ngay',
    });
    jest
      .spyOn(ctx.reportsService, 'getCaseDetail')
      .mockResolvedValue({} as never);

    await ctx.reportsService.resolveCase(admin, {
      targetType: ReportTargetType.POST,
      targetId: POST_ID,
      action: ReportAction.WARN,
      note: 'Đăng quảng cáo nhiều lần',
    });

    expect(ctx.adminPostsService.hidePost).not.toHaveBeenCalled();
    expect(ctx.violationWarningsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        action: ReportAction.WARN,
        postExcerpt: 'Mua ngay',
        accountLocked: false,
      }),
    );
    expect(
      ctx.notificationsService.createModerationNotice,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: AUTHOR_ID,
        type: NotificationType.ACCOUNT_WARNED,
        targetPath: '/warnings?id=warning-1',
      }),
    );
  });

  it('báo cáo mới: thông báo cho từng quản trị viên và cập nhật số việc chờ realtime', async () => {
    const ctx = setup();
    ctx.postsService.findOne.mockResolvedValue({
      id: POST_ID,
      content: 'Bài viết bị báo cáo',
      author: { id: AUTHOR_ID, fullName: 'Tác Giả' },
      moderationStatus: PostModerationStatus.ACTIVE,
    });
    ctx.reportRepo.findOne.mockResolvedValue(null);
    ctx.userRepo.findOne.mockResolvedValue({
      id: reporter.id,
      fullName: 'Người Báo',
    });
    ctx.userRepo.find.mockResolvedValue([{ id: 'admin-1' }, { id: 'admin-2' }]);

    await ctx.reportsService.createReport(reporter, {
      targetType: ReportTargetType.POST,
      targetId: POST_ID,
      reason: ReportReason.SPAM,
    });
    await new Promise((resolve) => setImmediate(resolve));

    expect(
      ctx.notificationsService.createModerationNotice,
    ).toHaveBeenCalledTimes(2);
    expect(
      ctx.notificationsService.createModerationNotice,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: 'admin-1',
        type: NotificationType.REPORT_SUBMITTED,
        targetPath: '/admin/reports?tab=posts',
      }),
    );
    expect(ctx.realtimeGateway.emitToAdmins).toHaveBeenCalledWith(
      'moderation.pending.updated',
      { posts: 0, users: 0, appeals: 0, total: 0 },
    );
  });

  it('bỏ qua báo cáo không cần ghi chú và không động vào bài viết', async () => {
    const ctx = setup();
    ctx.reportRepo.find.mockResolvedValueOnce([
      {
        id: 'r1',
        reporterId: 'reporter-a',
        targetType: ReportTargetType.USER,
        targetId: AUTHOR_ID,
        targetOwnerId: AUTHOR_ID,
        status: ReportStatus.PENDING,
      },
    ]);
    jest
      .spyOn(ctx.reportsService, 'getCaseDetail')
      .mockResolvedValue({} as never);

    await ctx.reportsService.resolveCase(admin, {
      targetType: ReportTargetType.USER,
      targetId: AUTHOR_ID,
      action: 'DISMISS',
    });

    expect(ctx.usersService.lockUser).not.toHaveBeenCalled();
    expect(ctx.reportRepo.update).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        status: ReportStatus.DISMISSED,
        action: ReportAction.NONE,
      }),
    );
    expect(
      ctx.notificationsService.createModerationNotice,
    ).toHaveBeenCalledWith(
      expect.objectContaining({ type: NotificationType.REPORT_DISMISSED }),
    );
  });

  it('từ chối hình thức xử lý không phù hợp với loại đối tượng', async () => {
    const ctx = setup();
    await expect(
      ctx.reportsService.resolveCase(admin, {
        targetType: ReportTargetType.USER,
        targetId: AUTHOR_ID,
        action: ReportAction.HIDE_POST,
        note: 'Không hợp lệ với tài khoản',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('bắt buộc lý do khi xử lý vi phạm', async () => {
    const ctx = setup();
    ctx.reportRepo.find.mockResolvedValueOnce([
      {
        id: 'r1',
        reporterId: 'reporter-a',
        targetType: ReportTargetType.USER,
        targetId: AUTHOR_ID,
        targetOwnerId: AUTHOR_ID,
        status: ReportStatus.PENDING,
      },
    ]);
    await expect(
      ctx.reportsService.resolveCase(admin, {
        targetType: ReportTargetType.USER,
        targetId: AUTHOR_ID,
        action: ReportAction.LOCK_USER,
        note: 'ngắn',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(ctx.usersService.lockUser).not.toHaveBeenCalled();
  });
});

describe('AccountAppealsService', () => {
  const credentials = { email: 'locked@lyora.vn', password: 'Secret123!' };

  it('sai mật khẩu thì không cho gửi khiếu nại', async () => {
    const ctx = setup();
    ctx.usersService.findByEmail.mockResolvedValue({
      id: AUTHOR_ID,
      isActive: false,
      passwordHash: await bcrypt.hash('another', 4),
    });

    await expect(
      ctx.appealsService.submit({
        ...credentials,
        reason: 'Tôi không vi phạm, xin xem xét lại giúp tôi',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('tài khoản đang hoạt động thì không cần khiếu nại', async () => {
    const ctx = setup();
    ctx.usersService.findByEmail.mockResolvedValue({
      id: AUTHOR_ID,
      isActive: true,
      passwordHash: await bcrypt.hash(credentials.password, 4),
    });

    await expect(
      ctx.appealsService.getLatest(credentials),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('gửi khiếu nại kèm lý do khóa hiện tại', async () => {
    const ctx = setup();
    const lockedAt = new Date('2026-12-10T00:00:00Z');
    ctx.usersService.findByEmail.mockResolvedValue({
      id: AUTHOR_ID,
      isActive: false,
      lockReason: 'Spam liên tục',
      lockedAt,
      passwordHash: await bcrypt.hash(credentials.password, 4),
    });
    ctx.appealRepo.findOne.mockResolvedValue(null);

    const result = await ctx.appealsService.submit({
      ...credentials,
      reason: 'Tôi không vi phạm, xin xem xét lại giúp tôi',
    });

    expect(ctx.appealRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: AUTHOR_ID,
        lockReasonSnapshot: 'Spam liên tục',
        lockedAtSnapshot: lockedAt,
        status: AccountAppealStatus.PENDING,
      }),
    );
    expect(result.status).toBe(AccountAppealStatus.PENDING);
  });

  it('chấp nhận khiếu nại thì mở khóa tài khoản', async () => {
    const ctx = setup();
    const appeal = {
      id: 'appeal-1',
      userId: AUTHOR_ID,
      status: AccountAppealStatus.PENDING,
    };
    ctx.appealRepo.findOne.mockResolvedValueOnce(appeal).mockResolvedValueOnce({
      ...appeal,
      status: AccountAppealStatus.APPROVED,
      reason: 'x',
      createdAt: new Date(),
      resolvedAt: new Date(),
      user: {
        id: AUTHOR_ID,
        fullName: 'A',
        email: 'a@lyora.vn',
        isActive: true,
      },
    });

    const result = await ctx.appealsService.approve(admin, 'appeal-1', {});

    expect(ctx.usersService.unlockUser).toHaveBeenCalledWith(admin, AUTHOR_ID);
    expect(result.status).toBe(AccountAppealStatus.APPROVED);
    expect(
      ctx.notificationsService.createModerationNotice,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NotificationType.ACCOUNT_APPEAL_APPROVED,
      }),
    );
  });

  it('không xử lý lại khiếu nại đã đóng', async () => {
    const ctx = setup();
    ctx.appealRepo.findOne.mockResolvedValue({
      id: 'appeal-1',
      userId: AUTHOR_ID,
      status: AccountAppealStatus.REJECTED,
    });
    await expect(
      ctx.appealsService.reject(admin, 'appeal-1', {
        note: 'Đã xem xét trước đó',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
