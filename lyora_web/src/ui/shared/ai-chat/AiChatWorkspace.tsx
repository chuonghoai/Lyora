import React from 'react';
import { ErrorState } from '@/core';
import webIconSymbol from '@/core/assets/web_icon_symbol.svg';
import type { ChatMessage } from '@/features/messages';
import { ChatComposerBar } from '../ChatComposerBar';
import { ChatMediaLightboxModal } from '../ChatMediaLightboxModal';
import { ChatMessageList } from '../ChatMessageList';
import { AiStreamingBubble } from './AiStreamingBubble';
import type { AiRealtimeChatController } from './useAiRealtimeChat';

export interface AiChatWorkspaceProps {
  chat: AiRealtimeChatController;
  roleVariant: 'CLIENT' | 'ADMIN';
  isInfoPanelOpen: boolean;
  onToggleInfoPanel: () => void;
  onBackToList: () => void;
  onOpenPost: (postId: string) => void;
  onForwardMessage?: (message: ChatMessage) => void;
}

export const AiChatWorkspace: React.FC<AiChatWorkspaceProps> = ({
  chat,
  roleVariant,
  isInfoPanelOpen,
  onToggleInfoPanel,
  onBackToList,
  onOpenPost,
  onForwardMessage,
}) => {
  const roleLabel =
    chat.conversation?.assistantRoleLabel ||
    (roleVariant === 'ADMIN' ? 'Trợ lý Quản trị' : 'Trợ lý Lyora');
  const isAvailable = chat.conversation?.isAiAvailable ?? true;
  const quickPrompts = chat.conversation?.quickPrompts ?? [];

  if (chat.isConversationError && !chat.conversation) {
    return (
      <div className="flex h-full flex-1 flex-col bg-background min-w-0">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-4 md:hidden">
          <button
            type="button"
            onClick={onBackToList}
            aria-label="Quay lại danh sách hội thoại"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-foreground hover:text-primary transition-colors cursor-pointer"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-5 w-5"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>
          <span className="text-sm font-semibold text-foreground">Lyora AI</span>
        </header>
        <div className="flex flex-1 items-center justify-center p-6">
          <ErrorState
            title="Không thể kết nối tới Lyora AI"
            description="Kết nối tạm thời bị gián đoạn. Bạn vui lòng thử tải lại kênh trợ lý."
            onRetry={chat.handleRetryConversation}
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

  return (
    <div className="flex h-full flex-1 flex-col bg-background min-w-0">
      {/* Header */}
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4 z-10 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToList}
            aria-label="Quay lại danh sách hội thoại"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-foreground hover:text-primary transition-colors cursor-pointer md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-5 w-5"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>

          <div className="relative shrink-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-secondary-strong/80 bg-secondary p-2">
              <img
                src={webIconSymbol}
                alt=""
                aria-hidden="true"
                className="h-full w-full"
              />
            </div>
            <span
              title={isAvailable ? 'Sẵn sàng hỗ trợ' : 'Chưa khả dụng'}
              className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-card ${
                isAvailable ? 'bg-success' : 'bg-muted'
              }`}
            />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-semibold text-foreground leading-tight">
                Lyora AI
              </h2>
              <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary-active border border-secondary-strong/50">
                {roleLabel}
              </span>
            </div>
            <p className="truncate text-xs text-muted">
              {!isAvailable
                ? 'Trợ lý tạm thời chưa khả dụng'
                : chat.isStreaming
                  ? 'Đang phản hồi...'
                  : roleVariant === 'ADMIN'
                    ? 'Hỗ trợ nghiệp vụ quản trị & thao tác nền tảng Lyora'
                    : 'Hỗ trợ thao tác, hướng dẫn & bài viết trên nền tảng Lyora'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleInfoPanel}
          aria-expanded={isInfoPanelOpen}
          aria-label={
            isInfoPanelOpen
              ? 'Đóng bảng thông tin Lyora AI'
              : 'Xem thông tin Lyora AI'
          }
          className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
            isInfoPanelOpen
              ? 'text-primary'
              : 'text-foreground hover:text-primary'
          }`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-6 w-6"
          >
            <circle cx="12" cy="12" r="9" />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 16v-4m0-4h.01"
            />
          </svg>
        </button>
      </header>

      {/* Vùng hiển thị tin nhắn + Empty state gợi ý nhanh */}
      <ChatMessageList
        messages={chat.messages}
        currentUserId={chat.currentUser?.id}
        showSenderMeta={true}
        isLoading={chat.isLoadingMessages}
        isError={chat.isMessagesError}
        onRetry={chat.handleRetryMessages}
        hasMoreOlder={chat.hasMoreOlderMessages}
        isLoadingOlder={chat.isLoadingOlderMessages}
        onLoadOlder={chat.handleLoadOlderMessages}
        emptyTitle="Xin chào! Mình là Lyora AI"
        emptyDescription={
          roleVariant === 'ADMIN'
            ? 'Mình hỗ trợ hướng dẫn toàn bộ 10 phân hệ quản trị (Bảng điều khiển, Người dùng, Bài viết & Hashtag, Hội nhóm 5 tab, Hỗ trợ, Tin nhắn, Báo cáo & Kiểm duyệt, Quản lý AI, Báo cáo & Phân tích, Cài đặt hệ thống), Hồ sơ quản trị viên và phân tích ảnh, tin nhắn thoại hoặc bài viết Lyora bạn gửi vào đây.'
            : 'Mình hỗ trợ hướng dẫn cách sử dụng web Lyora (đăng bài, lưu bài viết, tìm bạn quanh đây, hội nhóm, chặn, báo cáo & cảnh cáo vi phạm, nhắn tin kèm cảm xúc/tóm tắt AI, bảo mật tài khoản, khiếu nại, hỗ trợ) và phân tích ảnh chụp màn hình, tin nhắn thoại hoặc bài viết Lyora bạn chia sẻ.'
        }
        emptyExtra={
          quickPrompts.length > 0 ? (
            <div className="pt-2 space-y-2 text-left">
              <p className="text-[11px] font-semibold text-muted text-center">
                Câu hỏi gợi ý nhanh
              </p>
              <div className="grid grid-cols-1 gap-2">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={!isAvailable || chat.isStreaming}
                    onClick={() => void chat.handleSendMessage(prompt)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-left text-xs font-medium text-foreground hover:border-secondary-strong hover:bg-secondary/40 hover:text-primary-active transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : undefined
        }
        bottomContent={
          <AiStreamingBubble
            streamState={chat.streamState}
            onStopStreaming={() => void chat.handleStopStreaming()}
            onRetryStream={() => void chat.handleRetryStream()}
          />
        }
        autoScrollTrigger={
          chat.streamState.phase === 'IDLE'
            ? 0
            : `${chat.streamState.phase}-${chat.streamState.text.length}`
        }
        onOpenLightbox={chat.handleOpenLightbox}
        onOpenPost={onOpenPost}
        onReplyMessage={chat.handleReplyMessage}
        onForwardMessage={onForwardMessage}
        onRetryMessage={(msg) => void chat.handleRetryFailedMessage(msg)}
        onRemoveFailedMessage={chat.handleRemoveFailedMessage}
      />

      {/* Khung soạn thảo hợp nhất (ẩn nút Video, hỗ trợ nút Dừng tạo) */}
      <ChatComposerBar
        text={chat.composerText}
        onTextChange={chat.setComposerText}
        onKeyDown={chat.handleComposerKeyDown}
        onSend={() => void chat.handleSendMessage()}
        pendingFiles={chat.pendingFiles}
        onPickFiles={chat.handlePickFiles}
        onRemovePendingFile={chat.handleRemovePendingFile}
        recordedAudio={chat.recordedAudio}
        onClearRecordedAudio={chat.handleClearRecordedAudio}
        isRecordingAudio={chat.isRecordingAudio}
        recordingDuration={chat.recordingDuration}
        recordingLevels={chat.recordingLevels}
        onStartRecording={() => void chat.handleStartRecording()}
        onStopRecording={chat.handleStopRecording}
        onCancelRecording={chat.handleCancelRecording}
        pendingPost={chat.pendingPost}
        onSelectPost={chat.handleSelectPost}
        onClearPendingPost={chat.handleClearPendingPost}
        replyingMessage={chat.replyingMessage}
        onCancelReply={chat.handleCancelReply}
        isSending={chat.isSendingMessage}
        isStreaming={chat.isStreaming}
        onStopStreaming={() => void chat.handleStopStreaming()}
        showVideoButton={false}
        disabled={!isAvailable}
        lockedPlaceholder="Trợ lý Lyora AI hiện tạm thời chưa khả dụng..."
        placeholder="Hỏi Lyora AI về cách sử dụng web Lyora... (Enter để gửi)"
      />

      <ChatMediaLightboxModal
        lightbox={chat.lightbox}
        onClose={chat.handleCloseLightbox}
        onPrev={chat.handlePrevLightbox}
        onNext={chat.handleNextLightbox}
      />
    </div>
  );
};
