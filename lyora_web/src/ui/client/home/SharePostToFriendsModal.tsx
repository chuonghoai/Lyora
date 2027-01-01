import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingSpinner,
} from '@/core';
import { ArrowLeftIcon, CloseIcon, SearchIcon, UsersIcon } from './ClientIcons';
import { useSharePostToFriendsController } from './share-post-to-friends.controller';

export interface SharePostToFriendsModalProps {
  isOpen: boolean;
  postId: string;
  postSummary?: string | null;
  isOriginalPrivate?: boolean;
  onBack: () => void;
  onCloseAll: () => void;
}

export const SharePostToFriendsModal: React.FC<
  SharePostToFriendsModalProps
> = ({
  isOpen,
  postId,
  postSummary,
  isOriginalPrivate = false,
  onBack,
  onCloseAll,
}) => {
  const controller = useSharePostToFriendsController({ isOpen, postId });
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen || !controller.hasNextPage || controller.isFetchingNextPage) {
      return;
    }
    const sentinel = sentinelRef.current;
    const root = scrollContainerRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          controller.handleLoadMore();
        }
      },
      { root, rootMargin: '120px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    isOpen,
    controller.hasNextPage,
    controller.isFetchingNextPage,
    controller.friends.length,
    controller.handleLoadMore,
  ]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chia sẻ bài viết với bạn bè"
      onClick={onBack}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-foreground/55 p-3 sm:p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-lg"
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Quay lại"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-background text-muted hover:bg-border/60 hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </button>

          <div className="min-w-0 flex-1 text-center">
            <h3 className="truncate text-base font-bold text-foreground">
              Chia sẻ với bạn bè
            </h3>
            {postSummary && (
              <p className="truncate text-xs text-muted">{postSummary}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onCloseAll}
            aria-label="Đóng hộp thoại chia sẻ bạn bè"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-background text-muted hover:bg-border/60 hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </header>

        {/* Cảnh báo quyền riêng tư nếu bài gốc là Chỉ mình tôi */}
        {isOriginalPrivate && (
          <div
            role="status"
            className="border-b border-warning/30 bg-warning/10 px-4 py-2 text-xs text-warning font-medium"
          >
            Bài viết đang ở chế độ Chỉ mình tôi nên bạn bè nhận tin nhắn có thể không xem được nội dung.
          </div>
        )}

        {/* Thanh tìm kiếm bạn bè */}
        <div className="border-b border-border px-4 py-3">
          <Input
            value={controller.searchQuery}
            onChange={(e) => controller.setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm bạn bè theo tên..."
            aria-label="Tìm kiếm bạn bè để chia sẻ bài viết"
            endAdornment={<SearchIcon className="h-4 w-4 text-muted" />}
          />
        </div>

        {/* Danh sách bạn bè (Infinite Scroll) */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto p-3 space-y-2"
        >
          {controller.isLoading ? (
            <div className="flex items-center justify-center py-10">
              <LoadingSpinner size="md" />
            </div>
          ) : controller.isError ? (
            <ErrorState
              compact
              title="Không thể tải danh sách bạn bè"
              description="Vui lòng kiểm tra kết nối mạng và thử lại."
              onRetry={controller.handleRetry}
            />
          ) : controller.friends.length === 0 ? (
            <EmptyState
              compact
              icon={<UsersIcon className="h-5 w-5" />}
              title={
                controller.searchQuery.trim()
                  ? 'Không tìm thấy bạn bè phù hợp'
                  : 'Bạn chưa có bạn bè nào'
              }
              description={
                controller.searchQuery.trim()
                  ? 'Hãy thử tìm kiếm bằng tên khác.'
                  : 'Hãy kết bạn trên Lyora để gửi nhanh bài viết qua tin nhắn.'
              }
            />
          ) : (
            <>
              {controller.friends.map((friend) => {
                const isSending = Boolean(controller.sendingFriendIds[friend.id]);
                const isSent = Boolean(controller.sentFriendIds[friend.id]);
                const initial = friend.fullName.charAt(0).toUpperCase() || 'L';
                const subtitle = friend.isOnline
                  ? 'Đang trực tuyến'
                  : friend.workplace || friend.location || 'Bạn bè';

                return (
                  <div
                    key={friend.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/40 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        {friend.avatarUrl ? (
                          <AppImage
                            src={friend.avatarUrl}
                            alt={friend.fullName}
                            rounded
                            className="h-10 w-10 border border-border"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-secondary text-xs font-bold text-primary-active">
                            {initial}
                          </div>
                        )}
                        {friend.isOnline && (
                          <span
                            className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-success"
                            aria-label="Đang trực tuyến"
                          />
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {friend.fullName}
                        </p>
                        <p className="truncate text-[11px] text-muted">
                          {subtitle}
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant={isSent ? 'outline' : 'primary'}
                      disabled={isSending || isSent}
                      onClick={() => {
                        void controller.handleSendToFriend(friend);
                      }}
                      className="h-8 min-w-[74px] px-3 text-xs shrink-0"
                    >
                      {isSending ? (
                        <LoadingSpinner size="sm" />
                      ) : isSent ? (
                        'Đã gửi'
                      ) : (
                        'Gửi'
                      )}
                    </Button>
                  </div>
                );
              })}

              {controller.hasNextPage && (
                <div
                  ref={sentinelRef}
                  className="flex flex-col items-center justify-center gap-2 py-2"
                >
                  {controller.isFetchingNextPage ? (
                    <LoadingSpinner size="sm" />
                  ) : typeof IntersectionObserver === 'undefined' ? (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={controller.handleLoadMore}
                      className="text-xs"
                    >
                      Tải thêm
                    </Button>
                  ) : null}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
