import React from 'react';
import { AppImage, Button, EmptyState, ErrorState } from '@/core';
import type { AdminTopLikedPostsResponse } from '@/features/posts';
import { AdminReactionIcon, ArrowRightIcon } from './AdminIcons';

export interface PostEngagementSectionProps {
  data: AdminTopLikedPostsResponse | null;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onViewAll: () => void;
  onOpenPost: (postId: string) => void;
}

function formatMonthVi(monthKey?: string): string {
  if (!monthKey) return 'Tháng hiện tại';
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  return `Tháng ${match[2]}/${match[1]}`;
}

export const PostEngagementSection: React.FC<PostEngagementSectionProps> = ({
  data,
  isLoading,
  isError,
  onRetry,
  onViewAll,
  onOpenPost,
}) => {
  const monthLabel = formatMonthVi(data?.month);

  if (isLoading) {
    return (
      <section
        aria-label="Đang tải tương tác bài viết"
        className="rounded-xl border border-border bg-card p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="h-5 w-44 rounded bg-secondary/50 animate-pulse" />
          <div className="h-8 w-24 rounded bg-border/70 animate-pulse" />
        </div>
        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((slot) => (
            <div
              key={slot}
              className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 animate-pulse"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="h-7 w-7 rounded-full bg-secondary/50 shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-32 rounded bg-secondary/50" />
                  <div className="h-3 w-52 rounded bg-border/70" />
                </div>
              </div>
              <div className="h-6 w-14 rounded bg-secondary/50 shrink-0" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (isError || !data) {
    return (
      <section
        aria-labelledby="post-engagement-heading"
        className="rounded-xl border border-border bg-card p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="post-engagement-heading"
            className="text-base font-semibold text-foreground"
          >
            Tương tác bài viết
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
          title="Không thể tải xếp hạng lượt thích"
          description="Kết nối tới API thống kê tương tác bài viết trong tháng gặp gián đoạn."
          onRetry={onRetry}
        />
      </section>
    );
  }

  const totalMonthlyReactions = data.summary?.totalMonthlyReactions ?? 0;
  const items = Array.isArray(data.items) ? data.items : [];

  return (
    <section
      aria-labelledby="post-engagement-heading"
      className="rounded-xl border border-border bg-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="post-engagement-heading"
              className="text-base font-semibold text-foreground"
            >
              Tương tác bài viết
            </h2>
            <span className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-muted">
              {monthLabel}
            </span>
          </div>
          <p className="text-xs text-muted tabular-nums">
            Top 5 bài viết nhiều lượt thích nhất · Tổng{' '}
            {totalMonthlyReactions.toLocaleString('vi-VN')} lượt cảm xúc trong
            tháng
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
          title="Chưa có bài viết nổi bật trong tháng"
          description="Khi người dùng thả cảm xúc cho bài viết trong tháng này, bảng xếp hạng sẽ hiển thị tại đây."
        />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border overflow-hidden">
          {items.slice(0, 5).map((item) => {
            const rankBadgeClass =
              item.rank === 1
                ? 'border-accent/35 bg-accent/10 text-accent'
                : item.rank <= 3
                  ? 'border-secondary-strong bg-secondary text-primary-active'
                  : 'border-border bg-background text-muted';

            const excerpt =
              item.content.trim() ||
              (item.mediaCount > 0
                ? `Bài viết đính kèm ${item.mediaCount} tệp phương tiện`
                : 'Bài viết chia sẻ');

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onOpenPost(item.id)}
                  className="w-full p-3.5 flex items-center justify-between gap-3 text-left bg-card hover:bg-background transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold tabular-nums ${rankBadgeClass}`}
                    >
                      #{item.rank}
                    </span>

                    {item.author.avatarUrl ? (
                      <AppImage
                        src={item.author.avatarUrl}
                        alt={item.author.fullName}
                        rounded
                        className="h-9 w-9 shrink-0 border border-border"
                      />
                    ) : (
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-xs font-semibold text-primary-active">
                        {item.author.fullName.charAt(0).toUpperCase()}
                      </span>
                    )}

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-foreground truncate">
                          {item.author.fullName}
                        </span>
                        {item.moderationStatus === 'HIDDEN' && (
                          <span className="shrink-0 rounded-full border border-warning/30 bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium text-warning">
                            Đã ẩn
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted line-clamp-1">
                        {excerpt}
                      </p>
                      <p className="text-[11px] text-muted tabular-nums">
                        Tổng: {item.totalReactionCount.toLocaleString('vi-VN')}{' '}
                        cảm xúc · {item.commentCount.toLocaleString('vi-VN')} bình
                        luận
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.thumbnailUrl && (
                      <AppImage
                        src={item.thumbnailUrl}
                        alt="Ảnh đính kèm bài viết"
                        className="hidden sm:block h-10 w-10 rounded-lg border border-border shrink-0"
                      />
                    )}
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-accent/25 bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent tabular-nums">
                      <AdminReactionIcon type="LIKE" className="w-3.5 h-3.5" />
                      <span>
                        {item.monthlyReactionCount.toLocaleString('vi-VN')}
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
