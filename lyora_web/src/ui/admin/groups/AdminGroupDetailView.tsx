import React from 'react';
import { Button, ConfirmModal, ErrorState } from '@/core';
import { GroupRejectReasonModal } from '@/ui/client/groups/GroupRejectReasonModal';
import { GroupSettingsPanel } from '@/ui/client/groups/GroupSettingsPanel';
import { ViolationDetailModal } from '@/ui/shared/ViolationIndicators';
import { ArrowLeftIcon, RefreshIcon } from '../components/AdminIcons';
import { formatAdminPostSummary } from '../components/AdminSharedPostCard';
import { AdminPostReactionsModal } from '../users/AdminPostReactionsModal';
import { AdminPostSharesModal } from '../users/AdminPostSharesModal';
import { AdminUserAppealEvidenceModal } from '../users/AdminUserAppealEvidenceModal';
import { AdminUserPostDetailModal } from '../users/AdminUserPostDetailModal';
import { AdminUserPostModerationModal } from '../users/AdminUserPostModerationModal';
import { AdminGroupActionModal } from './AdminGroupActionModal';
import { AdminGroupDetailHeader } from './AdminGroupDetailHeader';
import { AdminGroupDiscussionTab } from './AdminGroupDiscussionTab';
import { AdminGroupMediaLightbox } from './AdminGroupMediaLightbox';
import { AdminGroupMembersTab } from './AdminGroupMembersTab';
import { AdminGroupPendingPostsTab } from './AdminGroupPendingPostsTab';
import { AdminGroupRequestsTab } from './AdminGroupRequestsTab';
import { useAdminGroupDetailController } from './admin-group-detail.controller';

export const AdminGroupDetailView: React.FC = () => {
  const controller = useAdminGroupDetailController();

  if (controller.isLoadingGroup) {
    return (
      <div className="space-y-5 px-0 md:px-5">
        <div className="h-8 w-56 rounded-lg bg-secondary/50 animate-pulse" />
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <div className="h-52 sm:h-64 bg-secondary/50 animate-pulse" />
          <div className="p-6 space-y-3 animate-pulse">
            <div className="h-6 w-64 rounded-lg bg-secondary/50" />
            <div className="h-4 w-72 rounded-lg bg-border/70" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 h-72 rounded-xl border border-border bg-card animate-pulse" />
          <div className="lg:col-span-4 h-72 rounded-xl border border-border bg-card animate-pulse" />
        </div>
      </div>
    );
  }

  if (controller.isGroupError || !controller.group) {
    return (
      <div className="mx-auto max-w-2xl py-8 px-0 md:px-5">
        <ErrorState
          title="Không tìm thấy hội nhóm"
          description="Hội nhóm có thể đã bị giải tán hoặc đường dẫn không tồn tại."
          onRetry={controller.handleRefreshAll}
          secondaryAction={{
            label: 'Quay lại danh sách hội nhóm',
            onClick: controller.handleBackToList,
          }}
        />
      </div>
    );
  }

  const group = controller.group;
  const pendingRequestsCount = group.pendingRequestsCount ?? 0;
  const pendingPostsCount = group.pendingPostsCount ?? 0;

  return (
    <div className="space-y-6 px-0 md:px-5 pb-8">
      {/* Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={controller.handleBackToList}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-background transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" />
            <span>Danh sách hội nhóm</span>
          </button>

          <span className="text-xs sm:text-sm text-muted truncate">
            Quản lý hội nhóm ·{' '}
            <strong className="text-foreground">{group.name}</strong>
          </span>
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={controller.isFetchingGroup}
          onClick={controller.handleRefreshAll}
          className="h-8 px-3 py-1 text-xs gap-1.5 border-border bg-card"
        >
          <RefreshIcon className="w-3.5 h-3.5 text-muted" />
          <span>Làm mới</span>
        </Button>
      </div>

      {/* Hero Header + 5 Tabs */}
      <AdminGroupDetailHeader controller={controller} />

      {/* Active Tab Content */}
      {controller.activeTab === 'discussion' && (
        <AdminGroupDiscussionTab controller={controller} />
      )}

      {controller.activeTab === 'members' && (
        <AdminGroupMembersTab controller={controller} />
      )}

      {controller.activeTab === 'requests' && (
        <AdminGroupRequestsTab controller={controller} />
      )}

      {controller.activeTab === 'pending-posts' && (
        <AdminGroupPendingPostsTab controller={controller} />
      )}

      {controller.activeTab === 'settings' && (
        <GroupSettingsPanel
          group={group}
          isOwner={true}
          isSaving={controller.isUpdatingGroup}
          onSave={controller.handleUpdateGroup}
          onOpenDeleteGroup={() => controller.handleOpenActionModal('remove')}
        />
      )}

      {/* Group & Media Action Modal */}
      <AdminGroupActionModal
        modalState={controller.actionModal}
        isSubmitting={controller.isSubmittingActionModal}
        onClose={controller.handleCloseActionModal}
        onConfirm={controller.handleConfirmActionModal}
      />

      {/* Unlock Group Confirm */}
      <ConfirmModal
        isOpen={controller.isUnlockConfirmOpen}
        title="Mở khóa hội nhóm?"
        description={`Hội nhóm "${group.name}" sẽ hoạt động trở lại bình thường và lý do khóa trước đó sẽ được xóa.`}
        confirmLabel="Mở khóa nhóm"
        variant="primary"
        isLoading={controller.isUnlockingGroup}
        onCancel={controller.handleCloseUnlockConfirm}
        onConfirm={() => void controller.handleConfirmUnlock()}
      />

      {/* Clear Group Violation Confirm */}
      <ConfirmModal
        isOpen={controller.isClearGroupViolationConfirmOpen}
        title="Gỡ đánh dấu vi phạm hội nhóm?"
        description={`Cảnh báo vi phạm đối với hội nhóm "${group.name}" sẽ được gỡ bỏ khỏi hệ thống.`}
        confirmLabel="Gỡ đánh dấu vi phạm"
        variant="primary"
        isLoading={controller.isClearingGroupViolation}
        onCancel={controller.handleCloseClearGroupViolationConfirm}
        onConfirm={() => void controller.handleConfirmClearGroupViolation()}
      />

      {/* Transfer Owner Confirm */}
      <ConfirmModal
        isOpen={Boolean(controller.transferOwnerTarget)}
        title="Chuyển quyền trưởng nhóm?"
        description={
          controller.transferOwnerTarget
            ? `Thành viên "${controller.transferOwnerTarget.user.fullName}" sẽ trở thành trưởng nhóm chính thức của "${group.name}".`
            : ''
        }
        confirmLabel="Xác nhận chuyển quyền"
        variant="primary"
        isLoading={controller.isTransferringOwner}
        onCancel={controller.handleCloseTransferOwnerConfirm}
        onConfirm={() => void controller.handleConfirmTransferOwner()}
      />

      {/* Remove Member Confirm */}
      <ConfirmModal
        isOpen={Boolean(controller.removeMemberTarget)}
        title="Mời thành viên ra khỏi nhóm?"
        description={
          controller.removeMemberTarget
            ? `Thành viên "${controller.removeMemberTarget.user.fullName}" sẽ bị xóa khỏi danh sách thành viên của hội nhóm "${group.name}".`
            : ''
        }
        confirmLabel="Xác nhận mời ra khỏi nhóm"
        variant="danger"
        isLoading={controller.isRemovingMember}
        onCancel={controller.handleCloseRemoveMemberConfirm}
        onConfirm={() => void controller.handleConfirmRemoveMember()}
      />

      {/* Approve All Join Requests Confirm */}
      <ConfirmModal
        isOpen={controller.isApproveAllRequestsConfirmOpen}
        title="Phê duyệt tất cả yêu cầu gia nhập?"
        description={`Xác nhận phê duyệt toàn bộ ${pendingRequestsCount} yêu cầu đang chờ vào nhóm "${group.name}".`}
        confirmLabel="Phê duyệt tất cả"
        variant="primary"
        isLoading={controller.isApprovingAllRequests}
        onCancel={controller.handleCloseApproveAllRequestsConfirm}
        onConfirm={() => void controller.handleApproveAllRequests()}
      />

      {/* Reject All Join Requests Confirm */}
      <ConfirmModal
        isOpen={controller.isRejectAllRequestsConfirmOpen}
        title="Từ chối tất cả yêu cầu gia nhập?"
        description={`Xác nhận từ chối toàn bộ ${pendingRequestsCount} yêu cầu gia nhập đang chờ trong nhóm "${group.name}".`}
        confirmLabel="Từ chối tất cả"
        variant="danger"
        isLoading={controller.isRejectingAllRequests}
        onCancel={controller.handleCloseRejectAllRequestsConfirm}
        onConfirm={() => void controller.handleRejectAllRequests()}
      />

      {/* Approve All Pending Posts Confirm */}
      <ConfirmModal
        isOpen={controller.isApproveAllPostsConfirmOpen}
        title="Phê duyệt tất cả bài viết chờ duyệt?"
        description={`Toàn bộ ${pendingPostsCount} bài viết đang chờ sẽ được phê duyệt và hiển thị trong nhóm "${group.name}".`}
        confirmLabel="Phê duyệt tất cả"
        variant="primary"
        isLoading={controller.isApprovingAllPosts}
        onCancel={controller.handleCloseApproveAllPostsConfirm}
        onConfirm={() => void controller.handleApproveAllPendingPosts()}
      />

      {/* Reject Single Pending Post Reason Modal */}
      <GroupRejectReasonModal
        isOpen={Boolean(controller.rejectTargetPost)}
        title="Từ chối bài viết chờ duyệt"
        description="Bài viết sẽ không hiển thị trong nhóm và tác giả sẽ nhận được thông báo kèm lý do từ chối."
        confirmLabel="Từ chối bài viết"
        isSubmitting={controller.isRejectingPost}
        onClose={controller.handleCloseRejectPostModal}
        onSubmit={controller.handleRejectPendingPost}
      />

      {/* Reject All Pending Posts Reason Modal */}
      <GroupRejectReasonModal
        isOpen={controller.isRejectAllPostsModalOpen}
        title="Từ chối tất cả bài viết chờ duyệt"
        description={`Toàn bộ ${pendingPostsCount} bài viết đang chờ sẽ được chuyển sang trạng thái bị từ chối và gửi lý do tới tác giả.`}
        confirmLabel="Từ chối tất cả"
        isSubmitting={controller.isRejectingAllPosts}
        onClose={controller.handleCloseRejectAllPostsModal}
        onSubmit={controller.handleRejectAllPendingPosts}
      />

      {/* Post Reactions Modal */}
      <AdminPostReactionsModal
        post={controller.reactionsModalPost}
        modalState={controller.reactionsModal}
        data={controller.reactionsData}
        isLoading={controller.isReactionsLoading}
        isError={controller.isReactionsError}
        onClose={controller.handleCloseReactionsModal}
        onChangeFilter={controller.handleChangeReactionsFilter}
        onChangePage={controller.handleChangeReactionsPage}
        onRetry={controller.handleRetryReactions}
        onInspectUser={controller.handleInspectUserProfile}
      />

      {/* Post Shares Modal */}
      <AdminPostSharesModal
        post={controller.sharesModalPost}
        isOpen={Boolean(controller.sharesModal)}
        data={controller.sharesData}
        isLoading={controller.isSharesLoading}
        isError={controller.isSharesError}
        onClose={controller.handleCloseSharesModal}
        onChangePage={controller.handleChangeSharesPage}
        onRetry={controller.handleRetryShares}
        onInspectUser={controller.handleInspectUserProfile}
      />

      {/* Post Detail Modal (?postId=...) */}
      <AdminUserPostDetailModal
        isOpen={Boolean(controller.detailPostId)}
        postId={controller.detailPostId}
        post={controller.detailPost}
        isAppealsExpanded={controller.detailAppealsExpanded}
        fallbackAuthorName={group.creator.fullName}
        fallbackAuthorAvatarUrl={group.creator.avatarUrl}
        isLoading={controller.isDetailPostLoading}
        isError={controller.isDetailPostError}
        isNotFound={controller.isDetailPostNotFound}
        comments={controller.detailComments}
        totalRootComments={controller.totalDetailRootComments}
        isLoadingComments={controller.isDetailCommentsLoading}
        isCommentsError={controller.isDetailCommentsError}
        hasNextCommentsPage={controller.hasNextDetailCommentsPage}
        isFetchingNextComments={controller.isFetchingNextDetailComments}
        isFetchNextCommentsError={controller.isFetchNextDetailCommentsError}
        isModeratingPost={controller.isModeratingPost}
        isRestoringPost={Boolean(
          controller.detailPost &&
            controller.restoringPostId === controller.detailPost.id,
        )}
        isRestoringAppeal={controller.isRestoringAppeal}
        onClose={controller.handleClosePostDetail}
        onToggleAppealsExpanded={controller.handleToggleDetailAppealsExpanded}
        onRetryDetail={controller.handleRetryDetail}
        onRetryComments={controller.handleRetryDetailComments}
        onLoadMoreComments={controller.handleLoadMoreDetailComments}
        onInspectAuthor={controller.handleInspectUserProfile}
        onOpenOriginalPost={controller.handleOpenPostDetail}
        onOpenReactionsModal={controller.handleOpenReactionsModal}
        onOpenSharesModal={controller.handleOpenSharesModal}
        onHidePost={controller.handleOpenHidePostModal}
        onRestorePost={(targetPost) => void controller.handleRestorePost(targetPost)}
        onFlagViolation={controller.handleFlagPostViolation}
        onUnflagViolation={(targetPost) =>
          void controller.handleUnflagPostViolation(targetPost.id)
        }
        onInspectViolation={(targetPost) => {
          if (!targetPost.violationFlag) return;
          controller.handleOpenViolationDetail({
            kind: 'POST',
            postId: targetPost.id,
            subjectName: targetPost.author.fullName?.trim() || group.name,
            reason: targetPost.violationFlag.reason,
            flaggedAt: targetPost.violationFlag.flaggedAt,
            postExcerpt: formatAdminPostSummary(targetPost),
          });
        }}
        onRemovePost={controller.handleOpenRemovePostModal}
        onRequestRemoveComment={controller.handleOpenRemoveCommentModal}
        onRequestRestoreAppeal={controller.handleRequestRestoreAppeal}
        onOpenEvidenceModal={controller.handleOpenEvidenceModal}
      />

      {/* Post & Comment Moderation Modal */}
      <AdminUserPostModerationModal
        target={controller.moderationTarget}
        fallbackAuthorName={group.creator.fullName}
        reason={controller.moderationReason}
        error={controller.moderationError}
        isSubmitting={controller.isModeratingPost}
        onReasonChange={controller.handleModerationReasonChange}
        onSelectPreset={controller.handleSelectModerationReasonPreset}
        onClose={controller.handleCloseModerationModal}
        onConfirm={(e) => void controller.handleConfirmModeration(e)}
      />

      {/* Appeal Evidence Modal */}
      <AdminUserAppealEvidenceModal
        target={controller.evidenceAppealTarget}
        fallbackAuthorName={group.creator.fullName}
        evidence={controller.evidenceText}
        error={controller.evidenceError}
        isSubmitting={controller.isRejectingAppeal}
        onEvidenceChange={controller.handleEvidenceTextChange}
        onClose={controller.handleCloseEvidenceModal}
        onConfirm={(e) => void controller.handleConfirmRejectAppeal(e)}
      />

      {/* Appeal Restore Confirm Modal */}
      <ConfirmModal
        isOpen={Boolean(controller.restoreAppealTarget)}
        title="Khôi phục bài viết từ khiếu nại?"
        description="Bài viết sẽ được mở hiển thị trở lại trong hội nhóm và hệ thống sẽ gửi thông báo khôi phục tới tác giả."
        confirmLabel="Xác nhận khôi phục"
        cancelLabel="Hủy"
        variant="primary"
        isLoading={controller.isRestoringAppeal}
        onConfirm={() => void controller.handleConfirmRestoreAppeal()}
        onCancel={controller.handleCancelRestoreAppeal}
      />

      {/* Violation Detail & Evidence Modal */}
      <ViolationDetailModal
        target={controller.violationDetailTarget}
        onClose={controller.handleCloseViolationDetail}
        primaryAction={
          controller.violationDetailTarget
            ? {
                label: 'Gỡ đánh dấu vi phạm',
                variant: 'outline',
                isLoading: controller.isClearingViolation,
                onClick: () => {
                  const target = controller.violationDetailTarget;
                  if (!target) return;
                  if (target.kind === 'GROUP') {
                    controller.handleCloseViolationDetail();
                    controller.handleOpenClearGroupViolationConfirm();
                  } else if (target.kind === 'AVATAR') {
                    void controller.handleClearAvatarViolation();
                  } else if (target.kind === 'COVER') {
                    void controller.handleClearCoverViolation();
                  } else if (target.postId) {
                    void controller.handleUnflagPostViolation(target.postId);
                  }
                },
              }
            : undefined
        }
      />

      {/* Media Lightbox */}
      <AdminGroupMediaLightbox
        lightbox={controller.lightbox}
        onClose={controller.handleCloseLightbox}
        onPrev={controller.handlePrevLightbox}
        onNext={controller.handleNextLightbox}
      />
    </div>
  );
};

export default AdminGroupDetailView;
