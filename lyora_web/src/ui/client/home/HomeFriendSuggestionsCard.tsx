import React from 'react';
import { AppImage, Button, ErrorState, LoadingState } from '@/core';
import {
  ClockIcon,
  CloseIcon,
  UserPlusIcon,
} from './ClientIcons';
import type { HomeController } from './home.controller';

export interface HomeFriendSuggestionsCardProps {
  controller: HomeController;
}

export const HomeFriendSuggestionsCard: React.FC<
  HomeFriendSuggestionsCardProps
> = ({ controller }) => {
  if (
    !controller.isFriendSuggestionsLoading &&
    !controller.isFriendSuggestionsError &&
    controller.friendSuggestions.length === 0
  ) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground truncate">
          Gợi ý kết bạn
        </h2>
        <button
          type="button"
          onClick={controller.handleOpenFriendsPage}
          className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-secondary/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          Xem tất cả
        </button>
      </div>

      {controller.isFriendSuggestionsLoading ? (
        <LoadingState
          variant="skeleton-list"
          count={3}
          label="Đang tải gợi ý kết bạn..."
        />
      ) : controller.isFriendSuggestionsError ? (
        <ErrorState
          compact
          title="Không thể tải gợi ý kết bạn"
          description="Vui lòng thử lại."
          onRetry={controller.handleRetryFriendSuggestions}
        />
      ) : (
        <ul className="space-y-2.5">
          {controller.friendSuggestions.map((person) => {
            const initial = person.fullName.charAt(0).toUpperCase();
            const primaryReason =
              person.reasons[0]?.label ||
              (person.mutualFriendsCount > 0
                ? `${person.mutualFriendsCount} bạn chung`
                : person.location || person.workplace || 'Có thể bạn biết');

            return (
              <li
                key={person.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/40 p-2.5"
              >
                <button
                  type="button"
                  onClick={() => controller.handleOpenUserProfile(person.id)}
                  className="group flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <span className="relative shrink-0">
                    {person.avatarUrl ? (
                      <AppImage
                        src={person.avatarUrl}
                        alt={person.fullName}
                        rounded
                        className="h-9 w-9 border border-border"
                      />
                    ) : (
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                        {initial}
                      </span>
                    )}
                    {person.isOnline && (
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card" />
                    )}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-foreground group-hover:text-primary group-hover:underline">
                      {person.fullName}
                    </span>
                    <span className="block truncate text-[11px] text-muted tabular-nums">
                      {primaryReason}
                    </span>
                  </span>
                </button>

                <div className="flex shrink-0 items-center gap-1">
                  {person.friendshipStatus === 'REQUEST_SENT' ? (
                    <span className="inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-card px-2 text-[11px] font-medium text-muted">
                      <ClockIcon className="h-3 w-3" />
                      Đã gửi
                    </span>
                  ) : person.friendshipStatus === 'REQUEST_RECEIVED' ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={controller.handleOpenFriendsPage}
                      className="h-7 px-2 py-1 text-[11px]"
                    >
                      Xem lời mời
                    </Button>
                  ) : person.friendshipStatus === 'FRIEND' ? (
                    <span className="inline-flex h-7 items-center rounded-lg border border-border bg-card px-2 text-[11px] font-medium text-muted">
                      Bạn bè
                    </span>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={controller.isMutatingFriendSuggestion}
                        onClick={() =>
                          void controller.handleSendFriendSuggestionRequest(
                            person.id,
                            person.fullName,
                          )
                        }
                        aria-label={`Thêm bạn với ${person.fullName}`}
                        title="Gửi lời mời kết bạn"
                        className="h-7 px-2 py-1 text-[11px] gap-1"
                      >
                        <UserPlusIcon className="h-3 w-3" />
                        <span>Thêm</span>
                      </Button>
                      <button
                        type="button"
                        disabled={controller.isMutatingFriendSuggestion}
                        onClick={() =>
                          void controller.handleDismissFriendSuggestion(
                            person.id,
                          )
                        }
                        aria-label={`Gỡ gợi ý ${person.fullName}`}
                        title="Gỡ gợi ý"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-card hover:text-foreground disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <CloseIcon className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
