import React, { useMemo } from 'react';
import { AppImage } from '@/core';
import type { ConversationDetail, ConversationSummary } from '@/features/conversations';
import type { MessageAttachment } from '@/features/messages';
import { ChatSharedMediaSection } from '@/ui/shared/ChatSharedMediaSection';
import {
  BanIcon,
  CloseIcon,
  UsersIcon,
} from './ConversationIcons';
import { QuickActionItem } from './InfoPanelPrimitives';

export interface DirectConversationInfoPanelProps {
  conversation: ConversationDetail;
  onClose: () => void;
  currentUserId?: string;
  conversations?: ConversationSummary[];
  onOpenGroupModal?: () => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenLightbox?: (items: MessageAttachment[], index: number) => void;
  onOpenPost?: (postId: string) => void;
  isBlockedByMe?: boolean;
  onBlockUser?: (userId: string, fullName: string) => void;
  onUnblockUser?: (userId: string, fullName: string) => void;
  isUpdatingAiSummary?: boolean;
  onToggleAiSummary?: (enabled: boolean) => void;
}

export const DirectConversationInfoPanel: React.FC<
  DirectConversationInfoPanelProps
> = ({
  conversation,
  onClose,
  currentUserId,
  onOpenGroupModal,
  onOpenUserProfile,
  onOpenLightbox,
  onOpenPost,
  isBlockedByMe = false,
  onBlockUser,
  onUnblockUser,
  isUpdatingAiSummary = false,
  onToggleAiSummary,
}) => {
  const partner = useMemo(() => {
    if (conversation.members && conversation.members.length > 0) {
      const other = conversation.members.find(
        (m) => m.userId !== currentUserId,
      );
      if (other?.user) return other.user;
      return conversation.members[0].user;
    }
    return null;
  }, [conversation.members, currentUserId]);

  const partnerId =
    partner?.id ??
    conversation.members?.find((m) => m.userId !== currentUserId)?.userId ??
    conversation.members?.[0]?.userId;

  const displayName = partner?.fullName || conversation.title || 'Người dùng';
  const displayAvatar = partner?.avatarUrl || conversation.avatarUrl;
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <aside
      aria-label="Thông tin hội thoại trực tiếp"
      className="flex h-full w-full flex-col border-l border-border bg-card shrink-0"
    >
      {/* A. Header block */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
        <h3 className="text-base font-semibold text-foreground">
          Thông tin hội thoại
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng bảng thông tin"
          className="group min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-muted hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:rounded-lg motion-reduce:transition-none"
        >
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>

      {/* Independent scroll content */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {/* B. Profile summary */}
        <div className="flex flex-col items-center text-center p-5 border-b border-border/70">
          {onOpenUserProfile && partnerId ? (
            <button
              type="button"
              onClick={() => onOpenUserProfile(partnerId)}
              title={`Xem hồ sơ của ${displayName}`}
              className="group flex flex-col items-center cursor-pointer rounded-xl px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <div className="relative">
                {displayAvatar ? (
                  <AppImage
                    src={displayAvatar}
                    alt={displayName}
                    rounded
                    className="h-20 w-20 border border-border shadow-xs"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-full border border-border bg-secondary font-bold text-2xl text-primary shadow-xs">
                    {initial}
                  </div>
                )}
              </div>

              <span
                title={displayName}
                className="mt-3 truncate max-w-[220px] text-base font-bold text-foreground group-hover:text-primary group-hover:underline"
              >
                {displayName}
              </span>
            </button>
          ) : (
            <div className="flex flex-col items-center">
              <div className="relative">
                {displayAvatar ? (
                  <AppImage
                    src={displayAvatar}
                    alt={displayName}
                    rounded
                    className="h-20 w-20 border border-border shadow-xs"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-full border border-border bg-secondary font-bold text-2xl text-primary shadow-xs">
                    {initial}
                  </div>
                )}
              </div>
              <h4
                title={displayName}
                className="mt-3 truncate max-w-[220px] text-base font-bold text-foreground"
              >
                {displayName}
              </h4>
            </div>
          )}

          <p className="mt-0.5 text-xs text-muted">
            Hội thoại trực tiếp
          </p>
        </div>

        {/* C. Quick actions row */}
        {onOpenGroupModal && (
          <div className="flex justify-center px-4 py-4 border-b border-border/70 bg-card">
            <QuickActionItem
              icon={<UsersIcon className="h-5 w-5" />}
              label="Tạo nhóm"
              onClick={onOpenGroupModal}
              title="Tạo nhóm trò chuyện"
            />
          </div>
        )}

        {/* Mục 12: Cài đặt AI tóm tắt tin nhắn */}
        {onToggleAiSummary && (
          <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-border/70 bg-card">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">
                AI tóm tắt tin nhắn
              </p>
              <p className="text-[11px] text-muted">
                {conversation.aiSummaryPendingAction
                  ? 'Đang chờ đối phương xác nhận'
                  : conversation.aiSummaryEnabled
                    ? 'Đang bật (cần hai bên đồng ý để tắt)'
                    : 'Đang tắt (cần hai bên đồng ý để bật)'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(conversation.aiSummaryEnabled)}
              disabled={isUpdatingAiSummary || Boolean(conversation.aiSummaryPendingAction)}
              onClick={() => onToggleAiSummary(!conversation.aiSummaryEnabled)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                conversation.aiSummaryEnabled ? 'bg-primary' : 'bg-border'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${
                  conversation.aiSummaryEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        )}

        <ChatSharedMediaSection
          scope="SOCIAL"
          conversationId={conversation.id}
          onOpenLightbox={onOpenLightbox}
          onOpenPost={onOpenPost}
        />

        {partnerId && (onBlockUser || onUnblockUser) && (
          <div className="p-4 border-t border-border/80 bg-card">
            {isBlockedByMe ? (
              <button
                type="button"
                onClick={() => onUnblockUser?.(partnerId, displayName)}
                className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl border border-primary/40 bg-secondary/40 text-primary hover:bg-secondary/70 font-semibold text-xs transition-colors cursor-pointer min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <BanIcon className="h-4 w-4" />
                <span>Bỏ chặn người dùng</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onBlockUser?.(partnerId, displayName)}
                className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl border border-border text-error hover:bg-error/5 hover:border-error/30 font-semibold text-xs transition-colors cursor-pointer min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40"
              >
                <BanIcon className="h-4 w-4" />
                <span>Chặn người dùng</span>
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
