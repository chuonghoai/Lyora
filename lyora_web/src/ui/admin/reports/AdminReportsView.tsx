import React from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  EmptyState,
  ErrorState,
  formatDateTime,
  formatRelativeTime,
  HorizontalScrollTabs,
  LoadingState,
} from '@/core';
import {
  getReportReasonOptions,
  type AccountAppealStatus,
  type ReportReason,
  type ReportStatus,
} from '@/features/reports';
import { getAdminUserDetailPath, ROUTES } from '@/routes/paths';
import { RefreshIcon, SearchIcon } from '../components/AdminIcons';
import { AdminAccountAppealActionModal } from './AdminAccountAppealActionModal';
import { AdminReportCaseModal } from './AdminReportCaseModal';
import { useAdminReportsController, type AdminReportsTab } from './admin-reports.controller';
import { describeResolution, excerpt, ReasonChips, StatusChip, UserAvatar } from './reportUi';

const APPEAL_STATUS_META: Record<AccountAppealStatus, { label: string; className: string }> = {
  PENDING: { label: 'Chờ xem xét', className: 'bg-warning/10 text-warning' },
  APPROVED: { label: 'Đã mở khóa', className: 'bg-success/10 text-success' },
  REJECTED: { label: 'Đã từ chối', className: 'bg-error/10 text-error' },
};

const TABS: Array<{ id: AdminReportsTab; label: string }> = [
  { id: 'posts', label: 'Báo cáo bài viết' },
  { id: 'users', label: 'Báo cáo tài khoản' },
  { id: 'account-appeals', label: 'Khiếu nại tài khoản' },
];

export const AdminReportsView: React.FC = () => {
  const controller = useAdminReportsController();
  const stats = controller.statistics;

  const tabBadge: Record<AdminReportsTab, number> = {
    posts: stats?.pendingPostCases ?? 0,
    users: stats?.pendingUserCases ?? 0,
    'account-appeals': stats?.pendingAccountAppeals ?? 0,
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-border px-0 md:px-5 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Báo cáo & Kiểm duyệt</h1>
          <p className="text-sm text-muted">
            Xử lý báo cáo vi phạm từ cộng đồng và xem xét khiếu nại của tài khoản bị khóa.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={controller.handleRefresh}
          disabled={controller.isFetching}
          className="h-9 px-3.5 text-xs shrink-0"
        >
          <RefreshIcon className="w-3.5 h-3.5" />
          <span>Làm mới</span>
        </Button>
      </header>

      <section aria-label="Thống kê báo cáo" className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-0 md:px-5">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted">Bài viết chờ xử lý</p>
          <p className="mt-1 text-2xl font-bold text-warning tabular-nums">
            {stats ? stats.pendingPostCases.toLocaleString('vi-VN') : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted">Mỗi bài tính một lần dù nhiều người báo cáo</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted">Tài khoản chờ xử lý</p>
          <p className="mt-1 text-2xl font-bold text-warning tabular-nums">
            {stats ? stats.pendingUserCases.toLocaleString('vi-VN') : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted tabular-nums">
            {stats ? `Tổng ${stats.pendingReports.toLocaleString('vi-VN')} lượt báo cáo đang chờ` : ''}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted">Khiếu nại tài khoản</p>
          <p className="mt-1 text-2xl font-bold text-primary tabular-nums">
            {stats ? stats.pendingAccountAppeals.toLocaleString('vi-VN') : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted">Tài khoản bị khóa xin xem xét lại</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted">Đã xử lý 7 ngày qua</p>
          <p className="mt-1 text-2xl font-bold text-success tabular-nums">
            {stats ? stats.resolvedLast7Days.toLocaleString('vi-VN') : '—'}
          </p>
          <Link
            to={`${ROUTES.ADMIN.POSTS}?tab=appeals`}
            className="mt-1 inline-block text-[11px] font-semibold text-primary hover:underline"
          >
            Xem khiếu nại bài viết bị ẩn →
          </Link>
        </div>
      </section>

      <section className="mx-0 md:mx-5 rounded-2xl border border-border bg-card overflow-hidden">
        <HorizontalScrollTabs
          role="tablist"
          ariaLabel="Loại báo cáo"
          activeKey={controller.activeTab}
          className="border-b border-border"
          navClassName="flex gap-1 px-3 pt-2"
        >
          {TABS.map((tab) => {
            const selected = controller.activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => controller.handleSelectTab(tab.id)}
                className={`relative inline-flex shrink-0 items-center gap-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  selected ? 'text-primary' : 'text-muted hover:text-foreground'
                }`}
              >
                <span>{tab.label}</span>
                {tabBadge[tab.id] > 0 && (
                  <span className="rounded-full bg-error px-1.5 py-0.5 text-[10px] font-bold leading-none text-on-primary tabular-nums">
                    {tabBadge[tab.id]}
                  </span>
                )}
                {selected && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary" />}
              </button>
            );
          })}
        </HorizontalScrollTabs>

        <div className="flex flex-wrap items-center gap-2.5 border-b border-border p-4 bg-background/40">
          <div className="relative flex-1 min-w-[220px]">
            <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={controller.searchInput}
              onChange={(event) => controller.setSearchInput(event.target.value)}
              placeholder={
                controller.isAppealsTab
                  ? 'Tìm theo tên, email hoặc nội dung khiếu nại...'
                  : 'Tìm theo tên, email, nội dung bài viết hoặc mô tả...'
              }
              className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-base md:text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          {controller.isAppealsTab ? (
            <select
              aria-label="Lọc trạng thái khiếu nại"
              value={controller.appealStatusFilter}
              onChange={(event) =>
                controller.setAppealStatusFilter(event.target.value as 'ALL' | AccountAppealStatus)
              }
              className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
            >
              <option value="PENDING">Chờ xem xét</option>
              <option value="APPROVED">Đã mở khóa</option>
              <option value="REJECTED">Đã từ chối</option>
              <option value="ALL">Tất cả</option>
            </select>
          ) : (
            <>
              <select
                aria-label="Lọc trạng thái báo cáo"
                value={controller.statusFilter}
                onChange={(event) =>
                  controller.setStatusFilter(event.target.value as 'ALL' | ReportStatus)
                }
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="PENDING">Chờ xử lý</option>
                <option value="RESOLVED">Đã xử lý vi phạm</option>
                <option value="DISMISSED">Không vi phạm</option>
                <option value="ALL">Tất cả</option>
              </select>
              <select
                aria-label="Lọc theo lý do"
                value={controller.reasonFilter}
                onChange={(event) =>
                  controller.setReasonFilter(event.target.value as 'ALL' | ReportReason)
                }
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="ALL">Mọi lý do</option>
                {getReportReasonOptions(controller.targetType).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </>
          )}

          {controller.hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              onClick={controller.handleResetFilters}
              className="h-9 px-3 text-xs"
            >
              Đặt lại
            </Button>
          )}
        </div>

        {controller.isAppealsTab ? <AccountAppealsList controller={controller} /> : <ReportCasesList controller={controller} />}

        {controller.totalPages > 1 && (
          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted">
            <span className="tabular-nums">
              Trang {controller.page}/{controller.totalPages} · {controller.totalItems.toLocaleString('vi-VN')} mục
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={controller.page <= 1}
                onClick={() => controller.setPage(controller.page - 1)}
                className="h-8 px-3 text-xs"
              >
                Trang trước
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={controller.page >= controller.totalPages}
                onClick={() => controller.setPage(controller.page + 1)}
                className="h-8 px-3 text-xs"
              >
                Trang sau
              </Button>
            </div>
          </div>
        )}
      </section>

      <AdminReportCaseModal
        open={Boolean(controller.selectedCase)}
        detail={controller.caseDetail}
        isLoading={controller.isLoadingCaseDetail}
        isError={controller.isCaseDetailError}
        isResolving={controller.isResolving}
        onClose={controller.handleCloseCase}
        onResolve={controller.handleResolveCase}
      />

      <AdminAccountAppealActionModal
        action={controller.appealAction}
        isSubmitting={controller.isSubmittingAppealAction}
        onClose={() => controller.setAppealAction(null)}
        onSubmit={controller.handleSubmitAppealAction}
      />
    </div>
  );
};

const ReportCasesList: React.FC<{ controller: ReturnType<typeof useAdminReportsController> }> = ({
  controller,
}) => {
  if (controller.isLoadingCases) {
    return (
      <div className="p-6">
        <LoadingState variant="skeleton-list" count={4} label="Đang tải danh sách báo cáo..." />
      </div>
    );
  }
  if (controller.isCasesError) {
    return (
      <div className="p-6">
        <ErrorState
          compact
          title="Không thể tải danh sách báo cáo"
          description="Vui lòng thử làm mới dữ liệu."
          onRetry={controller.handleRefresh}
        />
      </div>
    );
  }
  if (controller.cases.length === 0) {
    return (
      <div className="p-6">
        <EmptyState
          compact
          title={controller.hasActiveFilters ? 'Không có báo cáo khớp bộ lọc' : 'Không có báo cáo nào đang chờ'}
          description={
            controller.hasActiveFilters
              ? 'Hãy điều chỉnh bộ lọc hoặc từ khóa tìm kiếm.'
              : 'Khi người dùng báo cáo vi phạm, danh sách sẽ xuất hiện tại đây.'
          }
        />
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {controller.cases.map((item) => (
        <li key={`${item.key}:${item.status}`} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start hover:bg-background/40 transition-colors">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip status={item.status} />
              <span className="rounded-full bg-error/10 px-2 py-0.5 text-[11px] font-bold text-error tabular-nums">
                {item.reportCount} báo cáo
              </span>
              <time className="text-[11px] text-muted" title={formatDateTime(item.latestReportedAt)}>
                Gần nhất {formatRelativeTime(item.latestReportedAt)}
              </time>
            </div>

            {item.targetType === 'POST' ? (
              <p className="text-sm text-foreground break-words">
                {item.post ? (
                  item.post.content ? (
                    excerpt(item.post.content)
                  ) : (
                    <span className="italic text-muted">
                      {item.post.media.length > 0 ? `(Bài viết có ${item.post.media.length} tệp đính kèm)` : '(Không có nội dung chữ)'}
                    </span>
                  )
                ) : (
                  <span className="italic text-muted">(Không tìm thấy bài viết)</span>
                )}
                {item.post?.isDeleted && (
                  <span className="ml-2 rounded-full bg-error/10 px-2 py-0.5 text-[11px] font-semibold text-error">Đã xóa</span>
                )}
                {item.post && !item.post.isDeleted && item.post.moderationStatus === 'HIDDEN' && (
                  <span className="ml-2 rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-semibold text-warning">Đang ẩn</span>
                )}
              </p>
            ) : null}

            {item.owner && (
              <div className="flex items-center gap-2 text-xs">
                <UserAvatar user={item.owner} size="sm" />
                <Link
                  to={getAdminUserDetailPath(item.owner.id)}
                  className="font-semibold text-foreground hover:text-primary hover:underline"
                >
                  {item.owner.fullName}
                </Link>
                <span className="text-muted truncate">{item.owner.email}</span>
                {!item.owner.isActive && (
                  <span className="rounded-full bg-error/10 px-2 py-0.5 text-[11px] font-semibold text-error">Đã khóa</span>
                )}
                {item.ownerViolationCount > 0 && (
                  <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-semibold text-warning tabular-nums">
                    {item.ownerViolationCount} lần vi phạm
                  </span>
                )}
              </div>
            )}

            <ReasonChips reasons={item.reasons} />
            {item.latestDescription && (
              <p className="text-xs text-muted italic break-words">“{excerpt(item.latestDescription, 140)}”</p>
            )}
            {item.resolution && (
              <p className="text-xs text-muted">
                <span className="font-semibold text-foreground">{describeResolution(item)}</span>
                {item.resolution.resolvedBy ? ` · ${item.resolution.resolvedBy.fullName}` : ''}
                {item.resolution.resolvedAt ? ` · ${formatRelativeTime(item.resolution.resolvedAt)}` : ''}
              </p>
            )}
          </div>

          <Button
            type="button"
            variant={item.status === 'PENDING' ? 'primary' : 'outline'}
            onClick={() => controller.handleOpenCase(item)}
            className="h-9 shrink-0 px-4 text-xs"
          >
            {item.status === 'PENDING' ? 'Xem & xử lý' : 'Xem chi tiết'}
          </Button>
        </li>
      ))}
    </ul>
  );
};

const AccountAppealsList: React.FC<{ controller: ReturnType<typeof useAdminReportsController> }> = ({
  controller,
}) => {
  if (controller.isLoadingAppeals) {
    return (
      <div className="p-6">
        <LoadingState variant="skeleton-list" count={4} label="Đang tải danh sách khiếu nại..." />
      </div>
    );
  }
  if (controller.isAppealsError) {
    return (
      <div className="p-6">
        <ErrorState
          compact
          title="Không thể tải danh sách khiếu nại"
          description="Vui lòng thử làm mới dữ liệu."
          onRetry={controller.handleRefresh}
        />
      </div>
    );
  }
  if (controller.appeals.length === 0) {
    return (
      <div className="p-6">
        <EmptyState
          compact
          title={controller.hasActiveFilters ? 'Không có khiếu nại khớp bộ lọc' : 'Không có khiếu nại nào đang chờ'}
          description="Người dùng bị khóa có thể gửi khiếu nại ngay tại màn hình đăng nhập."
        />
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {controller.appeals.map((appeal) => {
        const statusMeta = APPEAL_STATUS_META[appeal.status] ?? {
          label: appeal.status,
          className: 'bg-background text-muted border border-border',
        };
        return (
          <li key={appeal.id} className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar user={appeal.user} />
                <div className="min-w-0">
                  <Link
                    to={getAdminUserDetailPath(appeal.user.id)}
                    className="block truncate text-sm font-semibold text-foreground hover:text-primary hover:underline"
                  >
                    {appeal.user.fullName}
                  </Link>
                  <p className="truncate text-xs text-muted">{appeal.user.email}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className={`rounded-full px-2.5 py-0.5 font-semibold ${statusMeta.className}`}>
                  {statusMeta.label}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-semibold tabular-nums ${
                    appeal.violationCount > 0 ? 'bg-warning/10 text-warning' : 'bg-background text-muted border border-border'
                  }`}
                >
                  {appeal.violationCount} lần vi phạm đã xác nhận
                </span>
                <time className="text-muted" title={formatDateTime(appeal.createdAt)}>
                  Gửi {formatRelativeTime(appeal.createdAt)}
                </time>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-error/25 bg-error/5 p-3 space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-error">Lý do bị khóa</p>
                <p className="text-sm text-foreground whitespace-pre-line break-words">
                  {appeal.lockReasonSnapshot || appeal.user.lockReason || '(Không ghi lý do)'}
                </p>
                {appeal.lockedAtSnapshot && (
                  <p className="text-[11px] text-muted">Khóa lúc {formatDateTime(appeal.lockedAtSnapshot)}</p>
                )}
              </div>
              <div className="rounded-xl border border-border bg-background/50 p-3 space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Nội dung khiếu nại</p>
                <p className="text-sm text-foreground whitespace-pre-line break-words">{appeal.reason}</p>
              </div>
            </div>

            {appeal.status !== 'PENDING' ? (
              <p className="text-xs text-muted">
                {appeal.adminNote ? (
                  <>
                    <span className="font-semibold text-foreground">Phản hồi: </span>
                    {appeal.adminNote}
                    {' · '}
                  </>
                ) : null}
                {appeal.resolvedBy?.fullName ?? 'Quản trị viên'}
                {appeal.resolvedAt ? ` · ${formatDateTime(appeal.resolvedAt)}` : ''}
              </p>
            ) : (
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => controller.setAppealAction({ type: 'reject', appeal })}
                  className="h-9 px-4 text-xs"
                >
                  Từ chối
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => controller.setAppealAction({ type: 'approve', appeal })}
                  className="h-9 px-4 text-xs"
                >
                  Chấp nhận & mở khóa
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
};

export default AdminReportsView;
