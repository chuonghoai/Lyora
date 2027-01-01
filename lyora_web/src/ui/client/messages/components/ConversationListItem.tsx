import React from 'react';
import { AppImage, formatConversationSidebarTime } from '@/core';
import type { ConversationSummary } from '@/features/conversations';
import { UserIcon, UsersIcon } from './ConversationIcons';

interface ConversationListItemProps {
  conversation: ConversationSummary;
  isSelected: boolean;
  unreadCount?: number;
  blockedByMeUserIds?: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onPrefetch?: (id: string) => void;
}

export const ConversationListItem: React.FC<ConversationListItemProps> = ({
  conversation,
  isSelected,
  unreadCount = 0,
  blockedByMeUserIds,
  onSelect,
  onPrefetch,
}) => {
  const badgeText = unreadCount > 99 ? '99+' : unreadCount > 0 ? String(unreadCount) : '';
  const isGroup = conversation.type === 'GROUP';
  const pendingJoinRequestsCount = isGroup
    ? Math.max(0, conversation.pendingJoinRequestsCount ?? 0)
    : 0;
  const pendingJoinRequestsBadgeText =
    pendingJoinRequestsCount > 99
      ? '99+'
      : pendingJoinRequestsCount > 0
        ? String(pendingJoinRequestsCount)
        : '';
  const isDirectBlocked = Boolean(
    !isGroup &&
      (conversation.isBlockedByMe ||
        conversation.isBlockedByPartner ||
        conversation.canSendMessage === false),
  );
  const isOnline = Boolean(
    !isDirectBlocked && conversation.directParticipant?.isOnline,
  );
  const isLastMessageFromBlockedUser = Boolean(
    !isGroup &&
      conversation.lastMessage?.senderId &&
      blockedByMeUserIds?.has(conversation.lastMessage.senderId),
  );

  const initial = (conversation.title || 'L').charAt(0).toUpperCase();

  const formattedTime = React.useMemo(
    () =>
      formatConversationSidebarTime(
        conversation.lastMessage?.createdAt ?? conversation.updatedAt,
      ),
    [conversation.lastMessage?.createdAt, conversation.updatedAt],
  );

  return (
    <button
      type="button"
      data-conversation-id={conversation.id}
      onClick={() => onSelect(conversation.id)}
      onMouseEnter={() => onPrefetch?.(conversation.id)}
      onFocus={() => onPrefetch?.(conversation.id)}
      className={`group flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
        isSelected
          ? 'bg-secondary text-primary font-semibold'
          : 'text-foreground hover:bg-background'
      }`}
      aria-selected={isSelected}
    >
      {/* Avatar */}
      <div className="relative shrink-0">
        {conversation.avatarUrl ? (
          <AppImage
            src={conversation.avatarUrl}
            alt={conversation.title}
            rounded
            className="h-12 w-12 border border-border"
          />
        ) : (
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-full border border-border font-bold text-sm ${
              isGroup
                ? 'bg-secondary text-primary'
                : 'bg-background text-foreground'
            }`}
          >
            {isGroup ? (
              <UsersIcon className="h-6 w-6" />
            ) : (
              <span>{initial}</span>
            )}
          </div>
        )}

        {/* Online dot for direct chats */}
        {!isGroup && isOnline && (
          <span
            className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-success ring-2 ring-card"
            title="Đang hoạt động"
          />
        )}

        {/* Badge số lượng yêu cầu vào nhóm chờ phê duyệt (chỉ hiển thị cho Trưởng nhóm) */}
        {isGroup && pendingJoinRequestsBadgeText && (
          <span
            title={`${pendingJoinRequestsCount} yêu cầu vào nhóm chờ phê duyệt`}
            aria-label={`${pendingJoinRequestsCount} yêu cầu vào nhóm chờ phê duyệt`}
            className={`absolute -bottom-1 -right-1 min-w-4.5 h-4.5 px-1 rounded-full bg-accent text-on-primary text-[10px] font-bold leading-none inline-flex items-center justify-center ring-2 tabular-nums ${
              isSelected ? 'ring-secondary' : 'ring-card'
            }`}
          >
            {pendingJoinRequestsBadgeText}
          </span>
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <h3 className="truncate text-sm font-medium leading-tight">
              {conversation.title}
            </h3>
            {!isGroup && conversation.isBlockedByMe && (
              <span className="shrink-0 rounded bg-error/10 px-1.5 py-0.5 text-[10px] font-semibold text-error">
                Đã chặn
              </span>
            )}
          </div>
          <span className="shrink-0 text-[11px] text-muted">
            {formattedTime}
          </span>
        </div>

        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted">
          <div className="min-w-0 flex-1">
            {conversation.lastMessage ? (
              isLastMessageFromBlockedUser ? (
                <p className="truncate text-xs italic text-muted">
                  Tin nhắn từ người bạn đã chặn
                </p>
              ) : (
                <p
                  className={`truncate text-xs ${
                    unreadCount > 0 && !isSelected
                      ? 'font-semibold text-foreground'
                      : 'text-muted'
                  }`}
                >
                  {isGroup && conversation.lastMessage.type !== 'SYSTEM' && (
                    <span className="font-medium text-foreground">
                      {conversation.lastMessage.senderName}:{' '}
                    </span>
                  )}
                  {conversation.lastMessage.previewText}
                </p>
              )
            ) : isGroup ? (
              <span className="inline-flex items-center gap-1 rounded bg-secondary/80 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                <UsersIcon className="h-3 w-3" />
                Nhóm ({conversation.memberCount})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px]">
                <UserIcon className="h-3 w-3" />
                {isOnline ? 'Đang hoạt động' : 'Ngoại tuyến'}
              </span>
            )}
          </div>
          {badgeText && (
            <span className="shrink-0 min-w-5 h-5 px-1.5 rounded-full bg-accent text-on-primary text-[11px] font-bold leading-none inline-flex items-center justify-center tabular-nums">
              {badgeText}
            </span>
          )}
        </div>
      </div>
    </button>
  );
};
