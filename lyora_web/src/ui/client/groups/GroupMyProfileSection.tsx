import React from 'react';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  formatDate,
  formatDateTime,
  formatRelativeTime,
  LoadingState,
} from '@/core';
import type {
  GroupDetail,
  GroupMyPostsStatus,
  GroupMyProfileSummary,
} from '@/features/groups';
import type { Post, PostMediaItem } from '@/features/posts';
import { SocialRichText } from '@/ui/shared/SocialRichText';
import {
  AlertTriangleIcon,
  CalendarIcon,
  CloseIcon,
  GlobeIcon,
  GroupsCommunityIcon,
  LockIcon,
  UserCircleIcon,
} from '../home/ClientIcons';
import {
  PostAudioPlayer,
  PostAvatarChip,
  PostCard,
  PostMediaGallery,
} from '../home/PostCard';
import { SharedPostEmbedCard } from '../home/SharedPostEmbedCard';
import type { PostFeedController } from '../home/post-feed.controller';

export interface GroupMyProfileSectionProps {
  group: GroupDetail;
  currentUser: {
    id: string;
    fullName: string;
    avatarUrl?: string | null;
  } | null;
  section: 'posts' | 'rejected';
  summary: GroupMyProfileSummary | null;
  posts: Post[];
  pagination: {
    page: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  } | null;
  page: number;
  isLoading: boolean;
  isError: boolean;
  isGroupAdmin: boolean;
  feedController: PostFeedController;
  onSelectSection: (section: 'posts' | 'rejected') => void;
  onChangePage: (page: number) => void;
  onRetry: () => void;
  onOpenPostDetail: (postId: string) => void;
  onOpenUserProfile: (userId: string) => void;
  onOpenLightbox: (items: PostMediaItem[], index: number) => void;
  onTogglePinGroupPost: (post: Post) => void;
  onRemoveGroupPost: (post: Post) => void;
}

const ROLE_LABEL_MAP = {
  OWNER: 'Quản trị viên chính',
  ADMIN: 'Quản trị viên',
  MEMBER: 'Thành viên',
} as const;

export const GroupMyProfileSection: React.FC<GroupMyProfileSectionProps> = ({
  group,
  currentUser,
  section,
  summary,
  posts,
  pagination,
  page,
  isLoading,
  isError,
  isGroupAdmin,
  feedController,
  onSelectSection,
  onChangePage,
  onRetry,
  onOpenPostDetail,
  onOpenUserProfile,
  onOpenLightbox,
  onTogglePinGroupPost,
  onRemoveGroupPost,
}) => {
  const joinedAt = summary?.joinedAt ?? group.myMembership?.joinedAt ?? null;
  const role = summary?.role ?? group.myMembership?.role ?? 'MEMBER';
  const roleLabel = ROLE_LABEL_MAP[role];
  const publishedCount = summary?.publishedCount ?? 0;
  const pendingCount = summary?.pendingCount ?? 0;
  const rejectedCount = summary?.rejectedCount ?? 0;

  const activeSectionStatus: GroupMyPostsStatus =
    section === 'rejected' ? 'rejected' : 'published';

  return (
    <div className="mx-auto w-full max-w-[1360px] lg:grid lg:grid-cols-[280px_minmax(0,980px)] lg:justify-center lg:gap-6 items-start">
      {/* Sidebar Thông tin cá nhân trong nhóm */}
      <aside className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-4 lg:sticky lg:top-20">
        <div className="flex items-center gap-3 min-w-0">
          {currentUser?.avatarUrl ? (
            <AppImage
              src={currentUser.avatarUrl}
              alt={currentUser.fullName}
              rounded
              className="h-12 w-12 shrink-0 border border-border"
            />
          ) : (
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-secondary text-base font-bold text-primary-active">
              {(currentUser?.fullName || 'B').charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground truncate">
              {currentUser?.fullName || 'Bạn'}
            </p>
            <span className="mt-0.5 inline-flex items-center rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary-active">
              {roleLabel}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-background/60 p-3 space-y-2 text-xs">
          <div className="flex items-center gap-2 text-foreground">
            <CalendarIcon className="w-4 h-4 text-primary shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] text-muted">Ngày gia nhập nhóm</p>
              <p className="font-semibold text-foreground">
                {joinedAt ? formatDate(joinedAt) : 'Chưa xác định'}
              </p>
              {joinedAt && (
                <p className="text-[11px] text-muted">
                  ({formatRelativeTime(joinedAt)})
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-border text-center tabular-nums">
            <div className="rounded-lg bg-card p-1.5 border border-border/70">
              <p className="text-sm font-bold text-foreground">{publishedCount}</p>
              <p className="text-[10px] text-muted">Đã duyệt</p>
            </div>
            <div className="rounded-lg bg-card p-1.5 border border-border/70">
              <p className="text-sm font-bold text-warning">{pendingCount}</p>
              <p className="text-[10px] text-muted">Chờ duyệt</p>
            </div>
            <div className="rounded-lg bg-card p-1.5 border border-border/70">
              <p className="text-sm font-bold text-error">{rejectedCount}</p>
              <p className="text-[10px] text-muted">Bị từ chối</p>
            </div>
          </div>
        </div>

        <nav aria-label="Danh mục thông tin cá nhân trong nhóm" className="space-y-1.5">
          <button
            type="button"
            onClick={() => onSelectSection('posts')}
            className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              activeSectionStatus === 'published'
                ? 'bg-secondary text-primary-active'
                : 'text-muted hover:bg-background hover:text-foreground'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <UserCircleIcon className="w-4 h-4 shrink-0" />
              <span className="truncate">Bài viết đã đăng</span>
            </span>
            <span className="rounded-full bg-card px-2 py-0.5 text-[11px] font-bold text-foreground border border-border tabular-nums">
              {publishedCount + pendingCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('rejected')}
            className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              activeSectionStatus === 'rejected'
                ? 'bg-error/10 text-error border border-error/30'
                : 'text-muted hover:bg-background hover:text-foreground'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <CloseIcon className="w-4 h-4 shrink-0" />
              <span className="truncate">Bài viết bị từ chối</span>
            </span>
            {rejectedCount > 0 && (
              <span className="rounded-full bg-error/15 px-2 py-0.5 text-[11px] font-bold text-error tabular-nums">
                {rejectedCount}
              </span>
            )}
          </button>
        </nav>
      </aside>

      {/* Danh sách bài viết theo mục đang chọn */}
      <div className="mt-4 lg:mt-0 w-full max-w-[980px] space-y-4">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h2 className="text-base font-bold text-foreground">
            {activeSectionStatus === 'rejected'
              ? `Bài viết bị quản trị viên từ chối (${rejectedCount})`
              : `Bài viết của bạn trong nhóm (${publishedCount + pendingCount})`}
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            {activeSectionStatus === 'rejected'
              ? 'Các bài viết dưới đây không hiển thị trong nhóm hoặc đề xuất hệ thống. Chỉ duy nhất bạn nhìn thấy nội dung và lý do từ chối.'
              : 'Bao gồm các bài viết đã được phê duyệt và các bài đang chờ quản trị viên xét duyệt trong nhóm.'}
          </p>
        </div>

        {isLoading ? (
          <LoadingState
            variant="skeleton-cards"
            count={2}
            label="Đang tải danh sách bài viết của bạn..."
          />
        ) : isError ? (
          <ErrorState
            title="Không thể tải thông tin bài viết cá nhân"
            description="Vui lòng thử lại sau."
            onRetry={onRetry}
          />
        ) : posts.length === 0 ? (
          <EmptyState
            icon={<GroupsCommunityIcon className="w-6 h-6" />}
            title={
              activeSectionStatus === 'rejected'
                ? 'Không có bài viết nào bị từ chối'
                : 'Bạn chưa đăng bài viết nào trong nhóm'
            }
            description={
              activeSectionStatus === 'rejected'
                ? 'Tất cả bài viết của bạn trong nhóm đều hợp lệ hoặc đang chờ xét duyệt.'
                : 'Hãy chuyển sang tab Thảo luận để chia sẻ bài viết đầu tiên của bạn với các thành viên.'
            }
          />
        ) : activeSectionStatus === 'rejected' ? (
          <div className="space-y-4">
            {posts.map((post) => {
              const audioItems = (post.media ?? []).filter(
                (item) => item.type === 'AUDIO',
              );
              const visualMedia = (post.media ?? []).filter(
                (item) => item.type !== 'AUDIO',
              );
              const groupInfo = post.group ?? {
                id: group.id,
                name: group.name,
                avatarUrl: group.avatarUrl,
                privacy: group.privacy,
              };

              return (
                <article
                  key={post.id}
                  className="rounded-2xl border border-error/30 bg-card p-5 shadow-sm space-y-4"
                >
                  {/* Header Nhóm + Tác giả */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        {groupInfo.avatarUrl ? (
                          <AppImage
                            src={groupInfo.avatarUrl}
                            alt={groupInfo.name}
                            className="h-10 w-10 rounded-xl border border-border object-cover"
                          />
                        ) : (
                          <span className="grid h-10 w-10 place-items-center rounded-xl border border-border bg-secondary text-sm font-bold text-primary-active">
                            {groupInfo.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenUserProfile(post.author.id)}
                          aria-label={`Xem hồ sơ của ${post.author.fullName}`}
                          className="absolute -bottom-1 -right-1.5 rounded-full ring-2 ring-card cursor-pointer"
                        >
                          <PostAvatarChip
                            name={post.author.fullName}
                            avatarUrl={post.author.avatarUrl}
                            avatarViolation={post.author.avatarViolation}
                            sizeClass="h-6 w-6 text-[10px]"
                          />
                        </button>
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm font-bold text-foreground truncate">
                          {groupInfo.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted mt-0.5">
                          <button
                            type="button"
                            onClick={() => onOpenUserProfile(post.author.id)}
                            className="font-semibold text-foreground hover:text-primary hover:underline cursor-pointer"
                          >
                            {post.author.fullName}
                          </button>
                          <span aria-hidden="true">·</span>
                          <time
                            dateTime={post.createdAt}
                            title={formatDateTime(post.createdAt)}
                          >
                            Đăng {formatRelativeTime(post.createdAt)}
                          </time>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            {groupInfo.privacy === 'PRIVATE' ? (
                              <>
                                <LockIcon className="w-3 h-3 text-warning" />
                                <span>Nhóm riêng tư</span>
                              </>
                            ) : (
                              <>
                                <GlobeIcon className="w-3 h-3" />
                                <span>Nhóm công khai</span>
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-full border border-error/35 bg-error/10 px-2.5 py-1 text-[11px] font-semibold text-error">
                      <AlertTriangleIcon className="w-3.5 h-3.5" />
                      <span>Đã bị từ chối</span>
                    </span>
                  </div>

                  {/* Lý do từ chối của quản trị viên nhóm */}
                  <div
                    role="alert"
                    className="rounded-xl border border-error/35 bg-error/10 p-3.5 space-y-1 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-error">
                        Lý do quản trị viên từ chối bài viết
                      </span>
                      {post.groupReviewedAt && (
                        <span className="text-[11px] text-muted tabular-nums">
                          {formatDateTime(post.groupReviewedAt)}
                        </span>
                      )}
                    </div>
                    <p className="text-foreground leading-relaxed whitespace-pre-line">
                      {post.groupRejectionReason?.trim() ||
                        'Nội dung bài viết chưa phù hợp với quy định của hội nhóm.'}
                    </p>
                  </div>

                  {post.content && (
                    <div className="rounded-xl border border-border bg-background/50 p-3.5">
                      <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                        <SocialRichText
                          content={post.content}
                          mentions={post.mentions}
                        />
                      </p>
                    </div>
                  )}

                  {visualMedia.length > 0 && (
                    <PostMediaGallery
                      media={visualMedia}
                      onOpenLightbox={onOpenLightbox}
                    />
                  )}

                  {audioItems.map((audio, idx) => (
                    <PostAudioPlayer
                      key={audio.id ?? `${audio.url}-${idx}`}
                      item={audio}
                    />
                  ))}

                  {post.sharedPost && (
                    <SharedPostEmbedCard
                      sharedPost={post.sharedPost}
                      onOpenPost={onOpenPostDetail}
                      onOpenUserProfile={onOpenUserProfile}
                      onOpenLightbox={onOpenLightbox}
                    />
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-border">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => onOpenPostDetail(post.id)}
                      className="h-8 px-3 text-xs"
                    >
                      Xem chi tiết bài viết
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                controller={feedController}
                hideGroupHeader
                canManageGroupPost={isGroupAdmin}
                onTogglePinGroupPost={onTogglePinGroupPost}
                onRemoveGroupPost={onRemoveGroupPost}
              />
            ))}
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={!pagination.hasPrevPage}
              onClick={() => onChangePage(page - 1)}
              className="h-8 px-3 text-xs"
            >
              Trang trước
            </Button>
            <span className="text-xs text-muted tabular-nums">
              Trang {pagination.page} / {pagination.totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={!pagination.hasNextPage}
              onClick={() => onChangePage(page + 1)}
              className="h-8 px-3 text-xs"
            >
              Trang sau
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};
