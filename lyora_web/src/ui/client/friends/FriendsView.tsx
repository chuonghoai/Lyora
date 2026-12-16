import React from "react";
import {
  AppImage,
  Button,
  ConfirmModal,
  EmptyState,
  ErrorState,
  LoadingSpinner,
  LoadingState,
} from "@/core";
import type { FriendDiscoveryItem } from "@/features/friends";
import {
  BanIcon,
  ClockIcon,
  SearchIcon,
  UserCheckIcon,
  UserMinusIcon,
  UserPlusIcon,
  UsersIcon,
} from "../home/ClientIcons";
import { BlockUserFlowModals } from "@/ui/shared/BlockUserFlowModals";
import {
  useFriendsController,
  type FriendsController,
} from "./friends.controller";

interface FriendCardProps {
  friend: FriendDiscoveryItem;
  controller: FriendsController;
  requestActions?: boolean;
  showSuggestionMeta?: boolean;
}

const FriendCard: React.FC<FriendCardProps> = ({
  friend,
  controller,
  requestActions = false,
  showSuggestionMeta = false,
}) => {
  const initial = friend.fullName.charAt(0).toUpperCase();
  const isIncoming = friend.friendshipStatus === "REQUEST_RECEIVED";
  return (
    <article className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
      <button
        type="button"
        onClick={() => controller.handleOpenProfile(friend.id)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer group"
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
            {showSuggestionMeta && friend.mutualFriendsCount > 0
              ? `${friend.mutualFriendsCount} bạn chung`
              : showSuggestionMeta
                ? "Gợi ý cho bạn"
                : friend.workplace ||
                  friend.location ||
                  "Thành viên cộng đồng Lyora"}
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
            {friend.friendshipStatus === "FRIEND" && (
              <button
                type="button"
                disabled={controller.isMutating}
                aria-label={`Hủy kết bạn với ${friend.fullName}`}
                title={`Hủy kết bạn với ${friend.fullName}`}
                onClick={() =>
                  controller.handleRequestUnfriend(friend.id, friend.fullName)
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted hover:border-error/40 hover:bg-error/10 hover:text-error disabled:opacity-50 cursor-pointer"
              >
                <UserMinusIcon className="h-4 w-4" />
              </button>
            )}
          </>
        ) : (
          <>
            {friend.friendshipStatus === "NONE" && (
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
            {friend.friendshipStatus === "REQUEST_SENT" && (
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
                  {requestActions ? "Từ chối" : "Bỏ qua"}
                </Button>
              </>
            )}
            {friend.friendshipStatus === "FRIEND" && (
              <button
                type="button"
                disabled={controller.isMutating}
                aria-label={`Hủy kết bạn với ${friend.fullName}`}
                title={`Hủy kết bạn với ${friend.fullName}`}
                onClick={() =>
                  controller.handleRequestUnfriend(friend.id, friend.fullName)
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted hover:border-error/40 hover:bg-error/10 hover:text-error disabled:opacity-50 cursor-pointer"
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
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted hover:border-error/40 hover:bg-error/10 hover:text-error disabled:opacity-50 cursor-pointer"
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

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Bạn bè
            </h1>
            <p className="text-sm text-muted">
              Tìm thành viên Lyora và quản lý những kết nối đang chờ của bạn.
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
        <label className="relative mt-5 block max-w-2xl">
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
          Nhập ít nhất 2 ký tự để bắt đầu tìm kiếm.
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
            description="Hãy nhập tên ở ô tìm kiếm phía trên để kết nối với các thành viên khác trên Lyora."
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

      <section aria-labelledby="friend-search-heading" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2
            id="friend-search-heading"
            className="text-base font-semibold text-foreground"
          >
            Khám phá thành viên
          </h2>
          {hasSearch && !controller.isSearching && !controller.searchError && (
            <span className="text-xs text-muted tabular-nums">
              {controller.totalResults} kết quả
            </span>
          )}
        </div>
        {!hasSearch ? controller.isLoadingSuggestions ? (
          <div className="flex min-h-32 items-center justify-center rounded-xl border border-border bg-card">
            <LoadingSpinner size="md" />
          </div>
        ) : controller.suggestionsError ? (
          <div
            role="alert"
            className="rounded-xl border border-error/30 bg-error/5 p-4 text-sm text-error"
          >
            Không thể tải gợi ý thành viên lúc này. Vui lòng thử lại.
          </div>
        ) : controller.suggestions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-background/50 p-8 text-center">
            <UsersIcon className="mx-auto h-7 w-7 text-muted" />
            <p className="mt-2 text-sm text-muted">
              Chưa có gợi ý thành viên mới vào lúc này.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {controller.suggestions.map((friend) => (
              <FriendCard
                key={friend.id}
                friend={friend}
                controller={controller}
                showSuggestionMeta
              />
            ))}
          </div>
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
              label: "Xóa tìm kiếm",
              onClick: controller.handleClearSearch,
              variant: "outline",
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

      <ConfirmModal
        isOpen={Boolean(controller.unfriendTarget)}
        title="Xác nhận hủy kết bạn"
        description={`Bạn có chắc chắn muốn hủy kết bạn với ${controller.unfriendTarget?.fullName ?? "thành viên này"}? Hai bạn có thể gửi lại lời mời kết bạn bất kỳ lúc nào.`}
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
