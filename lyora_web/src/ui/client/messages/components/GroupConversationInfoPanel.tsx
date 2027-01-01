import React from 'react';
import { AppImage } from '@/core';
import type { ConversationDetail } from '@/features/conversations';
import { ChatSharedMediaSection } from '@/ui/shared/ChatSharedMediaSection';
import type { MessagesController } from '../messages.controller';
import {
  CloseIcon,
  CrownIcon,
  ImageIcon,
  LogOutIcon,
  PencilIcon,
  SettingsIcon,
  TrashIcon,
  UserMinusIcon,
  UserPlusIcon,
  UsersIcon,
} from './ConversationIcons';
import { InfoPanelSection, QuickActionItem } from './InfoPanelPrimitives';

export interface GroupConversationInfoPanelProps {
  conversation: ConversationDetail;
  onClose: () => void;
  currentUserId?: string;
  controller?: MessagesController;
}

export const GroupConversationInfoPanel: React.FC<
  GroupConversationInfoPanelProps
> = ({ conversation, onClose, currentUserId, controller }) => {
  const memberCount = conversation.members?.length ?? 0;
  const initial = (conversation.title || 'G').charAt(0).toUpperCase();

  const callerMembership = conversation.members?.find(
    (m) => m.userId === currentUserId,
  );
  const isCallerOwner = callerMembership?.role === 'OWNER';
  const pendingJoinRequestsCount = isCallerOwner
    ? Math.max(0, conversation.pendingJoinRequestsCount ?? 0)
    : 0;

  return (
    <aside
      aria-label="Thông tin hội thoại nhóm"
      className="flex h-full w-full flex-col border-l border-border bg-card shrink-0"
    >
      {/* A. Header block */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
        <h3 className="text-base font-semibold text-foreground">
          Thông tin nhóm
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
        {/* B. Group summary */}
        <div className="flex flex-col items-center text-center p-5 border-b border-border/70">
          <div className="relative">
            {conversation.avatarUrl ? (
              <AppImage
                src={conversation.avatarUrl}
                alt={conversation.title}
                rounded
                className="h-20 w-20 border border-border shadow-xs"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full border border-border bg-secondary font-bold text-2xl text-primary shadow-xs">
                {initial ? (
                  <span>{initial}</span>
                ) : (
                  <UsersIcon className="h-10 w-10" />
                )}
              </div>
            )}
            {controller && (
              <button
                type="button"
                onClick={controller.handleOpenRenameGroupModal}
                title="Đổi ảnh đại diện nhóm"
                aria-label="Đổi ảnh đại diện nhóm"
                className="absolute bottom-0 right-0 inline-flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:border-primary/40 hover:text-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <ImageIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="mt-3 flex items-center justify-center gap-1.5 max-w-full px-2">
            <h4
              title={conversation.title}
              className="truncate max-w-[220px] text-base font-bold text-foreground"
            >
              {conversation.title}
            </h4>
            {controller && (
              <button
                type="button"
                onClick={controller.handleOpenRenameGroupModal}
                title="Chỉnh sửa thông tin nhóm"
                aria-label="Chỉnh sửa thông tin nhóm"
                className="p-1 rounded-md min-h-[32px] min-w-[32px] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 motion-reduce:transition-none transition-colors cursor-pointer text-muted hover:text-primary hover:bg-primary/5"
              >
                <PencilIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <p className="mt-0.5 text-xs text-muted">
            Nhóm trò chuyện • {memberCount} thành viên
          </p>
        </div>

        {/* C. Quick actions row: Thêm thành viên (mọi thành viên) & Cài đặt (chỉ Trưởng nhóm) */}
        {controller && (
          <div className="flex items-center justify-center gap-6 px-4 py-4 border-b border-border/70 bg-card">
            <QuickActionItem
              icon={<UserPlusIcon className="h-4.5 w-4.5" />}
              label="Thêm thành viên"
              title="Mời thành viên vào nhóm"
              onClick={controller.handleOpenAddGroupMembersModal}
            />
            {isCallerOwner && (
              <QuickActionItem
                icon={<SettingsIcon className="h-4.5 w-4.5" />}
                label="Cài đặt"
                title={
                  pendingJoinRequestsCount > 0
                    ? `Cài đặt nhóm trò chuyện (${pendingJoinRequestsCount} yêu cầu vào nhóm chờ phê duyệt)`
                    : 'Cài đặt nhóm trò chuyện'
                }
                badgeCount={pendingJoinRequestsCount}
                onClick={controller.handleOpenGroupSettingsModal}
              />
            )}
          </div>
        )}

        {/* Mục 12: Toggle AI tóm tắt tin nhắn (đặt dưới thông tin cơ bản và trên danh sách thành viên) */}
        {controller && controller.isMessageSummaryFeatureEnabled && (
          <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-border/70 bg-card">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">
                AI tóm tắt tin nhắn
              </p>
              <p className="text-[11px] text-muted">
                {conversation.aiSummaryEnabled ? 'Đang bật' : 'Đang tắt'}
                {!isCallerOwner ? ' · Chỉ Trưởng nhóm chỉnh sửa' : ''}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(conversation.aiSummaryEnabled)}
              disabled={!isCallerOwner || controller.isUpdatingAiSummary}
              onClick={() =>
                void controller.handleToggleAiSummarySetting(
                  !conversation.aiSummaryEnabled,
                )
              }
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

        {/* D. Group sections */}
        <div className="divide-y divide-border/60">
          {/* Thành viên nhóm */}
          <InfoPanelSection
            icon={<UsersIcon className="h-4 w-4" />}
            title="Thành viên nhóm"
            badge={memberCount}
            defaultOpen={true}
          >
            <div className="space-y-1.5 pt-1">
              {conversation.members?.map((member) => {
                const isOwner = member.role === 'OWNER';
                const isMe = member.userId === currentUserId;
                const isMemberBlockedByMe = Boolean(
                  !isMe &&
                    (member.isBlockedByMe ||
                      controller?.blockedByMeUserIds.has(member.userId)),
                );
                const memberInitial = (member.user?.fullName || 'U')
                  .charAt(0)
                  .toUpperCase();

                return (
                  <div
                    key={member.id}
                    className="flex items-center justify-between rounded-lg p-2 hover:bg-background/80 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => controller?.handleOpenUserProfile(member.userId)}
                      title={`Xem hồ sơ của ${member.user?.fullName || 'thành viên'}`}
                      className="group flex items-center gap-2.5 min-w-0 text-left cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <div className="relative shrink-0">
                        {member.user?.avatarUrl ? (
                          <AppImage
                            src={member.user.avatarUrl}
                            alt={member.user.fullName}
                            rounded
                            className="h-8 w-8 border border-border"
                          />
                        ) : (
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/80 font-semibold text-xs text-primary">
                            {memberInitial}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <p
                          title={member.user?.fullName}
                          className="truncate max-w-[140px] text-xs font-medium text-foreground group-hover:text-primary group-hover:underline"
                        >
                          {member.user?.fullName}
                          {isMe && (
                            <span className="ml-1 text-[10px] text-muted font-normal">
                              (Bạn)
                            </span>
                          )}
                        </p>
                      </div>
                    </button>

                    {/* Role Badge & Actions */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isMemberBlockedByMe && (
                        <span className="shrink-0 rounded bg-error/10 px-1.5 py-0.5 text-[10px] font-semibold text-error">
                          Đã chặn
                        </span>
                      )}
                      {isOwner ? (
                        <span className="shrink-0 rounded bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                          Trưởng nhóm
                        </span>
                      ) : (
                        <span className="shrink-0 text-[10px] text-muted">
                          Thành viên
                        </span>
                      )}

                      {/* Thao tác của Trưởng nhóm trên thành viên khác */}
                      {isCallerOwner && !isMe && (
                        <div className="flex items-center gap-0.5 ml-1">
                          <button
                            type="button"
                            onClick={() =>
                              controller?.handleOpenTransferOwnershipModal(
                                member.userId,
                              )
                            }
                            title="Chuyển quyền Trưởng nhóm"
                            aria-label={`Chuyển quyền Trưởng nhóm cho ${member.user?.fullName}`}
                            className="p-1 rounded text-muted hover:text-warning hover:bg-warning/10 transition-colors cursor-pointer min-h-[28px] min-w-[28px] inline-flex items-center justify-center"
                          >
                            <CrownIcon className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              controller?.handleOpenKickMemberModal(
                                member.userId,
                                member.user?.fullName || 'thành viên',
                              )
                            }
                            title="Xóa khỏi nhóm"
                            aria-label={`Xóa ${member.user?.fullName} khỏi nhóm`}
                            className="p-1 rounded text-muted hover:text-error hover:bg-error/10 transition-colors cursor-pointer min-h-[28px] min-w-[28px] inline-flex items-center justify-center"
                          >
                            <UserMinusIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {controller && (
              <div className="pt-2 mt-1.5 border-t border-border/60">
                <button
                  type="button"
                  onClick={controller.handleOpenAllGroupMembersModal}
                  className="w-full min-h-[36px] inline-flex items-center justify-center rounded-lg py-1.5 text-xs font-semibold text-primary hover:bg-secondary/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  Tất cả
                </button>
              </div>
            )}
          </InfoPanelSection>

          <ChatSharedMediaSection
            scope="SOCIAL"
            conversationId={conversation.id}
            onOpenLightbox={controller?.handleOpenLightbox}
            onOpenPost={controller?.handleOpenPostFromMessage}
          />
        </div>

        {/* E. Action Zone */}
        <div className="p-4 space-y-2 border-t border-border/80 bg-card">
          <button
            type="button"
            onClick={() => {
              if (isCallerOwner) {
                controller?.handleOpenOwnerLeaveGroupModal();
              } else {
                controller?.handleOpenMemberLeaveModal();
              }
            }}
            className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl border border-border text-error hover:bg-error/5 hover:border-error/30 font-semibold text-xs transition-colors cursor-pointer min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40"
          >
            <LogOutIcon className="h-4 w-4" />
            <span>Rời khỏi nhóm</span>
          </button>

          {isCallerOwner && (
            <button
              type="button"
              onClick={() => controller?.handleOpenDissolveGroupModal()}
              className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl bg-error/10 text-error hover:bg-error/15 font-semibold text-xs transition-colors cursor-pointer min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40"
            >
              <TrashIcon className="h-4 w-4" />
              <span>Giải tán nhóm</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
