import React, { useState } from 'react';
import { AppImage, ErrorState } from '@/core';
import { getSupportConversationTypeLabel } from '@/features/support';
import { ChatComposerBar } from '@/ui/shared/ChatComposerBar';
import { ChatForwardMessageModal } from '@/ui/shared/ChatForwardMessageModal';
import { ChatSearchIcon } from '@/ui/shared/ChatIcons';
import { ChatMediaLightboxModal } from '@/ui/shared/ChatMediaLightboxModal';
import { ChatMessageList } from '@/ui/shared/ChatMessageList';
import { ChatMessageReactionsModal } from '@/ui/shared/ChatMessageReactionsModal';
import { ConversationMessageSearchBar } from '@/ui/shared/ConversationMessageSearchBar';
import type { MessagesController } from '../messages.controller';
import {
  ArrowLeftIcon,
  InfoIcon,
  LockIcon,
} from './ConversationIcons';

export interface SupportConversationWorkspaceProps {
  controller: MessagesController;
}

export const SupportConversationWorkspace: React.FC<
  SupportConversationWorkspaceProps
> = ({ controller }) => {
  const conversation = controller.activeSupportConversation;
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [jumpMessageId, setJumpMessageId] = useState<string | null>(null);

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

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsSearchOpen((prev) => !prev)}
            aria-label="Tìm kiếm tin nhắn trong hội thoại"
            title="Tìm kiếm tin nhắn"
            className={`group min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              isSearchOpen
                ? 'text-primary'
                : 'text-foreground hover:text-primary'
            }`}
          >
            <ChatSearchIcon className="h-5 w-5" />
          </button>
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
        </div>
      </header>

      <ConversationMessageSearchBar
        scope="SUPPORT"
        conversationId={conversation.id}
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectMessage={(msgId) => setJumpMessageId(msgId)}
      />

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

      {/* Messages Display Area */}
      <ChatMessageList
        messages={controller.activeMessages}
        currentUserId={controller.currentUser?.id}
        showSenderMeta={true}
        isLoading={controller.isLoadingMessages}
        isError={controller.isMessagesError}
        onRetry={controller.handleRetryMessages}
        hasMoreOlder={controller.hasMoreOlderMessages}
        isLoadingOlder={controller.isLoadingOlderMessages}
        onLoadOlder={controller.handleLoadOlderMessages}
        typingUsers={controller.typingUsers}
        isLocked={isLocked}
        externalJumpMessageId={jumpMessageId}
        onExternalJumpHandled={() => setJumpMessageId(null)}
        emptyTitle={
          isLocked
            ? 'Hội thoại hỗ trợ đã khóa'
            : 'Chưa có tin nhắn hỗ trợ nào'
        }
        emptyDescription={
          isLocked
            ? 'Khi bạn gửi yêu cầu hỗ trợ mới cho quản trị viên này và được tiếp nhận, kênh hội thoại sẽ tự động mở khóa trở lại.'
            : 'Kênh hỗ trợ giữa bạn và Quản trị viên đã sẵn sàng. Hãy gửi tin nhắn, hình ảnh, video, bản ghi âm hoặc chia sẻ bài viết cần hỗ trợ.'
        }
        onOpenLightbox={controller.handleOpenLightbox}
        onOpenPost={controller.handleOpenPostFromMessage}
        onReplyMessage={controller.handleReplyMessage}
        onForwardMessage={controller.handleOpenForwardModal}
        onReactMessage={
          isLocked
            ? undefined
            : (msg, type) => void controller.handleReactMessage(msg, type)
        }
        onRemoveMessageReaction={
          isLocked
            ? undefined
            : (msg, type) =>
                void controller.handleRemoveMessageReaction(msg, type)
        }
        onOpenMessageReactions={controller.handleOpenMessageReactions}
        onRetryMessage={(msg) => void controller.handleRetryFailedMessage(msg)}
        onRemoveFailedMessage={controller.handleRemoveFailedMessage}
        onRecallMessage={(msg) => void controller.handleRecallMessage(msg)}
      />

      {/* Unified Rounded Composer */}
      <ChatComposerBar
        text={controller.composerText}
        onTextChange={controller.handleComposerTextChange}
        onKeyDown={controller.handleComposerKeyDown}
        onSend={() => void controller.handleSendMessage()}
        pendingFiles={controller.pendingFiles}
        onPickFiles={controller.handlePickFiles}
        onRemovePendingFile={controller.handleRemovePendingFile}
        recordedAudio={controller.recordedAudio}
        onClearRecordedAudio={controller.handleClearRecordedAudio}
        isRecordingAudio={controller.isRecordingAudio}
        recordingDuration={controller.recordingDuration}
        recordingLevels={controller.recordingLevels}
        onStartRecording={() => void controller.handleStartRecording()}
        onStopRecording={controller.handleStopRecording}
        onCancelRecording={controller.handleCancelRecording}
        pendingPost={controller.pendingPost}
        onSelectPost={controller.handleSelectPost}
        onClearPendingPost={controller.handleClearPendingPost}
        replyingMessage={controller.replyingMessage}
        onCancelReply={controller.handleCancelReply}
        isSending={controller.isSendingMessage}
        disabled={isLocked}
        lockedPlaceholder="Hội thoại đã khóa do các yêu cầu hỗ trợ đã hoàn tất..."
        placeholder="Nhập tin nhắn gửi tới Quản trị viên..."
      />

      <ChatMediaLightboxModal
        lightbox={controller.lightbox}
        onClose={controller.handleCloseLightbox}
        onPrev={controller.handlePrevLightbox}
        onNext={controller.handleNextLightbox}
      />

      <ChatForwardMessageModal
        isOpen={Boolean(controller.forwardingMessage)}
        message={controller.forwardingMessage}
        targets={controller.forwardTargets}
        extraTargets={controller.extraForwardTargets}
        extraSectionTitle="Bạn bè chưa có hội thoại"
        searchValue={controller.forwardSearch}
        onSearchChange={controller.handleForwardSearchChange}
        isLoadingExtra={controller.isLoadingExtraForwardTargets}
        hasMoreExtra={controller.hasMoreExtraForwardTargets}
        isFetchingMoreExtra={controller.isFetchingMoreExtraForwardTargets}
        onLoadMoreExtra={controller.handleLoadMoreExtraForwardTargets}
        onClose={controller.handleCloseForwardModal}
        onForwardToTarget={controller.handleForwardMessageToTarget}
      />

      <ChatMessageReactionsModal
        isOpen={Boolean(controller.reactionsModalMessage)}
        message={controller.reactionsModalMessage}
        currentUserId={controller.currentUser?.id}
        isLocked={isLocked}
        onClose={controller.handleCloseMessageReactions}
        onRemoveReaction={(msg, type) =>
          void controller.handleRemoveMessageReaction(msg, type)
        }
      />
    </div>
  );
};
