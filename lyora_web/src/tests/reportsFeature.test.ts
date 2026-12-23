import { describe, expect, it, vi } from 'vitest';
import {
  getReportReasonOptions,
  REPORT_ACTION_LABELS,
  REPORT_REASON_LABELS,
  normalizePendingCount,
  reportKeys,
  ReportService,
  type IReportRepository,
} from '@/features/reports';
import { ROUTES } from '@/routes/paths';
import { ADMIN_NAV_GROUPS } from '@/ui/admin/adminNav';

function createMockRepo(overrides: Partial<IReportRepository> = {}): IReportRepository {
  return {
    createReport: vi.fn(),
    getAdminCases: vi.fn(),
    getAdminCaseDetail: vi.fn(),
    resolveAdminCase: vi.fn(),
    getAdminStatistics: vi.fn(),
    submitAccountAppeal: vi.fn(),
    getLatestAccountAppeal: vi.fn(),
    getAdminAccountAppeals: vi.fn(),
    approveAccountAppeal: vi.fn(),
    rejectAccountAppeal: vi.fn(),
    getAdminPendingCount: vi.fn(),
    getViolationWarnings: vi.fn(),
    getViolationWarningUnreadCount: vi.fn(),
    markViolationWarningRead: vi.fn(),
    markAllViolationWarningsRead: vi.fn(),
    ...overrides,
  };
}

describe('Báo cáo vi phạm & khiếu nại tài khoản', () => {
  it('lọc lý do báo cáo phù hợp từng loại đối tượng', () => {
    const postReasons = getReportReasonOptions('POST').map((o) => o.value);
    const userReasons = getReportReasonOptions('USER').map((o) => o.value);

    expect(postReasons).toContain('MISINFORMATION');
    expect(postReasons).not.toContain('IMPERSONATION');
    expect(userReasons).toContain('IMPERSONATION');
    expect(userReasons).not.toContain('MISINFORMATION');
    expect(postReasons).toContain('OTHER');
    expect(userReasons).toContain('OTHER');
    expect(REPORT_REASON_LABELS.SPAM).toBe('Spam / quảng cáo');
    expect(REPORT_ACTION_LABELS.LOCK_USER).toBe('Khóa tài khoản');
  });

  it('reportKeys ổn định cho cache admin', () => {
    expect(reportKeys.admin()).toEqual(['reports', 'admin']);
    expect(reportKeys.adminCase('POST', 'p1')).toEqual(['reports', 'admin', 'case', 'POST', 'p1']);
    expect(reportKeys.adminStatistics()).toEqual(['reports', 'admin', 'statistics']);
  });

  it('ReportService gộp danh sách vụ báo cáo kèm meta phân trang', async () => {
    const meta = {
      page: 1,
      limit: 10,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    };
    const repo = createMockRepo({
      getAdminCases: vi.fn().mockResolvedValue({
        success: true,
        data: [{ key: 'POST:p1', targetType: 'POST', targetId: 'p1', reportCount: 2 }],
        meta,
      }),
    });
    const service = new ReportService(repo);

    const result = await service.getAdminCases({ targetType: 'POST', status: 'PENDING' });

    expect(repo.getAdminCases).toHaveBeenCalledWith({ targetType: 'POST', status: 'PENDING' });
    expect(result.items).toHaveLength(1);
    expect(result.meta).toEqual(meta);
  });

  it('ReportService trả null khi tài khoản chưa từng gửi khiếu nại', async () => {
    const repo = createMockRepo({
      getLatestAccountAppeal: vi.fn().mockResolvedValue({ success: true, data: null }),
    });
    const service = new ReportService(repo);

    await expect(
      service.getLatestAccountAppeal({ email: 'a@lyora.vn', password: 'x' }),
    ).resolves.toBeNull();
  });

  it('trang admin "Báo cáo & Kiểm duyệt" đã được bật trên sidebar', () => {
    const item = ADMIN_NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === 'moderation');
    expect(item?.path).toBe(ROUTES.ADMIN.REPORTS);
    expect(item?.implemented).toBe(true);
  });

  it('chuẩn hóa số việc chờ xử lý cho badge sidebar (REST và realtime)', async () => {
    expect(normalizePendingCount({ posts: 2, users: '1', appeals: 3 })).toEqual({
      posts: 2,
      users: 1,
      appeals: 3,
      total: 6,
    });
    expect(normalizePendingCount(null)).toEqual({ posts: 0, users: 0, appeals: 0, total: 0 });

    const repo = createMockRepo({
      getAdminPendingCount: vi.fn().mockResolvedValue({
        success: true,
        data: { posts: 4, users: 0, appeals: 1, total: 5 },
      }),
    });
    await expect(new ReportService(repo).getAdminPendingCount()).resolves.toEqual({
      posts: 4,
      users: 0,
      appeals: 1,
      total: 5,
    });
  });

  it('lấy danh sách cảnh cáo vi phạm của tác giả kèm phân trang và lọc chưa đọc', async () => {
    const warning = {
      id: 'w1',
      targetType: 'POST',
      action: 'WARN',
      accountLocked: false,
      reasons: ['SPAM'],
      note: 'Quảng cáo lặp lại',
      isRead: false,
      readAt: null,
      createdAt: '2026-12-23T00:00:00.000Z',
      post: { id: 'p1', excerpt: 'Mua ngay', moderationStatus: 'ACTIVE', isAvailable: true },
    };
    const getViolationWarnings = vi.fn().mockResolvedValue({
      success: true,
      data: [warning],
      meta: { page: 1, limit: 10, totalItems: 1, totalPages: 1, hasNextPage: false, hasPrevPage: false },
    });
    const service = new ReportService(
      createMockRepo({
        getViolationWarnings,
        getViolationWarningUnreadCount: vi
          .fn()
          .mockResolvedValue({ success: true, data: { unreadCount: 3 } }),
      }),
    );

    const result = await service.getViolationWarnings({ status: 'UNREAD', page: 1 });
    expect(getViolationWarnings).toHaveBeenCalledWith({ status: 'UNREAD', page: 1 });
    expect(result.items).toHaveLength(1);
    expect(result.meta.totalItems).toBe(1);
    await expect(service.getViolationWarningUnreadCount()).resolves.toBe(3);
    expect(reportKeys.warningList({ status: 'UNREAD' })).toEqual([
      'reports',
      'warnings',
      'list',
      { status: 'UNREAD' },
    ]);
  });
});
