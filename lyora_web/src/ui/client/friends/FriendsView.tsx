import React from 'react';
import {
  AppImage,
  Button,
  ConfirmModal,
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/core';
import {
  FRIEND_SUGGESTION_MODE_OPTIONS,
  type FriendDiscoveryItem,
} from '@/features/friends';
import {
  BanIcon,
  ClockIcon,
  CloseIcon,
  MapPinIcon,
  RefreshIcon,
  SearchIcon,
  UndoIcon,
  UserCheckIcon,
  UserMinusIcon,
  UserPlusIcon,
  UsersIcon,
} from '../home/ClientIcons';
import { BlockUserFlowModals } from '@/ui/shared/BlockUserFlowModals';
import { FriendSuggestionCard } from './FriendSuggestionCard';
import { NearbyLocationBar } from './NearbyLocationBar';
import {
  useFriendsController,
  type FriendsController,
} from './friends.controller';

interface FriendCardProps {
  friend: FriendDiscoveryItem;
  controller: FriendsController;
  requestActions?: boolean;
}

const FriendCard: React.FC<FriendCardProps> = ({
  friend,
  controller,
  requestActions = false,
}) => {
  const initial = friend.fullName.charAt(0).toUpperCase();
  const isIncoming = friend.friendshipStatus === 'REQUEST_RECEIVED';
  return (
    <article className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
      <button
        type="button"
        onClick={() => controller.handleOpenProfile(friend.id)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        {friend.avatarUrl ? (
          <AppImage
            src={friend.avatarUrl}
            alt={friend.fullName}
            rounded
            className="h-12 w-12 border border-border"
          />
        ) : (
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-border bg-secondary text-sm font-bold text-primary-active">
            {initial}
          </span>
        )}
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
              {friend.fullName}
            </span>
            {friend.isBlockedByMe && (
              <span className="shrink-0 rounded-full bg-error/10 px-2 py-0.5 text-[11px] font-semibold text-error">
                Đã chặn
              </span>
            )}
          </span>
          <span className="block truncate text-xs text-muted">
            {friend.workplace ||
              friend.location ||
              'Thành viên cộng đồng Lyora'}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1.5">
        {friend.isBlockedByMe ? (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={controller.blockFlow.isUnblocking}
              onClick={() =>
                controller.blockFlow.handleRequestUnblockUser({
                  id: friend.id,
                  fullName: friend.fullName,
                })
              }
              className="h-8 px-2.5 py-1 text-xs"
            >
              Bỏ chặn
            </Button>
            {friend.friendshipStatus === 'FRIEND' && (
              <button
                type="button"
                disabled={controller.isMutating}
                aria-label={`Hủy kết bạn với ${friend.fullName}`}
                title={`Hủy kết bạn với ${friend.fullName}`}
                onClick={() =>
                  controller.handleRequestUnfriend(friend.id, friend.fullName)
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted hover:border-error/40 hover:bg-error/10 hover:text-error disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <UserMinusIcon className="h-4 w-4" />
              </button>
            )}
          </>
        ) : (
          <>
            {friend.friendshipStatus === 'NONE' && (
              <Button
                type="button"
                variant="secondary"
                disabled={controller.isMutating}
                onClick={() =>
                  void controller.handleSendRequest(friend.id, friend.fullName)
                }
                className="h-8 px-2.5 py-1 text-xs gap-1"
              >
                <UserPlusIcon className="h-3.5 w-3.5" />
                Thêm bạn
              </Button>
            )}
            {friend.friendshipStatus === 'REQUEST_SENT' && (
              <Button
                type="button"
                variant="outline"
                disabled={controller.isMutating}
                onClick={() =>
                  void controller.handleRemoveRequest(
                    friend.id,
                    friend.fullName,
                    false,
                  )
                }
                className="h-8 px-2.5 py-1 text-xs gap-1"
              >
                <ClockIcon className="h-3.5 w-3.5" />
                Đã gửi
              </Button>
            )}
            {isIncoming && (
              <>
                <Button
                  type="button"
                  variant="primary"
                  disabled={controller.isMutating}
                  onClick={() =>
                    void controller.handleAcceptRequest(friend.id, friend.fullName)
                  }
                  className="h-8 px-2.5 py-1 text-xs gap-1"
                >
                  <UserCheckIcon className="h-3.5 w-3.5" />
                  Chấp nhận
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={controller.isMutating}
                  onClick={() =>
                    void controller.handleRemoveRequest(
                      friend.id,
                      friend.fullName,
                      true,
                    )
                  }
                  className="h-8 px-2.5 py-1 text-xs"
                >
                  {requestActions ? 'Từ chối' : 'Bỏ qua'}
                </Button>
              </>
            )}
            {friend.friendshipStatus === 'FRIEND' && (
              <button
                type="button"
                disabled={controller.isMutating}
                aria-label={`Hủy kết bạn với ${friend.fullName}`}
                title={`Hủy kết bạn với ${friend.fullName}`}
                onClick={() =>
                  controller.handleRequestUnfriend(friend.id, friend.fullName)
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted hover:border-error/40 hover:bg-error/10 hover:text-error disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <UserMinusIcon className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              disabled={controller.isMutating || controller.blockFlow.isBlocking}
              aria-label={`Chặn ${friend.fullName}`}
              title={`Chặn ${friend.fullName}`}
              onClick={() =>
                controller.blockFlow.handleRequestBlockUser({
                  id: friend.id,
                  fullName: friend.fullName,
                })
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted hover:border-error/40 hover:bg-error/10 hover:text-error disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <BanIcon className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    </article>
  );
};

export default function FriendsView(): React.ReactElement {
  const controller = useFriendsController();
  const hasSearch = controller.searchText.trim().length >= 2;
  const activeModeMeta =
    FRIEND_SUGGESTION_MODE_OPTIONS.find(
      (opt) => opt.value === controller.suggestionMode,
    ) ?? FRIEND_SUGGESTION_MODE_OPTIONS[0];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Bạn bè
            </h1>
            <p className="text-sm text-muted">
              Khám phá thành viên xung quanh, kết nối theo điểm chung và quản lý lời mời kết bạn.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={controller.handleNavigateBlockedUsers}
            className="gap-1.5 shrink-0 self-start"
          >
            <BanIcon className="h-4 w-4 text-muted" />
            <span>Danh sách đã chặn</span>
          </Button>
        </div>
        <label className="relative mt-4 block max-w-2xl">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={controller.searchText}
            onChange={controller.handleSearchChange}
            placeholder="Tìm theo tên thành viên..."
            className="h-11 w-full rounded-xl border border-border bg-background pl-10 pr-10 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          {controller.searchText && (
            <button
              type="button"
              onClick={controller.handleClearSearch}
              aria-label="Xóa nội dung tìm kiếm"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted hover:text-foreground cursor-pointer"
            >
              ×
            </button>
          )}
        </label>
        <p className="mt-2 text-xs text-muted">
          Nhập ít nhất 2 ký tự để tìm nhanh theo tên thành viên.
        </p>
      </section>

      {(controller.isLoadingRequests ||
        Boolean(controller.requestsError) ||
        controller.receivedRequests.length > 0) && (
        <section
          aria-labelledby="friend-requests-heading"
          className="space-y-3"
        >
          <div className="flex items-center gap-2">
            <h2
              id="friend-requests-heading"
              className="text-base font-semibold text-foreground"
            >
              Lời mời kết bạn
            </h2>
            {!controller.isLoadingRequests && !controller.requestsError && (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-active">
                {controller.receivedRequests.length}
              </span>
            )}
          </div>
          {controller.isLoadingRequests ? (
            <LoadingState
              variant="skeleton-list"
              count={2}
              label="Đang tải lời mời kết bạn..."
            />
          ) : controller.requestsError ? (
            <ErrorState
              compact
              title="Không thể tải lời mời kết bạn"
              description="Vui lòng thử lại để kiểm tra các lời mời đang chờ."
              onRetry={controller.handleRetryRequests}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {controller.receivedRequests.map((friend) => (
                <FriendCard
                  key={friend.id}
                  friend={friend}
                  controller={controller}
                  requestActions
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Mục Gợi ý kết bạn / Kết quả tìm kiếm */}
      <section aria-labelledby="friend-search-heading" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <h2
              id="friend-search-heading"
              className="text-base font-semibold text-foreground"
            >
              {hasSearch ? 'Kết quả tìm kiếm' : 'Gợi ý kết bạn'}
            </h2>
            {hasSearch && !controller.isSearching && !controller.searchError && (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-active">
                {controller.totalResults}
              </span>
            )}
            {!hasSearch &&
              !controller.isLoadingSuggestions &&
              !controller.suggestionsError && (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-active">
                  {controller.totalSuggestions}
                </span>
              )}
          </div>

          {!hasSearch && (
            <Button
              type="button"
              variant="outline"
              isLoading={controller.isRefreshingSuggestions}
              onClick={() => void controller.handleRefreshSuggestions()}
              className="h-8 px-3 py-1 text-xs gap-1.5"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              <span>Làm mới gợi ý</span>
            </Button>
          )}
        </div>

        {!hasSearch && (
          <div className="space-y-3">
            {/* Bộ lọc ngữ cảnh gợi ý (Segmented tabs) */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div
                role="tablist"
                aria-label="Lọc gợi ý kết bạn theo tiêu chí"
                className="inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1"
              >
                {FRIEND_SUGGESTION_MODE_OPTIONS.map((option) => {
                  const isActive = option.value === controller.suggestionMode;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() =>
                        controller.handleSelectSuggestionMode(option.value)
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                        isActive
                          ? 'bg-secondary text-primary-active'
                          : 'text-muted hover:bg-background hover:text-foreground'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-muted">{activeModeMeta.description}</p>
            </div>

            {(controller.suggestionMode === 'NEARBY' ||
              controller.viewerContext.isNearbyDiscoverable) && (
              <NearbyLocationBar
                viewerContext={controller.viewerContext}
                radiusKm={controller.radiusKm}
                isUpdatingLocation={controller.isUpdatingLocation}
                isClearingLocation={controller.isClearingLocation}
                locationNotice={controller.locationNotice}
                onChangeRadius={controller.handleChangeRadius}
                onEnableNearbyLocation={controller.handleEnableNearbyLocation}
                onDisableNearbyLocation={() =>
                  void controller.handleDisableNearbyLocation()
                }
                onOpenMyProfile={controller.handleOpenMyProfile}
              />
            )}

            {controller.lastDismissed && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs text-foreground"
              >
                <span>
                  Đã gỡ{' '}
                  <strong className="font-semibold">
                    {controller.lastDismissed.fullName}
                  </strong>{' '}
                  khỏi danh sách gợi ý trong 30 ngày.
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    isLoading={controller.isRestoringDismissed}
                    onClick={() =>
                      void controller.handleUndoDismissSuggestion()
                    }
                    className="h-7 px-2.5 py-1 text-xs gap-1"
                  >
                    <UndoIcon className="h-3.5 w-3.5" />
                    <span>Hoàn tác</span>
                  </Button>
                  <button
                    type="button"
                    onClick={controller.handleCloseUndoBanner}
                    aria-label="Đóng thông báo"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground cursor-pointer"
                  >
                    <CloseIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {!hasSearch ? (
          controller.isLoadingSuggestions ? (
            <LoadingState
              variant="skeleton-list"
              count={4}
              label="Đang phân tích gợi ý kết bạn phù hợp..."
            />
          ) : controller.suggestionsError ? (
            <ErrorState
              compact
              title="Không thể tải gợi ý kết bạn lúc này"
              description="Kết nối đến máy chủ bị gián đoạn. Vui lòng thử lại."
              onRetry={controller.handleRetrySuggestions}
            />
          ) : controller.suggestions.length === 0 ? (
            <EmptyState
              compact
              icon={
                controller.suggestionMode === 'NEARBY' ? (
                  <MapPinIcon className="h-5 w-5" />
                ) : (
                  <UsersIcon className="h-5 w-5" />
                )
              }
              title={
                controller.suggestionMode === 'NEARBY'
                  ? 'Chưa tìm thấy thành viên nào quanh đây'
                  : controller.suggestionMode === 'MUTUAL'
                    ? 'Chưa có gợi ý theo bạn chung'
                    : controller.suggestionMode === 'COMMON'
                      ? 'Chưa tìm thấy thành viên có điểm chung rõ rệt'
                      : 'Chưa có gợi ý kết bạn mới lúc này'
              }
              description={
                controller.suggestionMode === 'NEARBY'
                  ? 'Hãy bật tìm bạn quanh đây, nới rộng bán kính hoặc cập nhật Khu vực hiện tại trong hồ sơ của bạn.'
                  : controller.suggestionMode === 'COMMON'
                    ? 'Cập nhật học vấn, nơi làm việc, quê quán và giới thiệu bản thân để Lyora ghép nối chính xác hơn.'
                    : 'Bạn có thể chuyển sang tab Tất cả hoặc nhập tên thành viên ở ô tìm kiếm phía trên.'
              }
              action={
                controller.suggestionMode === 'NEARBY' ||
                controller.suggestionMode === 'COMMON'
                  ? {
                      label: 'Cập nhật hồ sơ',
                      onClick: controller.handleOpenMyProfile,
                      variant: 'outline',
                    }
                  : controller.suggestionMode !== 'ALL'
                    ? {
                        label: 'Xem tất cả gợi ý',
                        onClick: () =>
                          controller.handleSelectSuggestionMode('ALL'),
                        variant: 'outline',
                      }
                    : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {controller.suggestions.map((suggestion) => (
                  <FriendSuggestionCard
                    key={suggestion.id}
                    suggestion={suggestion}
                    isBusy={controller.isMutating}
                    onOpenProfile={controller.handleOpenProfile}
                    onSendRequest={(id, name) =>
                      void controller.handleSendRequest(id, name)
                    }
                    onRemoveRequest={(id, name, isIncoming) =>
                      void controller.handleRemoveRequest(id, name, isIncoming)
                    }
                    onAcceptRequest={(id, name) =>
                      void controller.handleAcceptRequest(id, name)
                    }
                    onDismiss={(id, name) =>
                      void controller.handleDismissSuggestion(id, name)
                    }
                  />
                ))}
              </div>

              {controller.hasMoreSuggestions && (
                <div className="flex justify-center pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    isLoading={controller.isFetchingMoreSuggestions}
                    onClick={controller.handleLoadMoreSuggestions}
                    className="h-9 px-4 text-xs"
                  >
                    Xem thêm gợi ý
                  </Button>
                </div>
              )}
            </div>
          )
        ) : controller.isSearching ? (
          <LoadingState
            variant="skeleton-list"
            count={3}
            label="Đang tìm kiếm thành viên..."
          />
        ) : controller.searchError ? (
          <ErrorState
            compact
            title="Không thể tìm kiếm thành viên lúc này"
            description="Kết nối đến máy chủ bị gián đoạn. Vui lòng thử lại."
            onRetry={controller.handleRetrySearch}
          />
        ) : controller.results.length === 0 ? (
          <EmptyState
            compact
            icon={<SearchIcon className="h-5 w-5" />}
            title="Không tìm thấy thành viên phù hợp"
            description={`Không có thành viên nào khớp với từ khóa "${controller.searchText.trim()}".`}
            action={{
              label: 'Xóa tìm kiếm',
              onClick: controller.handleClearSearch,
              variant: 'outline',
            }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {controller.results.map((friend) => (
              <FriendCard
                key={friend.id}
                friend={friend}
                controller={controller}
              />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="accepted-friends-heading" className="space-y-3">
        <div className="flex items-center gap-2">
          <h2
            id="accepted-friends-heading"
            className="text-base font-semibold text-foreground"
          >
            Bạn bè của bạn
          </h2>
          {!controller.isLoadingFriends && !controller.friendsError && (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-active">
              {controller.acceptedFriends.length}
            </span>
          )}
        </div>
        {controller.isLoadingFriends ? (
          <LoadingState
            variant="skeleton-list"
            count={4}
            label="Đang tải danh sách bạn bè..."
          />
        ) : controller.friendsError ? (
          <ErrorState
            compact
            title="Không thể tải danh sách bạn bè"
            description="Kết nối đến máy chủ gặp sự cố. Vui lòng thử lại."
            onRetry={controller.handleRetryFriends}
          />
        ) : controller.acceptedFriends.length === 0 ? (
          <EmptyState
            compact
            icon={<UsersIcon className="h-5 w-5" />}
            title="Bạn chưa có bạn bè nào"
            description="Hãy gửi lời mời từ mục Gợi ý kết bạn phía trên hoặc nhập tên ở ô tìm kiếm để kết nối trên Lyora."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {controller.acceptedFriends.map((friend) => (
              <FriendCard
                key={friend.id}
                friend={friend}
                controller={controller}
              />
            ))}
          </div>
        )}
      </section>

      <ConfirmModal
        isOpen={Boolean(controller.unfriendTarget)}
        title="Xác nhận hủy kết bạn"
        description={`Bạn có chắc chắn muốn hủy kết bạn với ${controller.unfriendTarget?.fullName ?? 'thành viên này'}? Hai bạn có thể gửi lại lời mời kết bạn bất kỳ lúc nào.`}
        confirmLabel="Hủy kết bạn"
        cancelLabel="Giữ kết nối"
        variant="danger"
        isLoading={controller.isUnfriending}
        onConfirm={() => void controller.handleConfirmUnfriend()}
        onCancel={controller.handleCancelUnfriend}
      />

      <BlockUserFlowModals controller={controller.blockFlow} />
    </div>
  );
}
