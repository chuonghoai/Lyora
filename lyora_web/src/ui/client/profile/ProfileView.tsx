import React, { useState } from "react";
import { Button, ConfirmModal, EmptyState, ErrorState } from "@/core";
import {
  ViolationDetailModal,
  type ViolationModalTarget,
} from "@/ui/shared/ViolationIndicators";
import { BlockUserFlowModals } from "@/ui/shared/BlockUserFlowModals";
import { ArrowLeftIcon, BanIcon } from "../home/ClientIcons";
import { MediaLightboxModal } from "../home/MediaLightboxModal";
import { PostDetailModal } from "../home/PostDetailModal";
import { PostEditModal } from "../home/PostEditModal";
import { PostReactionsModal } from "../home/PostReactionsModal";
import { PostSharesModal } from "../home/PostSharesModal";
import { SharePostModal } from "../home/SharePostModal";
import { ProfileAboutSection } from "./ProfileAboutSection";
import { ProfileActivitySection } from "./ProfileActivitySection";
import { ProfileEditModal } from "./ProfileEditModal";
import { ProfileFriendsSection } from "./ProfileFriendsSection";
import { ProfileHeader } from "./ProfileHeader";
import { ProfileOverviewSection } from "./ProfileOverviewSection";
import { PostAppealModal } from "./PostAppealModal";
import { useProfileController } from "./profile.controller";

const ProfileSkeleton: React.FC = () => (
  <div className="mx-auto w-full max-w-[1440px] space-y-5">
    <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
      <div className="h-44 sm:h-56 lg:h-64 bg-secondary/50 animate-pulse" />
      <div className="px-4 sm:px-6 lg:px-8 py-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5">
          <div className="-mt-16 h-28 w-28 sm:h-32 sm:w-32 shrink-0 rounded-full border-4 border-card bg-secondary/70 animate-pulse" />
          <div className="space-y-2.5 flex-1 pt-2">
            <div className="h-7 w-56 rounded-lg bg-secondary/50 animate-pulse" />
            <div className="h-4 w-80 max-w-full rounded-lg bg-border/70 animate-pulse" />
          </div>
        </div>
      </div>
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] xl:grid-cols-[310px_minmax(0,1fr)_330px] 2xl:grid-cols-[330px_minmax(0,1fr)_350px] gap-5">
      <div className="h-64 rounded-2xl border border-border bg-card animate-pulse" />
      <div className="h-80 rounded-2xl border border-border bg-card animate-pulse" />
      <div className="hidden xl:block h-64 rounded-2xl border border-border bg-card animate-pulse" />
    </div>
  </div>
);

export const ProfileView: React.FC = () => {
  const controller = useProfileController();
  const [violationModalTarget, setViolationModalTarget] =
    useState<ViolationModalTarget | null>(null);

  if (controller.isLoading) {
    return <ProfileSkeleton />;
  }

  if (controller.isError || !controller.profile) {
    return (
      <div className="mx-auto w-full max-w-2xl py-10">
        <ErrorState
          title="Không tìm thấy hồ sơ người dùng"
          description="Hồ sơ bạn đang tìm có thể không tồn tại hoặc tạm thời không truy cập được."
          onRetry={controller.handleRefetchProfile}
          secondaryAction={{
            label: "Về bảng tin",
            onClick: controller.handleNavigateBackToFeed,
          }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5">
      {/* Thanh điều hướng ngữ cảnh trên cùng */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={controller.handleNavigateBackToFeed}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-background transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" />
            <span>Bảng tin</span>
          </button>

          <span className="text-xs sm:text-sm font-medium text-foreground truncate">
            {controller.isOwnProfile
              ? "Trang hồ sơ cá nhân"
              : `Hồ sơ thành viên · ${controller.profile.fullName}`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!controller.isOwnProfile && !controller.isGuest && (
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                controller.handleOpenUserProfile(
                  controller.currentUser?.id ?? "me",
                )
              }
              className="h-8 px-3 py-1 text-xs text-primary"
            >
              Về hồ sơ của tôi
            </Button>
          )}
        </div>
      </div>

      {/* Header Hồ sơ: Ảnh bìa, Avatar, Hành động & Tabs */}
      <ProfileHeader
        controller={controller}
        onInspectViolation={setViolationModalTarget}
      />

      {/* Nội dung theo Tab */}
      {controller.isBlockedByMe ? (
        <section className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
          <EmptyState
            icon={<BanIcon className="h-6 w-6 text-error" />}
            title={`Bạn đã chặn ${controller.profile.fullName}`}
            description={
              controller.profile.friendshipStatus === "FRIEND"
                ? "Hai bạn hiện vẫn giữ trạng thái bạn bè, nhưng toàn bộ bài viết của hai người đều đang bị ẩn lẫn nhau và không thể nhắn tin trực tiếp."
                : "Toàn bộ bài viết giữa hai người đang được ẩn hai chiều. Người này cũng không thể nhắn tin trực tiếp, xem trang cá nhân của bạn hoặc gửi lời mời kết bạn."
            }
            action={{
              label: "Bỏ chặn người dùng",
              onClick: controller.handleRequestUnblockProfileUser,
              variant: "primary",
            }}
          />
        </section>
      ) : (
        <>
          {controller.activeTab === "overview" && (
            <ProfileOverviewSection controller={controller} />
          )}
          {controller.activeTab === "about" && (
            <ProfileAboutSection controller={controller} />
          )}
          {controller.activeTab === "friends" && (
            <ProfileFriendsSection controller={controller} />
          )}
          {controller.activeTab === "activity" && controller.isOwnProfile && (
            <ProfileActivitySection controller={controller} />
          )}
        </>
      )}

      {/* Modal Chỉnh sửa Hồ sơ cá nhân & Các Modal Tương tác Bài viết */}
      {!controller.isGuest && <ProfileEditModal controller={controller} />}
      <PostDetailModal controller={controller} />
      {!controller.isGuest && (
        <PostEditModal
          post={controller.editingPost}
          friends={controller.friends}
          profileUser={controller.profileUser}
          onClose={controller.handleCloseEditPost}
          onOpenLightbox={controller.handleOpenLightbox}
        />
      )}
      <PostReactionsModal controller={controller} />
      {!controller.isGuest && (
        <SharePostModal
          post={controller.shareTargetPost}
          currentUser={controller.currentUser}
          isSubmitting={controller.isSharingPost}
          onClose={controller.handleCloseShareModal}
          onShareToFeed={controller.handleShareToFeed}
          onCopyLink={controller.handleCopyShareLink}
        />
      )}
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
      {!controller.isGuest && (
        <PostAppealModal
          post={controller.appealTargetPost}
          isSubmitting={controller.isSubmittingAppeal}
          onClose={controller.handleCloseAppealModal}
          onSubmitAppeal={controller.handleSubmitPostAppeal}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(controller.unfriendTarget)}
        title={
          controller.unfriendTarget
            ? `Hủy kết bạn với ${controller.unfriendTarget.fullName}?`
            : "Xác nhận hủy kết bạn"
        }
        description={
          controller.unfriendTarget
            ? `Bạn có chắc chắn muốn xóa ${controller.unfriendTarget.fullName} khỏi danh sách bạn bè? Bạn vẫn có thể gửi lại lời mời kết bạn sau này.`
            : ""
        }
        confirmLabel="Xác nhận hủy kết bạn"
        cancelLabel="Giữ kết nối"
        variant="danger"
        isLoading={controller.isUnfriending}
        onConfirm={() => void controller.handleConfirmUnfriend()}
        onCancel={controller.handleCancelUnfriend}
      />

      <ViolationDetailModal
        target={violationModalTarget}
        onClose={() => setViolationModalTarget(null)}
        primaryAction={
          controller.isOwnProfile && violationModalTarget
            ? {
                label:
                  violationModalTarget.kind === "AVATAR"
                    ? "Thay đổi ảnh đại diện"
                    : "Thay đổi ảnh bìa",
                variant: "primary",
                onClick: () => {
                  setViolationModalTarget(null);
                  controller.handleOpenEditModal();
                },
              }
            : undefined
        }
      />

      {!controller.isGuest && (
        <BlockUserFlowModals controller={controller.blockFlow} />
      )}
    </div>
  );
};

export default ProfileView;
