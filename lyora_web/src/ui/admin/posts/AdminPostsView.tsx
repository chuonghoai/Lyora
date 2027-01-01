import React from 'react';
import { Button, ConfirmModal, ErrorState, LoadingSpinner } from '@/core';
import type {
  AdminPostAuthorRoleFilter,
  AdminPostMediaFilter,
  AdminPostStatusFilter,
  AdminPostVisibilityFilter,
} from '@/features/posts';
import {
  AdminReactionIcon,
  CloseIcon,
  HashIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
} from '../components/AdminIcons';
import { useAdminPostsController } from './admin-posts.controller';
import { AdminAiModerationQueueTab } from './AdminAiModerationQueueTab';
import { AdminAiReviewRejectModal } from './AdminAiReviewRejectModal';
import { AdminAppealEvidenceModal } from './AdminAppealEvidenceModal';
import { AdminCreatePostModal } from './AdminCreatePostModal';
import { AdminHashtagFilterModal } from './AdminHashtagFilterModal';
import { AdminHashtagModerationModal } from './AdminHashtagModerationModal';
import { AdminHashtagsTab } from './AdminHashtagsTab';
import { AdminMediaLightboxModal } from './AdminMediaLightboxModal';
import { AdminModerationModal } from './AdminModerationModal';
import { AdminPostAppealHistoryModal } from './AdminPostAppealHistoryModal';
import { AdminPostAppealsTab } from './AdminPostAppealsTab';
import { AdminPostDetailModal } from './AdminPostDetailModal';
import {
  AdminPostsStatsSkeleton,
  AdminPostsTableSkeleton,
  AdminTableTransitionOverlay,
} from './AdminPostsLoadingSkeletons';
import { AdminPostsTable } from './AdminPostsTable';

const STATUS_FILTER_OPTIONS: { value: AdminPostStatusFilter; label: string }[] =
  [
    { value: 'ALL', label: 'Tất cả' },
    { value: 'ACTIVE', label: 'Đang hiển thị' },
    { value: 'HIDDEN', label: 'Đã ẩn' },
  ];

function toPercent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

export const AdminPostsView: React.FC = () => {
  const controller = useAdminPostsController();
  const stats = controller.stats;
  const activePct = stats ? toPercent(stats.activePosts, stats.totalPosts) : 0;
  const publicPct = stats
    ? toPercent(stats.visibilityBreakdown.PUBLIC, stats.totalPosts)
    : 0;
  const friendsPct = stats
    ? toPercent(stats.visibilityBreakdown.FRIENDS, stats.totalPosts)
    : 0;
  const privatePct =
    stats && stats.visibilityBreakdown.PRIVATE > 0
      ? Math.max(0, 100 - publicPct - friendsPct)
      : 0;

  return (
    <div className="space-y-6">
      {/* Page Title Row */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-border px-0 md:px-5 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Quản lý bài viết
          </h1>
          <p className="text-sm text-muted">
            Giám sát luồng bài viết cộng đồng, xử lý nội dung vi phạm và phát hành thông báo chính thức.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={controller.handleNavigateLikesLeaderboard}
            className="h-9 px-3 py-1.5 text-xs gap-1.5"
          >
            <AdminReactionIcon type="LIKE" className="w-3.5 h-3.5" />
            <span>Bảng xếp hạng lượt thích</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            isLoading={controller.isManualRefreshing}
            onClick={() => void controller.handleRefreshAll()}
            className="h-9 px-3 py-1.5 text-xs gap-1.5"
          >
            {!controller.isManualRefreshing && (
              <RefreshIcon className="w-3.5 h-3.5 text-muted" />
            )}
            <span>Làm mới</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            onClick={controller.handleOpenCreateModal}
            className="h-9 px-3.5 py-1.5 text-xs gap-1.5"
          >
            <PlusIcon className="w-4 h-4" />
            <span>Đăng bài quản trị</span>
          </Button>
        </div>
      </header>

      {/* 4-Cell Divided KPI Ledger Strip */}
      {controller.isStatsInitialLoading ? (
        <AdminPostsStatsSkeleton />
      ) : stats ? (
        <section
          aria-label="Chỉ số tổng quan bài viết"
          aria-busy={controller.isStatsTransitioning}
        >
          <div className="relative grid grid-cols-2 xl:grid-cols-4 gap-px sm:gap-0 bg-border sm:bg-card rounded-xl border border-border sm:divide-x divide-border overflow-hidden">
            {controller.isStatsTransitioning && (
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 z-10 h-0.5 bg-secondary overflow-hidden"
              >
                <div className="h-full w-1/3 rounded-full bg-primary animate-indeterminate-bar" />
              </div>
            )}
            <button
              type="button"
              aria-pressed={controller.statusFilter === 'ALL'}
              onClick={() => controller.handleSelectStatusFilter('ALL')}
              className={`relative bg-card p-3.5 sm:p-5 text-left space-y-1.5 sm:space-y-2 transition-all duration-150 cursor-pointer hover:bg-background/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${
                controller.statusFilter === 'ALL' ? 'bg-background/35' : ''
              } ${controller.isStatsTransitioning ? 'opacity-75' : ''}`}
            >
              {controller.statusFilter === 'ALL' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-0.5 bg-primary"
                />
              )}
              <p className="text-xs font-medium text-muted">Tổng bài viết</p>
              <p className="text-[28px] leading-tight font-semibold tracking-tight text-foreground tabular-nums">
                {stats.totalPosts.toLocaleString('vi-VN')}
              </p>
              {stats.totalPosts > 0 && (
                <div
                  aria-hidden="true"
                  className="flex h-1.5 w-full overflow-hidden rounded-full bg-background gap-px"
                >
                  {publicPct > 0 && (
                    <span
                      style={{ width: `${publicPct}%` }}
                      className="bg-primary"
                    />
                  )}
                  {friendsPct > 0 && (
                    <span
                      style={{ width: `${friendsPct}%` }}
                      className="bg-success"
                    />
                  )}
                  {privatePct > 0 && (
                    <span
                      style={{ width: `${privatePct}%` }}
                      className="bg-warning"
                    />
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-primary" />
                  <span>Công khai {stats.visibilityBreakdown.PUBLIC}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-success" />
                  <span>Bạn bè {stats.visibilityBreakdown.FRIENDS}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-warning" />
                  <span>Riêng tư {stats.visibilityBreakdown.PRIVATE}</span>
                </span>
              </div>
            </button>

            <button
              type="button"
              aria-pressed={controller.statusFilter === 'ACTIVE'}
              onClick={() => controller.handleSelectStatusFilter('ACTIVE')}
              className={`relative bg-card p-3.5 sm:p-5 text-left space-y-1.5 sm:space-y-2 transition-all duration-150 cursor-pointer hover:bg-background/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${
                controller.statusFilter === 'ACTIVE' ? 'bg-secondary/20' : ''
              } ${controller.isStatsTransitioning ? 'opacity-75' : ''}`}
            >
              {controller.statusFilter === 'ACTIVE' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-0.5 bg-primary"
                />
              )}
              <p className="text-xs font-medium text-muted">Đang hiển thị</p>
              <div className="flex items-baseline gap-2">
                <p className="text-[28px] leading-tight font-semibold tracking-tight text-foreground tabular-nums">
                  {stats.activePosts.toLocaleString('vi-VN')}
                </p>
                <span className="rounded-md border border-success/30 bg-success/10 px-1.5 py-0.5 text-[11px] font-medium text-success tabular-nums">
                  {activePct}%
                </span>
              </div>
              <p className="text-xs text-muted tabular-nums">
                Đính kèm phương tiện:{' '}
                {stats.withMediaCount.toLocaleString('vi-VN')} bài
              </p>
            </button>

            <button
              type="button"
              aria-pressed={controller.statusFilter === 'HIDDEN'}
              onClick={() => controller.handleSelectStatusFilter('HIDDEN')}
              className={`relative bg-card p-3.5 sm:p-5 text-left space-y-1.5 sm:space-y-2 sm:border-t xl:border-t-0 border-border transition-all duration-150 cursor-pointer hover:bg-background/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${
                controller.statusFilter === 'HIDDEN' ? 'bg-secondary/20' : ''
              } ${controller.isStatsTransitioning ? 'opacity-75' : ''}`}
            >
              {controller.statusFilter === 'HIDDEN' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-0.5 bg-primary"
                />
              )}
              <p className="text-xs font-medium text-muted">Đã ẩn</p>
              <p
                className={`text-[28px] leading-tight font-semibold tracking-tight tabular-nums ${
                  stats.hiddenPosts > 0 ? 'text-warning' : 'text-foreground'
                }`}
              >
                {stats.hiddenPosts.toLocaleString('vi-VN')}
              </p>
              <p className="text-xs text-muted">
                {stats.hiddenPosts > 0
                  ? 'Nhấn để lọc các bài đang bị ẩn'
                  : 'Không có bài viết đang bị ẩn'}
              </p>
            </button>

            <div
              className={`bg-card p-3.5 sm:p-5 space-y-1.5 sm:space-y-2 sm:border-t xl:border-t-0 border-border transition-opacity duration-150 ${
                controller.isStatsTransitioning ? 'opacity-75' : ''
              }`}
            >
              <p className="text-xs font-medium text-muted">
                Đăng mới trong tháng
              </p>
              <p className="text-[28px] leading-tight font-semibold tracking-tight text-primary tabular-nums">
                {stats.postsThisMonth.toLocaleString('vi-VN')}
              </p>
              <p className="text-xs text-muted tabular-nums">
                Hôm nay: {stats.postsToday.toLocaleString('vi-VN')} · Ban quản
                trị: {stats.adminPostsCount.toLocaleString('vi-VN')} bài
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Top-level Management Mode Tabs */}
      <div
        role="tablist"
        aria-label="Chế độ quản lý bài viết"
        className="inline-flex flex-wrap items-center rounded-xl border border-border bg-card p-1 gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={controller.activeMainTab === 'posts'}
          onClick={() => controller.handleSelectMainTab('posts')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            controller.activeMainTab === 'posts'
              ? 'bg-secondary text-primary-active border border-secondary-strong'
              : 'text-muted hover:text-foreground'
          }`}
        >
          <span>Danh sách bài viết</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={controller.activeMainTab === 'appeals'}
          onClick={() => controller.handleSelectMainTab('appeals')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            controller.activeMainTab === 'appeals'
              ? 'bg-secondary text-primary-active border border-secondary-strong'
              : 'text-muted hover:text-foreground'
          }`}
        >
          <span>Khiếu nại bài viết</span>
          {(stats?.pendingAppealsCount ?? 0) > 0 && (
            <span className="inline-flex items-center justify-center rounded-full bg-warning/15 border border-warning/35 px-2 py-0.5 text-[11px] font-bold text-warning tabular-nums">
              {stats!.pendingAppealsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={controller.activeMainTab === 'ai-reviews'}
          onClick={() => controller.handleSelectMainTab('ai-reviews')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            controller.activeMainTab === 'ai-reviews'
              ? 'bg-secondary text-primary-active border border-secondary-strong'
              : 'text-muted hover:text-foreground'
          }`}
        >
          <span>Chờ duyệt AI</span>
          {(stats?.pendingAiReviewsCount ?? 0) > 0 && (
            <span className="inline-flex items-center justify-center rounded-full bg-error/10 border border-error/35 px-2 py-0.5 text-[11px] font-bold text-error tabular-nums">
              {stats!.pendingAiReviewsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={controller.activeMainTab === 'hashtags'}
          onClick={() => controller.handleSelectMainTab('hashtags')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            controller.activeMainTab === 'hashtags'
              ? 'bg-secondary text-primary-active border border-secondary-strong'
              : 'text-muted hover:text-foreground'
          }`}
        >
          <span>Quản lý Hashtag</span>
        </button>
      </div>

      {controller.activeMainTab === 'appeals' ? (
        <AdminPostAppealsTab controller={controller} />
      ) : controller.activeMainTab === 'ai-reviews' ? (
        <AdminAiModerationQueueTab controller={controller} />
      ) : controller.activeMainTab === 'hashtags' ? (
        <AdminHashtagsTab controller={controller} />
      ) : (
        <>
          {/* Main List Card (Filters + Adaptive Table) */}
          <section
            aria-label="Danh sách bài viết hệ thống"
            className="rounded-xl border border-border bg-card overflow-hidden"
          >
        {/* Filter Toolbar */}
        <div className="border-b border-border p-4 sm:p-5 space-y-3 bg-card">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Status Segmented Control */}
            <div
              role="tablist"
              aria-label="Lọc theo trạng thái kiểm duyệt"
              className="inline-flex self-start rounded-lg border border-border bg-background p-1"
            >
              {STATUS_FILTER_OPTIONS.map((opt) => {
                const active = controller.statusFilter === opt.value;
                const count =
                  stats === null
                    ? null
                    : opt.value === 'ALL'
                      ? stats.totalPosts
                      : opt.value === 'ACTIVE'
                        ? stats.activePosts
                        : stats.hiddenPosts;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => controller.handleSelectStatusFilter(opt.value)}
                    className={`inline-flex min-h-[32px] md:min-h-0 items-center gap-1.5 rounded-md px-2.5 sm:px-3 py-1.5 md:py-1 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                      active
                        ? 'bg-card text-primary border border-border shadow-xs'
                        : 'text-muted hover:text-foreground'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {count !== null ? (
                      <span
                        className={`tabular-nums text-[11px] ${
                          active ? 'text-primary-active' : 'text-muted'
                        }`}
                      >
                        ({count.toLocaleString('vi-VN')})
                      </span>
                    ) : controller.isStatsInitialLoading ? (
                      <span
                        aria-hidden="true"
                        className="inline-block h-3 w-7 rounded bg-secondary/50 animate-pulse"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Auto-Sizing Filter Selects + Reset */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
              <select
                name="visibility"
                aria-label="Lọc theo phạm vi hiển thị"
                value={controller.visibilityFilter}
                onChange={(e) =>
                  controller.handleSelectVisibilityFilter(
                    e.target.value as AdminPostVisibilityFilter,
                  )
                }
                className={`lyora-fit-select h-9 rounded-lg border px-2.5 text-xs transition-colors cursor-pointer focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 ${
                  controller.visibilityFilter !== 'ALL'
                    ? 'border-secondary-strong bg-secondary/40 text-primary-active font-medium'
                    : 'border-border bg-card text-foreground'
                }`}
              >
                <option value="ALL">Mọi phạm vi hiển thị</option>
                <option value="PUBLIC">Công khai</option>
                <option value="FRIENDS">Bạn bè</option>
                <option value="PRIVATE">Riêng tư</option>
              </select>

              <select
                name="authorRole"
                aria-label="Lọc theo vai trò tác giả"
                value={controller.authorRoleFilter}
                onChange={(e) =>
                  controller.handleSelectAuthorRoleFilter(
                    e.target.value as AdminPostAuthorRoleFilter,
                  )
                }
                className={`lyora-fit-select h-9 rounded-lg border px-2.5 text-xs transition-colors cursor-pointer focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 ${
                  controller.authorRoleFilter !== 'ALL'
                    ? 'border-secondary-strong bg-secondary/40 text-primary-active font-medium'
                    : 'border-border bg-card text-foreground'
                }`}
              >
                <option value="ALL">Mọi tác giả</option>
                <option value="CLIENT">Bài thành viên</option>
                <option value="ADMIN">Bài Ban Quản Trị</option>
              </select>

              <select
                name="media"
                aria-label="Lọc theo phương tiện đính kèm"
                value={controller.mediaFilter}
                onChange={(e) =>
                  controller.handleSelectMediaFilter(
                    e.target.value as AdminPostMediaFilter,
                  )
                }
                className={`lyora-fit-select h-9 rounded-lg border px-2.5 text-xs transition-colors cursor-pointer focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 ${
                  controller.mediaFilter !== 'ALL'
                    ? 'border-secondary-strong bg-secondary/40 text-primary-active font-medium'
                    : 'border-border bg-card text-foreground'
                }`}
              >
                <option value="ALL">Mọi định dạng</option>
                <option value="WITH_MEDIA">Có ảnh / video / ghi âm</option>
                <option value="TEXT_ONLY">Chỉ văn bản</option>
              </select>

              <button
                type="button"
                onClick={controller.handleOpenHashtagFilterModal}
                aria-haspopup="dialog"
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  controller.selectedHashtags.length > 0
                    ? 'border-secondary-strong bg-secondary/40 text-primary-active font-medium'
                    : 'border-border bg-card text-foreground hover:bg-background'
                }`}
              >
                <HashIcon className="w-3.5 h-3.5" />
                <span>Lọc theo hashtag</span>
                {controller.selectedHashtags.length > 0 && (
                  <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-on-primary tabular-nums">
                    {controller.selectedHashtags.length}
                  </span>
                )}
              </button>

              {controller.hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={controller.handleResetFilters}
                  className="h-9 px-2.5 py-1 text-xs"
                >
                  Đặt lại bộ lọc
                </Button>
              )}
            </div>
          </div>

          {/* Search Input & Active Hashtag Chips */}
          {controller.selectedHashtags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted">
                Đang lọc theo hashtag:
              </span>
              {controller.selectedHashtags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 rounded-full border border-secondary-strong bg-secondary px-3 py-1 text-xs font-medium text-primary-active"
                >
                  <span>#{tag}</span>
                  <button
                    type="button"
                    onClick={() => controller.handleRemoveHashtagFilter(tag)}
                    aria-label={`Xóa bộ lọc hashtag #${tag}`}
                    className="inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-card/80 cursor-pointer"
                  >
                    <CloseIcon className="w-3 h-3" />
                  </button>
                </span>
              ))}
              {controller.selectedHashtags.length > 1 && (
                <button
                  type="button"
                  onClick={controller.handleClearHashtagFilter}
                  className="text-xs font-medium text-muted hover:text-foreground hover:underline cursor-pointer rounded px-1.5 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  Xóa tất cả
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="admin-posts-search-input"
                type="search"
                value={controller.searchQuery}
                onChange={controller.handleSearchChange}
                placeholder="Tìm theo nội dung bài viết, tên hoặc email tác giả..."
                aria-label="Tìm kiếm bài viết"
                className="h-9 w-full rounded-lg border border-border bg-background/40 pl-9 pr-8 text-sm text-foreground placeholder:text-muted focus:bg-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 transition-colors"
              />
              {controller.searchQuery && (
                <button
                  type="button"
                  onClick={controller.handleClearSearch}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:text-foreground cursor-pointer"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {controller.isPostsTransitioning && (
              <span
                role="status"
                aria-label="Đang đồng bộ danh sách bài viết"
                className="inline-flex items-center gap-1.5 text-xs text-muted shrink-0"
              >
                <LoadingSpinner size="sm" />
                <span className="hidden sm:inline">Đang đồng bộ...</span>
              </span>
            )}
          </div>
        </div>

        {/* Content Body */}
        {controller.isPostsInitialLoading ? (
          <AdminPostsTableSkeleton />
        ) : controller.isPostsError ? (
          <div className="p-6">
            <ErrorState
              title="Không thể tải danh sách bài viết"
              description="Kết nối tới máy chủ gặp sự cố hoặc phiên đăng nhập đã hết hạn. Vui lòng thử lại."
              onRetry={controller.handleRetryLoad}
            />
          </div>
        ) : (
          <div aria-busy={controller.isPostsTransitioning} className="relative">
            {controller.isPostsTransitioning && (
              <AdminTableTransitionOverlay label="Đang tải danh sách bài viết..." />
            )}
            <div
              className={`transition-opacity duration-150 ${
                controller.isPostsTransitioning
                  ? 'opacity-50 pointer-events-none select-none'
                  : ''
              }`}
            >
              <AdminPostsTable controller={controller} />
            </div>
          </div>
        )}
      </section>
        </>
      )}

      {/* Native Top-Layer Modals */}
      <AdminPostDetailModal controller={controller} />
      <AdminMediaLightboxModal controller={controller} />
      <AdminModerationModal controller={controller} />
      <AdminHashtagFilterModal controller={controller} />
      <AdminHashtagModerationModal controller={controller} />
      <AdminCreatePostModal controller={controller} />
      <AdminAppealEvidenceModal
        appeal={controller.evidenceModalTarget}
        evidence={controller.evidenceText}
        error={controller.evidenceError}
        isSubmitting={controller.isRejectingAppeal}
        onEvidenceChange={controller.handleEvidenceTextChange}
        onClose={controller.handleCloseEvidenceModal}
        onConfirm={(e) => void controller.handleConfirmRejectAppeal(e)}
      />
      <AdminPostAppealHistoryModal
        appealTarget={controller.appealHistoryTarget}
        items={controller.appealHistoryItems}
        totalItems={controller.appealHistoryTotalItems}
        isLoading={controller.isAppealHistoryLoading}
        isError={controller.isAppealHistoryError}
        hasNextPage={controller.hasNextAppealHistoryPage}
        isFetchingNextPage={controller.isFetchingNextAppealHistory}
        isFetchNextError={controller.isFetchNextAppealHistoryError}
        isRestoringAppeal={controller.isRestoringAppeal}
        onClose={controller.handleCloseAppealHistoryModal}
        onRetry={controller.handleRetryAppealHistory}
        onLoadMore={controller.handleLoadMoreAppealHistory}
        onRequestRestoreAppeal={controller.handleRequestRestoreAppeal}
        onOpenEvidenceModal={controller.handleOpenEvidenceModal}
      />
      <ConfirmModal
        isOpen={Boolean(controller.restoreAppealTarget)}
        title="Khôi phục bài viết từ khiếu nại?"
        description="Bài viết sẽ được mở hiển thị trở lại trên hồ sơ người dùng và bảng tin, đồng thời hệ thống sẽ gửi thông báo khôi phục tới tác giả."
        confirmLabel="Xác nhận khôi phục"
        cancelLabel="Hủy"
        variant="primary"
        isLoading={controller.isRestoringAppeal}
        onConfirm={() => void controller.handleConfirmRestoreAppeal()}
        onCancel={controller.handleCancelRestoreAppeal}
      />
      <ConfirmModal
        isOpen={Boolean(controller.approveAiReviewTarget)}
        title={
          controller.approveAiReviewTarget?.actionType === 'UPDATE'
            ? 'Duyệt & áp dụng chỉnh sửa bài viết?'
            : controller.approveAiReviewTarget?.actionType === 'SHARE'
              ? 'Duyệt & chia sẻ bài viết lên bảng tin?'
              : 'Duyệt & đăng bài viết lên bảng tin?'
        }
        description={
          controller.approveAiReviewTarget?.actionType === 'UPDATE'
            ? 'Bản chỉnh sửa sẽ được cập nhật ngay vào bài viết gốc và hệ thống sẽ gửi thông báo kết quả tới tác giả.'
            : controller.approveAiReviewTarget?.actionType === 'SHARE'
              ? 'Bài chia sẻ sẽ được xuất bản ngay lên bảng tin và hệ thống sẽ gửi thông báo kết quả tới tác giả.'
              : 'Bài viết sẽ được đăng công khai (hoặc theo chế độ đã chọn) ngay lập tức và hệ thống sẽ gửi thông báo kết quả tới tác giả.'
        }
        confirmLabel={
          controller.approveAiReviewTarget?.actionType === 'UPDATE'
            ? 'Duyệt & Lưu sửa'
            : controller.approveAiReviewTarget?.actionType === 'SHARE'
              ? 'Duyệt & Chia sẻ'
              : 'Duyệt & Đăng bài'
        }
        cancelLabel="Hủy"
        variant="primary"
        isLoading={controller.isApprovingAiReview}
        onConfirm={() => void controller.handleConfirmApproveAiReview()}
        onCancel={controller.handleCancelApproveAiReview}
      />
      <AdminAiReviewRejectModal
        review={controller.rejectAiReviewTarget}
        reason={controller.rejectAiReviewReason}
        error={controller.rejectAiReviewError}
        isSubmitting={controller.isRejectingAiReview}
        onReasonChange={controller.handleRejectAiReviewReasonChange}
        onSelectPreset={controller.handleSelectRejectAiReviewPreset}
        onClose={controller.handleCloseRejectAiReviewModal}
        onConfirm={(e) => void controller.handleConfirmRejectAiReview(e)}
      />
    </div>
  );
};

export default AdminPostsView;
