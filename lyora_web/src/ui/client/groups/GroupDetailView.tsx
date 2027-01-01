import React from 'react';
import { Link } from 'react-router-dom';
import {
  AppImage,
  Button,
  ConfirmModal,
  EmptyState,
  ErrorState,
  formatDate,
  formatRelativeTime,
  HorizontalScrollTabs,
  LoadingState,
} from '@/core';
import { getClientProfilePath, ROUTES } from '@/routes/paths';
import {
  AvatarViolationButton,
  CoverViolationButton,
  ExclamationAlertIcon,
  ViolationDetailModal,
  type ViolationModalTarget,
} from '@/ui/shared/ViolationIndicators';
import {
  CameraIcon,
  ClockIcon,
  GlobeIcon,
  GroupsCommunityIcon,
  LockIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UserCircleIcon,
  UserPlusIcon,
  UsersIcon,
} from '../home/ClientIcons';
import { MediaLightboxModal } from '../home/MediaLightboxModal';
import { PostCard } from '../home/PostCard';
import { BlockUserFlowModals } from '@/ui/shared/BlockUserFlowModals';
import { PostComposer } from '../home/PostComposer';
import { PostDetailModal } from '../home/PostDetailModal';
import { PostEditModal } from '../home/PostEditModal';
import { PostReactionsModal } from '../home/PostReactionsModal';
import { PostSharesModal } from '../home/PostSharesModal';
import { SharePostModal } from '../home/SharePostModal';
import { GroupInviteFriendsModal } from './GroupInviteFriendsModal';
import { GroupMediaEditModal } from './GroupMediaEditModal';
import { GroupMyProfileSection } from './GroupMyProfileSection';
import { GroupPendingPostCard } from './GroupPendingPostCard';
import { GroupRejectReasonModal } from './GroupRejectReasonModal';
import { GroupSettingsPanel } from './GroupSettingsPanel';
import { GroupTransferOwnerModal } from './GroupTransferOwnerModal';
import { JoinGroupQuestionsModal } from './JoinGroupQuestionsModal';
import { useGroupDetailController } from './group-detail.controller';

export default function GroupDetailView(): React.ReactElement {
  const controller = useGroupDetailController();
  const [violationModalTarget, setViolationModalTarget] =
    React.useState<ViolationModalTarget | null>(null);

  if (controller.isLoadingGroup) {
    return (
      <div className="w-full space-y-4">
        <LoadingState variant="skeleton-cards" count={2} label="Đang tải thông tin hội nhóm..." />
      </div>
    );
  }

  if (controller.isGroupError || !controller.group) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <ErrorState
          title="Không tìm thấy hội nhóm"
          description="Hội nhóm có thể đã bị giải tán hoặc đường dẫn không tồn tại."
          onRetry={controller.handleRetryGroup}
        />
        <div className="mt-4 flex justify-center">
          <Link to={ROUTES.CLIENT.GROUPS}>
            <Button type="button" variant="outline">
              Quay lại danh sách hội nhóm
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const group = controller.group;
  const pendingRequestsCount = group.pendingRequestsCount ?? 0;
  const pendingPostsCount = group.pendingPostsCount ?? 0;

  return (
    <div className="w-full space-y-4">
      {/* Header Nhóm */}
      <section className="mx-auto w-[92%] overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div
          className={`group/cover relative h-56 sm:h-72 md:h-80 lg:h-[360px] w-full bg-secondary/45 ${
            group.coverViolation ? 'ring-2 ring-inset ring-error' : ''
          }`}
        >
          {group.coverUrl ? (
            <AppImage
              src={group.coverUrl}
              alt={`Ảnh bìa ${group.name}`}
              className="h-full w-full rounded-none object-cover"
            />
          ) : (
            <div className="h-full w-full bg-secondary/50" />
          )}

          {controller.isGroupAdmin && !group.isLocked && (
            <button
              type="button"
              onClick={() => controller.handleOpenMediaEditModal('cover')}
              aria-label="Chỉnh sửa ảnh bìa nhóm"
              className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-20 inline-flex items-center gap-1.5 rounded-lg border border-border bg-card/95 px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs font-semibold text-foreground shadow-sm opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/cover:opacity-100 focus-visible:opacity-100 transition-opacity hover:bg-card cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <CameraIcon className="w-4 h-4 text-primary" />
              <span>Chỉnh sửa ảnh bìa</span>
            </button>
          )}

          {group.coverViolation && (
            <CoverViolationButton
              onClick={() =>
                setViolationModalTarget({
                  kind: 'COVER',
                  subjectName: group.name,
                  reason: group.coverViolation!.reason,
                  flaggedAt: group.coverViolation!.flaggedAt,
                  evidenceUrl: group.coverViolation!.evidenceUrl ?? group.coverUrl ?? null,
                })
              }
              className="absolute right-4 top-4 z-20"
            />
          )}
        </div>

        <div className="px-4 sm:px-6 pb-4 sm:pb-6 pt-0">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 -mt-14 sm:-mt-20 lg:-mt-24">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4 min-w-0">
              <div className="flex flex-col items-start gap-2.5 shrink-0">
                <div className="group/avatar relative z-10">
                  <div
                    className={`h-28 w-28 sm:h-36 sm:w-36 lg:h-40 lg:w-40 overflow-hidden rounded-2xl border-4 border-card bg-secondary shadow-sm flex items-center justify-center ${
                      group.avatarViolation ? 'ring-[3px] ring-error' : ''
                    }`}
                  >
                    {group.avatarUrl ? (
                      <AppImage
                        src={group.avatarUrl}
                        alt={group.name}
                        className="h-full w-full rounded-none object-cover"
                      />
                    ) : (
                      <span className="text-4xl sm:text-5xl font-bold text-primary-active">
                        {group.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>

                  {controller.isGroupAdmin && !group.isLocked && (
                    <button
                      type="button"
                      onClick={() => controller.handleOpenMediaEditModal('avatar')}
                      aria-label="Chỉnh sửa ảnh đại diện nhóm"
                      title="Chỉnh sửa ảnh đại diện nhóm"
                      className="absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 z-20 inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap rounded-lg border border-border bg-card/95 px-2 py-1 sm:px-2.5 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-foreground shadow-sm opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/avatar:opacity-100 focus-visible:opacity-100 transition-opacity hover:bg-card cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <CameraIcon className="w-3.5 h-3.5 shrink-0 text-primary" />
                      <span>Chỉnh sửa</span>
                    </button>
                  )}

                  {group.avatarViolation && (
                    <AvatarViolationButton
                      size="lg"
                      onClick={() =>
                        setViolationModalTarget({
                          kind: 'AVATAR',
                          subjectName: group.name,
                          reason: group.avatarViolation!.reason,
                          flaggedAt: group.avatarViolation!.flaggedAt,
                          evidenceUrl:
                            group.avatarViolation!.evidenceUrl ?? group.avatarUrl ?? null,
                        })
                      }
                    />
                  )}
                </div>

                {controller.isApprovedMember && (
                  <Button
                    type="button"
                    variant={controller.activeTab === 'my-profile' ? 'primary' : 'secondary'}
                    onClick={() => controller.handleOpenMyProfile('posts')}
                    className="h-8 px-3 text-xs"
                  >
                    <UserCircleIcon className="w-4 h-4" />
                    <span>Thông tin cá nhân trong nhóm</span>
                  </Button>
                )}
              </div>

              <div className="min-w-0 pt-1 sm:pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold text-foreground truncate">
                    {group.name}
                  </h1>
                  {group.requirePostApproval && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-warning/35 bg-warning/10 px-2.5 py-0.5 text-[11px] font-semibold text-warning">
                      <ShieldCheckIcon className="w-3.5 h-3.5" />
                      <span>Có kiểm duyệt bài</span>
                    </span>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span className="inline-flex items-center gap-1 font-medium text-foreground">
                    {group.privacy === 'PRIVATE' ? (
                      <>
                        <LockIcon className="w-3.5 h-3.5 text-warning" />
                        <span>Nhóm riêng tư</span>
                      </>
                    ) : (
                      <>
                        <GlobeIcon className="w-3.5 h-3.5 text-primary" />
                        <span>Nhóm công khai</span>
                      </>
                    )}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {group.membersCount.toLocaleString('vi-VN')} thành viên
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {group.postsCount.toLocaleString('vi-VN')} bài viết
                  </span>
                </div>
              </div>
            </div>

            {/* Hành động theo trạng thái thành viên */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {controller.isApprovedMember ? (
                <>
                  {!group.isLocked && (
                    <Button
                      type="button"
                      variant="primary"
                      onClick={controller.handleOpenInviteModal}
                      className="h-9 px-3.5 text-xs"
                    >
                      <UserPlusIcon className="w-4 h-4" />
                      <span>Mời bạn bè</span>
                    </Button>
                  )}
                  {controller.isGroupAdmin && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => controller.handleSelectTab('settings')}
                      className="h-9 px-3.5 text-xs"
                    >
                      <SettingsIcon className="w-4 h-4" />
                      <span>Quản lý nhóm</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    isLoading={controller.isLeaving}
                    onClick={controller.handleClickLeave}
                    className="h-9 px-3 text-xs"
                  >
                    Rời nhóm
                  </Button>
                </>
              ) : controller.isPendingMember ? (
                <Button
                  type="button"
                  variant="outline"
                  isLoading={controller.isCancellingRequest}
                  onClick={() => void controller.handleCancelJoinRequest()}
                  className="h-9 px-4 text-xs"
                >
                  <ClockIcon className="w-4 h-4 text-warning" />
                  <span>Đang chờ duyệt (Hủy yêu cầu)</span>
                </Button>
              ) : controller.isInvitedMember ? (
                <>
                  <Button
                    type="button"
                    variant="primary"
                    isLoading={controller.isJoining}
                    disabled={group.isLocked}
                    onClick={() => void controller.handleRespondInvitation('ACCEPT')}
                    className="h-9 px-4 text-xs"
                  >
                    Chấp nhận lời mời
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={controller.isJoining}
                    onClick={() => void controller.handleRespondInvitation('DECLINE')}
                    className="h-9 px-3 text-xs"
                  >
                    Từ chối
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  isLoading={controller.isJoining}
                  disabled={group.isLocked}
                  onClick={() => void controller.handleJoinGroup()}
                  className="h-9 px-4 text-xs"
                >
                  {group.joinPolicy === 'OPEN'
                    ? 'Tham gia nhóm'
                    : group.joinPolicy === 'QUESTIONS_REQUIRED'
                      ? 'Trả lời câu hỏi & Xin gia nhập'
                      : 'Xin gia nhập nhóm'}
                </Button>
              )}
            </div>
          </div>

          {group.isLocked && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-error/35 bg-error/10 px-4 py-3 text-xs text-error"
            >
              <strong>Hội nhóm đang bị tạm khóa:</strong>{' '}
              {group.lockedReason || 'Nhóm tạm ngừng tiếp nhận thành viên mới và bài đăng mới theo quyết định quản trị hệ thống.'}
            </div>
          )}

          {group.isViolationFlagged && (
            <button
              type="button"
              onClick={() =>
                setViolationModalTarget({
                  kind: 'GROUP',
                  subjectName: group.name,
                  reason:
                    group.violationReason?.trim() ||
                    'Hội nhóm đã bị đánh dấu vi phạm tiêu chuẩn cộng đồng.',
                  flaggedAt: group.violationFlaggedAt,
                })
              }
              className="mt-4 w-full flex items-start justify-between gap-3 rounded-xl border border-error/35 bg-error/10 px-4 py-3 text-left text-xs text-error hover:bg-error/15 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <ExclamationAlertIcon className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold">Hội nhóm đang bị đánh dấu vi phạm</p>
                  {group.violationReason && (
                    <p className="mt-0.5 text-foreground/90 line-clamp-2">
                      {group.violationReason}
                    </p>
                  )}
                </div>
              </div>
              <span className="shrink-0 font-semibold underline">Xem chi tiết</span>
            </button>
          )}

          {/* Thanh Tab */}
          <HorizontalScrollTabs
            as="nav"
            ariaLabel="Phân mục hội nhóm"
            activeKey={controller.activeTab}
            className="mt-5 border-t border-border pt-3"
            navClassName="flex items-center gap-1"
          >
            <button
              type="button"
              data-active={controller.activeTab === 'discussion'}
              onClick={() => controller.handleSelectTab('discussion')}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                controller.activeTab === 'discussion'
                  ? 'bg-secondary text-primary-active'
                  : 'text-muted hover:bg-background hover:text-foreground'
              }`}
            >
              Thảo luận
            </button>

            <button
              type="button"
              data-active={controller.activeTab === 'members'}
              onClick={() => controller.handleSelectTab('members')}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                controller.activeTab === 'members'
                  ? 'bg-secondary text-primary-active'
                  : 'text-muted hover:bg-background hover:text-foreground'
              }`}
            >
              Thành viên ({group.membersCount})
            </button>

            {controller.isGroupAdmin && (
              <>
                <button
                  type="button"
                  data-active={controller.activeTab === 'requests'}
                  onClick={() => controller.handleSelectTab('requests')}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    controller.activeTab === 'requests'
                      ? 'bg-secondary text-primary-active'
                      : 'text-muted hover:bg-background hover:text-foreground'
                  }`}
                >
                  <span>Yêu cầu gia nhập</span>
                  {pendingRequestsCount > 0 && (
                    <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-on-primary tabular-nums">
                      {pendingRequestsCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  data-active={controller.activeTab === 'pending-posts'}
                  onClick={() => controller.handleSelectTab('pending-posts')}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    controller.activeTab === 'pending-posts'
                      ? 'bg-secondary text-primary-active'
                      : 'text-muted hover:bg-background hover:text-foreground'
                  }`}
                >
                  <span>Duyệt bài viết</span>
                  {pendingPostsCount > 0 && (
                    <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-on-primary tabular-nums">
                      {pendingPostsCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  data-active={controller.activeTab === 'settings'}
                  onClick={() => controller.handleSelectTab('settings')}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    controller.activeTab === 'settings'
                      ? 'bg-secondary text-primary-active'
                      : 'text-muted hover:bg-background hover:text-foreground'
                  }`}
                >
                  Cài đặt
                </button>
              </>
            )}
          </HorizontalScrollTabs>
        </div>
      </section>

      {/* Nội dung Tab */}
      {!controller.canBrowseContent ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-sm space-y-3">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary-active">
            <LockIcon className="w-6 h-6" />
          </span>
          <h2 className="text-lg font-bold text-foreground">Đây là hội nhóm riêng tư</h2>
          <p className="mx-auto max-w-md text-sm text-muted">
            Hãy gia nhập hội nhóm để xem các bài thảo luận, tương tác và kết nối cùng các thành viên khác.
          </p>
        </div>
      ) : (
        <>
          {/* TAB 1: THẢO LUẬN */}
          {controller.activeTab === 'discussion' && (
            <div className="mx-auto w-full max-w-[1440px] lg:pl-8 xl:pl-12 lg:grid lg:grid-cols-[minmax(0,952px)_320px] xl:grid-cols-[minmax(0,980px)_340px] lg:justify-center lg:gap-6 items-start">
              <div className="w-full max-w-[980px] space-y-4">
                {controller.isApprovedMember && !group.isLocked && (
                  <PostComposer controller={controller.feedController} />
                )}

                {controller.feedController.isFeedLoading ? (
                  <LoadingState variant="skeleton-cards" count={3} label="Đang tải bài viết nhóm..." />
                ) : controller.feedController.isFeedError ? (
                  <ErrorState
                    title="Không thể tải bài viết trong nhóm"
                    description="Vui lòng thử lại sau."
                    onRetry={() => void controller.feedController.handleRefreshFeed()}
                  />
                ) : controller.feedController.posts.length === 0 ? (
                  <EmptyState
                    icon={<GroupsCommunityIcon className="w-6 h-6" />}
                    title="Chưa có bài viết nào trong nhóm"
                    description={
                      controller.isApprovedMember
                        ? 'Hãy là người đầu tiên chia sẻ bài viết trong cộng đồng này!'
                        : 'Tham gia nhóm để cùng thảo luận và chia sẻ bài viết đầu tiên.'
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    {controller.feedController.posts.map((post) => (
                      <PostCard
                        key={post.id}
                        post={post}
                        controller={controller.feedController}
                        hideGroupHeader
                        canManageGroupPost={controller.isGroupAdmin}
                        onTogglePinGroupPost={(target) =>
                          void controller.handleTogglePinPost(target)
                        }
                        onRemoveGroupPost={controller.handleRequestRemoveGroupPost}
                      />
                    ))}

                    {controller.feedController.hasNextPage && (
                      <div className="flex justify-center">
                        <Button
                          type="button"
                          variant="outline"
                          isLoading={controller.feedController.isFetchingNextPage}
                          onClick={controller.feedController.handleLoadMore}
                        >
                          Xem thêm bài viết
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Cột phải: Giới thiệu & Nội quy nhóm */}
              <aside className="mt-4 lg:mt-0 space-y-4 lg:sticky lg:top-20">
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
                      <strong className="text-foreground">Ngày thành lập:</strong>{' '}
                      {formatDate(group.createdAt)}
                    </p>
                  </div>
                </div>

                {group.rules.length > 0 && (
                  <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3">
                    <h2 className="text-sm font-bold text-foreground">Nội quy nhóm</h2>
                    <ol className="space-y-2.5 text-xs">
                      {group.rules.map((rule, idx) => (
                        <li key={rule.id} className="space-y-0.5">
                          <p className="font-semibold text-foreground">
                            {idx + 1}. {rule.title}
                          </p>
                          {rule.description && (
                            <p className="text-muted leading-relaxed">{rule.description}</p>
                          )}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </aside>
            </div>
          )}

          {/* TAB 2: THÀNH VIÊN */}
          {controller.activeTab === 'members' && (
            <section className="mx-auto w-full max-w-[1076px] rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-foreground">
                  Thành viên hội nhóm ({group.membersCount})
                </h2>
                <input
                  type="text"
                  value={controller.memberSearch}
                  onChange={(e) => controller.handleMemberSearchChange(e.target.value)}
                  placeholder="Tìm kiếm thành viên..."
                  className="h-9 w-full sm:w-64 rounded-full border border-border bg-background px-4 text-xs text-foreground placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none"
                />
              </div>

              {controller.isLoadingMembers ? (
                <LoadingState variant="skeleton-list" count={4} label="Đang tải danh sách thành viên..." />
              ) : controller.isMembersError ? (
                <ErrorState
                  compact
                  title="Không thể tải danh sách thành viên"
                  description="Vui lòng thử lại sau."
                  onRetry={controller.handleRetryMembers}
                />
              ) : controller.members.length === 0 ? (
                <EmptyState
                  compact
                  icon={<UsersIcon className="w-5 h-5" />}
                  title="Không tìm thấy thành viên"
                  description="Thử nhập từ khóa khác để tìm kiếm thành viên trong nhóm."
                />
              ) : (
                <div className="divide-y divide-border">
                  {controller.members.map((member) => {
                    const isSelf = member.userId === controller.currentUserId;
                    const roleBadge =
                      member.role === 'OWNER'
                        ? { label: 'Quản trị viên chính', cls: 'bg-primary text-on-primary' }
                        : member.role === 'ADMIN'
                          ? { label: 'Quản trị viên', cls: 'bg-secondary text-primary-active' }
                          : { label: 'Thành viên', cls: 'bg-background text-muted border border-border' };

                    const canRemoveThisMember =
                      !isSelf &&
                      member.role !== 'OWNER' &&
                      (controller.isOwner ||
                        (controller.isGroupAdmin && member.role === 'MEMBER'));

                    return (
                      <div
                        key={member.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <Link
                          to={getClientProfilePath(member.userId, controller.currentUserId ?? undefined)}
                          className="flex items-center gap-3 min-w-0 flex-1 hover:opacity-85"
                        >
                          {member.user.avatarUrl ? (
                            <AppImage
                              src={member.user.avatarUrl}
                              alt={member.user.fullName}
                              rounded
                              className="h-10 w-10 shrink-0 border border-border"
                            />
                          ) : (
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                              {member.user.fullName.charAt(0).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-semibold text-foreground truncate">
                                {member.user.fullName}
                              </p>
                              {isSelf && (
                                <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary-active">
                                  Bạn
                                </span>
                              )}
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${roleBadge.cls}`}
                              >
                                {roleBadge.label}
                              </span>
                            </div>
                            {member.joinedAt && (
                              <p className="text-[11px] text-muted">
                                Tham gia {formatRelativeTime(member.joinedAt)}
                              </p>
                            )}
                          </div>
                        </Link>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {controller.isOwner && !isSelf && member.role !== 'OWNER' && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                disabled={controller.busyMemberId === member.userId}
                                onClick={() =>
                                  void controller.handleChangeMemberRole(
                                    member.userId,
                                    member.role === 'ADMIN' ? 'MEMBER' : 'ADMIN',
                                  )
                                }
                                className="h-8 px-2.5 text-xs"
                              >
                                {member.role === 'ADMIN'
                                  ? 'Gỡ quyền quản trị'
                                  : 'Bổ nhiệm quản trị'}
                              </Button>
                            </>
                          )}
                          {canRemoveThisMember && (
                            <Button
                              type="button"
                              variant="outline"
                              disabled={controller.busyMemberId === member.userId}
                              onClick={() => void controller.handleRemoveMember(member.userId)}
                              className="h-8 px-2.5 text-xs border-error/40 text-error hover:bg-error/10"
                            >
                              Mời ra khỏi nhóm
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {controller.membersMeta && controller.membersMeta.totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!controller.membersMeta.hasPrevPage}
                    onClick={() =>
                      controller.handleChangeMembersPage(controller.membersPage - 1)
                    }
                    className="h-8 px-3 text-xs"
                  >
                    Trang trước
                  </Button>
                  <span className="text-xs text-muted tabular-nums">
                    Trang {controller.membersMeta.page} / {controller.membersMeta.totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!controller.membersMeta.hasNextPage}
                    onClick={() =>
                      controller.handleChangeMembersPage(controller.membersPage + 1)
                    }
                    className="h-8 px-3 text-xs"
                  >
                    Trang sau
                  </Button>
                </div>
              )}
            </section>
          )}

          {/* TAB 3: YÊU CẦU GIA NHẬP (ADMIN NHÓM) */}
          {controller.activeTab === 'requests' && controller.isGroupAdmin && (
            <section className="mx-auto w-full max-w-[1076px] rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-foreground">
                    Yêu cầu gia nhập đang chờ ({pendingRequestsCount})
                  </h2>
                  <p className="text-xs text-muted mt-0.5">
                    Kiểm tra thông tin và câu trả lời xét duyệt trước khi chấp thuận thành viên mới.
                  </p>
                </div>

                {controller.joinRequests.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={controller.isBulkRequestsBusy}
                      onClick={controller.handleOpenRejectAllRequestsConfirm}
                      className="h-8 px-3 text-xs border-error/40 text-error hover:bg-error/10"
                    >
                      Từ chối tất cả
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      disabled={group.isLocked || controller.isBulkRequestsBusy}
                      isLoading={controller.isApprovingAllRequests}
                      onClick={controller.handleOpenApproveAllRequestsConfirm}
                      className="h-8 px-3 text-xs"
                    >
                      Phê duyệt tất cả
                    </Button>
                  </div>
                )}
              </div>

              {controller.isLoadingRequests ? (
                <LoadingState variant="skeleton-list" count={3} label="Đang tải yêu cầu..." />
              ) : controller.isRequestsError ? (
                <ErrorState
                  compact
                  title="Không thể tải danh sách yêu cầu gia nhập"
                  description="Vui lòng thử lại sau giây lát."
                  onRetry={controller.handleRetryRequests}
                />
              ) : controller.joinRequests.length === 0 ? (
                <EmptyState
                  compact
                  icon={<UsersIcon className="w-5 h-5" />}
                  title="Không có yêu cầu gia nhập nào"
                  description="Tất cả yêu cầu xin vào nhóm đã được xử lý."
                />
              ) : (
                <div className="space-y-3">
                  {controller.joinRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-border bg-background/50 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <Link
                          to={getClientProfilePath(req.userId, controller.currentUserId ?? undefined)}
                          className="flex items-center gap-3 min-w-0 hover:opacity-85"
                        >
                          {req.user.avatarUrl ? (
                            <AppImage
                              src={req.user.avatarUrl}
                              alt={req.user.fullName}
                              rounded
                              className="h-10 w-10 shrink-0 border border-border"
                            />
                          ) : (
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                              {req.user.fullName.charAt(0).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground truncate">
                              {req.user.fullName}
                            </p>
                            <p className="text-[11px] text-muted">
                              Gửi {formatRelativeTime(req.createdAt)}
                            </p>
                          </div>
                        </Link>

                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            disabled={controller.busyMemberId === req.id}
                            onClick={() => void controller.handleRejectRequest(req.id)}
                            className="h-8 px-3 text-xs border-error/40 text-error hover:bg-error/10"
                          >
                            Từ chối
                          </Button>
                          <Button
                            type="button"
                            variant="primary"
                            isLoading={controller.busyMemberId === req.id}
                            onClick={() => void controller.handleApproveRequest(req.id)}
                            className="h-8 px-3 text-xs"
                          >
                            Phê duyệt
                          </Button>
                        </div>
                      </div>

                      {req.joinAnswers.length > 0 && (
                        <div className="rounded-xl border border-border bg-card p-3 space-y-2 text-xs">
                          <p className="font-semibold text-muted uppercase tracking-wide text-[11px]">
                            Câu trả lời xét duyệt
                          </p>
                          {req.joinAnswers.map((ans) => (
                            <div key={ans.questionId} className="space-y-0.5">
                              <p className="font-medium text-foreground">{ans.question}</p>
                              <p className="text-muted whitespace-pre-line">{ans.answer}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {!controller.isRequestsError &&
                controller.requestsMeta &&
                controller.requestsMeta.totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!controller.requestsMeta.hasPrevPage}
                      onClick={() =>
                        controller.handleChangeRequestsPage(controller.requestsPage - 1)
                      }
                      className="h-8 px-3 text-xs"
                    >
                      Trang trước
                    </Button>
                    <span className="text-xs text-muted tabular-nums">
                      Trang {controller.requestsMeta.page} / {controller.requestsMeta.totalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!controller.requestsMeta.hasNextPage}
                      onClick={() =>
                        controller.handleChangeRequestsPage(controller.requestsPage + 1)
                      }
                      className="h-8 px-3 text-xs"
                    >
                      Trang sau
                    </Button>
                  </div>
                )}
            </section>
          )}

          {/* TAB 4: DUYỆT BÀI VIẾT (ADMIN NHÓM) */}
          {controller.activeTab === 'pending-posts' && controller.isGroupAdmin && (
            <section className="mx-auto w-full max-w-[1076px] space-y-4">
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
                      disabled={group.isLocked || controller.isBulkPostsBusy}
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
                <LoadingState variant="skeleton-cards" count={2} label="Đang tải bài chờ duyệt..." />
              ) : controller.isPendingPostsError ? (
                <ErrorState
                  compact
                  title="Không thể tải danh sách bài viết chờ duyệt"
                  description="Vui lòng thử lại sau giây lát."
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
                      isBusy={controller.busyPendingPostId === post.id}
                      onApprove={(postId) => void controller.handleApprovePendingPost(postId)}
                      onOpenRejectModal={controller.handleOpenRejectPostModal}
                      onOpenUserProfile={controller.handleOpenUserProfile}
                      onOpenLightbox={controller.feedController.handleOpenLightbox}
                    />
                  ))}
                </div>
              )}

              {!controller.isPendingPostsError &&
                controller.pendingPostsMeta &&
                controller.pendingPostsMeta.totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-2">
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
          )}

          {/* TAB 5: CÀI ĐẶT NHÓM (ADMIN NHÓM) */}
          {controller.activeTab === 'settings' && controller.isGroupAdmin && (
            <GroupSettingsPanel
              group={group}
              isOwner={controller.isOwner}
              isSaving={controller.isUpdatingGroup}
              onSave={controller.handleUpdateGroup}
              onOpenDeleteGroup={controller.handleOpenDeleteGroupConfirm}
            />
          )}

          {/* TAB 6: THÔNG TIN CÁ NHÂN TRONG NHÓM */}
          {controller.activeTab === 'my-profile' && controller.isApprovedMember && (
            <GroupMyProfileSection
              group={group}
              currentUser={controller.currentUser}
              section={controller.myProfileSection}
              summary={controller.myProfileSummary}
              posts={controller.myPosts}
              pagination={controller.myPostsPagination}
              page={controller.myPostsPage}
              isLoading={controller.isLoadingMyPosts}
              isError={controller.isMyPostsError}
              isGroupAdmin={controller.isGroupAdmin}
              feedController={controller.feedController}
              onSelectSection={controller.handleSelectMyProfileSection}
              onChangePage={controller.handleChangeMyPostsPage}
              onRetry={controller.handleRetryMyPosts}
              onOpenPostDetail={controller.handleOpenPostDetailPage}
              onOpenUserProfile={controller.handleOpenUserProfile}
              onOpenLightbox={controller.feedController.handleOpenLightbox}
              onTogglePinGroupPost={(target) =>
                void controller.handleTogglePinPost(target)
              }
              onRemoveGroupPost={controller.handleRequestRemoveGroupPost}
            />
          )}
        </>
      )}

      {/* Modals */}
      <JoinGroupQuestionsModal
        isOpen={controller.isQuestionsModalOpen}
        groupName={group.name}
        questions={group.joinQuestions}
        isSubmitting={controller.isJoining}
        onClose={controller.handleCloseQuestionsModal}
        onSubmit={controller.handleSubmitJoinQuestions}
      />

      <GroupInviteFriendsModal
        isOpen={controller.isInviteModalOpen}
        groupName={group.name}
        friends={controller.friends}
        existingMemberIds={controller.existingMemberIds}
        isSubmitting={controller.isInviting}
        onClose={controller.handleCloseInviteModal}
        onSubmit={controller.handleInviteFriends}
      />

      <GroupTransferOwnerModal
        isOpen={controller.isTransferOwnerModalOpen}
        groupName={group.name}
        candidates={controller.transferOwnerCandidates}
        isLoading={controller.isLoadingTransferCandidates}
        isError={controller.isTransferCandidatesError}
        onRetry={controller.handleRetryTransferCandidates}
        isSubmitting={controller.isTransferringOwner}
        onClose={controller.handleCloseTransferOwnerModal}
        onConfirmTransfer={controller.handleTransferOwnerAndContinue}
      />

      <GroupRejectReasonModal
        isOpen={Boolean(controller.rejectTargetPost)}
        title="Từ chối bài viết chờ duyệt"
        description="Bài viết sẽ không hiển thị trong nhóm và tác giả sẽ nhận được thông báo kèm lý do từ chối."
        confirmLabel="Từ chối bài viết"
        isSubmitting={controller.isRejectingPost}
        onClose={controller.handleCloseRejectPostModal}
        onSubmit={controller.handleRejectPendingPost}
      />

      <GroupRejectReasonModal
        isOpen={controller.isRejectAllPostsModalOpen}
        title="Từ chối tất cả bài viết chờ duyệt"
        description={`Toàn bộ ${pendingPostsCount} bài viết đang chờ sẽ được chuyển sang trạng thái bị từ chối và gửi lý do tới tác giả.`}
        confirmLabel="Từ chối tất cả"
        isSubmitting={controller.isRejectingAllPosts}
        onClose={controller.handleCloseRejectAllPostsModal}
        onSubmit={controller.handleRejectAllPendingPosts}
      />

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

      <ConfirmModal
        isOpen={controller.isLeaveConfirmOpen}
        title="Rời khỏi hội nhóm?"
        description={
          controller.isOwner
            ? `Bạn là thành viên duy nhất còn lại. Rời khỏi nhóm "${group.name}" sẽ giải tán hội nhóm này.`
            : `Bạn có chắc chắn muốn rời khỏi hội nhóm "${group.name}" không?`
        }
        confirmLabel="Xác nhận rời nhóm"
        variant="danger"
        isLoading={controller.isLeaving}
        onCancel={controller.handleCloseLeaveConfirm}
        onConfirm={() => void controller.handleConfirmLeave()}
      />

      <ConfirmModal
        isOpen={controller.isDeleteGroupConfirmOpen}
        title="Giải tán hội nhóm?"
        description={`Toàn bộ bài viết và danh sách thành viên trong "${group.name}" sẽ ngừng hoạt động. Hành động này không thể hoàn tác.`}
        confirmLabel="Giải tán nhóm"
        variant="danger"
        isLoading={controller.isDeletingGroup}
        onCancel={controller.handleCloseDeleteGroupConfirm}
        onConfirm={() => void controller.handleDeleteGroup()}
      />

      <ConfirmModal
        isOpen={Boolean(controller.removeTargetPost)}
        title="Xóa bài viết khỏi nhóm?"
        description="Bài viết sẽ bị gỡ khỏi hội nhóm và không thể khôi phục."
        confirmLabel="Xóa bài viết"
        variant="danger"
        isLoading={controller.feedController.isDeletingPost}
        onCancel={controller.handleCloseRemoveGroupPost}
        onConfirm={() => void controller.handleConfirmRemoveGroupPost()}
      />

      <PostDetailModal controller={controller.feedController} />
      <PostEditModal
        post={controller.feedController.editingPost}
        friends={controller.feedController.friends}
        profileUser={controller.feedController.profileUser}
        onClose={controller.feedController.handleCloseEditPost}
        onOpenLightbox={controller.feedController.handleOpenLightbox}
      />
      <PostReactionsModal controller={controller.feedController} />
      <SharePostModal
        post={controller.feedController.shareTargetPost}
        currentUser={controller.feedController.currentUser}
        isSubmitting={controller.feedController.isSharingPost}
        onClose={controller.feedController.handleCloseShareModal}
        onShareToFeed={controller.feedController.handleShareToFeed}
        onCopyLink={controller.feedController.handleCopyShareLink}
      />
      <PostSharesModal
        isOpen={Boolean(controller.feedController.sharesModalPostId)}
        shareCount={controller.feedController.sharesModalPost?.shareCount ?? 0}
        sharesData={controller.feedController.sharesData}
        isLoading={controller.feedController.isSharesLoading}
        isError={controller.feedController.isSharesError}
        currentUserId={controller.feedController.currentUser?.id}
        onClose={controller.feedController.handleCloseSharesModal}
        onChangePage={controller.feedController.handleChangeSharesPage}
        onRetry={controller.feedController.handleRetryShares}
        onOpenUserProfile={controller.feedController.handleOpenUserProfile}
      />
      <MediaLightboxModal controller={controller.feedController} />
      <BlockUserFlowModals controller={controller.feedController.blockFlow} />
      <GroupMediaEditModal
        mode={controller.mediaEditMode}
        groupName={group.name}
        currentUrl={
          controller.mediaEditMode === 'avatar' ? group.avatarUrl : group.coverUrl
        }
        isSaving={controller.isUpdatingGroup}
        onClose={controller.handleCloseMediaEditModal}
        onSave={controller.handleSaveGroupMedia}
      />
      <ViolationDetailModal
        target={violationModalTarget}
        onClose={() => setViolationModalTarget(null)}
      />
    </div>
  );
}
