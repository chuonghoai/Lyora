import React from 'react';
import { Link } from 'react-router-dom';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  formatDate,
  formatDateTime,
  LoadingState,
} from '@/core';
import type { AdminGroupPostFilter } from '@/features/groups';
import { getTopReactions } from '@/features/posts';
import { getAdminUserDetailPath } from '@/routes/paths';
import { SocialRichText } from '@/ui/shared/SocialRichText';
import { PostViolationBadge } from '@/ui/shared/ViolationIndicators';
import {
  AdminReactionIcon,
  CommentIcon,
  EyeOffIcon,
  PinIcon,
  SearchIcon,
  ShareIcon,
} from '../components/AdminIcons';
import {
  AdminSharedPostCard,
  formatAdminPostSummary,
  resolveEffectiveSharedPost,
} from '../components/AdminSharedPostCard';
import { AdminPostCommentsSection } from '../users/AdminPostCommentsSection';
import { AdminUserPostActionMenu } from '../users/AdminUserPostActionMenu';
import { AdminUserPostModerationNotice } from '../users/AdminUserPostModerationNotice';
import type { AdminGroupDetailController } from './admin-group-detail.controller';

const POST_FILTER_OPTIONS: Array<{
  value: AdminGroupPostFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'ACTIVE', label: 'Đang hiển thị' },
  { value: 'PINNED', label: 'Đã ghim' },
  { value: 'HIDDEN', label: 'Đã ẩn' },
  { value: 'VIOLATED', label: 'Vi phạm' },
];

export interface AdminGroupDiscussionTabProps {
  controller: AdminGroupDetailController;
}

export const AdminGroupDiscussionTab: React.FC<AdminGroupDiscussionTabProps> = ({
  controller,
}) => {
  const group = controller.group;
  if (!group) return null;

  const hasFilter =
    controller.postSearch.trim().length > 0 || controller.postFilter !== 'ALL';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Column: Filter + Group Posts */}
      <div className="lg:col-span-8 space-y-4">
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="relative">
            <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={controller.postSearch}
              onChange={(e) => controller.handlePostSearchChange(e.target.value)}
              placeholder="Tìm kiếm bài viết theo nội dung hoặc tác giả trong nhóm..."
              className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {POST_FILTER_OPTIONS.map((opt) => {
              const active = controller.postFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => controller.handlePostFilterChange(opt.value)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-secondary-strong bg-secondary text-primary-active'
                      : 'border-border bg-background text-muted hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {controller.isLoadingPosts ? (
          <LoadingState
            variant="skeleton-cards"
            count={3}
            label="Đang tải bài viết trong hội nhóm..."
          />
        ) : controller.isPostsError ? (
          <ErrorState
            title="Không thể tải danh sách bài viết"
            description="Kết nối máy chủ gặp sự cố khi tải bài viết hội nhóm."
            onRetry={controller.handleRetryPosts}
          />
        ) : controller.posts.length === 0 ? (
          <EmptyState
            title={
              hasFilter
                ? 'Không tìm thấy bài viết khớp bộ lọc'
                : 'Hội nhóm chưa có bài viết nào'
            }
            description={
              hasFilter
                ? 'Hãy thử điều chỉnh từ khóa hoặc chọn bộ lọc khác.'
                : 'Các bài viết mới được đăng hoặc phê duyệt trong hội nhóm sẽ xuất hiện tại đây.'
            }
            action={
              hasFilter
                ? {
                    label: 'Xem tất cả bài viết',
                    variant: 'outline',
                    onClick: () => {
                      controller.handlePostSearchChange('');
                      controller.handlePostFilterChange('ALL');
                    },
                  }
                : undefined
            }
          />
        ) : (
          <div className="space-y-4">
            {controller.posts.map((post) => {
              const authorName = post.author.fullName?.trim() || 'Thành viên Lyora';
              const authorInitial = authorName.charAt(0).toUpperCase();
              const topReactions = getTopReactions(post.reactionBreakdown, 3);
              const isPostHidden = post.moderationStatus === 'HIDDEN';
              const isPinned = Boolean(post.groupPinnedAt);
              const effectiveSharedPost = resolveEffectiveSharedPost(post);

              return (
                <article
                  key={post.id}
                  className="rounded-xl border border-border bg-card"
                >
                  <div className="p-5 space-y-4">
                    <header className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            controller.handleInspectUserProfile(post.author.id)
                          }
                          aria-label={`Xem hồ sơ quản trị của ${authorName}`}
                          className="shrink-0 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        >
                          {post.author.avatarUrl ? (
                            <AppImage
                              src={post.author.avatarUrl}
                              alt={authorName}
                              rounded
                              className="h-10 w-10 shrink-0 border border-border"
                            />
                          ) : (
                            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-sm font-bold text-primary">
                              {authorInitial}
                            </span>
                          )}
                        </button>

                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                controller.handleInspectUserProfile(post.author.id)
                              }
                              className="text-sm font-semibold text-foreground hover:text-primary hover:underline truncate cursor-pointer text-left"
                            >
                              {authorName}
                            </button>

                            {isPinned && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-secondary-strong bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary-active whitespace-nowrap">
                                <PinIcon className="w-3 h-3" />
                                <span>Đã ghim</span>
                              </span>
                            )}

                            {effectiveSharedPost && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-secondary-strong bg-secondary/70 px-2 py-0.5 text-[11px] font-medium text-primary-active whitespace-nowrap">
                                <ShareIcon className="w-3 h-3" />
                                <span>Chia sẻ bài viết</span>
                              </span>
                            )}

                            {isPostHidden && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning whitespace-nowrap">
                                <EyeOffIcon className="w-3 h-3" />
                                <span>Đã ẩn</span>
                              </span>
                            )}

                            {post.violationFlag && (
                              <PostViolationBadge
                                onClick={() =>
                                  controller.handleOpenViolationDetail({
                                    kind: 'POST',
                                    postId: post.id,
                                    subjectName: authorName,
                                    reason: post.violationFlag!.reason,
                                    flaggedAt: post.violationFlag!.flaggedAt,
                                    postExcerpt: formatAdminPostSummary(post),
                                  })
                                }
                              />
                            )}
                          </div>
                          <p className="text-xs text-muted tabular-nums">
                            Đăng lúc {formatDateTime(post.createdAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant={isPinned ? 'secondary' : 'outline'}
                          disabled={controller.pinningPostId === post.id}
                          isLoading={controller.pinningPostId === post.id}
                          onClick={() => void controller.handleTogglePinPost(post)}
                          className="h-8 px-2.5 text-xs"
                        >
                          <PinIcon className="w-3.5 h-3.5" />
                          <span>{isPinned ? 'Bỏ ghim' : 'Ghim bài'}</span>
                        </Button>

                        <AdminUserPostActionMenu
                          postId={post.id}
                          moderationStatus={post.moderationStatus}
                          isViolationFlagged={Boolean(post.violationFlag)}
                          disabled={controller.isModeratingPost}
                          isRestoring={controller.restoringPostId === post.id}
                          onHidePost={() => controller.handleOpenHidePostModal(post)}
                          onRestorePost={() => void controller.handleRestorePost(post)}
                          onFlagViolation={() =>
                            controller.handleFlagPostViolation(post)
                          }
                          onUnflagViolation={() =>
                            void controller.handleUnflagPostViolation(post.id)
                          }
                          onRemovePost={() =>
                            controller.handleOpenRemovePostModal(post)
                          }
                        />
                      </div>
                    </header>

                    <AdminUserPostModerationNotice
                      post={post}
                      mode="compact"
                      onOpenAppealHistory={(targetPostId) =>
                        controller.handleOpenPostDetail(targetPostId, {
                          expandAppeals: true,
                        })
                      }
                      onRequestRestoreAppeal={controller.handleRequestRestoreAppeal}
                      onOpenEvidenceModal={controller.handleOpenEvidenceModal}
                      isRestoringAppeal={controller.isRestoringAppeal}
                    />

                    {post.content && (
                      <p className="text-sm leading-relaxed text-foreground whitespace-pre-line">
                        <SocialRichText
                          content={post.content}
                          mentions={post.mentions}
                          mode="admin"
                        />
                      </p>
                    )}

                    {post.media.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {post.media.map((media, idx) =>
                          media.type === 'IMAGE' ? (
                            <button
                              key={`${post.id}-media-${idx}`}
                              type="button"
                              onClick={() =>
                                controller.handleOpenLightbox(
                                  post.media.filter((m) => m.type !== 'AUDIO'),
                                  post.media
                                    .filter((m) => m.type !== 'AUDIO')
                                    .findIndex((m) => m.url === media.url),
                                )
                              }
                              className="block overflow-hidden rounded-xl border border-border bg-foreground cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                            >
                              <AppImage
                                src={media.url}
                                alt={media.fileName || 'Hình ảnh bài viết'}
                                objectFit="contain"
                                className="h-52 w-full rounded-none object-contain"
                              />
                            </button>
                          ) : media.type === 'VIDEO' ? (
                            <video
                              key={`${post.id}-media-${idx}`}
                              src={media.url}
                              controls
                              className="h-52 w-full rounded-xl border border-border bg-foreground object-contain"
                            />
                          ) : (
                            <audio
                              key={`${post.id}-media-${idx}`}
                              src={media.url}
                              controls
                              className="w-full"
                            />
                          ),
                        )}
                      </div>
                    )}

                    {effectiveSharedPost && (
                      <AdminSharedPostCard
                        sharedPost={effectiveSharedPost}
                        onOpenOriginalPost={(origId) =>
                          controller.handleOpenPostDetail(origId)
                        }
                        compact
                      />
                    )}

                    <footer className="border-t border-border pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted tabular-nums">
                      <div className="flex items-center gap-1.5 min-h-5">
                        {post.reactionCount > 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              controller.handleOpenReactionsModal(post.id)
                            }
                            className="inline-flex items-center gap-1.5 rounded-full py-0.5 pr-1.5 hover:bg-background hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          >
                            <span className="inline-flex items-center -space-x-1">
                              {topReactions.map((item) => (
                                <span
                                  key={item.type}
                                  className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-card ring-2 ring-card"
                                >
                                  <AdminReactionIcon
                                    type={item.type}
                                    className="w-4 h-4"
                                  />
                                </span>
                              ))}
                            </span>
                            <span className="font-medium hover:underline">
                              {post.reactionCount.toLocaleString('vi-VN')} cảm xúc
                            </span>
                          </button>
                        ) : (
                          <span>0 cảm xúc</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-4">
                        <button
                          type="button"
                          onClick={() => controller.handleOpenPostDetail(post.id)}
                          className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline cursor-pointer"
                        >
                          <CommentIcon className="w-3.5 h-3.5" />
                          <span>
                            {post.commentCount.toLocaleString('vi-VN')} bình luận
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => controller.handleOpenSharesModal(post.id)}
                          className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline cursor-pointer"
                        >
                          <ShareIcon className="w-3.5 h-3.5" />
                          <span>
                            {post.shareCount.toLocaleString('vi-VN')} chia sẻ
                          </span>
                        </button>
                      </div>
                    </footer>
                  </div>

                  <AdminPostCommentsSection
                    postId={post.id}
                    comments={post.comments}
                    totalCount={post.commentCount}
                    onOpenPostDetail={controller.handleOpenPostDetail}
                    onInspectAuthor={controller.handleInspectUserProfile}
                    onRequestRemoveComment={controller.handleOpenRemoveCommentModal}
                  />
                </article>
              );
            })}

            {controller.postsMeta && controller.postsMeta.totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted">
                <span className="tabular-nums">
                  Tổng {controller.postsMeta.totalItems.toLocaleString('vi-VN')} bài viết
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!controller.postsMeta.hasPrevPage}
                    onClick={() =>
                      controller.handleChangePostsPage(controller.postsPage - 1)
                    }
                    className="h-8 px-3 text-xs"
                  >
                    Trang trước
                  </Button>
                  <span className="tabular-nums">
                    Trang {controller.postsMeta.page} /{' '}
                    {controller.postsMeta.totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!controller.postsMeta.hasNextPage}
                    onClick={() =>
                      controller.handleChangePostsPage(controller.postsPage + 1)
                    }
                    className="h-8 px-3 text-xs"
                  >
                    Trang sau
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Column: Sticky About, Join Questions, Rules */}
      <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-6">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-foreground">Giới thiệu</h2>
          <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-line">
            {group.description || 'Chưa có mô tả chi tiết cho hội nhóm này.'}
          </p>
          <div className="border-t border-border pt-3 space-y-2 text-xs text-muted">
            <p>
              <strong className="text-foreground">Chế độ gia nhập:</strong>{' '}
              {group.joinPolicy === 'OPEN'
                ? 'Tự do ra vào'
                : group.joinPolicy === 'QUESTIONS_REQUIRED'
                  ? 'Trả lời câu hỏi xét duyệt'
                  : 'Quản trị viên phê duyệt'}
            </p>
            <p>
              <strong className="text-foreground">Kiểm duyệt bài viết:</strong>{' '}
              {group.requirePostApproval ? 'Đang bật' : 'Không yêu cầu'}
            </p>
            <p>
              <strong className="text-foreground">Người sáng lập:</strong>{' '}
              <Link
                to={getAdminUserDetailPath(group.creator.id)}
                className="font-semibold text-primary hover:underline"
              >
                {group.creator.fullName}
              </Link>
            </p>
            <p>
              <strong className="text-foreground">Ngày thành lập:</strong>{' '}
              {formatDate(group.createdAt)}
            </p>
          </div>
        </div>

        {group.joinQuestions.length > 0 && (
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-foreground">
              Câu hỏi xét duyệt ({group.joinQuestions.length})
            </h2>
            <ol className="space-y-2 text-xs">
              {group.joinQuestions.map((q, idx) => (
                <li key={q.id} className="space-y-0.5">
                  <p className="font-medium text-foreground">
                    {idx + 1}. {q.question}
                  </p>
                  <p className="text-[11px] text-muted">
                    {q.required ? 'Bắt buộc trả lời' : 'Tùy chọn'}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        )}

        {group.rules.length > 0 && (
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-foreground">
              Nội quy nhóm ({group.rules.length})
            </h2>
            <ol className="space-y-2.5 text-xs">
              {group.rules.map((rule, idx) => (
                <li key={rule.id} className="space-y-0.5">
                  <p className="font-semibold text-foreground">
                    {idx + 1}. {rule.title}
                  </p>
                  {rule.description && (
                    <p className="text-muted leading-relaxed">
                      {rule.description}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}
      </aside>
    </div>
  );
};
