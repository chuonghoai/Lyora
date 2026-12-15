import React, { useEffect, useMemo, useRef } from 'react';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingSpinner,
  LoadingState,
} from '@/core';
import type { AdminHashtagItem } from '@/features/hashtags';
import { CloseIcon, HashIcon, SearchIcon } from '../components/AdminIcons';
import type { AdminPostsController } from './admin-posts.controller';
import { AdminDialog } from './AdminDialog';

export interface AdminHashtagFilterModalProps {
  controller: AdminPostsController;
}

function renderPickerStatusBadge(item: AdminHashtagItem) {
  if (item.status === 'BLOCKED') {
    return (
      <span className="inline-flex items-center rounded-full border border-error/30 bg-error/10 px-2 py-0.5 text-[11px] font-medium text-error whitespace-nowrap">
        Đã cấm
      </span>
    );
  }
  if (item.status === 'MUTED') {
    return (
      <span className="inline-flex items-center rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning whitespace-nowrap">
        Ẩn khỏi xu hướng
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success whitespace-nowrap">
      Đang hoạt động
    </span>
  );
}

export const AdminHashtagFilterModal: React.FC<
  AdminHashtagFilterModalProps
> = ({ controller }) => {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isOpen = controller.isHashtagFilterModalOpen;

  useEffect(() => {
    if (!isOpen) return;
    const frameId = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [isOpen]);

  const selectedSet = useMemo(
    () =>
      new Set(
        controller.draftSelectedHashtags.map((tag) => tag.toLowerCase()),
      ),
    [controller.draftSelectedHashtags],
  );

  const meta = controller.hashtagPickerPaginationMeta;
  const startItem =
    meta.totalItems === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const endItem = Math.min(meta.page * meta.limit, meta.totalItems);

  return (
    <AdminDialog
      open={isOpen}
      onClose={controller.handleCloseHashtagFilterModal}
      labelledBy="admin-hashtag-filter-title"
      closedBy="any"
      maxWidthClassName="max-w-xl"
    >
      <div className="flex max-h-[min(88dvh,720px)] flex-col overflow-hidden rounded-2xl bg-card">
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 shrink-0">
          <div className="min-w-0 space-y-0.5">
            <h2
              id="admin-hashtag-filter-title"
              className="text-base font-semibold text-foreground"
            >
              Lọc bài viết theo Hashtag
            </h2>
            <p className="text-xs text-muted leading-relaxed">
              Chọn một hoặc nhiều hashtag để hiển thị các bài viết có gắn ít nhất một hashtag đã chọn.
            </p>
          </div>

          <button
            type="button"
            onClick={controller.handleCloseHashtagFilterModal}
            aria-label="Đóng hộp thoại lọc hashtag"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </header>

        <div className="border-b border-border px-5 py-3.5 space-y-3 shrink-0 bg-card">
          <div className="relative">
            <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={controller.hashtagPickerSearchQuery}
              onChange={controller.handleHashtagPickerSearchChange}
              placeholder="Tìm kiếm hashtag theo tên hoặc từ khóa không dấu..."
              aria-label="Tìm kiếm hashtag"
              className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-8 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            {controller.hashtagPickerSearchQuery && (
              <button
                type="button"
                onClick={controller.handleClearHashtagPickerSearch}
                aria-label="Xóa từ khóa tìm kiếm hashtag"
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:text-foreground cursor-pointer"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {controller.draftSelectedHashtags.length > 0 && (
            <div className="space-y-2 rounded-xl border border-border bg-background/50 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground tabular-nums">
                  Đã chọn {controller.draftSelectedHashtags.length} hashtag
                </span>
                <button
                  type="button"
                  onClick={controller.handleClearDraftHashtags}
                  className="text-xs font-medium text-primary hover:text-primary-hover hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  Bỏ chọn tất cả
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 max-h-20 overflow-y-auto">
                {controller.draftSelectedHashtags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full border border-secondary-strong bg-secondary px-2.5 py-0.5 text-xs font-medium text-primary-active"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() => controller.handleToggleDraftHashtag(tag)}
                      aria-label={`Bỏ chọn hashtag #${tag}`}
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-card/80 cursor-pointer"
                    >
                      <CloseIcon className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
          {controller.isHashtagPickerInitialLoading ? (
            <LoadingState
              variant="skeleton-list"
              count={5}
              label="Đang tải danh sách hashtag..."
            />
          ) : controller.isHashtagPickerError ? (
            <ErrorState
              compact
              title="Không thể tải danh sách hashtag"
              description="Kết nối máy chủ bị gián đoạn khi tải danh sách hashtag. Vui lòng thử lại."
              onRetry={controller.handleRetryHashtagPicker}
            />
          ) : controller.hashtagPickerItems.length === 0 ? (
            <EmptyState
              compact
              icon={<HashIcon className="w-5 h-5" />}
              title="Không tìm thấy hashtag phù hợp"
              description={
                controller.hashtagPickerSearchQuery.trim()
                  ? 'Thử nhập từ khóa khác hoặc bỏ bớt ký tự tìm kiếm.'
                  : 'Hiện chưa có hashtag nào được ghi nhận trong hệ thống.'
              }
            />
          ) : (
            <ul
              aria-busy={controller.isHashtagPickerTransitioning}
              className={`space-y-1.5 transition-opacity duration-150 ${
                controller.isHashtagPickerTransitioning ? 'opacity-60' : ''
              }`}
            >
              {controller.hashtagPickerItems.map((item) => {
                const isChecked =
                  selectedSet.has(item.normalizedName.toLowerCase()) ||
                  selectedSet.has(item.name.toLowerCase());

                return (
                  <li key={item.id}>
                    <label
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors cursor-pointer ${
                        isChecked
                          ? 'border-secondary-strong bg-secondary/35'
                          : 'border-border bg-background/40 hover:bg-background/80'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            controller.handleToggleDraftHashtag(item.name)
                          }
                          aria-label={`Chọn hashtag #${item.name}`}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        />

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-foreground break-all">
                              #{item.name}
                            </span>
                            {item.isFeatured && (
                              <span className="inline-flex items-center rounded-full border border-secondary-strong bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary-active">
                                Đã ghim
                              </span>
                            )}
                            {renderPickerStatusBadge(item)}
                          </div>
                          <p className="text-[11px] text-muted font-mono truncate">
                            /{item.slug}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-xs font-semibold text-foreground">
                          {item.totalPostsCount.toLocaleString('vi-VN')} bài viết
                        </p>
                        <p className="text-[11px] text-muted">
                          7 ngày:{' '}
                          {item.recent7dPostsCount.toLocaleString('vi-VN')}
                        </p>
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {!controller.isHashtagPickerInitialLoading &&
          !controller.isHashtagPickerError &&
          meta.totalItems > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-t border-border px-5 py-2.5 bg-background/40 shrink-0">
              <p className="text-xs text-muted tabular-nums">
                Hiển thị{' '}
                <span className="font-medium text-foreground">
                  {startItem}–{endItem}
                </span>{' '}
                /{' '}
                <span className="font-medium text-foreground">
                  {meta.totalItems.toLocaleString('vi-VN')}
                </span>{' '}
                hashtag
              </p>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    !meta.hasPrevPage || controller.isHashtagPickerFetching
                  }
                  onClick={() =>
                    controller.handleHashtagPickerPageChange(meta.page - 1)
                  }
                  className="min-h-8 px-2.5 py-1 text-xs"
                >
                  Trang trước
                </Button>
                <span className="px-1.5 text-xs text-muted tabular-nums">
                  Trang{' '}
                  <strong className="font-medium text-foreground">
                    {meta.page}
                  </strong>{' '}
                  / {Math.max(1, meta.totalPages)}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    !meta.hasNextPage || controller.isHashtagPickerFetching
                  }
                  onClick={() =>
                    controller.handleHashtagPickerPageChange(meta.page + 1)
                  }
                  className="min-h-8 px-2.5 py-1 text-xs"
                >
                  Trang sau
                </Button>
              </div>
            </div>
          )}

        <footer className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 bg-card shrink-0">
          <div className="text-xs text-muted tabular-nums">
            {controller.isHashtagPickerTransitioning ? (
              <span
                role="status"
                aria-label="Đang đồng bộ danh sách hashtag"
                className="inline-flex items-center gap-1.5"
              >
                <LoadingSpinner size="sm" />
                <span>Đang đồng bộ...</span>
              </span>
            ) : controller.draftSelectedHashtags.length > 0 ? (
              <span>
                Đã chọn{' '}
                <strong className="font-semibold text-foreground">
                  {controller.draftSelectedHashtags.length}
                </strong>{' '}
                hashtag
              </span>
            ) : (
              <span>Chưa chọn hashtag nào</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={controller.handleCloseHashtagFilterModal}
              className="h-9 px-3 text-xs"
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={controller.handleApplyHashtagFilter}
              className="h-9 px-4 text-xs"
            >
              {controller.draftSelectedHashtags.length > 0
                ? `Áp dụng (${controller.draftSelectedHashtags.length})`
                : 'Áp dụng'}
            </Button>
          </div>
        </footer>
      </div>
    </AdminDialog>
  );
};
