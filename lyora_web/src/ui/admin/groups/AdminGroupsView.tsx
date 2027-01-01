import React from 'react';
import { Link } from 'react-router-dom';
import {
  AppImage,
  Button,
  ConfirmModal,
  EmptyState,
  ErrorState,
  formatDate,
  LoadingState,
} from '@/core';
import type {
  AdminGroupStatusFilter,
  GroupJoinPolicy,
  GroupPrivacy,
} from '@/features/groups';
import { getAdminUserDetailPath } from '@/routes/paths';
import {
  EyeIcon,
  FlagIcon,
  GlobeIcon,
  LockIcon,
  RefreshIcon,
  SearchIcon,
  TrashIcon,
  UnlockIcon,
} from '../components/AdminIcons';
import { AdminGroupActionModal } from './AdminGroupActionModal';
import { useAdminGroupsController } from './admin-groups.controller';

function getJoinPolicyLabel(policy: GroupJoinPolicy): string {
  if (policy === 'OPEN') return 'Tự do ra vào';
  if (policy === 'QUESTIONS_REQUIRED') return 'Trả lời câu hỏi';
  return 'Xét duyệt thủ công';
}

export const AdminGroupsView: React.FC = () => {
  const controller = useAdminGroupsController();
  const stats = controller.stats;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-border px-0 md:px-5 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Quản lý hội nhóm cộng đồng
          </h1>
          <p className="text-sm text-muted">
            Theo dõi hoạt động các hội nhóm, kiểm soát quy chế xét duyệt và xử lý nhóm vi phạm.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={controller.handleRefresh}
          disabled={controller.isFetchingList}
          className="h-9 px-3.5 text-xs shrink-0"
        >
          <RefreshIcon className="w-3.5 h-3.5" />
          <span>Làm mới</span>
        </Button>
      </header>

      {/* Flat Type-First KPI Strip */}
      <section aria-label="Thống kê hội nhóm" className="grid grid-cols-2 lg:grid-cols-5 gap-3 px-0 md:px-5">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted">Tổng hội nhóm</p>
          <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
            {stats ? stats.totalGroups.toLocaleString('vi-VN') : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted tabular-nums">
            {stats ? `${stats.groupsCreatedThisMonth} nhóm mới tháng này` : ''}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted">Đang hoạt động</p>
          <p className="mt-1 text-2xl font-bold text-success tabular-nums">
            {stats ? stats.activeGroups.toLocaleString('vi-VN') : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted tabular-nums">
            {stats ? `${stats.publicGroups} công khai · ${stats.privateGroups} riêng tư` : ''}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted">Đang tạm khóa</p>
          <p className="mt-1 text-2xl font-bold text-error tabular-nums">
            {stats ? stats.lockedGroups.toLocaleString('vi-VN') : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted tabular-nums">
            {stats
              ? `${stats.flaggedGroups.toLocaleString('vi-VN')} nhóm bị gắn cờ vi phạm`
              : 'Hạn chế tương tác mới'}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted">Nhóm bật kiểm duyệt</p>
          <p className="mt-1 text-2xl font-bold text-primary tabular-nums">
            {stats ? stats.moderationEnabledGroups.toLocaleString('vi-VN') : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted tabular-nums">
            {stats ? `${stats.totalMembers.toLocaleString('vi-VN')} lượt tham gia` : ''}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 col-span-2 lg:col-span-1">
          <p className="text-xs font-medium text-muted">Bài chờ duyệt nhóm</p>
          <p className="mt-1 text-2xl font-bold text-warning tabular-nums">
            {stats ? stats.pendingGroupPostsCount.toLocaleString('vi-VN') : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted tabular-nums">
            {stats ? `${stats.totalGroupPosts.toLocaleString('vi-VN')} tổng bài nhóm` : ''}
          </p>
        </div>
      </section>

      {/* Filter Bar + Table */}
      <section className="mx-0 md:mx-5 rounded-2xl border border-border bg-card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-border p-4 bg-background/40">
          <div className="relative flex-1 min-w-[220px]">
            <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={controller.searchInput}
              onChange={(e) => controller.handleSearchChange(e.target.value)}
              placeholder="Tìm theo tên nhóm, mô tả hoặc người tạo..."
              className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-base md:text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <select
            aria-label="Lọc theo quyền riêng tư"
            value={controller.privacyFilter}
            onChange={(e) =>
              controller.handlePrivacyFilterChange(e.target.value as 'ALL' | GroupPrivacy)
            }
            className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="ALL">Mọi quyền riêng tư</option>
            <option value="PUBLIC">Công khai</option>
            <option value="PRIVATE">Riêng tư</option>
          </select>

          <select
            aria-label="Lọc theo trạng thái"
            value={controller.statusFilter}
            onChange={(e) =>
              controller.handleStatusFilterChange(e.target.value as AdminGroupStatusFilter)
            }
            className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="ALL">Mọi trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="LOCKED">Đang tạm khóa</option>
            <option value="VIOLATED">Đang vi phạm</option>
          </select>

          <select
            aria-label="Lọc theo chế độ gia nhập"
            value={controller.joinPolicyFilter}
            onChange={(e) =>
              controller.handleJoinPolicyFilterChange(
                e.target.value as 'ALL' | GroupJoinPolicy,
              )
            }
            className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="ALL">Mọi chế độ gia nhập</option>
            <option value="OPEN">Tự do ra vào</option>
            <option value="APPROVAL_REQUIRED">Xét duyệt thủ công</option>
            <option value="QUESTIONS_REQUIRED">Trả lời câu hỏi</option>
          </select>

          <select
            aria-label="Lọc theo kiểm duyệt bài viết"
            value={controller.moderationFilter}
            onChange={(e) =>
              controller.handleModerationFilterChange(
                e.target.value as 'ALL' | 'true' | 'false',
              )
            }
            className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="ALL">Mọi chế độ duyệt bài</option>
            <option value="true">Đang bật duyệt bài</option>
            <option value="false">Không bật duyệt bài</option>
          </select>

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

        {controller.isLoadingList ? (
          <div className="p-6">
            <LoadingState variant="skeleton-list" count={5} label="Đang tải danh sách hội nhóm..." />
          </div>
        ) : controller.isListError ? (
          <div className="p-6">
            <ErrorState
              compact
              title="Không thể tải danh sách hội nhóm"
              description="Vui lòng thử làm mới dữ liệu."
              onRetry={controller.handleRefresh}
            />
          </div>
        ) : controller.groups.length === 0 ? (
          <div className="p-6">
            <EmptyState
              compact
              title={
                controller.hasActiveFilters
                  ? 'Không tìm thấy hội nhóm khớp bộ lọc'
                  : 'Chưa có hội nhóm cộng đồng nào'
              }
              description={
                controller.hasActiveFilters
                  ? 'Hãy điều chỉnh bộ lọc hoặc từ khóa tìm kiếm.'
                  : 'Khi người dùng khởi tạo hội nhóm mới, danh sách sẽ xuất hiện tại đây.'
              }
              action={
                controller.hasActiveFilters
                  ? {
                      label: 'Đặt lại bộ lọc',
                      onClick: controller.handleResetFilters,
                      variant: 'outline',
                    }
                  : undefined
              }
            />
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-background/70">
                  <tr>
                    <th className="border-b border-border py-3 px-4 text-xs font-medium text-muted">
                      Hội nhóm
                    </th>
                    <th className="border-b border-border py-3 px-3 text-xs font-medium text-muted">
                      Người tạo
                    </th>
                    <th className="border-b border-border py-3 px-3 text-xs font-medium text-muted">
                      Cấu hình
                    </th>
                    <th className="border-b border-border py-3 px-3 text-xs font-medium text-muted text-right">
                      Quy mô
                    </th>
                    <th className="border-b border-border py-3 px-3 text-xs font-medium text-muted">
                      Trạng thái
                    </th>
                    <th className="border-b border-border py-3 px-4 text-xs font-medium text-muted text-right">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {controller.groups.map((group) => (
                    <tr key={group.id} className="hover:bg-background/40 transition-colors">
                      <td className="py-3 px-4 align-top">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => controller.handleOpenDetail(group.id)}
                            aria-label={`Mở chi tiết hội nhóm ${group.name}`}
                            className="shrink-0 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          >
                            {group.avatarUrl ? (
                              <AppImage
                                src={group.avatarUrl}
                                alt={group.name}
                                className="h-10 w-10 shrink-0 rounded-xl border border-border object-cover"
                              />
                            ) : (
                              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-sm font-bold text-primary-active">
                                {group.name.charAt(0).toUpperCase()}
                              </span>
                            )}
                          </button>
                          <div className="min-w-0 max-w-xs">
                            <button
                              type="button"
                              onClick={() => controller.handleOpenDetail(group.id)}
                              className="text-sm font-semibold text-foreground hover:text-primary hover:underline text-left truncate block cursor-pointer"
                            >
                              {group.name}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                              <span className="inline-flex items-center gap-1">
                                {group.privacy === 'PRIVATE' ? (
                                  <>
                                    <LockIcon className="w-3 h-3 text-warning" />
                                    <span>Riêng tư</span>
                                  </>
                                ) : (
                                  <>
                                    <GlobeIcon className="w-3 h-3 text-primary" />
                                    <span>Công khai</span>
                                  </>
                                )}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{formatDate(group.createdAt)}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top">
                        <Link
                          to={getAdminUserDetailPath(group.creator.id)}
                          className="text-xs font-semibold text-foreground hover:text-primary hover:underline block"
                        >
                          {group.creator.fullName}
                        </Link>
                        {group.creator.email && (
                          <p className="text-[11px] text-muted truncate max-w-[160px]">
                            {group.creator.email}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-3 align-top">
                        <div className="space-y-1 text-xs">
                          <p className="font-medium text-foreground">
                            {getJoinPolicyLabel(group.joinPolicy)}
                          </p>
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              group.requirePostApproval
                                ? 'bg-warning/10 text-warning'
                                : 'bg-background text-muted border border-border'
                            }`}
                          >
                            {group.requirePostApproval ? 'Có duyệt bài' : 'Đăng tự do'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top text-right text-xs tabular-nums">
                        <p className="font-semibold text-foreground">
                          {group.membersCount.toLocaleString('vi-VN')} thành viên
                        </p>
                        <p className="text-muted">
                          {group.postsCount.toLocaleString('vi-VN')} bài viết
                        </p>
                        {(group.pendingPostsCount > 0 || group.pendingRequestsCount > 0) && (
                          <p className="text-[11px] text-warning mt-0.5">
                            {group.pendingRequestsCount} chờ vào · {group.pendingPostsCount} bài chờ
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              group.isLocked
                                ? 'bg-error/10 text-error'
                                : 'bg-success/10 text-success'
                            }`}
                          >
                            {group.isLocked ? 'Tạm khóa' : 'Hoạt động'}
                          </span>
                          {group.isViolationFlagged && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-error/35 bg-error/10 px-2 py-0.5 text-[11px] font-semibold text-error">
                              <FlagIcon className="w-3 h-3" />
                              <span>Vi phạm</span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => controller.handleOpenDetail(group.id)}
                            title="Xem chi tiết nhóm"
                            aria-label={`Xem chi tiết ${group.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-background cursor-pointer"
                          >
                            <EyeIcon className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => controller.handleOpenActionModal('flag-group', group)}
                            title={
                              group.isViolationFlagged
                                ? 'Cập nhật vi phạm hội nhóm'
                                : 'Đánh dấu vi phạm hội nhóm'
                            }
                            aria-label={`Đánh dấu vi phạm ${group.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-error hover:bg-error/10 cursor-pointer"
                          >
                            <FlagIcon className="w-3.5 h-3.5" />
                          </button>

                          {group.isLocked ? (
                            <button
                              type="button"
                              onClick={() => controller.handleOpenUnlockConfirm(group)}
                              title="Mở khóa hội nhóm"
                              aria-label={`Mở khóa ${group.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-success hover:bg-success/10 cursor-pointer"
                            >
                              <UnlockIcon className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => controller.handleOpenActionModal('lock', group)}
                              title="Tạm khóa hội nhóm"
                              aria-label={`Tạm khóa ${group.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-warning hover:bg-warning/10 cursor-pointer"
                            >
                              <LockIcon className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => controller.handleOpenActionModal('remove', group)}
                            title="Giải tán hội nhóm"
                            aria-label={`Giải tán ${group.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-error hover:bg-error/10 cursor-pointer"
                          >
                            <TrashIcon className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <ul className="md:hidden divide-y divide-border">
              {controller.groups.map((group) => (
                <li key={group.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => controller.handleOpenDetail(group.id)}
                        aria-label={`Mở chi tiết hội nhóm ${group.name}`}
                        className="shrink-0 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        {group.avatarUrl ? (
                          <AppImage
                            src={group.avatarUrl}
                            alt={group.name}
                            className="h-10 w-10 shrink-0 rounded-xl border border-border object-cover"
                          />
                        ) : (
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-sm font-bold text-primary-active">
                            {group.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </button>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => controller.handleOpenDetail(group.id)}
                          className="text-sm font-semibold text-foreground hover:text-primary hover:underline text-left break-words cursor-pointer"
                        >
                          {group.name}
                        </button>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                          <span className="inline-flex items-center gap-1">
                            {group.privacy === 'PRIVATE' ? (
                              <>
                                <LockIcon className="w-3 h-3 text-warning" />
                                <span>Riêng tư</span>
                              </>
                            ) : (
                              <>
                                <GlobeIcon className="w-3 h-3 text-primary" />
                                <span>Công khai</span>
                              </>
                            )}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDate(group.createdAt)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          group.isLocked
                            ? 'bg-error/10 text-error'
                            : 'bg-success/10 text-success'
                        }`}
                      >
                        {group.isLocked ? 'Tạm khóa' : 'Hoạt động'}
                      </span>
                      {group.isViolationFlagged && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-error/35 bg-error/10 px-2 py-0.5 text-[11px] font-semibold text-error">
                          <FlagIcon className="w-3 h-3" />
                          <span>Vi phạm</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-background/50 p-3 text-xs">
                    <div className="min-w-0">
                      <p className="text-[11px] text-muted">Người tạo</p>
                      <Link
                        to={getAdminUserDetailPath(group.creator.id)}
                        className="font-semibold text-foreground hover:text-primary hover:underline truncate block"
                      >
                        {group.creator.fullName}
                      </Link>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] text-muted">Cấu hình</p>
                      <p className="font-medium text-foreground truncate">
                        {getJoinPolicyLabel(group.joinPolicy)}
                      </p>
                      <span
                        className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          group.requirePostApproval
                            ? 'bg-warning/10 text-warning'
                            : 'bg-card text-muted border border-border'
                        }`}
                      >
                        {group.requirePostApproval ? 'Có duyệt bài' : 'Đăng tự do'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="text-muted tabular-nums">
                      <span className="font-semibold text-foreground">
                        {group.membersCount.toLocaleString('vi-VN')}
                      </span>{' '}
                      thành viên ·{' '}
                      <span className="font-semibold text-foreground">
                        {group.postsCount.toLocaleString('vi-VN')}
                      </span>{' '}
                      bài viết
                      {(group.pendingPostsCount > 0 || group.pendingRequestsCount > 0) && (
                        <span className="block text-[11px] text-warning mt-0.5">
                          {group.pendingRequestsCount} chờ vào · {group.pendingPostsCount} bài chờ
                        </span>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => controller.handleOpenDetail(group.id)}
                        title="Xem chi tiết nhóm"
                        aria-label={`Xem chi tiết ${group.name}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-background cursor-pointer"
                      >
                        <EyeIcon className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => controller.handleOpenActionModal('flag-group', group)}
                        title={
                          group.isViolationFlagged
                            ? 'Cập nhật vi phạm hội nhóm'
                            : 'Đánh dấu vi phạm hội nhóm'
                        }
                        aria-label={`Đánh dấu vi phạm ${group.name}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-error hover:bg-error/10 cursor-pointer"
                      >
                        <FlagIcon className="w-4 h-4" />
                      </button>

                      {group.isLocked ? (
                        <button
                          type="button"
                          onClick={() => controller.handleOpenUnlockConfirm(group)}
                          title="Mở khóa hội nhóm"
                          aria-label={`Mở khóa ${group.name}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-success hover:bg-success/10 cursor-pointer"
                        >
                          <UnlockIcon className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => controller.handleOpenActionModal('lock', group)}
                          title="Tạm khóa hội nhóm"
                          aria-label={`Tạm khóa ${group.name}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-warning hover:bg-warning/10 cursor-pointer"
                        >
                          <LockIcon className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => controller.handleOpenActionModal('remove', group)}
                        title="Giải tán hội nhóm"
                        aria-label={`Giải tán ${group.name}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-error hover:bg-error/10 cursor-pointer"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {controller.paginationMeta.totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted">
                <span className="tabular-nums">
                  Tổng {controller.paginationMeta.totalItems.toLocaleString('vi-VN')} hội nhóm
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!controller.paginationMeta.hasPrevPage}
                    onClick={() => controller.handleChangePage(controller.page - 1)}
                    className="h-8 px-3 text-xs"
                  >
                    Trang trước
                  </Button>
                  <span className="tabular-nums">
                    Trang {controller.paginationMeta.page} /{' '}
                    {controller.paginationMeta.totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!controller.paginationMeta.hasNextPage}
                    onClick={() => controller.handleChangePage(controller.page + 1)}
                    className="h-8 px-3 text-xs"
                  >
                    Trang sau
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <AdminGroupActionModal
        modalState={controller.actionModal}
        isSubmitting={controller.isSubmittingAction}
        onClose={controller.handleCloseActionModal}
        onConfirm={controller.handleConfirmActionModal}
      />

      <ConfirmModal
        isOpen={Boolean(controller.unlockTarget)}
        title="Mở khóa hội nhóm?"
        description={
          controller.unlockTarget
            ? `Hội nhóm "${controller.unlockTarget.name}" sẽ hoạt động trở lại bình thường.`
            : ''
        }
        confirmLabel="Mở khóa nhóm"
        variant="primary"
        isLoading={controller.isUnlocking}
        onCancel={controller.handleCloseUnlockConfirm}
        onConfirm={() => void controller.handleConfirmUnlock()}
      />
    </div>
  );
};

export default AdminGroupsView;
