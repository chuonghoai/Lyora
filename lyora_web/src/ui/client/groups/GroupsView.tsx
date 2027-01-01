import React from 'react';
import { Link } from 'react-router-dom';
import { AppImage, Button, EmptyState, ErrorState, LoadingState } from '@/core';
import { useGroupDetailQuery } from '@/features/groups';
import { getClientGroupDetailPath } from '@/routes/paths';
import {
  GroupsCommunityIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
} from '../home/ClientIcons';
import { MediaLightboxModal } from '../home/MediaLightboxModal';
import { PostCard } from '../home/PostCard';
import { BlockUserFlowModals } from '@/ui/shared/BlockUserFlowModals';
import { PostDetailModal } from '../home/PostDetailModal';
import { PostEditModal } from '../home/PostEditModal';
import { PostReactionsModal } from '../home/PostReactionsModal';
import { PostSharesModal } from '../home/PostSharesModal';
import { SharePostModal } from '../home/SharePostModal';
import { CreateGroupModal } from './CreateGroupModal';
import { GroupCard } from './GroupCard';
import { JoinGroupQuestionsModal } from './JoinGroupQuestionsModal';
import { useGroupsController } from './groups.controller';

const JoinQuestionsFetcherModal: React.FC<{
  groupId: string | null;
  groupName: string;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (answers: Array<{ questionId: string; answer: string }>) => Promise<void>;
}> = ({ groupId, groupName, isSubmitting, onClose, onSubmit }) => {
  const detailQuery = useGroupDetailQuery(groupId ?? undefined, {
    enabled: Boolean(groupId),
  });
  if (!groupId) return null;

  return (
    <JoinGroupQuestionsModal
      isOpen={Boolean(groupId)}
      groupName={groupName}
      questions={detailQuery.data?.joinQuestions ?? []}
      isLoading={detailQuery.isLoading}
      isError={detailQuery.isError}
      onRetry={() => void detailQuery.refetch()}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  );
};

export default function GroupsView(): React.ReactElement {
  const controller = useGroupsController();

  return (
    <div className="mx-auto max-w-7xl lg:grid lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-6 items-start">
      {/* Sidebar trái: Tìm kiếm, Tạo nhóm, Điều hướng, Nhóm truy cập nhanh */}
      <aside className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-4 lg:sticky lg:top-20 mb-4 lg:mb-0">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-bold text-foreground">Hội nhóm</h1>
          <Button
            type="button"
            variant="primary"
            onClick={controller.handleOpenCreateModal}
            className="h-8 px-3 text-xs"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>Tạo nhóm</span>
          </Button>
        </div>

        <div className="relative">
          <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={controller.searchInput}
            onChange={(e) => controller.handleSearchChange(e.target.value)}
            placeholder="Tìm kiếm hội nhóm..."
            aria-label="Tìm kiếm hội nhóm"
            className="h-9 w-full rounded-full border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <nav
          aria-label="Điều hướng hội nhóm"
          className={`grid ${controller.isAuthenticated ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1'} lg:grid-cols-1 gap-1.5`}
        >
          {(controller.isAuthenticated
            ? ([
                { id: 'feed', label: 'Bảng tin nhóm' },
                { id: 'my-groups', label: 'Nhóm bạn tham gia' },
                { id: 'managed-groups', label: 'Nhóm bạn quản lý' },
                { id: 'discover', label: 'Khám phá' },
              ] as const)
            : ([{ id: 'discover', label: 'Khám phá' }] as const)
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => controller.handleSelectTab(tab.id)}
              className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                controller.activeTab === tab.id
                  ? 'bg-secondary text-primary-active'
                  : 'text-muted hover:bg-background hover:text-foreground'
              }`}
            >
              <span className="truncate">{tab.label}</span>
              {tab.id === 'my-groups' && controller.invitedGroups.length > 0 && (
                <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-on-primary tabular-nums">
                  {controller.invitedGroups.length}
                </span>
              )}
            </button>
          ))}
        </nav>

        {controller.recentManagedGroups.length > 0 && (
          <div className="hidden lg:block border-t border-border pt-3 space-y-2">
            <p className="text-xs font-semibold text-muted uppercase tracking-wide">
              Nhóm bạn quản lý
            </p>
            <ul className="space-y-1">
              {controller.recentManagedGroups.slice(0, 5).map((group) => (
                <li key={group.id}>
                  <Link
                    to={getClientGroupDetailPath(group.id)}
                    className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-background transition-colors"
                  >
                    {group.avatarUrl ? (
                      <AppImage
                        src={group.avatarUrl}
                        alt={group.name}
                        className="h-8 w-8 rounded-lg border border-border object-cover shrink-0"
                      />
                    ) : (
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-secondary text-xs font-bold text-primary-active">
                        {group.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {group.name}
                      </p>
                      <p className="truncate text-[11px] text-muted tabular-nums">
                        {group.membersCount} thành viên
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>

      {/* Nội dung chính */}
      <div className="min-w-0 space-y-4">
        {controller.activeTab === 'feed' && (
          <section className="mx-auto max-w-2xl space-y-4" aria-label="Bảng tin hội nhóm">
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-3 shadow-sm">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Hoạt động gần đây trong các nhóm của bạn
                </h2>
                <p className="text-xs text-muted">
                  Bài viết mới từ những hội nhóm cộng đồng bạn đã tham gia.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => void controller.feedController.handleRefreshFeed()}
                className="h-8 px-2.5 text-xs shrink-0"
              >
                <RefreshIcon className="w-3.5 h-3.5" />
                <span>Làm mới</span>
              </Button>
            </div>

            {controller.feedController.isFeedLoading ? (
              <LoadingState variant="skeleton-cards" count={3} label="Đang tải bài viết nhóm..." />
            ) : controller.feedController.isFeedError ? (
              <ErrorState
                title="Không thể tải bảng tin hội nhóm"
                description="Vui lòng thử lại sau giây lát."
                onRetry={() => void controller.feedController.handleRefreshFeed()}
              />
            ) : controller.feedController.posts.length === 0 ? (
              <EmptyState
                icon={<GroupsCommunityIcon className="w-6 h-6" />}
                title="Chưa có bài viết nào từ hội nhóm của bạn"
                description="Hãy khám phá và tham gia các hội nhóm cộng đồng hoặc tự tạo một hội nhóm mới để bắt đầu thảo luận."
                action={{
                  label: 'Khám phá hội nhóm',
                  onClick: () => controller.handleSelectTab('discover'),
                  variant: 'primary',
                }}
              />
            ) : (
              <div className="space-y-4">
                {controller.feedController.posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    controller={controller.feedController}
                  />
                ))}

                {controller.feedController.hasNextPage && (
                  <div className="flex justify-center pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      isLoading={controller.feedController.isFetchingNextPage}
                      onClick={controller.feedController.handleLoadMore}
                    >
                      Xem thêm bài viết nhóm
                    </Button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {controller.activeTab === 'my-groups' && (
          <section className="space-y-5" aria-label="Nhóm bạn tham gia">
            {controller.invitedGroups.length > 0 && (
              <div className="rounded-2xl border border-primary/30 bg-card p-5 shadow-sm space-y-3">
                <h2 className="text-base font-bold text-foreground">
                  Lời mời tham gia hội nhóm ({controller.invitedGroups.length})
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {controller.invitedGroups.map((group) => (
                    <GroupCard
                      key={group.id}
                      group={group}
                      isBusy={controller.busyGroupId === group.id}
                      onJoinClick={controller.handleJoinClick}
                      onCancelRequest={controller.handleCancelJoinRequest}
                      onRespondInvitation={controller.handleRespondInvitation}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-foreground">
                  Nhóm bạn đã tham gia ({controller.joinedGroups.length})
                </h2>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => controller.handleSelectTab('discover')}
                  className="h-8 px-3 text-xs"
                >
                  Khám phá thêm
                </Button>
              </div>

              {controller.isLoadingJoined ? (
                <LoadingState variant="skeleton-cards" count={3} label="Đang tải danh sách nhóm..." />
              ) : controller.isJoinedError ? (
                <ErrorState
                  title="Không thể tải danh sách nhóm của bạn"
                  description="Kết nối máy chủ gặp gián đoạn."
                  onRetry={controller.handleRetryJoined}
                />
              ) : controller.joinedGroups.length === 0 ? (
                <EmptyState
                  icon={<GroupsCommunityIcon className="w-6 h-6" />}
                  title="Bạn chưa tham gia hội nhóm nào"
                  description="Tìm kiếm cộng đồng cùng chung sở thích hoặc tạo hội nhóm mới cho riêng bạn."
                  action={{
                    label: 'Tạo hội nhóm mới',
                    onClick: controller.handleOpenCreateModal,
                    variant: 'primary',
                  }}
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {controller.joinedGroups.map((group) => (
                    <GroupCard
                      key={group.id}
                      group={group}
                      isBusy={controller.busyGroupId === group.id}
                      onJoinClick={controller.handleJoinClick}
                      onCancelRequest={controller.handleCancelJoinRequest}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {controller.activeTab === 'managed-groups' && (
          <section className="space-y-4" aria-label="Nhóm bạn quản lý">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-foreground">
                Nhóm bạn quản lý ({controller.managedGroupsTotal})
              </h2>
              <Button
                type="button"
                variant="primary"
                onClick={controller.handleOpenCreateModal}
                className="h-8 px-3 text-xs"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                <span>Tạo nhóm mới</span>
              </Button>
            </div>

            {controller.isLoadingManaged ? (
              <LoadingState
                variant="skeleton-cards"
                count={3}
                label="Đang tải danh sách nhóm bạn quản lý..."
              />
            ) : controller.isManagedError ? (
              <ErrorState
                title="Không thể tải danh sách nhóm bạn quản lý"
                description="Kết nối máy chủ gặp gián đoạn."
                onRetry={controller.handleRetryManaged}
              />
            ) : controller.managedGroups.length === 0 ? (
              <EmptyState
                icon={<GroupsCommunityIcon className="w-6 h-6" />}
                title={
                  controller.searchInput.trim()
                    ? 'Không tìm thấy nhóm bạn quản lý phù hợp'
                    : 'Bạn chưa quản lý hội nhóm nào'
                }
                description={
                  controller.searchInput.trim()
                    ? `Không có nhóm nào bạn quản lý khớp với từ khóa "${controller.searchInput.trim()}".`
                    : 'Tạo hội nhóm mới để bắt đầu xây dựng và quản lý cộng đồng của riêng bạn.'
                }
                action={{
                  label: 'Tạo hội nhóm mới',
                  onClick: controller.handleOpenCreateModal,
                  variant: 'primary',
                }}
              />
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {controller.managedGroups.map((group) => (
                    <GroupCard
                      key={group.id}
                      group={group}
                      isBusy={controller.busyGroupId === group.id}
                      onJoinClick={controller.handleJoinClick}
                      onCancelRequest={controller.handleCancelJoinRequest}
                    />
                  ))}
                </div>

                {controller.managedMeta && controller.managedMeta.totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!controller.managedMeta.hasPrevPage}
                      onClick={() =>
                        controller.handleChangeManagedPage(controller.managedPage - 1)
                      }
                      className="h-8 px-3 text-xs"
                    >
                      Trang trước
                    </Button>
                    <span className="text-xs text-muted tabular-nums">
                      Trang {controller.managedMeta.page} / {controller.managedMeta.totalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!controller.managedMeta.hasNextPage}
                      onClick={() =>
                        controller.handleChangeManagedPage(controller.managedPage + 1)
                      }
                      className="h-8 px-3 text-xs"
                    >
                      Trang sau
                    </Button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {controller.activeTab === 'discover' && (
          <section className="space-y-4" aria-label="Khám phá hội nhóm">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-5 py-3.5 shadow-sm">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Khám phá hội nhóm cộng đồng
                </h2>
                <p className="text-xs text-muted">
                  Tham gia ngay hoặc gửi yêu cầu xét duyệt vào các cộng đồng phù hợp với bạn.
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                onClick={controller.handleOpenCreateModal}
                className="h-8 px-3 text-xs"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                <span>Tạo nhóm mới</span>
              </Button>
            </div>

            {controller.isLoadingDiscover ? (
              <LoadingState variant="skeleton-cards" count={4} label="Đang tìm hội nhóm..." />
            ) : controller.isDiscoverError ? (
              <ErrorState
                title="Không thể tải danh sách hội nhóm"
                description="Vui lòng thử lại sau giây lát."
                onRetry={controller.handleRetryDiscover}
              />
            ) : controller.discoverGroups.length === 0 ? (
              <EmptyState
                icon={<GroupsCommunityIcon className="w-6 h-6" />}
                title="Chưa tìm thấy hội nhóm phù hợp"
                description={
                  controller.searchInput.trim()
                    ? `Không có hội nhóm nào khớp với từ khóa "${controller.searchInput.trim()}".`
                    : 'Hãy là người đầu tiên khởi tạo một hội nhóm cộng đồng mới!'
                }
                action={{
                  label: 'Tạo hội nhóm mới',
                  onClick: controller.handleOpenCreateModal,
                  variant: 'primary',
                }}
              />
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {controller.discoverGroups.map((group) => (
                    <GroupCard
                      key={group.id}
                      group={group}
                      isBusy={controller.busyGroupId === group.id}
                      onJoinClick={controller.handleJoinClick}
                      onCancelRequest={controller.handleCancelJoinRequest}
                      onRespondInvitation={controller.handleRespondInvitation}
                    />
                  ))}
                </div>

                {controller.discoverMeta && controller.discoverMeta.totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!controller.discoverMeta.hasPrevPage}
                      onClick={() =>
                        controller.handleChangeDiscoverPage(controller.discoverPage - 1)
                      }
                      className="h-8 px-3 text-xs"
                    >
                      Trang trước
                    </Button>
                    <span className="text-xs text-muted tabular-nums">
                      Trang {controller.discoverMeta.page} / {controller.discoverMeta.totalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!controller.discoverMeta.hasNextPage}
                      onClick={() =>
                        controller.handleChangeDiscoverPage(controller.discoverPage + 1)
                      }
                      className="h-8 px-3 text-xs"
                    >
                      Trang sau
                    </Button>
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>

      {/* Modals */}
      <CreateGroupModal
        isOpen={controller.isCreateModalOpen}
        isSubmitting={controller.isCreatingGroup}
        onClose={controller.handleCloseCreateModal}
        onSubmit={controller.handleCreateGroup}
      />

      <JoinQuestionsFetcherModal
        groupId={controller.questionTargetGroup?.id ?? null}
        groupName={controller.questionTargetGroup?.name ?? ''}
        isSubmitting={controller.isSubmittingQuestions}
        onClose={controller.handleCloseQuestionsModal}
        onSubmit={controller.handleSubmitJoinQuestions}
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
    </div>
  );
}
