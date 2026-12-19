import React from 'react';
import { AppImage, Button } from '@/core';
import type {
  FriendSuggestionItem,
  FriendSuggestionReason,
} from '@/features/friends';
import {
  AcademicCapIcon,
  BriefcaseIcon,
  ChatBubbleOutlineIcon,
  ClockIcon,
  CloseIcon,
  HomePinIcon,
  MapPinIcon,
  SparklesIcon,
  UserCheckIcon,
  UserPlusIcon,
  UsersIcon,
} from '../home/ClientIcons';

export interface FriendSuggestionCardProps {
  suggestion: FriendSuggestionItem;
  isBusy?: boolean;
  onOpenProfile: (userId: string) => void;
  onSendRequest: (userId: string, fullName: string) => void;
  onRemoveRequest: (
    userId: string,
    fullName: string,
    isIncoming: boolean,
  ) => void;
  onAcceptRequest: (userId: string, fullName: string) => void;
  onDismiss: (userId: string, fullName: string) => void;
}

function renderReasonIcon(reason: FriendSuggestionReason): React.ReactElement {
  switch (reason.type) {
    case 'NEARBY_DISTANCE':
    case 'SAME_LOCATION':
      return <MapPinIcon className="h-3.5 w-3.5 shrink-0" />;
    case 'MUTUAL_FRIENDS':
      return <UsersIcon className="h-3.5 w-3.5 shrink-0" />;
    case 'SAME_EDUCATION':
      return <AcademicCapIcon className="h-3.5 w-3.5 shrink-0" />;
    case 'SAME_WORKPLACE':
      return <BriefcaseIcon className="h-3.5 w-3.5 shrink-0" />;
    case 'SAME_HOMETOWN':
      return <HomePinIcon className="h-3.5 w-3.5 shrink-0" />;
    case 'SHARED_GROUP':
      return <ChatBubbleOutlineIcon className="h-3.5 w-3.5 shrink-0" />;
    case 'SHARED_INTERESTS':
    case 'RECENT_INTERACTION':
    default:
      return <SparklesIcon className="h-3.5 w-3.5 shrink-0" />;
  }
}

export const FriendSuggestionCard: React.FC<FriendSuggestionCardProps> = ({
  suggestion,
  isBusy = false,
  onOpenProfile,
  onSendRequest,
  onRemoveRequest,
  onAcceptRequest,
  onDismiss,
}) => {
  const initial = suggestion.fullName.charAt(0).toUpperCase();
  const profileSubtitle =
    suggestion.workplace ||
    suggestion.education ||
    suggestion.location ||
    'Thành viên cộng đồng Lyora';

  const visibleReasons =
    suggestion.reasons.length > 0
      ? suggestion.reasons.slice(0, 2)
      : suggestion.mutualFriendsCount > 0
        ? [
            {
              type: 'MUTUAL_FRIENDS' as const,
              label: `${suggestion.mutualFriendsCount} bạn chung`,
            },
          ]
        : [];

  return (
    <article className="flex h-full flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-secondary-strong">
      <div className="space-y-2.5">
        {/* Hàng trên: Avatar + Tên + Nút gỡ nhanh */}
        <div className="flex items-start justify-between gap-2.5">
          <button
            type="button"
            onClick={() => onOpenProfile(suggestion.id)}
            className="group flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <span className="relative shrink-0">
              {suggestion.avatarUrl ? (
                <AppImage
                  src={suggestion.avatarUrl}
                  alt={suggestion.fullName}
                  rounded
                  className="h-12 w-12 border border-border"
                />
              ) : (
                <span className="grid h-12 w-12 place-items-center rounded-full border border-border bg-secondary text-sm font-bold text-primary-active">
                  {initial}
                </span>
              )}
              {suggestion.isOnline && (
                <span
                  aria-label="Đang hoạt động"
                  title="Đang hoạt động"
                  className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card"
                />
              )}
            </span>

            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-foreground group-hover:text-primary">
                {suggestion.fullName}
              </span>
              <span className="block truncate text-xs text-muted">
                {profileSubtitle}
              </span>
            </span>
          </button>

          {suggestion.friendshipStatus === 'NONE' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onDismiss(suggestion.id, suggestion.fullName)}
              aria-label={`Gỡ gợi ý ${suggestion.fullName}`}
              title="Gỡ gợi ý này"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Hàng giữa: Lý do gợi ý minh bạch (tối đa 2 nhãn) */}
        <div className="flex flex-wrap items-center gap-1.5 min-h-[26px]">
          {visibleReasons.length > 0 ? (
            visibleReasons.map((reason, idx) => (
              <span
                key={`${suggestion.id}-${reason.type}-${idx}`}
                title={reason.detail || reason.label}
                className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${
                  idx === 0
                    ? 'bg-secondary text-primary-active'
                    : 'border border-border bg-background text-foreground'
                }`}
              >
                {renderReasonIcon(reason)}
                <span className="truncate">{reason.label}</span>
              </span>
            ))
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs text-muted">
              <UsersIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Thành viên mới có thể bạn biết</span>
            </span>
          )}
        </div>
      </div>

      {/* Hàng dưới: Hành động chính kết nối */}
      <div className="flex items-center gap-2 border-t border-border pt-3">
        {suggestion.friendshipStatus === 'NONE' && (
          <>
            <Button
              type="button"
              variant="primary"
              disabled={isBusy}
              onClick={() => onSendRequest(suggestion.id, suggestion.fullName)}
              className="h-9 flex-1 px-3 py-1.5 text-xs gap-1.5"
            >
              <UserPlusIcon className="h-3.5 w-3.5" />
              <span>Thêm bạn</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => onDismiss(suggestion.id, suggestion.fullName)}
              className="h-9 px-3 py-1.5 text-xs"
            >
              Gỡ
            </Button>
          </>
        )}

        {suggestion.friendshipStatus === 'REQUEST_SENT' && (
          <Button
            type="button"
            variant="outline"
            disabled={isBusy}
            onClick={() =>
              onRemoveRequest(suggestion.id, suggestion.fullName, false)
            }
            className="h-9 flex-1 px-3 py-1.5 text-xs gap-1.5"
          >
            <ClockIcon className="h-3.5 w-3.5" />
            <span>Đã gửi lời mời</span>
          </Button>
        )}

        {suggestion.friendshipStatus === 'REQUEST_RECEIVED' && (
          <>
            <Button
              type="button"
              variant="primary"
              disabled={isBusy}
              onClick={() => onAcceptRequest(suggestion.id, suggestion.fullName)}
              className="h-9 flex-1 px-3 py-1.5 text-xs gap-1.5"
            >
              <UserCheckIcon className="h-3.5 w-3.5" />
              <span>Chấp nhận</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() =>
                onRemoveRequest(suggestion.id, suggestion.fullName, true)
              }
              className="h-9 px-3 py-1.5 text-xs"
            >
              Bỏ qua
            </Button>
          </>
        )}
      </div>
    </article>
  );
};
