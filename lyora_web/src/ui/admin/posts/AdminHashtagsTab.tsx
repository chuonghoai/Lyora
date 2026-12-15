import React from 'react';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingSpinner,
  formatDateTime,
} from '@/core';
import type {
  AdminHashtagItem,
  AdminHashtagSort,
  AdminHashtagStatusFilter,
} from '@/features/hashtags';
import {
  CloseIcon,
  EyeIcon,
  SearchIcon,
} from '../components/AdminIcons';
import {
  AdminHashtagsTableSkeleton,
  AdminTableTransitionOverlay,
} from './AdminPostsLoadingSkeletons';
import type { AdminPostsController } from './admin-posts.controller';

const HASHTAG_STATUS_FILTERS: {
  value: AdminHashtagStatusFilter;
  label: string;
}[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'MUTED', label: 'Ẩn khỏi xu hướng' },
  { value: 'BLOCKED', label: 'Đã cấm' },
];

function renderHashtagStatusBadge(item: AdminHashtagItem) {
  if (item.status === 'BLOCKED') {
    return (
      <span className="inline-flex items-center rounded-full border border-error/30 bg-error/10 px-2.5 py-0.5 text-xs font-medium text-error whitespace-nowrap">
        Đã cấm
      </span>
    );
  }
  if (item.status === 'MUTED') {
    return (
      <span className="inline-flex items-center rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 text-xs font-medium text-warning whitespace-nowrap">
        Ẩn khỏi xu hướng
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success whitespace-nowrap">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-success" />
      <span>Đang hoạt động</span>
    </span>
  );
}

export interface AdminHashtagsTabProps {
  controller: AdminPostsController;
}

export const AdminHashtagsTab: React.FC<AdminHashtagsTabProps> = ({
  controller,
}) => {
  const meta = controller.adminHashtagsPaginationMeta;
  const startItem =
    meta.totalItems === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const endItem = Math.min(meta.page * meta.limit, meta.totalItems);

  return (
    <section
      aria-label="Quản lý Hashtag hệ thống"
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      {/* Toolbar */}
      <div className="border-b border-border p-4 sm:p-5 space-y-3 bg-card">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Lọc hashtag theo trạng thái"
            className="inline-flex self-start flex-wrap rounded-lg border border-border bg-background p-1"
          >
            {HASHTAG_STATUS_FILTERS.map((opt) => {
              const active = controller.hashtagStatusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() =>
                    controller.handleHashtagStatusFilterChange(opt.value)
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    active
                      ? 'bg-card text-primary border border-border shadow-xs'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={controller.hashtagFeaturedOnly}
              onClick={controller.handleToggleHashtagFeaturedOnly}
              className={`h-9 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                controller.hashtagFeaturedOnly
                  ? 'border-secondary-strong bg-secondary text-primary-active'
                  : 'border-border bg-card text-foreground hover:bg-background'
              }`}
            >
              Chỉ chủ đề đã ghim
            </button>

            <select
              name="hashtagSort"
              aria-label="Sắp xếp danh sách hashtag"
              value={controller.hashtagSort}
              onChange={(e) =>
                controller.handleHashtagSortChange(
                  e.target.value as AdminHashtagSort,
                )
              }
              className="lyora-fit-select h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground transition-colors cursor-pointer focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="posts_desc">Nhiều bài viết nhất</option>
              <option value="recent_7d_desc">Xu hướng 7 ngày</option>
              <option value="newest">Mới nhất</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={controller.hashtagSearchQuery}
              onChange={controller.handleHashtagSearchChange}
              placeholder="Tìm kiếm hashtag theo tên hoặc từ khóa không dấu..."
              aria-label="Tìm kiếm hashtag"
              className="h-9 w-full rounded-lg border border-border bg-background/40 pl-9 pr-8 text-sm text-foreground placeholder:text-muted focus:bg-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 transition-colors"
            />
            {controller.hashtagSearchQuery && (
              <button
                type="button"
                onClick={controller.handleClearHashtagSearch}
                aria-label="Xóa từ khóa tìm kiếm hashtag"
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:text-foreground cursor-pointer"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {controller.isHashtagsTransitioning && (
            <span
              role="status"
              aria-label="Đang đồng bộ danh sách hashtag"
              className="inline-flex items-center gap-1.5 text-xs text-muted shrink-0"
            >
              <LoadingSpinner size="sm" />
              <span className="hidden sm:inline">Đang đồng bộ...</span>
            </span>
          )}
        </div>
      </div>

      {/* Content */}
      {controller.isHashtagsInitialLoading ? (
        <AdminHashtagsTableSkeleton />
      ) : controller.isHashtagsError ? (
        <div className="p-6">
          <ErrorState
            title="Không thể tải danh sách hashtag"
            description="Kết nối máy chủ bị gián đoạn khi tải dữ liệu hashtag. Vui lòng thử lại."
            onRetry={controller.handleRetryHashtags}
          />
        </div>
      ) : (
        <div
          aria-busy={controller.isHashtagsTransitioning}
          className="relative"
        >
          {controller.isHashtagsTransitioning && (
            <AdminTableTransitionOverlay label="Đang tải danh sách hashtag..." />
          )}

          <div
            className={`transition-opacity duration-150 ${
              controller.isHashtagsTransitioning
                ? 'opacity-50 pointer-events-none select-none'
                : ''
            }`}
          >
            {controller.adminHashtags.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  compact
                  title="Chưa có hashtag phù hợp"
                  description="Không tìm thấy hashtag nào khớp với bộ lọc hiện tại. Khi người dùng hoặc quản trị viên đăng bài kèm #hashtag, dữ liệu sẽ hiển thị tại đây."
                />
              </div>
            ) : (
              <>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-background/60">
                <tr>
                  <th
                    scope="col"
                    className="border-b border-border py-3 px-4 text-xs font-medium text-muted whitespace-nowrap"
                  >
                    Hashtag
                  </th>
                  <th
                    scope="col"
                    className="border-b border-border py-3 px-3 text-xs font-medium text-muted whitespace-nowrap"
                  >
                    Trạng thái
                  </th>
                  <th
                    scope="col"
                    className="border-b border-border py-3 px-3 text-xs font-medium text-muted text-right whitespace-nowrap"
                  >
                    Số bài viết
                  </th>
                  <th
                    scope="col"
                    className="border-b border-border py-3 px-3 text-xs font-medium text-muted whitespace-nowrap"
                  >
                    Ghi chú kiểm duyệt
                  </th>
                  <th
                    scope="col"
                    className="border-b border-border py-3 px-4 text-xs font-medium text-muted text-right whitespace-nowrap"
                  >
                    Thao tác
                  </th>
                </tr>
              </thead>

              <tbody>
                {controller.adminHashtags.map((item) => {
                  const isFeaturing =
                    controller.featuringHashtagId === item.id;
                  const canFeature = item.status === 'ACTIVE';

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-background/50 transition-colors"
                    >
                      <th
                        scope="row"
                        className="border-b border-border py-3.5 px-4 align-middle font-normal"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              controller.handleFilterByHashtag(item.name)
                            }
                            className="text-sm font-semibold text-primary hover:text-primary-hover hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          >
                            #{item.name}
                          </button>

                          {item.isFeatured && (
                            <span className="inline-flex items-center rounded-full border border-secondary-strong bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary-active">
                              Đã ghim
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted font-mono">
                          /{item.slug}
                        </p>
                      </th>

                      <td className="border-b border-border py-3.5 px-3 align-middle">
                        {renderHashtagStatusBadge(item)}
                      </td>

                      <td className="border-b border-border py-3.5 px-3 align-middle text-right tabular-nums">
                        <p className="text-sm font-semibold text-foreground">
                          {item.totalPostsCount.toLocaleString('vi-VN')}
                        </p>
                        <p className="text-[11px] text-muted">
                          7 ngày:{' '}
                          {item.recent7dPostsCount.toLocaleString('vi-VN')} · Công
                          khai: {item.publicPostsCount.toLocaleString('vi-VN')}
                        </p>
                      </td>

                      <td className="border-b border-border py-3.5 px-3 align-middle max-w-[280px]">
                        {item.moderationReason ? (
                          <div className="space-y-0.5">
                            <p
                              title={item.moderationReason}
                              className="text-xs text-foreground line-clamp-3 whitespace-pre-wrap break-words"
                            >
                              {item.moderationReason}
                            </p>
                            {item.moderatedAt && (
                              <p className="text-[11px] text-muted tabular-nums">
                                Cập nhật: {formatDateTime(item.moderatedAt)}
                              </p>
                            )}
                          </div>
                        ) : item.moderatedAt ? (
                          <div className="space-y-0.5">
                            <p className="text-xs italic text-muted">
                              Không có ghi chú
                            </p>
                            <p className="text-[11px] text-muted tabular-nums">
                              Cập nhật: {formatDateTime(item.moderatedAt)}
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>

                      <td className="border-b border-border py-3.5 px-4 align-middle text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              controller.handleFilterByHashtag(item.name)
                            }
                            className="h-8 px-2.5 py-1 text-xs gap-1"
                          >
                            <EyeIcon className="w-3.5 h-3.5" />
                            <span>Xem bài viết</span>
                          </Button>

                          <Button
                            type="button"
                            variant={item.isFeatured ? 'primary' : 'outline'}
                            disabled={!canFeature || isFeaturing}
                            isLoading={isFeaturing}
                            onClick={() =>
                              void controller.handleToggleFeatureHashtag(item)
                            }
                            title={
                              canFeature
                                ? item.isFeatured
                                  ? 'Bỏ ghim khỏi chủ đề nổi bật'
                                  : 'Ghim lên chủ đề nổi bật'
                                : 'Chỉ có thể ghim hashtag đang hoạt động'
                            }
                            className="h-8 px-2.5 py-1 text-xs"
                          >
                            {item.isFeatured ? 'Bỏ ghim' : 'Ghim'}
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              controller.handleOpenHashtagModerationModal(item)
                            }
                            className="h-8 px-2.5 py-1 text-xs"
                          >
                            Kiểm duyệt
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-border">
            {controller.adminHashtags.map((item) => {
              const isFeaturing = controller.featuringHashtagId === item.id;
              const canFeature = item.status === 'ACTIVE';

              return (
                <article key={item.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            controller.handleFilterByHashtag(item.name)
                          }
                          className="text-sm font-semibold text-primary hover:text-primary-hover hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        >
                          #{item.name}
                        </button>
                        {item.isFeatured && (
                          <span className="inline-flex items-center rounded-full border border-secondary-strong bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary-active">
                            Đã ghim
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted font-mono">
                        /{item.slug}
                      </p>
                    </div>
                    {renderHashtagStatusBadge(item)}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="font-semibold text-foreground">
                      {item.totalPostsCount.toLocaleString('vi-VN')} bài viết
                    </span>
                    <span className="text-muted">
                      7 ngày: {item.recent7dPostsCount.toLocaleString('vi-VN')} ·
                      Công khai: {item.publicPostsCount.toLocaleString('vi-VN')}
                    </span>
                  </div>

                  {(item.moderationReason || item.moderatedAt) && (
                    <div className="rounded-lg border border-border bg-background/60 p-2.5 space-y-1">
                      <p className="text-[11px] font-medium text-muted">
                        Ghi chú kiểm duyệt
                      </p>
                      <p className="text-xs text-foreground whitespace-pre-wrap break-words">
                        {item.moderationReason || 'Không có ghi chú'}
                      </p>
                      {item.moderatedAt && (
                        <p className="text-[11px] text-muted tabular-nums">
                          Cập nhật: {formatDateTime(item.moderatedAt)}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-border">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        controller.handleFilterByHashtag(item.name)
                      }
                      className="h-8 px-2.5 py-1 text-xs gap-1"
                    >
                      <EyeIcon className="w-3.5 h-3.5" />
                      <span>Xem bài viết</span>
                    </Button>

                    <Button
                      type="button"
                      variant={item.isFeatured ? 'primary' : 'outline'}
                      disabled={!canFeature || isFeaturing}
                      isLoading={isFeaturing}
                      onClick={() =>
                        void controller.handleToggleFeatureHashtag(item)
                      }
                      className="h-8 px-2.5 py-1 text-xs"
                    >
                      {item.isFeatured ? 'Bỏ ghim' : 'Ghim'}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        controller.handleOpenHashtagModerationModal(item)
                      }
                      className="h-8 px-2.5 py-1 text-xs"
                    >
                      Kiểm duyệt
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-border px-5 py-3.5 bg-card">
            <p className="text-xs text-muted tabular-nums">
              Hiển thị{' '}
              <span className="font-medium text-foreground">
                {startItem}–{endItem}
              </span>{' '}
              trong tổng số{' '}
              <span className="font-medium text-foreground">
                {meta.totalItems.toLocaleString('vi-VN')}
              </span>{' '}
              hashtag
            </p>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={!meta.hasPrevPage || controller.isHashtagsFetching}
                onClick={() => controller.handleHashtagPageChange(meta.page - 1)}
                className="min-h-9 sm:min-h-8 px-3 py-1 text-xs"
              >
                Trang trước
              </Button>
              <span className="px-2 text-xs text-muted tabular-nums">
                Trang{' '}
                <strong className="font-medium text-foreground">
                  {meta.page}
                </strong>{' '}
                / {Math.max(1, meta.totalPages)}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={!meta.hasNextPage || controller.isHashtagsFetching}
                onClick={() => controller.handleHashtagPageChange(meta.page + 1)}
                className="min-h-9 sm:min-h-8 px-3 py-1 text-xs"
              >
                Trang sau
              </Button>
            </div>
          </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
