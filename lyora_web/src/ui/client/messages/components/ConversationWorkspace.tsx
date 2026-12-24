import React from 'react';
import { AppImage, Button, ErrorState, LoadingSpinner } from '@/core';
import { ChatComposerBar } from '@/ui/shared/ChatComposerBar';
import { ChatForwardMessageModal } from '@/ui/shared/ChatForwardMessageModal';
import { ChatAiSparkleIcon } from '@/ui/shared/ChatIcons';
import { ChatMediaLightboxModal } from '@/ui/shared/ChatMediaLightboxModal';
import { ChatMessageList } from '@/ui/shared/ChatMessageList';
import { ChatMessageReactionsModal } from '@/ui/shared/ChatMessageReactionsModal';
import { ChatMessageSummaryModal } from '@/ui/shared/ChatMessageSummaryModal';
import type { MessagesController } from '../messages.controller';
import {
  ArrowLeftIcon,
  BanIcon,
  InfoIcon,
  UsersIcon,
} from './ConversationIcons';

export interface ConversationWorkspaceProps {
  controller: MessagesController;
}

export const ConversationWorkspace: React.FC<ConversationWorkspaceProps> = ({
  controller,
}) => {
  const conversation = controller.activeConversation;
  const isLoading = controller.isLoadingActiveConversation;
  const isError = controller.isActiveConversationError;
  const onBackToList = controller.handleBackToList;
  const isInfoPanelOpen = controller.isInfoPanelOpen;
  const onToggleInfoPanel = controller.handleToggleInfoPanel;

  if (isLoading) {
    return (
      <div className="flex h-full flex-1 flex-col bg-background animate-pulse">
        <div className="h-16 border-b border-border bg-card p-4" />
        <div className="flex-1 p-6" />
      </div>
    );
  }

  if (isError || !conversation) {
    return (
      <div className="flex h-full flex-1 flex-col bg-background min-w-0">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-4 md:hidden">
          <button
            type="button"
            onClick={onBackToList}
            aria-label="Quay lại danh sách hội thoại"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-foreground hover:text-primary transition-colors cursor-pointer"
          >
            <ArrowLeftIcon className="h-6 w-6" />
          </button>
          <span className="text-sm font-semibold text-foreground">Hội thoại</span>
        </header>
        <div className="flex flex-1 items-center justify-center p-6">
          <ErrorState
            title="Không thể tải cuộc hội thoại"
            description="Cuộc hội thoại có thể không tồn tại hoặc kết nối tạm thời gián đoạn."
            onRetry={controller.handleRetryActiveConversation}
            secondaryAction={{
              label: 'Quay lại danh sách',
              onClick: onBackToList,
            }}
            className="w-full max-w-md"
          />
        </div>
      </div>
    );
  }

  const isGroup = conversation.type === 'GROUP';
  const initial = (conversation.title || 'L').charAt(0).toUpperCase();
  const directPartner = !isGroup
    ? conversation.members?.find((m) => m.userId !== controller.currentUser?.id)
        ?.user ?? conversation.members?.[0]?.user
    : null;
  const directPartnerId = directPartner?.id;
  const isDirectBlocked = !isGroup && controller.activeDirectBlockState.isBlocked;
  const isPartnerOnline = Boolean(!isDirectBlocked && directPartner?.isOnline);

  return (
    <div className="flex h-full flex-1 flex-col bg-background min-w-0">
      {/* Top Header */}
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4 z-10 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          {/* Mobile Back Button */}
          <button
            type="button"
            onClick={onBackToList}
            aria-label="Quay lại danh sách hội thoại"
            className="group min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-foreground hover:text-primary transition-colors cursor-pointer md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ArrowLeftIcon className="h-6 w-6" />
          </button>

          {!isGroup && directPartnerId ? (
            <button
              type="button"
              onClick={() => controller.handleOpenUserProfile(directPartnerId)}
              title={`Xem hồ sơ của ${conversation.title}`}
              className="group flex items-center gap-3 min-w-0 text-left cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <div className="relative shrink-0">
                {conversation.avatarUrl ? (
                  <AppImage
                    src={conversation.avatarUrl}
                    alt={conversation.title}
                    rounded
                    className="h-10 w-10 border border-border"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full border border-border font-bold text-sm bg-background text-foreground">
                    <span>{initial}</span>
                  </div>
                )}
                {isPartnerOnline && (
                  <span
                    title="Đang hoạt động"
                    className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card"
                  />
                )}
              </div>

              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-foreground group-hover:text-primary group-hover:underline leading-tight">
                  {conversation.title}
                </h2>
                <p className="text-xs text-muted">
                  {isPartnerOnline ? 'Đang hoạt động' : 'Hội thoại trực tiếp'}
                </p>
              </div>
            </button>
          ) : (
            <>
              <div className="relative shrink-0">
                {conversation.avatarUrl ? (
                  <AppImage
                    src={conversation.avatarUrl}
                    alt={conversation.title}
                    rounded
                    className="h-10 w-10 border border-border"
                  />
                ) : (
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full border border-border font-bold text-sm ${
                      isGroup
                        ? 'bg-secondary text-primary'
                        : 'bg-background text-foreground'
                    }`}
                  >
                    {isGroup ? (
                      <UsersIcon className="h-5 w-5" />
                    ) : (
                      <span>{initial}</span>
                    )}
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-foreground leading-tight">
                  {conversation.title}
                </h2>
                <p className="text-xs text-muted">
                  {isGroup
                    ? `${conversation.members?.length ?? 0} thành viên`
                    : 'Hội thoại trực tiếp'}
                </p>
              </div>
            </>
          )}
        </div>

        {/* Right Action: Toggle Info Panel */}
        {!conversation.id.startsWith('temp-') && (
          <button
            type="button"
            onClick={onToggleInfoPanel}
            aria-label={
              isInfoPanelOpen
                ? 'Đóng bảng thông tin'
                : 'Xem thông tin hội thoại'
            }
            className={`group min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              isInfoPanelOpen
                ? 'text-primary'
                : 'text-foreground hover:text-primary'
            }`}
          >
            <InfoIcon className="h-6 w-6" />
          </button>
        )}
      </header>

      {/* Main Workspace: Messages Display Area */}
      <ChatMessageList
        messages={controller.activeMessages}
        currentUserId={controller.currentUser?.id}
        showSenderMeta={isGroup}
        isLoading={controller.isLoadingMessages}
        isError={controller.isMessagesError}
        onRetry={controller.handleRetryMessages}
        hasMoreOlder={controller.hasMoreOlderMessages}
        isLoadingOlder={controller.isLoadingOlderMessages}
        onLoadOlder={controller.handleLoadOlderMessages}
        typingUsers={controller.typingUsers}
        isLocked={controller.isActiveChatLocked}
        blockedSenderIds={isGroup ? controller.blockedByMeUserIds : undefined}
        onOpenLightbox={controller.handleOpenLightbox}
        onOpenPost={controller.handleOpenPostFromMessage}
        onOpenUserProfile={controller.handleOpenUserProfile}
        onReplyMessage={
          controller.isActiveChatLocked ? undefined : controller.handleReplyMessage
        }
        onForwardMessage={controller.handleOpenForwardModal}
        onReactMessage={
          controller.isActiveChatLocked
            ? undefined
            : (msg, type) => void controller.handleReactMessage(msg, type)
        }
        onRemoveMessageReaction={
          controller.isActiveChatLocked
            ? undefined
            : (msg, type) =>
                void controller.handleRemoveMessageReaction(msg, type)
        }
        onOpenMessageReactions={controller.handleOpenMessageReactions}
        onRetryMessage={(msg) => void controller.handleRetryFailedMessage(msg)}
        onRemoveFailedMessage={controller.handleRemoveFailedMessage}
        messageSummaries={controller.activeMessageSummaries}
        onOpenMessageSummary={controller.handleOpenMessageSummary}
      />

      {controller.canShowSummarizeButton && (
        <div className="flex shrink-0 items-center justify-center border-t border-border/70 bg-card px-4 py-2">
          <button
            type="button"
            disabled={controller.isSummarizingMessages}
            onClick={() => void controller.handleSummarizeConversationMessages()}
            className="inline-flex items-center gap-2 rounded-full border border-secondary-strong/70 bg-secondary/60 px-4 py-1.5 text-xs font-semibold text-primary-active transition-colors hover:bg-secondary active:bg-secondary-strong/40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-60"
          >
            {controller.isSummarizingMessages ? (
              <>
                <LoadingSpinner size="sm" />
                <span>Đang tóm tắt tin nhắn...</span>
              </>
            ) : (
              <>
                <ChatAiSparkleIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span>Tóm tắt tin nhắn</span>
              </>
            )}
          </button>
        </div>
      )}

      {isDirectBlocked && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-error/25 bg-error/10 px-4 py-2.5 text-xs text-foreground"
        >
          <div className="flex items-center gap-2 min-w-0">
            <BanIcon className="h-4 w-4 shrink-0 text-error" />
            <p className="text-foreground leading-snug">
              {controller.activeDirectBlockState.blockReason ||
                'Không thể gửi tin nhắn trong cuộc trò chuyện này.'}
            </p>
          </div>
          {controller.activeDirectBlockState.isBlockedByMe && (
            <Button
              type="button"
              variant="outline"
              disabled={controller.blockFlow.isUnblocking}
              onClick={controller.handleRequestUnblockDirectPartner}
              className="h-8 shrink-0 px-3 py-1 text-xs bg-card"
            >
              Bỏ chặn
            </Button>
          )}
        </div>
      )}

      {/* Bottom Area: Unified Rounded Chat Composer */}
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
        disabled={controller.isActiveChatLocked}
        lockedPlaceholder={
          controller.activeDirectBlockState.blockReason ||
          'Không thể gửi tin nhắn trong cuộc hội thoại này...'
        }
        placeholder={`Nhắn tin tới ${conversation.title}...`}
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
        isLocked={controller.isActiveChatLocked}
        onClose={controller.handleCloseMessageReactions}
        onRemoveReaction={(msg, type) =>
          void controller.handleRemoveMessageReaction(msg, type)
        }
        onOpenUserProfile={controller.handleOpenUserProfile}
      />

      <ChatMessageSummaryModal
        isOpen={Boolean(controller.activeSummaryModal)}
        summary={controller.activeSummaryModal}
        conversationTitle={conversation.title}
        isGroup={isGroup}
        onClose={controller.handleCloseMessageSummary}
      />
    </div>
  );
};
