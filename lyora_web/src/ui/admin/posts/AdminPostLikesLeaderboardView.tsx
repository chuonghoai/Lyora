import React from 'react';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  formatDateTime,
} from '@/core';
import type {
  AdminPostStatusFilter,
  AdminPostVisibilityFilter,
  AdminTopLikedReactionFilter,
  ReactionType,
} from '@/features/posts';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CommentIcon,
  EyeIcon,
  RefreshIcon,
  SearchIcon,
  ShareIcon,
} from '../components/AdminIcons';
import { AdminReactionIcon } from '../components/AdminIcons';
import { AdminPostVisibilityChip } from '../components/AdminPostVisibilityChip';
import { useAdminPostLikesLeaderboardController } from './admin-post-likes-leaderboard.controller';

const REACTION_FILTER_OPTIONS: {
  value: AdminTopLikedReactionFilter;
  label: string;
}[] = [
  { value: 'ALL', label: 'Tất cả cảm xúc' },
  { value: 'LIKE', label: 'Thích' },
  { value: 'LOVE', label: 'Yêu thích' },
  { value: 'HAHA', label: 'Haha' },
  { value: 'WOW', label: 'Wow' },
  { value: 'SAD', label: 'Buồn' },
  { value: 'ANGRY', label: 'Phẫn nộ' },
];

const VISIBILITY_OPTIONS: {
  value: AdminPostVisibilityFilter;
  label: string;
}[] = [
  { value: 'ALL', label: 'Mọi quyền xem' },
  { value: 'PUBLIC', label: 'Công khai' },
  { value: 'FRIENDS', label: 'Bạn bè' },
  { value: 'PRIVATE', label: 'Riêng tư' },
];

const STATUS_OPTIONS: { value: AdminPostStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Mọi trạng thái' },
  { value: 'ACTIVE', label: 'Đang hiển thị' },
  { value: 'HIDDEN', label: 'Đã ẩn' },
];

const REACTION_ORDER: ReactionType[] = [
  'LIKE',
  'LOVE',
  'HAHA',
  'WOW',
  'SAD',
  'ANGRY',
];

export const AdminPostLikesLeaderboardView: React.FC = () => {
  const ctrl = useAdminPostLikesLeaderboardController();

  const startItem =
    ctrl.meta.totalItems === 0 ? 0 : (ctrl.meta.page - 1) * ctrl.meta.limit + 1;
  const endItem = Math.min(ctrl.meta.page * ctrl.meta.limit, ctrl.meta.totalItems);

  const topPost = ctrl.items[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 border-b border-border px-0 md:px-5 pb-5">
        <div className="space-y-2">
          <button
            type="button"
            onClick={ctrl.handleNavigateBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-primary transition-colors cursor-pointer"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" />
            <span>{ctrl.backLabel}</span>
          </button>

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Bảng xếp hạng lượt thích bài viết
            </h1>
            <p className="text-sm text-muted mt-0.5">
              Xếp hạng các bài viết cộng đồng nhận được nhiều lượt thích và cảm
              xúc nhất trong {ctrl.monthLabel.toLowerCase()}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Month selector */}
          <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
            <button
              type="button"
              onClick={ctrl.handlePreviousMonth}
              aria-label="Tháng trước"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </button>

            <input
              type="month"
              aria-label="Chọn tháng thống kê"
              value={ctrl.activeMonth}
              max={ctrl.currentMonth}
              onChange={(e) => ctrl.handleMonthInputChange(e.target.value)}
              className="h-8 bg-transparent px-2 text-xs font-semibold text-foreground focus:outline-none cursor-pointer tabular-nums"
            />

            <button
              type="button"
              disabled={!ctrl.canGoNextMonth}
              onClick={ctrl.handleNextMonth}
              aria-label="Tháng sau"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRightIcon className="w-4 h-4" />
            </button>
          </div>

          {ctrl.backSource !== 'posts' && (
            <Button
              type="button"
              variant="outline"
              onClick={ctrl.handleNavigatePosts}
              className="h-9 px-3 py-1.5 text-xs gap-1.5"
            >
              <span>Quản lý bài viết</span>
              <ArrowRightIcon className="w-3.5 h-3.5 text-muted" />
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            isLoading={ctrl.isManualRefreshing}
            onClick={() => void ctrl.handleRefresh()}
            className="h-9 px-3 py-1.5 text-xs gap-1.5"
          >
            {!ctrl.isManualRefreshing && (
              <RefreshIcon className="w-3.5 h-3.5 text-muted" />
            )}
            <span>Làm mới</span>
          </Button>
        </div>
      </header>

      {/* 3-Cell Summary Strip */}
      <section aria-label="Tổng quan lượt thích theo tháng">
        <div className="grid grid-cols-1 md:grid-cols-3 rounded-xl border border-border bg-card divide-y md:divide-y-0 md:divide-x divide-border">
          <div className="p-5 space-y-1">
            <p className="text-xs font-medium text-muted">
              Tổng lượt thích ({ctrl.monthLabel})
            </p>
            <p className="text-2xl font-bold tracking-tight text-accent tabular-nums">
              {ctrl.summary.totalMonthlyReactions.toLocaleString('vi-VN')}
            </p>
            <p className="text-xs text-muted">
              Tính theo các lượt thả cảm xúc phát sinh trong tháng
            </p>
          </div>

          <div className="p-5 space-y-1">
            <p className="text-xs font-medium text-muted">
              Bài viết được tương tác
            </p>
            <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
              {ctrl.summary.rankedPostsCount.toLocaleString('vi-VN')}
            </p>
            <p className="text-xs text-muted">
              Số bài viết khớp bộ lọc có ít nhất 1 lượt thích trong tháng
            </p>
          </div>

          <div className="p-5 space-y-1">
            <p className="text-xs font-medium text-muted">
              Đang dẫn đầu trang hiện tại
            </p>
            {topPost ? (
              <>
                <p className="text-sm font-semibold text-foreground truncate">
                  {topPost.author.fullName} ·{' '}
                  <span className="text-accent tabular-nums">
                    {topPost.monthlyReactionCount.toLocaleString('vi-VN')} lượt
                  </span>
                </p>
                <p className="text-xs text-muted truncate">
                  {topPost.content.trim() ||
                    `Bài viết đính kèm ${topPost.mediaCount} phương tiện`}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted">Chưa có dữ liệu xếp hạng</p>
            )}
          </div>
        </div>
      </section>

      {/* Filter Bar + Leaderboard */}
      <section className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="border-b border-border p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={ctrl.searchQuery}
              onChange={(e) => ctrl.setSearchQuery(e.target.value)}
              placeholder="Tìm theo nội dung bài viết hoặc tên, email tác giả..."
              aria-label="Tìm kiếm bài viết trong bảng xếp hạng"
              className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-8 text-xs sm:text-sm text-foreground placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            {ctrl.searchQuery && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => ctrl.setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-foreground cursor-pointer"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Lọc theo loại cảm xúc"
              value={ctrl.reactionType}
              onChange={(e) =>
                ctrl.setReactionType(
                  e.target.value as AdminTopLikedReactionFilter,
                )
              }
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {REACTION_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo chế độ hiển thị"
              value={ctrl.visibility}
              onChange={(e) =>
                ctrl.setVisibility(e.target.value as AdminPostVisibilityFilter)
              }
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {VISIBILITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo trạng thái bài viết"
              value={ctrl.status}
              onChange={(e) =>
                ctrl.setStatus(e.target.value as AdminPostStatusFilter)
              }
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {ctrl.hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                onClick={ctrl.handleResetFilters}
                className="h-9 px-3 text-xs text-muted hover:text-foreground"
              >
                Đặt lại
              </Button>
            )}
          </div>
        </div>

        {ctrl.isInitialLoading ? (
          <div className="p-5 space-y-3">
            {[0, 1, 2, 3, 4].map((slot) => (
              <div
                key={slot}
                className="h-16 w-full rounded-lg bg-background animate-pulse"
              />
            ))}
          </div>
        ) : ctrl.isError ? (
          <div className="p-6">
            <ErrorState
              compact
              title="Không thể tải bảng xếp hạng lượt thích"
              description="Kết nối tới API xếp hạng bài viết gặp gián đoạn. Vui lòng thử lại."
              onRetry={() => void ctrl.handleRefresh()}
            />
          </div>
        ) : ctrl.items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Không có bài viết nào trong bảng xếp hạng"
              description={
                ctrl.hasActiveFilters
                  ? 'Không tìm thấy bài viết nào khớp với bộ lọc hiện tại.'
                  : `Chưa có bài viết nào nhận lượt thích trong ${ctrl.monthLabel.toLowerCase()}.`
              }
              action={
                ctrl.hasActiveFilters
                  ? {
                      label: 'Đặt lại bộ lọc',
                      onClick: ctrl.handleResetFilters,
                      variant: 'outline',
                    }
                  : undefined
              }
            />
          </div>
        ) : (
          <div className={ctrl.isFetching ? 'opacity-75 transition-opacity' : ''}>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-background/60 text-xs font-semibold text-muted">
                    <th className="py-3 px-4 w-20 text-center">Hạng</th>
                    <th className="py-3 px-4">Bài viết</th>
                    <th className="py-3 px-4 w-56">Tác giả</th>
                    <th className="py-3 px-4 w-56">Lượt thích trong tháng</th>
                    <th className="py-3 px-4 w-44">Tổng tương tác</th>
                    <th className="py-3 px-4 w-36 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-sm">
                  {ctrl.items.map((item) => {
                    const rankClass =
                      item.rank === 1
                        ? 'border-accent/35 bg-accent/10 text-accent'
                        : item.rank <= 3
                          ? 'border-secondary-strong bg-secondary text-primary-active'
                          : 'border-border bg-background text-muted';

                    const activeReactions = REACTION_ORDER.filter(
                      (type) => (item.reactionBreakdown[type] ?? 0) > 0,
                    );

                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-background/60 transition-colors"
                      >
                        <td className="py-3.5 px-4 text-center align-top">
                          <span
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold tabular-nums ${rankClass}`}
                          >
                            #{item.rank}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <div className="flex items-start gap-3 min-w-0">
                            {item.thumbnailUrl && (
                              <AppImage
                                src={item.thumbnailUrl}
                                alt="Ảnh đại diện bài viết"
                                className="h-12 w-12 rounded-lg border border-border shrink-0"
                              />
                            )}
                            <div className="min-w-0 space-y-1.5">
                              <p className="text-sm text-foreground line-clamp-2 break-words">
                                {item.content.trim() ||
                                  (item.mediaCount > 0
                                    ? `Bài viết đính kèm ${item.mediaCount} tệp phương tiện`
                                    : 'Bài viết chia sẻ')}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                                <AdminPostVisibilityChip
                                  visibility={item.visibility}
                                />
                                {item.moderationStatus === 'HIDDEN' && (
                                  <span className="inline-flex items-center rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">
                                    Đã ẩn
                                  </span>
                                )}
                                <span className="tabular-nums">
                                  Đăng lúc {formatDateTime(item.createdAt)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {item.author.avatarUrl ? (
                              <AppImage
                                src={item.author.avatarUrl}
                                alt={item.author.fullName}
                                rounded
                                className="h-8 w-8 shrink-0 border border-border"
                              />
                            ) : (
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-xs font-semibold text-primary-active">
                                {item.author.fullName.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-foreground truncate">
                                {item.author.fullName}
                              </p>
                              <p className="text-xs text-muted truncate">
                                {item.author.email}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <div className="space-y-1.5">
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-accent/25 bg-accent/10 px-2.5 py-1 text-xs font-bold text-accent tabular-nums">
                              <AdminReactionIcon
                                type="LIKE"
                                className="w-3.5 h-3.5"
                              />
                              <span>
                                {item.monthlyReactionCount.toLocaleString(
                                  'vi-VN',
                                )}
                              </span>
                            </span>
                            {activeReactions.length > 0 && (
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted tabular-nums">
                                {activeReactions.slice(0, 3).map((type) => (
                                  <span
                                    key={type}
                                    className="inline-flex items-center gap-1"
                                  >
                                    <AdminReactionIcon
                                      type={type}
                                      className="w-3 h-3"
                                    />
                                    <span>
                                      {item.reactionBreakdown[
                                        type
                                      ].toLocaleString('vi-VN')}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top text-xs text-muted tabular-nums space-y-1">
                          <p className="text-foreground font-medium">
                            {item.totalReactionCount.toLocaleString('vi-VN')}{' '}
                            cảm xúc tổng
                          </p>
                          <div className="flex items-center gap-3">
                            <span className="inline-flex items-center gap-1">
                              <CommentIcon className="w-3.5 h-3.5" />
                              {item.commentCount.toLocaleString('vi-VN')}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <ShareIcon className="w-3.5 h-3.5" />
                              {item.shareCount.toLocaleString('vi-VN')}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right align-top">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => ctrl.handleOpenPostDetail(item.id)}
                            className="h-8 px-3 py-1 text-xs gap-1.5"
                          >
                            <EyeIcon className="w-3.5 h-3.5 text-muted" />
                            <span>Xem bài</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <ul className="lg:hidden divide-y divide-border">
              {ctrl.items.map((item) => (
                <li key={item.id} className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-background text-xs font-bold text-foreground tabular-nums">
                        #{item.rank}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">
                          {item.author.fullName}
                        </p>
                        <p className="text-[11px] text-muted tabular-nums">
                          {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-lg border border-accent/25 bg-accent/10 px-2.5 py-1 text-xs font-bold text-accent tabular-nums">
                      <AdminReactionIcon type="LIKE" className="w-3.5 h-3.5" />
                      <span>
                        {item.monthlyReactionCount.toLocaleString('vi-VN')}
                      </span>
                    </span>
                  </div>

                  <p className="text-xs text-foreground line-clamp-3">
                    {item.content.trim() ||
                      (item.mediaCount > 0
                        ? `Bài viết đính kèm ${item.mediaCount} tệp phương tiện`
                        : 'Bài viết chia sẻ')}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2 text-xs text-muted tabular-nums">
                      <AdminPostVisibilityChip visibility={item.visibility} />
                      <span>
                        Tổng {item.totalReactionCount.toLocaleString('vi-VN')}{' '}
                        cảm xúc
                      </span>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => ctrl.handleOpenPostDetail(item.id)}
                      className="h-8 px-3 py-1 text-xs gap-1"
                    >
                      <EyeIcon className="w-3.5 h-3.5 text-muted" />
                      <span>Xem bài</span>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>

            {/* Pagination Footer */}
            <div className="border-t border-border px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted">
              <p className="tabular-nums">
                Hiển thị {startItem}–{endItem} trên{' '}
                {ctrl.meta.totalItems.toLocaleString('vi-VN')} bài viết
              </p>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!ctrl.meta.hasPrevPage}
                  onClick={() => ctrl.setPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-3 py-1 text-xs"
                >
                  Trang trước
                </Button>
                <span className="px-2 font-medium text-foreground tabular-nums">
                  {ctrl.meta.page} / {ctrl.meta.totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!ctrl.meta.hasNextPage}
                  onClick={() => ctrl.setPage((p) => p + 1)}
                  className="h-8 px-3 py-1 text-xs"
                >
                  Trang sau
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

export default AdminPostLikesLeaderboardView;
