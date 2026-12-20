import React from 'react';
import { Button, EmptyState, ErrorState, LoadingState } from '@/core';
import { GroupPendingPostCard } from '@/ui/client/groups/GroupPendingPostCard';
import { ShieldCheckIcon } from '../components/AdminIcons';
import type { AdminGroupDetailController } from './admin-group-detail.controller';

export interface AdminGroupPendingPostsTabProps {
  controller: AdminGroupDetailController;
}

export const AdminGroupPendingPostsTab: React.FC<
  AdminGroupPendingPostsTabProps
> = ({ controller }) => {
  const group = controller.group;
  if (!group) return null;

  const pendingPostsCount = group.pendingPostsCount ?? 0;

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">
            Bài viết chờ phê duyệt ({pendingPostsCount})
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Xem xét nội dung thành viên đã gửi. Bấm Duyệt để hiển thị lên nhóm hoặc Từ chối kèm lý do để thông báo tác giả.
          </p>
        </div>

        {controller.pendingPosts.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={controller.isBulkPostsBusy}
              onClick={controller.handleOpenRejectAllPostsModal}
              className="h-8 px-3 text-xs border-error/40 text-error hover:bg-error/10"
            >
              Từ chối tất cả
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={controller.isBulkPostsBusy}
              isLoading={controller.isApprovingAllPosts}
              onClick={controller.handleOpenApproveAllPostsConfirm}
              className="h-8 px-3 text-xs"
            >
              Phê duyệt tất cả
            </Button>
          </div>
        )}
      </div>

      {controller.isLoadingPendingPosts ? (
        <LoadingState
          variant="skeleton-cards"
          count={2}
          label="Đang tải bài viết chờ duyệt..."
        />
      ) : controller.isPendingPostsError ? (
        <ErrorState
          compact
          title="Không thể tải bài viết chờ duyệt"
          description="Vui lòng thử lại sau."
          onRetry={controller.handleRetryPendingPosts}
        />
      ) : controller.pendingPosts.length === 0 ? (
        <EmptyState
          icon={<ShieldCheckIcon className="w-6 h-6" />}
          title="Không có bài viết nào đang chờ duyệt"
          description="Tất cả bài viết của thành viên đã được xử lý xong."
        />
      ) : (
        <div className="space-y-4">
          {controller.pendingPosts.map((post) => (
            <GroupPendingPostCard
              key={post.id}
              post={post}
              richTextMode="admin"
              isBusy={controller.busyPendingPostId === post.id}
              onApprove={(postId) => void controller.handleApprovePendingPost(postId)}
              onOpenRejectModal={controller.handleOpenRejectPostModal}
              onOpenUserProfile={controller.handleInspectUserProfile}
              onOpenLightbox={controller.handleOpenLightbox}
            />
          ))}
        </div>
      )}

      {controller.pendingPostsMeta &&
        controller.pendingPostsMeta.totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-3">
            <Button
              type="button"
              variant="outline"
              disabled={!controller.pendingPostsMeta.hasPrevPage}
              onClick={() =>
                controller.handleChangePendingPostsPage(
                  controller.pendingPostsPage - 1,
                )
              }
              className="h-8 px-3 text-xs"
            >
              Trang trước
            </Button>
            <span className="text-xs text-muted tabular-nums">
              Trang {controller.pendingPostsMeta.page} /{' '}
              {controller.pendingPostsMeta.totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={!controller.pendingPostsMeta.hasNextPage}
              onClick={() =>
                controller.handleChangePendingPostsPage(
                  controller.pendingPostsPage + 1,
                )
              }
              className="h-8 px-3 text-xs"
            >
              Trang sau
            </Button>
          </div>
        )}
    </section>
  );
};
