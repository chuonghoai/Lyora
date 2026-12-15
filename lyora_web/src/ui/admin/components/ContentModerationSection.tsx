import React from 'react';
import { AppImage, Button, EmptyState, ErrorState, formatDateTime } from '@/core';
import {
  POST_AI_SEVERITY_LABELS,
  POST_AI_VIOLATION_CATEGORY_LABELS,
  POST_MODERATION_ACTION_LABELS,
  type AdminPostModerationReviewItem,
} from '@/features/posts';
import { ArrowRightIcon } from './AdminIcons';

export interface ContentModerationSectionProps {
  items: AdminPostModerationReviewItem[];
  pendingTotal: number;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onViewAll: () => void;
}

function renderSeverityBadge(item: AdminPostModerationReviewItem) {
  if (item.aiSeverity === 'HIGH') {
    return (
      <span className="inline-flex items-center rounded-full border border-error/30 bg-error/10 px-2 py-0.5 text-[11px] font-semibold text-error whitespace-nowrap">
        {POST_AI_SEVERITY_LABELS.HIGH}
      </span>
    );
  }
  if (item.aiSeverity === 'MEDIUM') {
    return (
      <span className="inline-flex items-center rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-[11px] font-semibold text-warning whitespace-nowrap">
        {POST_AI_SEVERITY_LABELS.MEDIUM}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-semibold text-muted whitespace-nowrap">
      {POST_AI_SEVERITY_LABELS.LOW}
    </span>
  );
}

export const ContentModerationSection: React.FC<
  ContentModerationSectionProps
> = ({ items, pendingTotal, isLoading, isError, onRetry, onViewAll }) => {
  if (isLoading) {
    return (
      <section
        aria-label="Đang tải hàng chờ kiểm duyệt nội dung"
        className="rounded-xl border border-border bg-card p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="h-5 w-44 rounded bg-secondary/50 animate-pulse" />
          <div className="h-8 w-24 rounded bg-border/70 animate-pulse" />
        </div>
        <div className="space-y-3">
          {[0, 1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="rounded-lg border border-border p-3.5 space-y-2 animate-pulse"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="h-3.5 w-36 rounded bg-secondary/50" />
                <div className="h-4 w-20 rounded-full bg-border/70" />
              </div>
              <div className="h-3 w-full rounded bg-border/70" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (isError) {
    return (
      <section
        aria-labelledby="content-moderation-heading"
        className="rounded-xl border border-border bg-card p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="content-moderation-heading"
            className="text-base font-semibold text-foreground"
          >
            Kiểm duyệt nội dung
          </h2>
          <Button
            type="button"
            variant="outline"
            onClick={onViewAll}
            className="h-8 px-3 py-1 text-xs gap-1.5 border-border bg-card text-foreground hover:bg-background"
          >
            <span>Tất cả</span>
            <ArrowRightIcon className="w-3.5 h-3.5 text-muted" />
          </Button>
        </div>

        <ErrorState
          compact
          title="Không thể tải bài viết bị AI chặn"
          description="Kết nối tới hàng chờ duyệt AI của hệ thống quản lý bài viết gặp sự cố."
          onRetry={onRetry}
        />
      </section>
    );
  }

  return (
    <section
      aria-labelledby="content-moderation-heading"
      className="rounded-xl border border-border bg-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="content-moderation-heading"
              className="text-base font-semibold text-foreground"
            >
              Kiểm duyệt nội dung
            </h2>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                pendingTotal > 0
                  ? 'border-error/30 bg-error/10 text-error'
                  : 'border-success/30 bg-success/10 text-success'
              }`}
            >
              {pendingTotal > 0
                ? `${pendingTotal.toLocaleString('vi-VN')} chờ duyệt AI`
                : 'Không có tồn đọng'}
            </span>
          </div>
          <p className="text-xs text-muted">
            Bài viết vi phạm mới nhất do AI tự động chặn khi thành viên đăng tải.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={onViewAll}
          className="h-8 shrink-0 px-3 py-1 text-xs gap-1.5 border-border bg-card text-foreground hover:bg-background"
        >
          <span>Tất cả</span>
          <ArrowRightIcon className="w-3.5 h-3.5 text-muted" />
        </Button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          compact
          title="Chưa có bài viết bị AI chặn chờ duyệt"
          description="Khi AI phát hiện và chặn bài viết vi phạm từ người dùng, báo cáo sẽ tự động xuất hiện tại đây."
        />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border overflow-hidden">
          {items.slice(0, 5).map((item) => {
            const visibleCategories = item.aiCategories.slice(0, 2);
            const remainingCategories =
              item.aiCategories.length - visibleCategories.length;

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={onViewAll}
                  className="w-full p-3.5 text-left space-y-2 bg-card hover:bg-background transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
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
                        <p className="text-[11px] text-muted tabular-nums">
                          {POST_MODERATION_ACTION_LABELS[item.actionType]} ·{' '}
                          {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                    </div>

                    {renderSeverityBadge(item)}
                  </div>

                  <p className="text-xs font-medium text-foreground line-clamp-1">
                    {item.aiSummary}
                  </p>

                  {item.content.trim() && (
                    <p className="text-xs text-muted line-clamp-2">
                      “{item.content.trim()}”
                    </p>
                  )}

                  {visibleCategories.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {visibleCategories.map((cat) => (
                        <span
                          key={cat}
                          className="inline-flex items-center rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-muted"
                        >
                          {POST_AI_VIOLATION_CATEGORY_LABELS[cat] ?? cat}
                        </span>
                      ))}
                      {remainingCategories > 0 && (
                        <span className="text-[11px] text-muted">
                          +{remainingCategories}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
