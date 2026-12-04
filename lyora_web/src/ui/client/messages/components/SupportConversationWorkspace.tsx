import React, { useEffect, useRef } from 'react';
import { AppImage, ErrorState } from '@/core';
import { getSupportConversationTypeLabel } from '@/features/support';
import type { MessagesController } from '../messages.controller';
import {
  ArrowLeftIcon,
  ChatOutlineIcon,
  ImageIcon,
  InfoIcon,
  LockIcon,
  PaperclipIcon,
  SendIcon,
  VideoIcon,
} from './ConversationIcons';

export interface SupportConversationWorkspaceProps {
  controller: MessagesController;
}

export const SupportConversationWorkspace: React.FC<
  SupportConversationWorkspaceProps
> = ({ controller }) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const conversation = controller.activeSupportConversation;

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = `${Math.min(
      textareaRef.current.scrollHeight,
      120,
    )}px`;
  }, [controller.composerText]);

  if (controller.isLoadingActiveSupportConversation) {
    return (
      <div className="flex h-full flex-1 flex-col bg-background animate-pulse">
        <div className="h-16 border-b border-border bg-card p-4" />
        <div className="flex-1 p-6" />
      </div>
    );
  }

  if (controller.isActiveSupportConversationError || !conversation) {
    return (
      <div className="flex h-full flex-1 flex-col bg-background min-w-0">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-4 md:hidden">
          <button
            type="button"
            onClick={controller.handleBackToList}
            aria-label="Quay lại danh sách hội thoại"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-foreground hover:text-primary transition-colors cursor-pointer"
          >
            <ArrowLeftIcon className="h-6 w-6" />
          </button>
          <span className="text-sm font-semibold text-foreground">
            Hội thoại hỗ trợ
          </span>
        </header>
        <div className="flex flex-1 items-center justify-center p-6">
          <ErrorState
            title="Không thể tải hội thoại hỗ trợ"
            description="Hội thoại không tồn tại hoặc bạn không có quyền truy cập."
            onRetry={controller.handleRetryActiveSupportConversation}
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

  const adminName =
    conversation.primaryAdmin?.fullName || 'Đội ngũ Quản trị viên Lyora';
  const adminAvatar = conversation.primaryAdmin?.avatarUrl ?? null;
  const initial = adminName.charAt(0).toUpperCase();
  const isLocked = conversation.isLocked || !conversation.canSendMessage;

  return (
    <div className="flex h-full flex-1 flex-col bg-background min-w-0">
      {/* Top Header */}
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4 z-10 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={controller.handleBackToList}
            aria-label="Quay lại danh sách hội thoại"
            className="group min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-foreground hover:text-primary transition-colors cursor-pointer md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ArrowLeftIcon className="h-6 w-6" />
          </button>

          <div className="relative shrink-0">
            {adminAvatar ? (
              <AppImage
                src={adminAvatar}
                alt={adminName}
                rounded
                className="h-10 w-10 border border-border"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-secondary text-sm font-bold text-primary-active">
                {initial}
              </div>
            )}
            {conversation.primaryAdmin?.isOnline && (
              <span
                title="Đang trực tuyến"
                className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card"
              />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-semibold text-foreground leading-tight">
                {adminName}
              </h2>
              <span className="inline-flex shrink-0 items-center rounded-full border border-secondary-strong bg-secondary/50 px-2 py-0.5 text-[10px] font-semibold text-primary-active">
                {getSupportConversationTypeLabel(conversation.type)}
              </span>
              {isLocked && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-warning/35 bg-warning/10 px-2 py-0.5 text-[10px] font-semibold text-warning">
                  <LockIcon className="h-3 w-3" />
                  Đã khóa
                </span>
              )}
            </div>
            <p className="truncate text-xs text-muted">
              {isLocked
                ? 'Đã xử lý xong yêu cầu · Chỉ xem lịch sử'
                : conversation.subject}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={controller.handleToggleInfoPanel}
          aria-label={
            controller.isInfoPanelOpen
              ? 'Đóng chi tiết hội thoại'
              : 'Xem chi tiết hội thoại'
          }
          className={`group min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
            controller.isInfoPanelOpen
              ? 'text-primary'
              : 'text-foreground hover:text-primary'
          }`}
        >
          <InfoIcon className="h-6 w-6" />
        </button>
      </header>

      {/* Lock Banner */}
      {isLocked && (
        <div
          role="status"
          className="flex items-start gap-2.5 border-b border-warning/30 bg-warning/10 px-4 py-2.5 text-xs text-foreground shrink-0"
        >
          <LockIcon className="h-4 w-4 text-warning shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {conversation.lockReason ||
              'Tất cả yêu cầu hỗ trợ liên quan đã được xử lý xong. Hội thoại bị khóa gửi tin nhắn mới và chỉ cho phép xem lại lịch sử.'}
          </p>
        </div>
      )}

      {/* Messages Canvas */}
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center bg-background min-h-0">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-primary mb-3 shadow-xs">
          {isLocked ? (
            <LockIcon className="h-6 w-6" />
          ) : (
            <ChatOutlineIcon className="h-7 w-7" />
          )}
        </div>
        <h4 className="text-sm font-semibold text-foreground">
          {isLocked
            ? 'Hội thoại hỗ trợ đã khóa'
            : 'Chưa có tin nhắn hỗ trợ nào'}
        </h4>
        <p className="mt-1 text-xs text-muted max-w-sm leading-relaxed">
          {isLocked
            ? 'Khi bạn gửi yêu cầu hỗ trợ mới cho quản trị viên này và được tiếp nhận, kênh hội thoại sẽ tự động mở khóa trở lại.'
            : 'Kênh hỗ trợ giữa bạn và Quản trị viên đã sẵn sàng. Tính năng gửi và nhận tin nhắn thời gian thực sẽ được tích hợp trong giai đoạn tiếp theo.'}
        </p>
      </div>

      {/* Composer */}
      <footer className="border-t border-border bg-card p-3 sm:p-4 shrink-0">
        <div className="flex items-end gap-2 max-w-4xl mx-auto w-full">
          <button
            type="button"
            disabled
            aria-label="Gửi hình ảnh"
            title={
              isLocked
                ? 'Hội thoại đã khóa, không thể gửi ảnh'
                : 'Tính năng gửi media đang phát triển'
            }
            className="min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-xl text-muted/40 cursor-not-allowed border border-border/40 bg-background"
          >
            <ImageIcon className="h-5 w-5" />
          </button>

          <button
            type="button"
            disabled
            aria-label="Gửi video"
            title={
              isLocked
                ? 'Hội thoại đã khóa, không thể gửi video'
                : 'Tính năng gửi media đang phát triển'
            }
            className="min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-xl text-muted/40 cursor-not-allowed border border-border/40 bg-background"
          >
            <VideoIcon className="h-5 w-5" />
          </button>

          <button
            type="button"
            disabled
            aria-label="Đính kèm tệp"
            title={
              isLocked
                ? 'Hội thoại đã khóa, không thể đính kèm tệp'
                : 'Tính năng đính kèm tệp đang phát triển'
            }
            className="min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-xl text-muted/40 cursor-not-allowed border border-border/40 bg-background"
          >
            <PaperclipIcon className="h-5 w-5" />
          </button>

          <div className="relative flex-1 min-w-0">
            <textarea
              ref={textareaRef}
              rows={1}
              value={controller.composerText}
              onChange={(e) =>
                controller.handleComposerTextChange(e.target.value)
              }
              onKeyDown={controller.handleComposerKeyDown}
              disabled
              placeholder={
                isLocked
                  ? 'Hội thoại đã khóa do các yêu cầu hỗ trợ đã hoàn tất...'
                  : 'Tính năng gửi tin nhắn đang phát triển...'
              }
              aria-label="Nội dung tin nhắn hỗ trợ"
              className="min-h-[44px] max-h-[120px] w-full resize-none rounded-xl border border-border/60 bg-background/60 px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted cursor-not-allowed focus:outline-none leading-relaxed transition-colors block"
            />
          </div>

          <button
            type="button"
            disabled
            aria-label="Gửi tin nhắn"
            title={
              isLocked
                ? 'Hội thoại đã khóa'
                : 'Tính năng gửi tin nhắn đang phát triển'
            }
            className="min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-xl text-muted/40 cursor-not-allowed bg-background border border-border/40"
          >
            <SendIcon className="h-5 w-5" />
          </button>
        </div>
      </footer>
    </div>
  );
};
