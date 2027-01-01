import React, { useRef, useState } from 'react';
import { AppImage, LoadingSpinner, toast, useClickOutside } from '@/core';
import webIconSymbol from '@/core/assets/web_icon_symbol.svg';
import type { ChatMessage, MessageReactionType } from '@/features/messages';
import { ChatAudioPlayer } from './ChatAudioPlayer';
import { ChatMessageReactionBar } from './ChatMessageReactionBar';
import {
  ChatBanIcon,
  ChatCopyIcon,
  ChatDownloadIcon,
  ChatEyeIcon,
  ChatEyeOffIcon,
  ChatFileIcon,
  ChatForwardIcon,
  ChatMoreIcon,
  ChatPlayIcon,
  ChatRefreshIcon,
  ChatReplyIcon,
  ChatTrashIcon,
  ChatUndoIcon,
} from './ChatIcons';
import type { ChatMediaLightboxItem } from './ChatMediaLightboxModal';
import { ChatPostEmbedCard } from './ChatPostEmbedCard';
import { ChatReplyPreviewBlock } from './ChatReplyPreviewBlock';
import {
  copyTextToClipboard,
  downloadChatAttachment,
  formatChatFileSize,
  getCopyableMessageText,
} from './chatMessageHelpers';

export interface ChatMessageBubbleProps {
  message: ChatMessage;
  currentUserId?: string | null;
  isOutgoing: boolean;
  showSenderMeta: boolean;
  showTimestamp?: boolean;
  isHighlighted?: boolean;
  isLocked?: boolean;
  isSenderBlockedByMe?: boolean;
  isReplySenderBlockedByMe?: boolean;
  onOpenLightbox?: (items: ChatMediaLightboxItem[], index: number) => void;
  onOpenPost?: (postId: string) => void;
  onOpenUserProfile?: (userId: string) => void;
  onReplyMessage?: (message: ChatMessage) => void;
  onForwardMessage?: (message: ChatMessage) => void;
  onReactMessage?: (message: ChatMessage, type: MessageReactionType) => void;
  onRemoveMessageReaction?: (
    message: ChatMessage,
    type?: MessageReactionType,
  ) => void;
  onOpenMessageReactions?: (message: ChatMessage) => void;
  onRetryMessage?: (message: ChatMessage) => void;
  onRemoveFailedMessage?: (message: ChatMessage) => void;
  onRecallMessage?: (message: ChatMessage) => void;
  onJumpToMessage?: (messageId: string) => void;
}

function formatMessageTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

export const ChatMessageBubble: React.FC<ChatMessageBubbleProps> = ({
  message,
  currentUserId,
  isOutgoing,
  showSenderMeta,
  showTimestamp = true,
  isHighlighted = false,
  isLocked = false,
  isSenderBlockedByMe = false,
  isReplySenderBlockedByMe = false,
  onOpenLightbox,
  onOpenPost,
  onOpenUserProfile,
  onReplyMessage,
  onForwardMessage,
  onReactMessage,
  onRemoveMessageReaction,
  onOpenMessageReactions,
  onRetryMessage,
  onRemoveFailedMessage,
  onRecallMessage,
  onJumpToMessage,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isRevealedBlocked, setIsRevealedBlocked] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const isMaskedBlockedMessage =
    !isOutgoing && isSenderBlockedByMe && !isRevealedBlocked;

  useClickOutside(menuContainerRef, () => {
    if (isMenuOpen) {
      setIsMenuOpen(false);
    }
  });

  const senderName = message.sender?.fullName || 'Người dùng Lyora';
  const senderAvatar = message.sender?.avatarUrl ?? null;
  const senderInitial = senderName.charAt(0).toUpperCase() || 'L';
  const timeFormatted = formatMessageTime(message.createdAt);
  const textContent = message.content?.trim() ?? '';
  const attachments = message.attachments ?? [];

  const isSending = message.deliveryStatus === 'SENDING';
  const isFailed = message.deliveryStatus === 'FAILED';
  const isRecalled = Boolean(message.isRecalled);
  const canInteract = !isSending && !isFailed && !isRecalled;
  const isAiMessage = Boolean(message.isAiAssistant);
  const canRecall =
    canInteract &&
    isOutgoing &&
    !isAiMessage &&
    message.type !== 'SYSTEM' &&
    !message.id.startsWith('temp-') &&
    Boolean(onRecallMessage);
  const hasMessageReactions = (message.reactions?.totalCount ?? 0) > 0;
  const canReactMessage =
    canInteract &&
    !isLocked &&
    !isAiMessage &&
    !isMaskedBlockedMessage &&
    !message.id.startsWith('temp-') &&
    Boolean(onReactMessage);
  const showReactionBar =
    canInteract &&
    !isAiMessage &&
    !isMaskedBlockedMessage &&
    (hasMessageReactions || canReactMessage);

  const copyableText = getCopyableMessageText(message);
  const downloadableAttachments = attachments.filter(
    (att) =>
      Boolean(att.url) &&
      !att.url.startsWith('blob:') &&
      (att.type === 'IMAGE' ||
        att.type === 'VIDEO' ||
        att.type === 'AUDIO' ||
        att.type === 'FILE'),
  );
  const hasMoreOptions =
    Boolean(copyableText) || downloadableAttachments.length > 0 || canRecall;

  const handleCopy = async () => {
    setIsMenuOpen(false);
    if (!copyableText) return;
    const copied = await copyTextToClipboard(copyableText);
    if (copied) {
      toast.success('Đã sao chép nội dung tin nhắn');
    } else {
      toast.error('Không thể sao chép nội dung tin nhắn');
    }
  };

  const handleDownload = async () => {
    setIsMenuOpen(false);
    if (downloadableAttachments.length === 0 || isDownloading) return;
    setIsDownloading(true);
    try {
      for (const att of downloadableAttachments) {
        await downloadChatAttachment(att);
      }
      toast.success(
        downloadableAttachments.length > 1
          ? `Đang tải xuống ${downloadableAttachments.length} tệp`
          : 'Đang tải xuống tệp đính kèm',
      );
    } catch {
      toast.error('Không thể tải xuống tệp đính kèm');
    } finally {
      setIsDownloading(false);
    }
  };

  const renderReplyQuote = () => {
    const reply = message.replyTo;
    if (isRecalled || !reply) return null;

    if (isReplySenderBlockedByMe) {
      return (
        <div
          className={`mb-1 flex max-w-full flex-col rounded-2xl border border-dashed border-border bg-background/80 px-3 py-2 text-xs italic text-muted ${
            isOutgoing ? 'items-end text-right' : 'items-start text-left'
          }`}
        >
          <span>Tin nhắn từ người bạn đã chặn</span>
        </div>
      );
    }

    return (
      <button
        type="button"
        disabled={reply.isDeleted || reply.isRecalled}
        onClick={() =>
          !reply.isDeleted && !reply.isRecalled && onJumpToMessage?.(reply.id)
        }
        className={`mb-1 flex max-w-full flex-col rounded-2xl border border-foreground/15 bg-foreground/10 px-3 py-2.5 transition-colors ${
          reply.isDeleted || reply.isRecalled
            ? 'cursor-default opacity-75'
            : 'cursor-pointer hover:bg-foreground/15'
        } ${isOutgoing ? 'items-end border-r-2 border-r-primary text-right' : 'items-start border-l-2 border-l-primary text-left'}`}
      >
        <ChatReplyPreviewBlock
          senderName={reply.senderName}
          type={reply.type}
          content={reply.content ?? ''}
          attachments={reply.isDeleted || reply.isRecalled ? [] : (reply.attachments ?? [])}
          sharedPost={reply.isDeleted || reply.isRecalled ? null : reply.sharedPost}
          isDeleted={reply.isDeleted}
          isRecalled={reply.isRecalled}
          variant="bubble"
          isOutgoing={isOutgoing}
        />
      </button>
    );
  };

  const renderBubbleContent = () => {
    const bubbleTone = isOutgoing
      ? 'rounded-2xl rounded-br-sm bg-primary text-on-primary shadow-xs'
      : 'rounded-2xl rounded-bl-sm border border-border bg-card text-foreground shadow-xs';
    const stackAlign = isOutgoing ? 'items-end' : 'items-start';

    if (isRecalled) {
      return (
        <div
          className={`max-w-full px-4 py-2.5 text-sm italic rounded-2xl border border-dashed border-border bg-background/70 text-muted ${
            isOutgoing ? 'rounded-br-sm' : 'rounded-bl-sm'
          }`}
        >
          Tin nhắn đã được thu hồi
        </div>
      );
    }

    if (message.type === 'IMAGE') {
      const imageItems = attachments.filter((a) => a.type === 'IMAGE');
      const imageLightboxItems: ChatMediaLightboxItem[] = imageItems.map((img) => ({
        ...img,
        senderName,
        senderAvatarUrl: senderAvatar,
        createdAt: message.createdAt,
      }));
      return (
        <div className={`flex max-w-full flex-col space-y-1.5 ${stackAlign}`}>
          {imageItems.length > 0 && (
            <div
              className={`grid max-w-full gap-1.5 overflow-hidden rounded-2xl ${
                imageItems.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
              }`}
            >
              {imageItems.map((img, idx) => (
                <button
                  key={img.id || `${img.url}-${idx}`}
                  type="button"
                  disabled={isSending}
                  onClick={() => onOpenLightbox?.(imageLightboxItems, idx)}
                  aria-label={`Xem phóng to ${img.fileName || 'hình ảnh'}`}
                  className={`relative block overflow-hidden rounded-xl border border-border bg-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    isSending ? 'cursor-wait' : 'cursor-pointer'
                  } ${
                    imageItems.length === 1
                      ? 'max-h-72 w-full max-w-[260px] sm:max-w-[320px]'
                      : 'aspect-square w-28 sm:w-36'
                  }`}
                >
                  <AppImage
                    src={img.url}
                    alt={img.fileName || 'Hình ảnh trong tin nhắn'}
                    objectFit="contain"
                    className={`block w-full object-contain rounded-none ${
                      imageItems.length === 1 ? 'h-auto max-h-72' : 'h-full'
                    }`}
                  />
                </button>
              ))}
            </div>
          )}

          {textContent && (
            <div
              className={`max-w-full px-3.5 py-2 text-sm leading-relaxed [overflow-wrap:anywhere] break-words whitespace-pre-wrap ${bubbleTone}`}
            >
              {textContent}
            </div>
          )}
        </div>
      );
    }

    if (message.type === 'VIDEO') {
      const videoItems = attachments.filter((a) => a.type === 'VIDEO');
      const videoLightboxItems: ChatMediaLightboxItem[] = videoItems.map((vid) => ({
        ...vid,
        senderName,
        senderAvatarUrl: senderAvatar,
        createdAt: message.createdAt,
      }));
      return (
        <div className={`flex max-w-full flex-col space-y-1.5 ${stackAlign}`}>
          {videoItems.map((vid, idx) => (
            <button
              key={vid.id || `${vid.url}-${idx}`}
              type="button"
              disabled={isSending}
              onClick={() => onOpenLightbox?.(videoLightboxItems, idx)}
              aria-label={`Xem video ${vid.fileName || 'trong tin nhắn'}`}
              className={`group relative w-full max-w-[280px] sm:max-w-[340px] overflow-hidden rounded-2xl border border-border bg-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                isSending ? 'cursor-wait' : 'cursor-pointer'
              }`}
            >
              <video
                src={vid.url}
                muted
                playsInline
                preload="metadata"
                className="block w-full max-h-64 object-contain bg-foreground pointer-events-none"
              />
              <span className="absolute inset-0 flex items-center justify-center bg-foreground/20 group-hover:bg-foreground/30 transition-colors">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-foreground/65 text-card shadow-md">
                  <ChatPlayIcon className="h-5 w-5 translate-x-0.5" />
                </span>
              </span>
              <span className="absolute bottom-2 left-2 rounded-md bg-foreground/65 px-1.5 py-0.5 text-[10px] font-semibold text-card">
                Video
              </span>
            </button>
          ))}
          {textContent && (
            <div
              className={`max-w-full px-3.5 py-2 text-sm leading-relaxed [overflow-wrap:anywhere] break-words whitespace-pre-wrap ${bubbleTone}`}
            >
              {textContent}
            </div>
          )}
        </div>
      );
    }

    if (message.type === 'AUDIO') {
      const audioItem = attachments.find((a) => a.type === 'AUDIO');
      return (
        <div className={`flex max-w-full flex-col space-y-1.5 ${stackAlign}`}>
          {audioItem && (
            <div className={`w-[min(260px,100%)] max-w-full px-3 sm:px-3.5 py-2.5 ${bubbleTone}`}>
              <ChatAudioPlayer
                src={audioItem.url}
                initialDuration={audioItem.duration}
                variant={isOutgoing ? 'outgoing' : 'incoming'}
              />
            </div>
          )}
          {textContent && (
            <div
              className={`max-w-full px-3.5 py-2 text-sm leading-relaxed [overflow-wrap:anywhere] break-words whitespace-pre-wrap ${bubbleTone}`}
            >
              {textContent}
            </div>
          )}
        </div>
      );
    }

    if (message.type === 'FILE') {
      const fileItems = attachments.filter((a) => a.type === 'FILE');
      return (
        <div className={`flex max-w-full flex-col space-y-1.5 ${stackAlign}`}>
          {fileItems.map((fileItem, idx) => (
            <div
              key={fileItem.id || `${fileItem.url}-${idx}`}
              className={`flex w-full max-w-[300px] sm:max-w-[340px] items-center gap-3 rounded-2xl border border-border px-3.5 py-2.5 shadow-xs ${
                isOutgoing ? 'bg-primary text-on-primary border-primary/40' : 'bg-card text-foreground'
              }`}
            >
              <span
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  isOutgoing ? 'bg-card/20 text-on-primary' : 'bg-secondary text-primary'
                }`}
              >
                <ChatFileIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold leading-snug">
                  {fileItem.fileName || 'Tệp đính kèm'}
                </p>
                <p
                  className={`text-[11px] ${
                    isOutgoing ? 'text-on-primary/80' : 'text-muted'
                  }`}
                >
                  {formatChatFileSize(fileItem.size) || 'Tài liệu'}
                </p>
              </div>
              <button
                type="button"
                disabled={isSending || !fileItem.url || fileItem.url.startsWith('blob:')}
                onClick={() => void downloadChatAttachment(fileItem)}
                title="Tải xuống"
                aria-label={`Tải xuống ${fileItem.fileName || 'tệp đính kèm'}`}
                className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  isOutgoing
                    ? 'bg-card/20 text-on-primary hover:bg-card/30'
                    : 'border border-border bg-background text-foreground hover:bg-secondary/70 hover:text-primary'
                }`}
              >
                <ChatDownloadIcon className="h-3.5 w-3.5" />
                <span>Tải xuống</span>
              </button>
            </div>
          ))}
          {textContent && (
            <div
              className={`max-w-full px-3.5 py-2 text-sm leading-relaxed [overflow-wrap:anywhere] break-words whitespace-pre-wrap ${bubbleTone}`}
            >
              {textContent}
            </div>
          )}
        </div>
      );
    }

    if (message.type === 'POST') {
      return (
        <div className={`flex max-w-full flex-col space-y-1.5 ${stackAlign}`}>
          <ChatPostEmbedCard
            post={message.sharedPost}
            postId={message.sharedPostId}
            variant={isOutgoing ? 'outgoing' : 'incoming'}
            onOpenPost={onOpenPost}
          />
          {textContent && (
            <div
              className={`max-w-full px-3.5 py-2 text-sm leading-relaxed [overflow-wrap:anywhere] break-words whitespace-pre-wrap ${bubbleTone}`}
            >
              {textContent}
            </div>
          )}
        </div>
      );
    }

    // TEXT
    return (
      <div
        className={`max-w-full px-4 py-2.5 text-sm leading-relaxed [overflow-wrap:anywhere] break-words whitespace-pre-wrap ${bubbleTone}`}
      >
        {message.content}
      </div>
    );
  };

  const renderActionToolbar = () => {
    if (!canInteract) return null;

    return (
      <div
        ref={menuContainerRef}
        className={`relative flex items-center gap-0.5 self-center shrink-0 transition-opacity ${
          isMenuOpen
            ? 'opacity-100'
            : 'opacity-100 md:opacity-0 md:group-hover/msg:opacity-100 focus-within:opacity-100'
        }`}
      >
        {onReplyMessage && (
          <button
            type="button"
            onClick={() => onReplyMessage(message)}
            aria-label="Trả lời tin nhắn"
            title="Trả lời"
            className="hidden md:inline-flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-card hover:text-foreground transition-colors cursor-pointer"
          >
            <ChatReplyIcon className="h-3.5 w-3.5" />
          </button>
        )}

        {onForwardMessage && (
          <button
            type="button"
            onClick={() => onForwardMessage(message)}
            aria-label="Chia sẻ tin nhắn"
            title="Chia sẻ / Chuyển tiếp"
            className="hidden md:inline-flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-card hover:text-foreground transition-colors cursor-pointer"
          >
            <ChatForwardIcon className="h-3.5 w-3.5" />
          </button>
        )}

        {(hasMoreOptions || onReplyMessage || onForwardMessage) && (
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            aria-label="Tùy chọn tin nhắn"
            aria-expanded={isMenuOpen}
            title="Thêm tùy chọn"
            className={`${
              hasMoreOptions ? 'inline-flex' : 'inline-flex md:hidden'
            } h-8 w-8 md:h-7 md:w-7 items-center justify-center rounded-full text-muted hover:bg-card hover:text-foreground transition-colors cursor-pointer`}
          >
            <ChatMoreIcon className="h-3.5 w-3.5" />
          </button>
        )}

        {isMenuOpen && (
          <div
            role="menu"
            className={`absolute bottom-full z-20 mb-1.5 min-w-[152px] max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card p-1 shadow-md ${
              isOutgoing ? 'right-0' : 'left-0'
            }`}
          >
            {onReplyMessage && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsMenuOpen(false);
                  onReplyMessage(message);
                }}
                className="flex md:hidden w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-background cursor-pointer transition-colors"
              >
                <ChatReplyIcon className="h-3.5 w-3.5 text-muted" />
                <span>Trả lời</span>
              </button>
            )}
            {onForwardMessage && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsMenuOpen(false);
                  onForwardMessage(message);
                }}
                className="flex md:hidden w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-background cursor-pointer transition-colors"
              >
                <ChatForwardIcon className="h-3.5 w-3.5 text-muted" />
                <span>Chia sẻ / Chuyển tiếp</span>
              </button>
            )}
            {copyableText && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  void handleCopy();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-background cursor-pointer transition-colors"
              >
                <ChatCopyIcon className="h-3.5 w-3.5 text-muted" />
                <span>Sao chép</span>
              </button>
            )}
            {downloadableAttachments.length > 0 && (
              <button
                type="button"
                role="menuitem"
                disabled={isDownloading}
                onClick={() => {
                  void handleDownload();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-background cursor-pointer transition-colors disabled:opacity-50"
              >
                <ChatDownloadIcon className="h-3.5 w-3.5 text-muted" />
                <span>{isDownloading ? 'Đang tải...' : 'Tải xuống'}</span>
              </button>
            )}
            {canRecall && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsMenuOpen(false);
                  onRecallMessage?.(message);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-error hover:bg-error/10 cursor-pointer transition-colors"
              >
                <ChatUndoIcon className="h-3.5 w-3.5" />
                <span>Thu hồi</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const bubbleBodyWithStatus = (
    <div
      className={`relative max-w-full ${
        hasMessageReactions
          ? 'mb-4 md:mb-3.5'
          : showReactionBar
            ? 'mb-4 md:mb-0'
            : ''
      }`}
    >
      {renderBubbleContent()}
      {showReactionBar && (
        <ChatMessageReactionBar
          messageId={message.id}
          reactions={message.reactions}
          currentUserId={currentUserId}
          isOutgoing={isOutgoing}
          canReact={canReactMessage}
          onReact={
            onReactMessage
              ? (type) => onReactMessage(message, type)
              : undefined
          }
          onRemoveReaction={
            onRemoveMessageReaction
              ? (type) => onRemoveMessageReaction(message, type)
              : undefined
          }
          onOpenReactionsModal={
            onOpenMessageReactions
              ? () => onOpenMessageReactions(message)
              : undefined
          }
        />
      )}
      {isSending && (
        <div
          aria-label="Đang gửi tin nhắn"
          className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-foreground/25 backdrop-blur-[1px]"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-card/90 text-primary shadow-sm">
            <LoadingSpinner size="sm" />
          </span>
        </div>
      )}
    </div>
  );

  const renderFailedActions = () => {
    if (!isFailed) return null;
    return (
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-error">
        <span>{message.localErrorMessage || 'Gửi thất bại'}</span>
        {onRetryMessage && (
          <button
            type="button"
            onClick={() => onRetryMessage(message)}
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer"
          >
            <ChatRefreshIcon className="h-3 w-3" />
            <span>Thử lại</span>
          </button>
        )}
        {onRemoveFailedMessage && (
          <button
            type="button"
            onClick={() => onRemoveFailedMessage(message)}
            className="inline-flex items-center gap-1 font-medium text-muted hover:text-error cursor-pointer"
          >
            <ChatTrashIcon className="h-3 w-3" />
            <span>Xóa</span>
          </button>
        )}
      </div>
    );
  };

  const highlightClass = isHighlighted
    ? 'rounded-2xl bg-secondary/45 ring-2 ring-primary/30 transition-all duration-300 px-1 py-0.5'
    : '';

  if (message.type === 'SYSTEM') {
    return (
      <div
        data-message-id={message.id}
        className={`flex justify-center py-1 px-2 ${highlightClass}`}
      >
        <span
          title={timeFormatted || undefined}
          className="inline-block max-w-[85%] rounded-full border border-border/70 bg-card/85 px-3.5 py-1 text-center text-xs text-muted leading-relaxed shadow-2xs"
        >
          {textContent}
        </span>
      </div>
    );
  }

  if (isOutgoing) {
    return (
      <div
        data-message-id={message.id}
        className={`group/msg flex justify-end ${highlightClass}`}
      >
        <div className="flex items-center justify-end gap-1 md:gap-1.5 min-w-0 max-w-[90%] sm:max-w-[70%] lg:max-w-[64%]">
          {renderActionToolbar()}

          <div className="flex flex-col items-end min-w-0 max-w-full">
            {renderReplyQuote()}
            {bubbleBodyWithStatus}
            {renderFailedActions()}
            {showTimestamp && timeFormatted && !isSending && !isFailed && (
              <span className="mt-1 text-[10px] text-muted pr-1 tabular-nums">
                {timeFormatted}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-message-id={message.id}
      className={`group/msg flex justify-start ${highlightClass}`}
    >
      <div className="flex items-start gap-2 md:gap-2.5 min-w-0 max-w-[92%] sm:max-w-[72%] lg:max-w-[66%]">
        {showSenderMeta &&
          (message.isAiAssistant ? (
            <div className="relative shrink-0 mt-0.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full border border-secondary-strong/70 bg-secondary p-1.5">
                <img
                  src={webIconSymbol}
                  alt=""
                  aria-hidden="true"
                  className="h-full w-full"
                />
              </div>
            </div>
          ) : onOpenUserProfile ? (
            <button
              type="button"
              onClick={() => onOpenUserProfile(message.senderId)}
              aria-label={`Xem hồ sơ của ${senderName}`}
              className="relative shrink-0 mt-0.5 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {senderAvatar ? (
                <AppImage
                  src={senderAvatar}
                  alt={senderName}
                  rounded
                  className="h-8 w-8 border border-border"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-primary-active font-bold text-xs border border-border">
                  {senderInitial}
                </div>
              )}
            </button>
          ) : (
            <div className="relative shrink-0 mt-0.5">
              {senderAvatar ? (
                <AppImage
                  src={senderAvatar}
                  alt={senderName}
                  rounded
                  className="h-8 w-8 border border-border"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-primary-active font-bold text-xs border border-border">
                  {senderInitial}
                </div>
              )}
            </div>
          ))}

        <div className="flex items-center gap-1.5 min-w-0 max-w-full">
          <div className="flex flex-col items-start min-w-0 max-w-full">
            {showSenderMeta &&
              (message.isAiAssistant ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-primary-active mb-1 ml-1">
                  <span>{senderName}</span>
                </span>
              ) : onOpenUserProfile ? (
                <button
                  type="button"
                  onClick={() => onOpenUserProfile(message.senderId)}
                  className="text-[11px] font-semibold text-muted hover:text-primary hover:underline mb-1 ml-1 truncate max-w-full cursor-pointer text-left"
                >
                  {senderName}
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-muted mb-1 ml-1 truncate max-w-full">
                  {senderName}
                </span>
              ))}

            {isMaskedBlockedMessage ? (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-2xl rounded-bl-sm border border-dashed border-border bg-card/85 px-3.5 py-2 text-xs text-muted shadow-xs">
                <span className="inline-flex items-center gap-1.5">
                  <ChatBanIcon className="h-3.5 w-3.5 shrink-0 text-muted" />
                  <span className="italic">Bạn đã chặn người dùng này</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsRevealedBlocked(true)}
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:text-primary transition-colors cursor-pointer"
                >
                  <ChatEyeIcon className="h-3 w-3" />
                  <span>Xem tin nhắn</span>
                </button>
              </div>
            ) : (
              <>
                {renderReplyQuote()}
                {bubbleBodyWithStatus}
                {renderFailedActions()}
                {isSenderBlockedByMe && isRevealedBlocked && (
                  <button
                    type="button"
                    onClick={() => setIsRevealedBlocked(false)}
                    className="mt-1 ml-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted hover:bg-card hover:text-foreground transition-colors cursor-pointer"
                  >
                    <ChatEyeOffIcon className="h-3 w-3" />
                    <span>Ẩn lại</span>
                  </button>
                )}
              </>
            )}

            {message.isAiAssistant && message.aiStatus === 'STOPPED' && (
              <span className="mt-1 pl-1 text-[11px] text-muted">
                Đã dừng tạo phản hồi
              </span>
            )}

            {showTimestamp && timeFormatted && !isSending && !isFailed && (
              <span className="mt-1 text-[10px] text-muted pl-1 tabular-nums">
                {timeFormatted}
              </span>
            )}
          </div>

          {!isMaskedBlockedMessage && renderActionToolbar()}
        </div>
      </div>
    </div>
  );
};
