import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/core';
import {
  sharePostFeedSchema,
  type Post,
  type PostVisibility,
} from '@/features/posts';
import { ChatBubbleOutlineIcon, CloseIcon, CopyIcon, GlobeIcon, LockIcon, ShareIcon, UsersIcon } from './ClientIcons';
import { PostAvatarChip } from './PostCard';
import { SharedPostEmbedCard } from './SharedPostEmbedCard';
import { SharePostToFriendsModal } from './SharePostToFriendsModal';

export interface SharePostModalProps {
  post: Post | null;
  currentUser: { fullName?: string; avatarUrl?: string | null } | null;
  isSubmitting: boolean;
  onClose: () => void;
  onShareToFeed: (payload: {
    content: string;
    visibility: PostVisibility;
  }) => Promise<void> | void;
  onCopyLink: () => Promise<void> | void;
}

const VISIBILITY_OPTIONS: readonly {
  value: PostVisibility;
  label: string;
  icon: React.ReactNode;
}[] = [
  { value: 'PUBLIC', label: 'Công khai', icon: <GlobeIcon className="w-3.5 h-3.5" /> },
  { value: 'FRIENDS', label: 'Bạn bè', icon: <UsersIcon className="w-3.5 h-3.5" /> },
  { value: 'PRIVATE', label: 'Chỉ mình tôi', icon: <LockIcon className="w-3.5 h-3.5" /> },
];

export const SharePostModal: React.FC<SharePostModalProps> = ({
  post,
  currentUser,
  isSubmitting,
  onClose,
  onShareToFeed,
  onCopyLink,
}) => {
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<PostVisibility>('PUBLIC');
  const [formError, setFormError] = useState<string | null>(null);
  const [isFriendsModalOpen, setIsFriendsModalOpen] = useState(false);

  useEffect(() => {
    setContent('');
    setVisibility('PUBLIC');
    setFormError(null);
    setIsFriendsModalOpen(false);
  }, [post?.id]);

  if (!post || typeof document === 'undefined') {
    return null;
  }

  const targetPreview =
    post.sharedPost && !post.sharedPost.isUnavailable
      ? post.sharedPost
      : {
          id: post.id,
          isUnavailable: post.moderationStatus === 'HIDDEN',
          author: post.author,
          content: post.content,
          visibility: post.visibility,
          media: post.media,
          createdAt: post.createdAt,
        };

  const isOriginalPrivate = targetPreview.visibility === 'PRIVATE';
  const isOriginalUnavailable = Boolean(targetPreview.isUnavailable);
  const canRepostToFeed = !isOriginalPrivate && !isOriginalUnavailable;
  const userName = currentUser?.fullName?.trim() || 'Bạn';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRepostToFeed || isSubmitting) return;

    const parsed = sharePostFeedSchema.safeParse({ content, visibility });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Nội dung chia sẻ không hợp lệ.');
      return;
    }

    setFormError(null);
    await onShareToFeed({
      content: parsed.data.content,
      visibility: parsed.data.visibility,
    });
  };

  return (
    <>
      {createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chia sẻ bài viết"
          onClick={() => {
            if (!isSubmitting) onClose();
          }}
          className="fixed inset-0 z-[55] bg-foreground/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleSubmit(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] rounded-2xl border border-border bg-card shadow-md flex flex-col overflow-hidden"
          >
        {/* Header */}
        <header className="shrink-0 relative flex items-center justify-center border-b border-border px-12 py-3.5">
          <h2 className="text-base sm:text-lg font-bold text-foreground truncate">
            Chia sẻ bài viết
          </h2>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại chia sẻ"
            className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-background text-muted hover:text-foreground hover:bg-border/60 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </header>

        {/* Nội dung chính */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Thông tin người chia sẻ & chọn chế độ hiển thị */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <PostAvatarChip
                name={userName}
                avatarUrl={currentUser?.avatarUrl}
                sizeClass="h-10 w-10 text-xs"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">
                  {userName}
                </p>
                <p className="text-[11px] text-muted">
                  Chia sẻ lên bảng tin cá nhân
                </p>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Quyền riêng tư bài chia sẻ"
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-background p-1"
            >
              {VISIBILITY_OPTIONS.map((option) => {
                const isSelected = visibility === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={!canRepostToFeed || isSubmitting}
                    onClick={() => setVisibility(option.value)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                      isSelected
                        ? 'bg-secondary text-primary-active font-semibold'
                        : 'text-muted hover:text-foreground'
                    }`}
                  >
                    {option.icon}
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cảm nghĩ khi chia sẻ */}
          <div className="space-y-1.5">
            <textarea
              value={content}
              disabled={!canRepostToFeed || isSubmitting}
              onChange={(e) => {
                setContent(e.target.value);
                if (formError) setFormError(null);
              }}
              rows={3}
              maxLength={5000}
              placeholder={
                canRepostToFeed
                  ? 'Hãy nói gì đó về nội dung này (tùy chọn)...'
                  : 'Không thể viết cảm nghĩ vì bài viết này không hỗ trợ chia sẻ lên bảng tin.'
              }
              className="w-full resize-none rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
            />
            <div className="flex items-center justify-between gap-2 text-[11px]">
              {formError ? (
                <span role="alert" className="text-error font-medium">
                  {formError}
                </span>
              ) : (
                <span className="text-muted">
                  Bạn có thể chia sẻ trực tiếp hoặc thêm cảm nghĩ của mình.
                </span>
              )}
              <span className="text-muted tabular-nums">
                {content.length.toLocaleString('vi-VN')} / 5.000
              </span>
            </div>
          </div>

          {!canRepostToFeed && (
            <div
              role="alert"
              className="rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs text-warning font-medium"
            >
              {isOriginalPrivate
                ? 'Bài viết này đang ở chế độ Chỉ mình tôi nên không thể chia sẻ lên bảng tin. Bạn vẫn có thể sao chép liên kết cá nhân.'
                : 'Bài viết gốc hiện không khả dụng để chia sẻ lại lên bảng tin.'}
            </div>
          )}

          {/* Xem trước bài viết gốc */}
          <SharedPostEmbedCard sharedPost={targetPreview} compact />
        </div>

        {/* Footer hành động */}
        <footer className="shrink-0 border-t border-border bg-background/40 px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => void onCopyLink()}
              className="gap-1.5 text-xs sm:text-sm"
            >
              <CopyIcon className="w-4 h-4" />
              <span>Sao chép liên kết</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting || isOriginalUnavailable}
              onClick={() => setIsFriendsModalOpen(true)}
              className="gap-1.5 text-xs sm:text-sm"
            >
              <ChatBubbleOutlineIcon className="w-4 h-4" />
              <span>Chia sẻ bạn bè</span>
            </Button>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <Button
              type="button"
              variant="ghost"
              disabled={isSubmitting}
              onClick={onClose}
              className="text-xs sm:text-sm"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
              disabled={!canRepostToFeed || isSubmitting}
              className="gap-1.5 text-xs sm:text-sm"
            >
              <ShareIcon className="w-4 h-4" />
              <span>Chia sẻ ngay</span>
            </Button>
          </div>
        </footer>
      </form>
    </div>,
        document.body,
      )}
      <SharePostToFriendsModal
        isOpen={isFriendsModalOpen}
        postId={targetPreview.id}
        postSummary={targetPreview.content?.trim() || null}
        isOriginalPrivate={isOriginalPrivate}
        onBack={() => setIsFriendsModalOpen(false)}
        onCloseAll={() => {
          setIsFriendsModalOpen(false);
          onClose();
        }}
      />
    </>
  );
};
