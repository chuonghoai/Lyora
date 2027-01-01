import React from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/core';
import { formatLimitNumber, useContentLimits } from '@/features/system';
import type { Post, PostVisibility } from '@/features/posts';
import {
  ChatBubbleOutlineIcon,
  CloseIcon,
  CopyIcon,
  GlobeIcon,
  LockIcon,
  ShareIcon,
  UsersIcon,
} from './ClientIcons';
import { PostAiModerationAlert } from './PostAiModerationAlert';
import { PostAvatarChip } from './PostCardPrimitives';
import { SharedPostEmbedCard } from './SharedPostEmbedCard';
import { SharePostToFriendsModal } from './SharePostToFriendsModal';
import { useSharePostModalController } from './share-post-modal.controller';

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
  const limits = useContentLimits();
  const controller = useSharePostModalController({
    post,
    isSubmitting,
    onClose,
    onShareToFeed,
  });

  if (!post || !controller.targetPreview || typeof document === 'undefined') {
    return null;
  }

  const userName = currentUser?.fullName?.trim() || 'Bạn';

  return (
    <>
      {createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chia sẻ bài viết"
          onClick={() => {
            if (!controller.isBusy) onClose();
          }}
          className="fixed inset-0 z-[55] bg-foreground/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void controller.handleSubmit(e)}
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
                disabled={controller.isBusy}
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
                    const isSelected = controller.visibility === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={!controller.canRepostToFeed || controller.isBusy}
                        onClick={() =>
                          controller.handleVisibilityChange(option.value)
                        }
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
                  value={controller.content}
                  disabled={!controller.canRepostToFeed || controller.isBusy}
                  onChange={(e) => controller.handleContentChange(e.target.value)}
                  rows={3}
                  maxLength={limits.postMaxCharacters ?? undefined}
                  placeholder={
                    controller.canRepostToFeed
                      ? 'Hãy nói gì đó về nội dung này (tùy chọn)...'
                      : 'Không thể viết cảm nghĩ vì bài viết này không hỗ trợ chia sẻ lên bảng tin.'
                  }
                  className="w-full resize-none rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  {controller.formError ? (
                    <span role="alert" className="text-error font-medium">
                      {controller.formError}
                    </span>
                  ) : (
                    <span className="text-muted">
                      Bạn có thể chia sẻ trực tiếp hoặc thêm cảm nghĩ của mình.
                    </span>
                  )}
                  <span className="text-muted tabular-nums">
                    {controller.content.length.toLocaleString('vi-VN')} /{' '}
                    {formatLimitNumber(limits.postMaxCharacters)}
                  </span>
                </div>
              </div>

              {controller.aiModerationBlock && (
                <PostAiModerationAlert
                  blockDetails={controller.aiModerationBlock}
                  authorNote={controller.authorNote}
                  isSubmittingReview={controller.isSubmittingReview}
                  onAuthorNoteChange={controller.setAuthorNote}
                  onDismiss={controller.handleDismissAiBlock}
                  onSubmitToAdmin={() => void controller.handleSubmitAiReview()}
                />
              )}

              {!controller.canRepostToFeed && (
                <div
                  role="alert"
                  className="rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs text-warning font-medium"
                >
                  {controller.isOriginalPrivate
                    ? 'Bài viết này đang ở chế độ Chỉ mình tôi nên không thể chia sẻ lên bảng tin. Bạn vẫn có thể sao chép liên kết cá nhân.'
                    : 'Bài viết gốc hiện không khả dụng để chia sẻ lại lên bảng tin.'}
                </div>
              )}

              {/* Xem trước bài viết gốc */}
              <SharedPostEmbedCard sharedPost={controller.targetPreview} compact />
            </div>

            {/* Footer hành động */}
            <footer className="shrink-0 border-t border-border bg-background/40 px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={controller.isBusy}
                  onClick={() => void onCopyLink()}
                  className="gap-1.5 text-xs sm:text-sm"
                >
                  <CopyIcon className="w-4 h-4" />
                  <span>Sao chép liên kết</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    controller.isBusy || controller.isOriginalUnavailable
                  }
                  onClick={() => controller.setIsFriendsModalOpen(true)}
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
                  disabled={controller.isBusy}
                  onClick={onClose}
                  className="text-xs sm:text-sm"
                >
                  Hủy
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isSubmitting}
                  disabled={!controller.canRepostToFeed || controller.isBusy}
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
        isOpen={controller.isFriendsModalOpen}
        postId={controller.targetPreview.id}
        postSummary={controller.targetPreview.content?.trim() || null}
        isOriginalPrivate={Boolean(controller.isOriginalPrivate)}
        onBack={() => controller.setIsFriendsModalOpen(false)}
        onCloseAll={() => {
          controller.setIsFriendsModalOpen(false);
          onClose();
        }}
      />
    </>
  );
};
