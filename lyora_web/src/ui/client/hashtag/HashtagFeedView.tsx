import React from 'react';
import { Button, EmptyState, ErrorState, LoadingSpinner, LoadingState } from '@/core';
import { ArrowLeftIcon, EditIcon, SearchIcon } from '../home/ClientIcons';
import { MediaLightboxModal } from '../home/MediaLightboxModal';
import { PostCard } from '../home/PostCard';
import { BlockUserFlowModals } from '@/ui/shared/BlockUserFlowModals';
import { PostDetailModal } from '../home/PostDetailModal';
import { PostEditModal } from '../home/PostEditModal';
import { PostReactionsModal } from '../home/PostReactionsModal';
import { PostSharesModal } from '../home/PostSharesModal';
import { SharePostModal } from '../home/SharePostModal';
import { PostAppealModal } from '../profile/PostAppealModal';
import { useHashtagFeedController } from './hashtag-feed.controller';

export const HashtagFeedView: React.FC = () => {
  const controller = useHashtagFeedController();

  if (!controller.rawTag) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <EmptyState
          icon={<SearchIcon className="h-6 w-6" />}
          title="Hashtag không hợp lệ"
          description="Vui lòng chọn hoặc tìm kiếm một hashtag hợp lệ trên Lyora."
          action={{
            label: 'Quay lại bảng tin',
            onClick: controller.handleBackToFeed,
            variant: 'primary',
          }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <header className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <button
              type="button"
              onClick={controller.handleBackToFeed}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 -ml-2 text-xs font-semibold text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              <span>Quay lại bảng tin</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground break-all">
                #{controller.displayName}
              </h1>
              {controller.detail?.isFeatured && (
                <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-primary-active">
                  Chủ đề nổi bật
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm text-muted tabular-nums">
              {controller.isDetailLoading
                ? 'Đang tải thông tin chủ đề...'
                : controller.isBlocked
                  ? 'Chủ đề này hiện bị hạn chế trên cộng đồng.'
                  : `${(controller.detail?.postsCount ?? controller.posts.length).toLocaleString('vi-VN')} bài viết công khai`}
            </p>
          </div>

          {!controller.isBlocked && (
            <Button
              type="button"
              variant="primary"
              onClick={controller.handleComposeWithHashtag}
              className="h-9 px-3.5 py-1.5 text-xs gap-1.5 shrink-0"
            >
              <EditIcon className="w-3.5 h-3.5" />
              <span>Đăng bài với #{controller.displayName}</span>
            </Button>
          )}
        </div>

        {!controller.isBlocked && (
          <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
            <span className="text-xs font-medium text-muted">
              Sắp xếp bài viết
            </span>
            <div
              role="tablist"
              aria-label="Sắp xếp bài viết theo hashtag"
              className="inline-flex rounded-lg border border-border bg-background p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={controller.sortMode === 'latest'}
                onClick={() => controller.handleSelectSortMode('latest')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  controller.sortMode === 'latest'
                    ? 'bg-card text-primary shadow-sm'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                Mới nhất
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={controller.sortMode === 'popular'}
                onClick={() => controller.handleSelectSortMode('popular')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  controller.sortMode === 'popular'
                    ? 'bg-card text-primary shadow-sm'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                Phổ biến nhất
              </button>
            </div>
          </div>
        )}
      </header>

      {controller.isDetailError ? (
        <ErrorState
          title="Không thể tải thông tin chủ đề"
          description="Kết nối đến máy chủ bị gián đoạn. Vui lòng thử lại."
          onRetry={controller.handleRetryDetail}
        />
      ) : controller.isBlocked ? (
        <EmptyState
          icon={<SearchIcon className="h-6 w-6" />}
          title={`Hashtag #${controller.displayName} đang bị hạn chế`}
          description={
            controller.detail?.moderationReason
              ? `Chủ đề này hiện bị hạn chế theo tiêu chuẩn cộng đồng Lyora. Lý do: ${controller.detail.moderationReason}`
              : 'Chủ đề này hiện bị hạn chế theo tiêu chuẩn cộng đồng Lyora và không hiển thị bài viết.'
          }
          action={{
            label: 'Quay lại bảng tin',
            onClick: controller.handleBackToFeed,
            variant: 'primary',
          }}
        />
      ) : controller.isFeedLoading ? (
        <LoadingState
          variant="skeleton-cards"
          count={2}
          label="Đang tải bài viết theo hashtag..."
        />
      ) : controller.isFeedError ? (
        <ErrorState
          title="Không thể tải bài viết theo hashtag"
          description="Kết nối tới máy chủ bị gián đoạn. Vui lòng thử lại."
          onRetry={() => void controller.handleRefreshFeed()}
        />
      ) : controller.posts.length === 0 ? (
        <EmptyState
          icon={<SearchIcon className="h-6 w-6" />}
          title={`Chưa có bài viết nào gắn #${controller.displayName}`}
          description="Hãy là người đầu tiên chia sẻ nội dung với hashtag này cùng cộng đồng Lyora."
          action={{
            label: `Đăng bài với #${controller.displayName}`,
            onClick: controller.handleComposeWithHashtag,
            variant: 'primary',
          }}
        />
      ) : (
        <div className="space-y-4">
          {controller.posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              controller={controller}
              onOpenAppealModal={controller.handleOpenAppealModal}
            />
          ))}

          <div
            ref={controller.loadMoreSentinelRef}
            className="flex flex-col items-center justify-center py-3 min-h-10"
          >
            {controller.isFetchingNextPage ? (
              <div className="flex items-center gap-2 text-xs text-muted">
                <LoadingSpinner size="sm" />
                <span>Đang tải thêm bài viết...</span>
              </div>
            ) : controller.isFetchNextPageError ? (
              <div className="flex flex-col items-center gap-2">
                <p className="text-xs text-error">
                  Không thể tải thêm bài viết lúc này.
                </p>
                <Button
                  variant="outline"
                  onClick={controller.handleLoadMore}
                  className="text-xs"
                >
                  Thử lại
                </Button>
              </div>
            ) : controller.hasNextPage ? (
              <Button
                variant="outline"
                onClick={controller.handleLoadMore}
                className="text-xs"
              >
                Tải thêm bài viết
              </Button>
            ) : controller.posts.length > 3 ? (
              <p className="text-xs text-muted">
                Bạn đã xem hết bài viết của chủ đề này.
              </p>
            ) : null}
          </div>
        </div>
      )}

      <PostDetailModal controller={controller} />
      <PostEditModal
        post={controller.editingPost}
        friends={controller.friends}
        onClose={controller.handleCloseEditPost}
        onOpenLightbox={controller.handleOpenLightbox}
      />
      <PostReactionsModal controller={controller} />
      <SharePostModal
        post={controller.shareTargetPost}
        currentUser={controller.currentUser}
        isSubmitting={controller.isSharingPost}
        onClose={controller.handleCloseShareModal}
        onShareToFeed={controller.handleShareToFeed}
        onCopyLink={controller.handleCopyShareLink}
      />
      <PostSharesModal
        isOpen={Boolean(controller.sharesModalPostId)}
        shareCount={controller.sharesModalPost?.shareCount ?? 0}
        sharesData={controller.sharesData}
        isLoading={controller.isSharesLoading}
        isError={controller.isSharesError}
        currentUserId={controller.currentUser?.id}
        onClose={controller.handleCloseSharesModal}
        onChangePage={controller.handleChangeSharesPage}
        onRetry={controller.handleRetryShares}
        onOpenUserProfile={controller.handleOpenUserProfile}
      />
      <MediaLightboxModal controller={controller} />
      <PostAppealModal
        post={controller.appealTargetPost}
        isSubmitting={controller.isSubmittingAppeal}
        onClose={controller.handleCloseAppealModal}
        onSubmitAppeal={controller.handleSubmitPostAppeal}
      />
      <BlockUserFlowModals controller={controller.blockFlow} />
    </div>
  );
};

export default HashtagFeedView;
