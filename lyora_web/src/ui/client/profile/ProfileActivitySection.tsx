import React from 'react';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  formatDateTime,
  formatRelativeTime,
  LoadingSpinner,
  LoadingState,
} from '@/core';
import type { MyActivityItem } from '@/features/user';
import {
  ArrowLeftIcon,
  BookmarkIcon,
  CommentIcon,
  GlobeIcon,
  HeartIcon,
  LockIcon,
  ShareIcon,
  ThumbUpIcon,
  UsersIcon,
} from '../home/ClientIcons';
import type { ProfileController } from './profile.controller';

export interface ProfileActivitySectionProps {
  controller: ProfileController;
}

const REACTION_LABELS: Record<string, string> = {
  LIKE: 'Thích',
  LOVE: 'Yêu thích',
  HAHA: 'Haha',
  WOW: 'Wow',
  SAD: 'Buồn',
  ANGRY: 'Phẫn nộ',
};

function getActivityBadge(item: MyActivityItem): {
  label: string;
  className: string;
  icon: React.ReactNode;
} {
  if (item.type === 'COMMENTED') {
    return {
      label: 'Đã bình luận',
      className: 'bg-secondary text-primary-active',
      icon: <CommentIcon className="w-3 h-3" />,
    };
  }
  if (item.type === 'SAVED') {
    return {
      label: 'Đã lưu',
      className: 'bg-secondary text-primary-active',
      icon: <BookmarkIcon className="w-3 h-3" filled />,
    };
  }
  if (item.type === 'REACTED') {
    const reactionKey = (item.reactionType ?? 'LIKE').toUpperCase();
    const label = REACTION_LABELS[reactionKey] ?? 'Đã bày tỏ cảm xúc';
    const isLove = reactionKey === 'LOVE';
    return {
      label,
      className: isLove ? 'bg-accent/10 text-accent' : 'bg-secondary text-primary-active',
      icon: isLove ? (
        <HeartIcon className="w-3 h-3" filled />
      ) : (
        <ThumbUpIcon className="w-3 h-3" />
      ),
    };
  }
  const shareLabel =
    item.shareMode === 'LINK'
      ? 'Sao chép liên kết'
      : 'Chia sẻ lên bảng tin';
  return {
    label: shareLabel,
    className: 'bg-secondary text-primary-active',
    icon: <ShareIcon className="w-3 h-3" />,
  };
}

export const ProfileActivitySection: React.FC<ProfileActivitySectionProps> = ({
  controller,
}) => {
  if (!controller.profile || !controller.isOwnProfile) return null;

  return (
    <section
      aria-label="Lịch sử tương tác cá nhân"
      className="mx-auto w-full max-w-4xl space-y-4"
    >
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-foreground">
              Lịch sử tương tác
            </h2>
            <p className="text-xs text-muted">
              Chỉ riêng bạn mới nhìn thấy danh sách bài viết bạn đã bình luận, yêu thích, chia sẻ hoặc lưu lại.
            </p>
          </div>

          <button
            type="button"
            onClick={controller.handleNavigateToMyPosts}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:text-primary transition-colors cursor-pointer"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" />
            <span>Về bài viết hồ sơ</span>
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Phân loại lịch sử tương tác"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-xl border border-border bg-background p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={controller.activityTab === 'commented'}
            onClick={() => controller.handleSelectActivityTab('commented')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              controller.activityTab === 'commented'
                ? 'bg-card text-primary shadow-sm'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <CommentIcon className="w-4 h-4 shrink-0" />
            <span className="truncate">Bình luận</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={controller.activityTab === 'reacted'}
            onClick={() => controller.handleSelectActivityTab('reacted')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              controller.activityTab === 'reacted'
                ? 'bg-card text-accent shadow-sm'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <HeartIcon
              className="w-4 h-4 shrink-0"
              filled={controller.activityTab === 'reacted'}
            />
            <span className="truncate">Yêu thích</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={controller.activityTab === 'shared'}
            onClick={() => controller.handleSelectActivityTab('shared')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              controller.activityTab === 'shared'
                ? 'bg-card text-primary shadow-sm'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <ShareIcon className="w-4 h-4 shrink-0" />
            <span className="truncate">Đã chia sẻ</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={controller.activityTab === 'saved'}
            onClick={() => controller.handleSelectActivityTab('saved')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              controller.activityTab === 'saved'
                ? 'bg-card text-primary shadow-sm'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <BookmarkIcon
              className="w-4 h-4 shrink-0"
              filled={controller.activityTab === 'saved'}
            />
            <span className="truncate">Đã lưu</span>
          </button>
        </div>
      </div>

      {controller.isLoadingActivity ? (
        <LoadingState
          variant="skeleton-cards"
          count={3}
          label="Đang tải lịch sử tương tác..."
        />
      ) : controller.isActivityError ? (
        <ErrorState
          title="Không thể tải lịch sử tương tác"
          description="Đã xảy ra lỗi khi tải danh sách tương tác từ hệ thống."
          onRetry={controller.handleRetryActivity}
        />
      ) : controller.activityItems.length === 0 ? (
        <EmptyState
          title="Chưa có hoạt động nào trong mục này"
          description={
            controller.activityTab === 'commented'
              ? 'Các bài viết bạn đã bình luận sẽ hiển thị tại đây.'
              : controller.activityTab === 'reacted'
                ? 'Các bài viết bạn đã bày tỏ cảm xúc sẽ hiển thị tại đây.'
                : controller.activityTab === 'saved'
                  ? 'Bạn chưa lưu bài viết nào. Bấm "Lưu" trên một bài viết để xem lại sau tại đây.'
                  : 'Các bài viết bạn đã chia sẻ sẽ hiển thị tại đây.'
          }
        />
      ) : (
        <div className="space-y-3.5">
          {controller.activityItems.map((item) => {
            const badge = getActivityBadge(item);
            const post = item.post;

            return (
              <article
                key={`${item.type}-${item.id}`}
                className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-border">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                  >
                    {badge.icon}
                    <span>{badge.label}</span>
                  </span>

                  <time
                    dateTime={item.createdAt}
                    title={formatDateTime(item.createdAt)}
                    className="text-xs text-muted"
                  >
                    {formatRelativeTime(item.createdAt)}
                  </time>
                </div>

                {item.type === 'COMMENTED' && item.commentContent && (
                  <div className="rounded-xl border border-border bg-background/70 px-3.5 py-2.5">
                    <p className="text-xs font-medium text-muted mb-1">Bình luận của bạn</p>
                    <p className="whitespace-pre-line text-sm text-foreground leading-relaxed line-clamp-4">
                      {item.commentContent}
                    </p>
                  </div>
                )}

                {post === null ? (
                  <div className="rounded-xl border border-dashed border-border bg-background/50 px-4 py-4 text-sm text-muted text-center">
                    Bài viết không còn tồn tại hoặc đã bị xóa
                  </div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => controller.handleOpenActivityPost(post.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        controller.handleOpenActivityPost(post.id);
                      }
                    }}
                    className="rounded-xl border border-border bg-background/30 p-3.5 hover:border-secondary-strong hover:bg-background/60 transition-colors cursor-pointer space-y-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            controller.handleOpenUserProfile(post.author.id);
                          }}
                          aria-label={`Xem hồ sơ của ${post.author.fullName}`}
                          className="shrink-0 rounded-full cursor-pointer"
                        >
                          {post.author.avatarUrl ? (
                            <AppImage
                              src={post.author.avatarUrl}
                              alt={post.author.fullName}
                              rounded
                              className="h-9 w-9 border border-border"
                            />
                          ) : (
                            <span className="grid h-9 w-9 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active border border-border">
                              {post.author.fullName.charAt(0).toUpperCase() || 'L'}
                            </span>
                          )}
                        </button>

                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              controller.handleOpenUserProfile(post.author.id);
                            }}
                            className="block text-sm font-semibold text-foreground hover:text-primary hover:underline truncate cursor-pointer text-left"
                          >
                            {post.author.fullName}
                          </button>
                          <time
                            dateTime={post.createdAt}
                            title={formatDateTime(post.createdAt)}
                            className="block text-xs text-muted"
                          >
                            {formatRelativeTime(post.createdAt)}
                          </time>
                        </div>
                      </div>

                      <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted">
                        {post.visibility === 'FRIENDS' ? (
                          <>
                            <UsersIcon className="w-3.5 h-3.5 text-info" />
                            <span>Bạn bè</span>
                          </>
                        ) : post.visibility === 'PRIVATE' ? (
                          <>
                            <LockIcon className="w-3.5 h-3.5 text-muted" />
                            <span>Riêng tư</span>
                          </>
                        ) : (
                          <>
                            <GlobeIcon className="w-3.5 h-3.5" />
                            <span>Công khai</span>
                          </>
                        )}
                      </span>
                    </div>

                    <div className="flex items-start gap-3">
                      <p className="flex-1 min-w-0 whitespace-pre-line text-sm text-foreground leading-relaxed line-clamp-3">
                        {post.content?.trim() || 'Bài viết có đính kèm phương tiện.'}
                      </p>

                      {post.mediaPreviewUrl && post.mediaType !== 'AUDIO' && (
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-background">
                          <AppImage
                            src={post.mediaPreviewUrl}
                            alt="Xem trước phương tiện bài viết"
                            className="h-full w-full rounded-none object-cover"
                          />
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-border/80 flex items-center justify-between text-xs text-muted tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <ThumbUpIcon className="w-3.5 h-3.5 text-primary" />
                        <span>{post.reactionsCount ?? 0} cảm xúc</span>
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <CommentIcon className="w-3.5 h-3.5" />
                          <span>{post.commentsCount ?? 0} bình luận</span>
                        </span>
                        <span>{post.sharesCount ?? 0} chia sẻ</span>
                      </div>
                    </div>
                  </div>
                )}

                {item.type === 'SAVED' && post !== null && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void controller.handleUnsaveActivityPost(post.id)}
                      disabled={controller.isUnsavingActivityPost}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <BookmarkIcon className="w-3.5 h-3.5" filled />
                      <span>Bỏ lưu</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}

          <div className="pt-2 text-center">
            {controller.isFetchingNextActivityPage ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-muted shadow-sm">
                <LoadingSpinner size="sm" />
                <span>Đang tải thêm hoạt động...</span>
              </div>
            ) : controller.isFetchNextActivityPageError ? (
              <Button
                type="button"
                variant="outline"
                onClick={controller.handleLoadMoreActivity}
                className="text-xs"
              >
                Thử tải thêm lại
              </Button>
            ) : controller.hasNextActivityPage ? (
              <Button
                type="button"
                variant="outline"
                onClick={controller.handleLoadMoreActivity}
                className="text-xs"
              >
                Xem thêm
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
};
