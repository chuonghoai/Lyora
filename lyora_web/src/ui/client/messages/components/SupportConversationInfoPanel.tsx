import React from 'react';
import { AppImage, formatDateTime, formatRelativeTime } from '@/core';
import {
  formatSupportHistoryDetail,
  getSupportCategoryLabel,
  getSupportConversationStatusLabel,
  getSupportConversationTypeLabel,
  getSupportHistoryActionLabel,
  getSupportMemberRoleLabel,
  getSupportRequestStatusLabel,
} from '@/features/support';
import { ChatSharedMediaSection } from '@/ui/shared/ChatSharedMediaSection';
import type { MessagesController } from '../messages.controller';
import {
  ClockIcon,
  CloseIcon,
  LockIcon,
  SupportHeadsetIcon,
  UsersIcon,
} from './ConversationIcons';

export interface SupportConversationInfoPanelProps {
  controller: MessagesController;
}

export const SupportConversationInfoPanel: React.FC<
  SupportConversationInfoPanelProps
> = ({ controller }) => {
  const conversation = controller.activeSupportConversation;

  if (!conversation) return null;

  const adminUsers = conversation.members.filter(
    (m) => m.isActive && m.memberRole !== 'CLIENT',
  );
  const displayName =
    conversation.primaryAdmin?.fullName || 'Đội ngũ Quản trị viên Lyora';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <aside
      aria-label="Chi tiết hội thoại hỗ trợ"
      className="flex h-full w-full flex-col border-l border-border bg-card lg:w-80 shrink-0"
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
        <h3 className="text-base font-semibold text-foreground">
          Chi tiết hội thoại
        </h3>
        <button
          type="button"
          onClick={controller.handleCloseInfoPanel}
          aria-label="Đóng bảng thông tin"
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-muted hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border">
        {/* Profile Summary */}
        <section className="flex flex-col items-center text-center p-5 space-y-2">
          {conversation.primaryAdmin?.avatarUrl ? (
            <AppImage
              src={conversation.primaryAdmin.avatarUrl}
              alt={displayName}
              rounded
              className="h-16 w-16 border border-border shadow-xs"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-border bg-secondary text-xl font-bold text-primary-active">
              {initial}
            </div>
          )}

          <div>
            <h4 className="text-base font-bold text-foreground">
              {displayName}
            </h4>
            <p className="text-xs text-muted">
              {getSupportConversationTypeLabel(conversation.type)} ·{' '}
              {getSupportConversationStatusLabel(conversation.status)}
            </p>
          </div>

          {conversation.isLocked && (
            <span className="inline-flex items-center gap-1 rounded-full border border-warning/35 bg-warning/10 px-2.5 py-0.5 text-[11px] font-semibold text-warning">
              <LockIcon className="h-3 w-3" />
              Hội thoại đã khóa
            </span>
          )}
        </section>

        {/* Linked Support Requests */}
        <section className="p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h5 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <SupportHeadsetIcon className="h-3.5 w-3.5 text-primary" />
              <span>Yêu cầu hỗ trợ</span>
            </h5>
            <span className="text-xs text-muted tabular-nums">
              {conversation.requests.length}
            </span>
          </div>

          {conversation.requests.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-background/50 p-3 text-xs text-muted">
              Không có yêu cầu hỗ trợ đính kèm.
            </p>
          ) : (
            <ul className="space-y-2">
              {conversation.requests.map((req) => (
                <li key={req.id}>
                  <button
                    type="button"
                    onClick={() => controller.handleNavigateToSupport(req.id)}
                    className="w-full rounded-xl border border-border bg-background/50 p-3 text-left hover:border-secondary-strong hover:bg-secondary/25 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-primary-active">
                        {getSupportRequestStatusLabel(req.status)}
                      </span>
                      <span className="text-[10px] text-muted tabular-nums">
                        {formatRelativeTime(req.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-foreground line-clamp-2">
                      {req.title}
                    </p>
                    <p className="text-[11px] text-muted">
                      {getSupportCategoryLabel(req.category)}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Media & Posts Section (REST API dữ liệu chi tiết hội thoại) */}
        <ChatSharedMediaSection
          scope="SUPPORT"
          conversationId={conversation.id}
          onOpenLightbox={controller.handleOpenLightbox}
          onOpenPost={controller.handleOpenPostFromMessage}
        />

        {/* Admin Participants */}
        <section className="p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h5 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <UsersIcon className="h-3.5 w-3.5 text-primary" />
              <span>Quản trị viên hỗ trợ</span>
            </h5>
            <span className="text-xs text-muted tabular-nums">
              {adminUsers.length}
            </span>
          </div>

          <ul className="space-y-2">
            {adminUsers.map((member) => {
              const name = member.user?.fullName || 'Quản trị viên';
              return (
                <li
                  key={member.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/40 p-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {name}
                    </p>
                    <p className="text-[11px] text-muted truncate">
                      {getSupportMemberRoleLabel(member.memberRole)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* History */}
        <section className="p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h5 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <ClockIcon className="h-3.5 w-3.5 text-primary" />
              <span>Lịch sử xử lý</span>
            </h5>
            <span className="text-xs text-muted tabular-nums">
              {conversation.histories.length}
            </span>
          </div>

          {conversation.histories.length === 0 ? (
            <p className="text-xs text-muted">Chưa có lịch sử cập nhật.</p>
          ) : (
            <ol className="space-y-2">
              {conversation.histories.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-border bg-background/40 px-3 py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-foreground">
                      {getSupportHistoryActionLabel(item.action)}
                    </span>
                    <span className="text-[10px] text-muted tabular-nums">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    {formatSupportHistoryDetail(item.detail)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </aside>
  );
};
