import React from 'react';
import { createPortal } from 'react-dom';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  formatDateTime,
  formatRelativeTime,
} from '@/core';
import type { PaginatedPostSharesResult } from '@/features/posts';
import { CloseIcon, CopyIcon, ShareIcon } from './ClientIcons';
import { PostAvatarChip } from './PostCard';

export interface PostSharesModalProps {
  isOpen: boolean;
  shareCount: number;
  sharesData?: PaginatedPostSharesResult;
  isLoading: boolean;
  isError: boolean;
  currentUserId?: string;
  onClose: () => void;
  onChangePage: (page: number) => void;
  onRetry: () => void;
  onOpenUserProfile: (userId: string) => void;
}

export const PostSharesModal: React.FC<PostSharesModalProps> = ({
  isOpen,
  shareCount,
  sharesData,
  isLoading,
  isError,
  currentUserId,
  onClose,
  onChangePage,
  onRetry,
  onOpenUserProfile,
}) => {
  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Danh sách người đã chia sẻ bài viết"
      onClick={onClose}
      className="fixed inset-0 z-[55] bg-foreground/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[82vh] rounded-2xl border border-border bg-card shadow-md flex flex-col overflow-hidden"
      >
        <header className="shrink-0 flex items-center justify-between border-b border-border px-4 sm:px-5 py-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-foreground truncate">
              Lượt chia sẻ bài viết
            </h2>
            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary-active tabular-nums">
              {shareCount}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng danh sách chia sẻ"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-background text-muted hover:text-foreground hover:bg-border/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-1.5">
          {isLoading && !sharesData ? (
            <LoadingState
              variant="skeleton-list"
              count={4}
              label="Đang tải danh sách lượt chia sẻ..."
            />
          ) : isError ? (
            <ErrorState
              compact
              title="Không thể tải danh sách lượt chia sẻ"
              description="Vui lòng thử lại để xem chi tiết."
              onRetry={onRetry}
            />
          ) : !sharesData || sharesData.items.length === 0 ? (
            <EmptyState
              compact
              title="Chưa có lượt chia sẻ"
              description="Chưa có thành viên nào chia sẻ bài viết này."
            />
          ) : (
            sharesData.items.map((item) => {
              const isSelf = currentUserId === item.user.id;
              const isFeedShare = item.shareMode === 'FEED';
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 hover:bg-background transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenUserProfile(item.user.id)}
                    className="group flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <PostAvatarChip
                      name={item.user.fullName}
                      avatarUrl={item.user.avatarUrl}
                      sizeClass="h-10 w-10 text-xs"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-foreground group-hover:text-primary group-hover:underline truncate">
                          {item.user.fullName}
                        </p>
                        {isSelf && (
                          <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-primary-active">
                            Bạn
                          </span>
                        )}
                      </div>
                      <p
                        className="text-xs text-muted"
                        title={formatDateTime(item.createdAt)}
                      >
                        {formatRelativeTime(item.createdAt)}
                      </p>
                    </div>
                  </button>

                  <span
                    className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                      isFeedShare
                        ? 'bg-secondary/70 text-primary-active'
                        : 'bg-background text-muted border border-border'
                    }`}
                  >
                    {isFeedShare ? (
                      <>
                        <ShareIcon className="w-3.5 h-3.5" />
                        <span>Bảng tin</span>
                      </>
                    ) : (
                      <>
                        <CopyIcon className="w-3.5 h-3.5" />
                        <span>Liên kết</span>
                      </>
                    )}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {sharesData && sharesData.meta.totalPages > 1 && (
          <footer className="shrink-0 border-t border-border bg-background/40 px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-muted tabular-nums">
              Trang <strong className="text-foreground">{sharesData.meta.page}</strong> /{' '}
              {sharesData.meta.totalPages} ({sharesData.meta.totalItems} lượt)
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={!sharesData.meta.hasPrevPage || isLoading}
                onClick={() => onChangePage(sharesData.meta.page - 1)}
                className="h-8 px-3 py-1 text-xs"
              >
                Trước
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!sharesData.meta.hasNextPage || isLoading}
                onClick={() => onChangePage(sharesData.meta.page + 1)}
                className="h-8 px-3 py-1 text-xs"
              >
                Sau
              </Button>
            </div>
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
};
