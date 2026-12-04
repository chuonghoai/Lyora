import React, { useEffect, useRef, useState } from 'react';
import { AppImage, ErrorState, useClickOutside } from '@/core';
import { getSupportConversationTypeLabel } from '@/features/support';
import {
  ChevronLeftIcon,
  CrownIcon,
  EditIcon,
  ImageIcon,
  InfoIcon,
  LockIcon,
  LogoutIcon,
  MessageSquareIcon,
  PaperclipIcon,
  SendIcon,
  SettingsIcon,
  TrashIcon,
  UserPlusIcon,
  UsersIcon,
  VideoIcon,
} from '../components/AdminIcons';
import type { AdminMessagesController } from './admin-messages.controller';

export interface AdminConversationWorkspaceProps {
  controller: AdminMessagesController;
}

export const AdminConversationWorkspace: React.FC<
  AdminConversationWorkspaceProps
> = ({ controller }) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const conversation = controller.activeConversation;

  useClickOutside(settingsRef, () => {
    if (isSettingsOpen) setIsSettingsOpen(false);
  });

  useEffect(() => {
    setIsSettingsOpen(false);
  }, [conversation?.id]);

  useEffect(() => {
    if (!isSettingsOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSettingsOpen]);

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = `${Math.min(
      textareaRef.current.scrollHeight,
      120,
    )}px`;
  }, [controller.composerText]);

  if (controller.isLoadingActiveConversation) {
    return (
      <div className="flex h-full flex-1 flex-col bg-background animate-pulse">
        <div className="h-16 border-b border-border bg-card px-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-secondary/50" />
          <div className="space-y-1.5">
            <div className="h-4 w-40 rounded bg-secondary/50" />
            <div className="h-3 w-24 rounded bg-border/80" />
          </div>
        </div>
        <div className="flex-1 p-6" />
        <div className="h-16 border-t border-border bg-card" />
      </div>
    );
  }

  if (controller.isActiveConversationError || !conversation) {
    return (
      <div className="flex h-full flex-1 flex-col bg-background min-w-0">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-4 md:hidden">
          <button
            type="button"
            onClick={controller.handleBackToList}
            aria-label="Quay lại danh sách hội thoại"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-foreground hover:bg-background hover:text-primary cursor-pointer"
          >
            <ChevronLeftIcon className="w-5 h-5" />
          </button>
          <span className="text-sm font-semibold text-foreground">Hội thoại</span>
        </header>
        <div className="flex flex-1 items-center justify-center p-6">
          <ErrorState
            title="Không thể tải cuộc hội thoại"
            description="Hội thoại không tồn tại hoặc bạn không có quyền truy cập."
            onRetry={controller.handleRetryActiveConversation}
            secondaryAction={{
              label: 'Quay lại danh sách',
              onClick: controller.handleBackToList,
            }}
            className="w-full max-w-md"
          />
        </div>
      </div>
    );
  }

  const isClientConversation =
    conversation.type === 'SUPPORT' || conversation.type === 'ADMIN_OUTREACH';
  const isGroup = conversation.type === 'ADMIN_GROUP';
  const isDirectAdmin = conversation.type === 'ADMIN_DIRECT';
  const activeMembers = conversation.members.filter((m) => m.isActive);
  const peerAdmin = isDirectAdmin
    ? activeMembers.find((m) => m.userId !== controller.currentUserId)?.user
    : null;

  const headerTitle = isClientConversation
    ? conversation.client?.fullName || 'Người dùng'
    : isDirectAdmin
      ? peerAdmin?.fullName || conversation.subject
      : conversation.subject;

  const headerAvatarUrl = isClientConversation
    ? (conversation.client?.avatarUrl ?? null)
    : isDirectAdmin
      ? (peerAdmin?.avatarUrl ?? null)
      : (conversation.avatarUrl ?? null);

  const isPeerOnline = isClientConversation
    ? Boolean(conversation.client?.isOnline)
    : isDirectAdmin
      ? Boolean(peerAdmin?.isOnline)
      : false;

  const headerSubtitle = conversation.isLocked
    ? 'Hội thoại đã khóa · Chỉ xem lịch sử'
    : isGroup
      ? `${activeMembers.length} quản trị viên`
      : isClientConversation
        ? `${getSupportConversationTypeLabel(conversation.type)} · ${conversation.activeRequestCount} yêu cầu đang mở`
        : isPeerOnline
          ? 'Đang trực tuyến'
          : 'Quản trị viên';

  const initial = headerTitle.charAt(0).toUpperCase() || 'L';
  const isComposerLocked = conversation.isLocked || !conversation.canSendMessage;

  return (
    <div className="flex h-full flex-1 flex-col bg-background min-w-0">
      {/* Top Chat Header */}
      <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={controller.handleBackToList}
            aria-label="Quay lại danh sách hội thoại"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-foreground hover:bg-background hover:text-primary md:hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ChevronLeftIcon className="w-5 h-5" />
          </button>

          <div className="relative shrink-0">
            {headerAvatarUrl ? (
              <AppImage
                src={headerAvatarUrl}
                alt={headerTitle}
                rounded
                className="h-10 w-10 border border-border"
              />
            ) : (
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full border border-border text-sm font-bold ${
                  isGroup
                    ? 'bg-secondary text-primary-active'
                    : 'bg-background text-foreground'
                }`}
              >
                {isGroup ? (
                  <UsersIcon className="w-5 h-5" />
                ) : (
                  <span>{initial}</span>
                )}
              </div>
            )}
            {!isGroup && isPeerOnline && (
              <span
                title="Đang trực tuyến"
                className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card"
              />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-semibold text-foreground leading-tight">
                {headerTitle}
              </h2>
              {conversation.isLocked && (
                <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-[11px] font-semibold text-warning shrink-0">
                  <LockIcon className="w-3 h-3" />
                  Đã khóa
                </span>
              )}
            </div>
            <p className="truncate text-xs text-muted">{headerSubtitle}</p>
          </div>
        </div>

        {/* Top-right Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          {isGroup && (
            <div ref={settingsRef} className="relative">
              <button
                type="button"
                onClick={() => setIsSettingsOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={isSettingsOpen}
                aria-label="Cài đặt nhóm"
                title="Cài đặt nhóm"
                className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  isSettingsOpen
                    ? 'border-primary bg-secondary text-primary-active'
                    : 'border-border bg-card text-foreground hover:bg-background hover:text-primary'
                }`}
              >
                <SettingsIcon className="w-4 h-4" />
              </button>

              {isSettingsOpen && (
                <div
                  role="menu"
                  aria-label="Tùy chọn nhóm quản trị"
                  className="absolute right-0 top-full z-30 mt-1.5 w-56 rounded-xl border border-border bg-card p-1.5 shadow-lg"
                >
                  {conversation.status === 'ACTIVE' && !conversation.isLocked && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsSettingsOpen(false);
                        controller.handleOpenAddMemberModal(conversation.id);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-background hover:text-primary transition-colors cursor-pointer"
                    >
                      <UserPlusIcon className="w-4 h-4 text-primary shrink-0" />
                      <span>Thêm Admin</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsSettingsOpen(false);
                      controller.handleOpenRenameGroupModal(
                        conversation.subject,
                        conversation.avatarUrl,
                      );
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-background hover:text-primary transition-colors cursor-pointer"
                  >
                    <EditIcon className="w-4 h-4 text-primary shrink-0" />
                    <span>Đổi tên nhóm</span>
                  </button>

                  {controller.isPrimaryAdminOfActive && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsSettingsOpen(false);
                        controller.handleOpenTransferOwnerModal();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-background hover:text-primary transition-colors cursor-pointer"
                    >
                      <CrownIcon className="w-4 h-4 text-primary shrink-0" />
                      <span>Trao quyền trưởng nhóm</span>
                    </button>
                  )}

                  <div className="my-1 border-t border-border" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsSettingsOpen(false);
                      controller.handleOpenLeaveGroupConfirm();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-background hover:text-error transition-colors cursor-pointer"
                  >
                    <LogoutIcon className="w-4 h-4 text-muted shrink-0" />
                    <span>Rời nhóm</span>
                  </button>

                  {controller.isPrimaryAdminOfActive && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsSettingsOpen(false);
                        controller.handleOpenDissolveGroupConfirm();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-error hover:bg-error/10 transition-colors cursor-pointer"
                    >
                      <TrashIcon className="w-4 h-4 shrink-0" />
                      <span>Xóa nhóm</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={controller.handleToggleDetailPanel}
            aria-expanded={controller.isDetailPanelOpen}
            aria-label="Chi tiết"
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              controller.isDetailPanelOpen
                ? 'border-primary bg-secondary text-primary-active'
                : 'border-border bg-card text-foreground hover:bg-background hover:text-primary'
            }`}
          >
            <InfoIcon className="w-4 h-4" />
            <span className="hidden sm:inline">Chi tiết</span>
          </button>
        </div>
      </header>

      {/* Lock Banner if locked */}
      {isComposerLocked && (
        <div
          role="status"
          className="flex items-start gap-2.5 border-b border-warning/30 bg-warning/10 px-4 py-2.5 text-xs text-foreground shrink-0"
        >
          <LockIcon className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {conversation.lockReason ||
              'Tất cả yêu cầu hỗ trợ giữa quản trị viên và người dùng đã xử lý xong. Bạn chỉ có thể xem lại lịch sử tin nhắn, không thể gửi tin nhắn mới.'}
          </p>
        </div>
      )}

      {/* Messages Canvas */}
      <div
        tabIndex={0}
        aria-label="Danh sách tin nhắn hội thoại"
        className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-6 text-center bg-background min-h-0 focus-visible:outline-none"
      >
        <div className="max-w-md space-y-3 rounded-2xl border border-border bg-card p-6 shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
            {isComposerLocked ? (
              <LockIcon className="w-6 h-6" />
            ) : (
              <MessageSquareIcon className="w-6 h-6" />
            )}
          </div>
          <h3 className="text-sm font-semibold text-foreground">
            {isComposerLocked
              ? 'Hội thoại đang ở chế độ chỉ xem lịch sử'
              : 'Chưa có tin nhắn trong cuộc hội thoại này'}
          </h3>
          <p className="text-xs text-muted leading-relaxed">
            {isComposerLocked
              ? 'Khi có yêu cầu hỗ trợ mới được tiếp nhận hoặc mở lại xử lý, khung nhập tin nhắn sẽ tự động mở khóa trở lại.'
              : 'Không gian hội thoại và kiểm soát trạng thái đã sẵn sàng. Luồng gửi nhận tin nhắn thời gian thực sẽ được tích hợp ở giai đoạn tiếp theo.'}
          </p>
          {isClientConversation && conversation.requests.length > 0 && (
            <button
              type="button"
              onClick={controller.handleToggleDetailPanel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-primary hover:bg-secondary/50 transition-colors cursor-pointer"
            >
              <InfoIcon className="w-3.5 h-3.5" />
              <span>
                Xem {conversation.requests.length} yêu cầu hỗ trợ liên quan
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Detailed Message Input Bar */}
      <footer className="border-t border-border bg-card p-3 sm:p-4 shrink-0">
        <div className="mx-auto flex w-full max-w-4xl items-end gap-2">
          {/* Media Image Button */}
          <button
            type="button"
            disabled={isComposerLocked}
            onClick={() => controller.handlePendingMessagingAction('Gửi ảnh')}
            aria-label="Gửi hình ảnh"
            title={
              isComposerLocked
                ? 'Hội thoại đã khóa, không thể gửi ảnh'
                : 'Gửi hình ảnh'
            }
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              isComposerLocked
                ? 'border-border/50 bg-background text-muted/40 cursor-not-allowed'
                : 'border-border bg-background text-foreground hover:border-secondary-strong hover:bg-secondary/40 hover:text-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
            }`}
          >
            <ImageIcon className="w-5 h-5" />
          </button>

          {/* Media Video Button */}
          <button
            type="button"
            disabled={isComposerLocked}
            onClick={() => controller.handlePendingMessagingAction('Gửi video')}
            aria-label="Gửi video"
            title={
              isComposerLocked
                ? 'Hội thoại đã khóa, không thể gửi video'
                : 'Gửi video'
            }
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              isComposerLocked
                ? 'border-border/50 bg-background text-muted/40 cursor-not-allowed'
                : 'border-border bg-background text-foreground hover:border-secondary-strong hover:bg-secondary/40 hover:text-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
            }`}
          >
            <VideoIcon className="w-5 h-5" />
          </button>

          {/* Attach File Button */}
          <button
            type="button"
            disabled={isComposerLocked}
            onClick={() =>
              controller.handlePendingMessagingAction('Đính kèm tệp')
            }
            aria-label="Đính kèm tệp"
            title={
              isComposerLocked
                ? 'Hội thoại đã khóa, không thể đính kèm tệp'
                : 'Đính kèm tệp'
            }
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              isComposerLocked
                ? 'border-border/50 bg-background text-muted/40 cursor-not-allowed'
                : 'border-border bg-background text-foreground hover:border-secondary-strong hover:bg-secondary/40 hover:text-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
            }`}
          >
            <PaperclipIcon className="w-5 h-5" />
          </button>

          {/* Message Input */}
          <div className="relative flex-1 min-w-0">
            <textarea
              ref={textareaRef}
              rows={1}
              value={controller.composerText}
              onChange={(e) =>
                controller.handleComposerTextChange(e.target.value)
              }
              onKeyDown={controller.handleComposerKeyDown}
              disabled={isComposerLocked}
              placeholder={
                isComposerLocked
                  ? 'Hội thoại đã bị khóa do tất cả yêu cầu hỗ trợ đã hoàn tất...'
                  : `Nhập tin nhắn tới ${headerTitle}...`
              }
              aria-label="Nhập nội dung tin nhắn"
              className={`min-h-[44px] max-h-[120px] w-full resize-none rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed transition-colors block focus:outline-none ${
                isComposerLocked
                  ? 'border-border/60 bg-background/60 text-muted/60 placeholder:text-muted cursor-not-allowed'
                  : 'border-border bg-background text-foreground placeholder:text-muted focus:border-primary focus:bg-card focus:ring-2 focus:ring-primary/40'
              }`}
            />
          </div>

          {/* Send Button */}
          <button
            type="button"
            disabled={isComposerLocked}
            onClick={() =>
              controller.handlePendingMessagingAction('Gửi tin nhắn')
            }
            aria-label="Gửi tin nhắn"
            title={
              isComposerLocked
                ? 'Hội thoại đã khóa, không thể gửi tin nhắn'
                : 'Gửi tin nhắn'
            }
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
              isComposerLocked
                ? 'border border-border/50 bg-background text-muted/40 cursor-not-allowed'
                : 'bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-active cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
            }`}
          >
            <SendIcon className="w-5 h-5" />
          </button>
        </div>
      </footer>
    </div>
  );
};
