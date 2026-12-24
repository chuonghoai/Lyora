import React from 'react';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  formatDateTime,
} from '@/core';
import {
  POST_AI_SEVERITY_LABELS,
  POST_AI_VIOLATION_CATEGORY_LABELS,
  POST_MODERATION_ACTION_LABELS,
  POST_MODERATION_REVIEW_STATUS_LABELS,
  type AdminPostModerationReviewItem,
  type AdminPostModerationReviewStatusFilter,
  type PostAiModerationSeverity,
  type PostModerationReviewActionType,
} from '@/features/posts';
import {
  AdminNavIcon,
  CloseIcon,
  EyeIcon,
  RefreshIcon,
  SearchIcon,
} from '../components/AdminIcons';
import { AdminPostVisibilityChip } from '../components/AdminPostVisibilityChip';
import type { AdminPostsController } from './admin-posts.controller';

const AI_REVIEW_STATUS_FILTERS: {
  value: AdminPostModerationReviewStatusFilter;
  label: string;
}[] = [
  { value: 'PENDING', label: 'Chờ duyệt' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'REJECTED', label: 'Đã từ chối' },
  { value: 'ALL', label: 'Tất cả' },
];

const SEVERITY_FILTER_OPTIONS: {
  value: 'ALL' | PostAiModerationSeverity;
  label: string;
}[] = [
  { value: 'ALL', label: 'Mọi mức độ' },
  { value: 'HIGH', label: 'Mức độ cao' },
  { value: 'MEDIUM', label: 'Cần xem xét' },
  { value: 'LOW', label: 'Mức độ nhẹ' },
];

const ACTION_FILTER_OPTIONS: {
  value: 'ALL' | PostModerationReviewActionType;
  label: string;
}[] = [
  { value: 'ALL', label: 'Mọi thao tác' },
  { value: 'CREATE', label: 'Đăng bài mới' },
  { value: 'UPDATE', label: 'Chỉnh sửa bài' },
  { value: 'SHARE', label: 'Chia sẻ lên bảng tin' },
];

function renderSeverityBadge(item: AdminPostModerationReviewItem) {
  if (item.isTechnicalFallback) {
    return (
      <span className="inline-flex items-center rounded-full border border-warning/35 bg-warning/10 px-2.5 py-0.5 text-[11px] font-semibold text-warning whitespace-nowrap">
        AI tạm gián đoạn
      </span>
    );
  }
  if (item.aiSeverity === 'HIGH') {
    return (
      <span className="inline-flex items-center rounded-full border border-error/35 bg-error/10 px-2.5 py-0.5 text-[11px] font-semibold text-error whitespace-nowrap">
        {POST_AI_SEVERITY_LABELS.HIGH}
      </span>
    );
  }
  if (item.aiSeverity === 'MEDIUM') {
    return (
      <span className="inline-flex items-center rounded-full border border-warning/35 bg-warning/10 px-2.5 py-0.5 text-[11px] font-semibold text-warning whitespace-nowrap">
        {POST_AI_SEVERITY_LABELS.MEDIUM}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-semibold text-muted whitespace-nowrap">
      {POST_AI_SEVERITY_LABELS.LOW}
    </span>
  );
}

function renderStatusBadge(status: AdminPostModerationReviewItem['status']) {
  if (status === 'APPROVED') {
    return (
      <span className="inline-flex items-center rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-[11px] font-semibold text-success whitespace-nowrap">
        {POST_MODERATION_REVIEW_STATUS_LABELS.APPROVED}
      </span>
    );
  }
  if (status === 'REJECTED') {
    return (
      <span className="inline-flex items-center rounded-full border border-error/30 bg-error/10 px-2.5 py-0.5 text-[11px] font-semibold text-error whitespace-nowrap">
        {POST_MODERATION_REVIEW_STATUS_LABELS.REJECTED}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-secondary-strong bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-primary-active whitespace-nowrap">
      {POST_MODERATION_REVIEW_STATUS_LABELS.PENDING}
    </span>
  );
}

function getApproveButtonLabel(actionType: PostModerationReviewActionType): string {
  switch (actionType) {
    case 'UPDATE':
      return 'Duyệt & Lưu sửa';
    case 'SHARE':
      return 'Duyệt & Chia sẻ';
    case 'CREATE':
    default:
      return 'Duyệt & Đăng bài';
  }
}

export interface AdminAiModerationQueueTabProps {
  controller: AdminPostsController;
}

export const AdminAiModerationQueueTab: React.FC<
  AdminAiModerationQueueTabProps
> = ({ controller }) => {
  const startItem =
    controller.aiReviewsPaginationMeta.totalItems === 0
      ? 0
      : (controller.aiReviewsPaginationMeta.page - 1) *
          controller.aiReviewsPaginationMeta.limit +
        1;
  const endItem = Math.min(
    controller.aiReviewsPaginationMeta.page *
      controller.aiReviewsPaginationMeta.limit,
    controller.aiReviewsPaginationMeta.totalItems,
  );

  return (
    <section
      aria-label="Hàng chờ kiểm duyệt thủ công các bài viết bị AI chặn"
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      {controller.focusedAiReviewId && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/60 px-5 py-3">
          <p className="text-xs text-foreground">
            Đang xem một yêu cầu duyệt được mở từ nhật ký hoạt động AI.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={controller.handleClearFocusedAiReview}
            className="h-8 px-3 py-1 text-xs"
          >
            Xem tất cả yêu cầu
          </Button>
        </div>
      )}

      {/* Toolbar lọc */}
      <div className="border-b border-border p-4 sm:p-5 space-y-3 bg-card">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Lọc hàng chờ duyệt AI theo trạng thái"
            className="inline-flex self-start flex-wrap rounded-lg border border-border bg-background p-1"
          >
            {AI_REVIEW_STATUS_FILTERS.map((opt) => {
              const active = controller.aiReviewStatusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() =>
                    controller.handleAiReviewStatusFilterChange(opt.value)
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

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Lọc theo mức độ cảnh báo AI"
              value={controller.aiReviewSeverityFilter}
              onChange={(e) =>
                controller.handleAiReviewSeverityFilterChange(
                  e.target.value as 'ALL' | PostAiModerationSeverity,
                )
              }
              className="h-9 rounded-lg border border-border bg-background/50 px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {SEVERITY_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo loại thao tác bài viết"
              value={controller.aiReviewActionFilter}
              onChange={(e) =>
                controller.handleAiReviewActionFilterChange(
                  e.target.value as 'ALL' | PostModerationReviewActionType,
                )
              }
              className="h-9 rounded-lg border border-border bg-background/50 px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {ACTION_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="relative w-full sm:w-64">
              <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={controller.aiReviewSearchQuery}
                onChange={controller.handleAiReviewSearchChange}
                placeholder="Tìm nội dung, lý do AI hoặc tác giả..."
                aria-label="Tìm kiếm hàng chờ duyệt AI"
                className="h-9 w-full rounded-lg border border-border bg-background/40 pl-9 pr-8 text-sm text-foreground placeholder:text-muted focus:bg-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 transition-colors"
              />
              {controller.aiReviewSearchQuery && (
                <button
                  type="button"
                  onClick={controller.handleClearAiReviewSearch}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:text-foreground cursor-pointer"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              isLoading={controller.isAiReviewsFetching}
              onClick={controller.handleRetryAiReviews}
              className="h-9 px-3 py-1.5 text-xs gap-1.5"
            >
              {!controller.isAiReviewsFetching && (
                <RefreshIcon className="w-3.5 h-3.5 text-muted" />
              )}
              <span>Đồng bộ</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Body */}
      {controller.isAiReviewsLoading ? (
        <div className="p-5 space-y-3 animate-pulse" role="status">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="h-36 rounded-xl bg-border/60" />
          ))}
        </div>
      ) : controller.isAiReviewsError ? (
        <div className="p-6">
          <ErrorState
            title="Không thể tải danh sách bài viết chờ duyệt AI"
            description="Kết nối máy chủ bị gián đoạn khi tải hàng chờ kiểm duyệt thủ công."
            onRetry={controller.handleRetryAiReviews}
          />
        </div>
      ) : controller.aiReviews.length === 0 ? (
        <div className="p-6">
          <EmptyState
            compact
            title="Không có bài viết nào trong danh sách"
            description={
              controller.aiReviewStatusFilter === 'PENDING'
                ? 'Hiện chưa có bài viết nào bị AI chặn đang chờ quản trị viên xét duyệt thủ công.'
                : 'Không tìm thấy yêu cầu kiểm duyệt nào khớp với bộ lọc hiện tại.'
            }
          />
        </div>
      ) : (
        <>
          <div className="divide-y divide-border">
            {controller.aiReviews.map((item) => {
              const authorInitials =
                item.author.fullName.trim().charAt(0).toUpperCase() || 'L';
              const visualMedia = item.media.filter((m) => m.type !== 'AUDIO');
              const audioMedia = item.media.filter((m) => m.type === 'AUDIO');

              return (
                <article
                  key={item.id}
                  className="p-4 sm:p-5 space-y-4 hover:bg-background/30 transition-colors"
                >
                  {/* Card Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {item.author.avatarUrl ? (
                        <AppImage
                          src={item.author.avatarUrl}
                          alt={item.author.fullName}
                          rounded
                          className="h-10 w-10 shrink-0 border border-border"
                        />
                      ) : (
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-bold text-primary-active border border-border">
                          {authorInitials}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {item.author.fullName}
                          </p>
                          <span className="text-xs text-muted truncate">
                            {item.author.email}
                          </span>
                        </div>
                        <p className="text-xs text-muted tabular-nums">
                          Gửi lúc {formatDateTime(item.createdAt)} · Mã #
                          {item.id.slice(0, 8)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <span className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                        {POST_MODERATION_ACTION_LABELS[item.actionType]}
                      </span>
                      <AdminPostVisibilityChip visibility={item.visibility} />
                      {renderSeverityBadge(item)}
                      {renderStatusBadge(item.status)}
                    </div>
                  </div>

                  {/* Side-by-side comparison */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Left: User submission */}
                    <div className="lg:col-span-7 rounded-xl border border-border bg-background/50 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                          Nội dung người dùng đề xuất
                        </span>
                        {item.targetPostId && (
                          <button
                            type="button"
                            onClick={() =>
                              controller.handleOpenDetail(item.targetPostId!)
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                          >
                            <EyeIcon className="w-3.5 h-3.5" />
                            <span>Xem bài viết gốc</span>
                          </button>
                        )}
                      </div>

                      {item.content.trim() ? (
                        <p className="whitespace-pre-wrap break-words text-sm text-foreground leading-relaxed">
                          {item.content}
                        </p>
                      ) : (
                        <p className="text-xs italic text-muted">
                          (Không có nội dung văn bản — chỉ đính kèm phương tiện)
                        </p>
                      )}

                      {item.taggedUsers.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-muted">
                            Gắn thẻ:
                          </span>
                          {item.taggedUsers.map((user) => (
                            <span
                              key={user.id}
                              className="inline-flex items-center rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-primary-active"
                            >
                              @{user.fullName}
                            </span>
                          ))}
                        </div>
                      )}

                      {visualMedia.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {item.media.map((mediaItem, idx) =>
                            mediaItem.type === 'AUDIO' ? null : (
                              <button
                                key={mediaItem.id ?? `${mediaItem.url}-${idx}`}
                                type="button"
                                onClick={() =>
                                  controller.handleOpenLightbox(item.media, idx)
                                }
                                className="relative aspect-square rounded-lg border border-border bg-card overflow-hidden group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                              >
                                {mediaItem.type === 'IMAGE' ? (
                                  <AppImage
                                    src={mediaItem.url}
                                    alt={mediaItem.alt || 'Ảnh đính kèm'}
                                    className="h-full w-full rounded-none"
                                  />
                                ) : (
                                  <video
                                    src={mediaItem.url}
                                    className="h-full w-full object-cover"
                                    muted
                                  />
                                )}
                                <span className="absolute left-1.5 bottom-1.5 rounded bg-foreground/75 px-1.5 py-0.5 text-[10px] font-semibold text-card">
                                  {mediaItem.type === 'IMAGE' ? 'Ảnh' : 'Video'}
                                </span>
                              </button>
                            ),
                          )}
                        </div>
                      )}

                      {audioMedia.length > 0 && (
                        <div className="space-y-1.5">
                          {audioMedia.map((audioItem, idx) => (
                            <audio
                              key={audioItem.id ?? `${audioItem.url}-${idx}`}
                              controls
                              src={audioItem.url}
                              className="w-full h-9"
                            />
                          ))}
                        </div>
                      )}

                      {item.targetPostPreview && (
                        <div className="rounded-lg border border-border bg-card p-3 space-y-1">
                          <p className="text-[11px] font-semibold text-muted">
                            {item.actionType === 'SHARE'
                              ? `Bài viết được chia sẻ lại (${item.targetPostPreview.authorName})`
                              : 'Bài viết gốc trước khi chỉnh sửa'}
                          </p>
                          <p className="text-xs text-foreground line-clamp-3 break-words">
                            {item.targetPostPreview.content ||
                              `(${item.targetPostPreview.mediaCount} phương tiện đính kèm)`}
                          </p>
                        </div>
                      )}

                      {item.authorNote && (
                        <div className="rounded-lg border border-secondary-strong bg-secondary/25 p-3 space-y-1">
                          <p className="text-[11px] font-semibold text-primary-active">
                            Lời nhắn từ tác giả:
                          </p>
                          <p className="text-xs text-foreground whitespace-pre-wrap break-words">
                            {item.authorNote}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Right: AI assessment & Admin decision */}
                    <div className="lg:col-span-5 rounded-xl border border-border bg-card p-4 space-y-3 flex flex-col justify-between">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                            <AdminNavIcon name="ai" className="w-3.5 h-3.5 text-primary" />
                            <span>Đánh giá từ hệ thống AI</span>
                          </span>
                          {item.aiModel && (
                            <span className="text-[11px] font-mono text-muted">
                              {item.aiModel}
                            </span>
                          )}
                        </div>

                        {item.isTechnicalFallback && (
                          <div className="rounded-lg border border-warning/35 bg-warning/10 px-3 py-2 text-xs text-warning">
                            Hệ thống AI gặp gián đoạn kỹ thuật khi xử lý bài viết này nên đã chuyển sang hàng chờ duyệt thủ công.
                          </div>
                        )}

                        <p className="text-xs sm:text-sm font-semibold text-foreground">
                          {item.aiSummary}
                        </p>

                        {item.aiCategories.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {item.aiCategories.map((cat) => (
                              <span
                                key={cat}
                                className="inline-flex items-center rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground"
                              >
                                {POST_AI_VIOLATION_CATEGORY_LABELS[cat] ?? cat}
                              </span>
                            ))}
                          </div>
                        )}

                        <p className="text-xs text-muted leading-relaxed whitespace-pre-wrap break-words">
                          {item.aiExplanation}
                        </p>

                        {item.status !== 'PENDING' && (
                          <div className="pt-2.5 mt-2 border-t border-border space-y-1 text-xs">
                            <p className="font-semibold text-foreground">
                              Kết quả xử lý:{' '}
                              <span
                                className={
                                  item.status === 'APPROVED'
                                    ? 'text-success'
                                    : 'text-error'
                                }
                              >
                                {POST_MODERATION_REVIEW_STATUS_LABELS[item.status]}
                              </span>
                            </p>
                            {item.reviewedBy && (
                              <p className="text-muted">
                                Quản trị viên: {item.reviewedBy.fullName} (
                                {item.reviewedAt
                                  ? formatDateTime(item.reviewedAt)
                                  : '—'}
                                )
                              </p>
                            )}
                            {item.adminNote && (
                              <p className="text-foreground whitespace-pre-wrap break-words">
                                <strong>Ghi chú / Lý do:</strong>{' '}
                                {item.adminNote}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Footer action buttons */}
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-border">
                        {item.status === 'PENDING' ? (
                          <>
                            <Button
                              type="button"
                              variant="danger"
                              disabled={
                                controller.isApprovingAiReview ||
                                controller.isRejectingAiReview
                              }
                              onClick={() =>
                                controller.handleOpenRejectAiReviewModal(item)
                              }
                              className="text-xs"
                            >
                              Từ chối
                            </Button>
                            <Button
                              type="button"
                              variant="primary"
                              disabled={
                                controller.isApprovingAiReview ||
                                controller.isRejectingAiReview
                              }
                              onClick={() =>
                                controller.handleRequestApproveAiReview(item)
                              }
                              className="text-xs"
                            >
                              {getApproveButtonLabel(item.actionType)}
                            </Button>
                          </>
                        ) : item.status === 'APPROVED' && item.publishedPostId ? (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              controller.handleOpenDetail(item.publishedPostId!)
                            }
                            className="text-xs gap-1.5"
                          >
                            <EyeIcon className="w-3.5 h-3.5" />
                            <span>Xem bài đã đăng</span>
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-border px-5 py-3.5 bg-card">
            <p className="text-xs text-muted tabular-nums">
              Hiển thị{' '}
              <span className="font-medium text-foreground">
                {startItem}–{endItem}
              </span>{' '}
              trong tổng số{' '}
              <span className="font-medium text-foreground">
                {controller.aiReviewsPaginationMeta.totalItems.toLocaleString(
                  'vi-VN',
                )}
              </span>{' '}
              yêu cầu
            </p>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={
                  !controller.aiReviewsPaginationMeta.hasPrevPage ||
                  controller.isAiReviewsFetching
                }
                onClick={() =>
                  controller.handleAiReviewPageChange(
                    controller.aiReviewsPaginationMeta.page - 1,
                  )
                }
                className="min-h-9 sm:min-h-8 px-3 py-1 text-xs"
              >
                Trang trước
              </Button>
              <span className="px-2 text-xs text-muted tabular-nums">
                Trang{' '}
                <strong className="font-medium text-foreground">
                  {controller.aiReviewsPaginationMeta.page}
                </strong>{' '}
                / {Math.max(1, controller.aiReviewsPaginationMeta.totalPages)}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={
                  !controller.aiReviewsPaginationMeta.hasNextPage ||
                  controller.isAiReviewsFetching
                }
                onClick={() =>
                  controller.handleAiReviewPageChange(
                    controller.aiReviewsPaginationMeta.page + 1,
                  )
                }
                className="min-h-9 sm:min-h-8 px-3 py-1 text-xs"
              >
                Trang sau
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
};
