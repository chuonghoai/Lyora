import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, ErrorState, LoadingSpinner } from '@/core';
import type {
  ChatMessage,
  ConversationMessageSummary,
  MessageReactionType,
} from '@/features/messages';
import { ChatBubbleOutlineIcon, ChatChevronDownIcon, ChatLockIcon } from './ChatIcons';
import type { ChatMediaLightboxItem } from './ChatMediaLightboxModal';
import { ChatMessageBubble } from './ChatMessageBubble';
import { computeMessageClusterTimestampSet } from './chatMessageHelpers';
import { ChatMessageSummaryMarker } from './ChatMessageSummaryMarker';
import { buildMessageSummaryPlacements } from './chatSummaryHelpers';
import { ChatTypingIndicator, type TypingUserBadge } from './ChatTypingIndicator';

export interface ChatMessageListProps {
  messages: ChatMessage[];
  currentUserId?: string | null;
  showSenderMeta?: boolean;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  hasMoreOlder?: boolean;
  isLoadingOlder?: boolean;
  onLoadOlder?: () => void;
  typingUsers?: TypingUserBadge[];
  isLocked?: boolean;
  blockedSenderIds?: ReadonlySet<string>;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyExtra?: React.ReactNode;
  bottomContent?: React.ReactNode;
  autoScrollTrigger?: number | string;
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
  externalJumpMessageId?: string | null;
  onExternalJumpHandled?: () => void;
  messageSummaries?: ConversationMessageSummary[];
  onOpenMessageSummary?: (summary: ConversationMessageSummary) => void;
}

function getDateKey(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function formatDateDivider(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;

  const currentKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  if (currentKey === todayKey) return 'Hôm nay';
  if (currentKey === yesterdayKey) return 'Hôm qua';

  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export const ChatMessageList: React.FC<ChatMessageListProps> = ({
  messages,
  currentUserId,
  showSenderMeta = false,
  isLoading = false,
  isError = false,
  onRetry,
  hasMoreOlder = false,
  isLoadingOlder = false,
  onLoadOlder,
  typingUsers = [],
  isLocked = false,
  blockedSenderIds,
  emptyTitle,
  emptyDescription,
  emptyExtra,
  bottomContent,
  autoScrollTrigger,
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
  externalJumpMessageId,
  onExternalJumpHandled,
  messageSummaries = [],
  onOpenMessageSummary,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const prevFirstMsgIdRef = useRef<string | null>(null);
  const prevLastMsgIdRef = useRef<string | null>(null);
  const prevScrollHeightRef = useRef<number>(0);
  const isNearBottomRef = useRef<boolean>(true);
  const highlightTimeoutRef = useRef<number | null>(null);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);

  const visibleTimestampIds = useMemo(
    () => computeMessageClusterTimestampSet(messages),
    [messages],
  );

  const summaryPlacements = useMemo(
    () =>
      buildMessageSummaryPlacements(messages, messageSummaries, currentUserId),
    [messages, messageSummaries, currentUserId],
  );

  useEffect(() => {
    return () => {
      if (highlightTimeoutRef.current !== null) {
        window.clearTimeout(highlightTimeoutRef.current);
      }
    };
  }, []);

  const findMessageElement = (
    container: HTMLElement | null,
    messageId: string,
  ): HTMLElement | null => {
    if (!container) return null;
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
      return container.querySelector<HTMLElement>(
        `[data-message-id="${CSS.escape(messageId)}"]`,
      );
    }
    const items = container.querySelectorAll<HTMLElement>('[data-message-id]');
    for (const el of items) {
      if (el.dataset.messageId === messageId) return el;
    }
    return null;
  };

  const handleJumpToMessage = useCallback((messageId: string) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const target = findMessageElement(container, messageId);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMessageId(messageId);
    if (highlightTimeoutRef.current !== null) {
      window.clearTimeout(highlightTimeoutRef.current);
    }
    highlightTimeoutRef.current = window.setTimeout(() => {
      setHighlightedMessageId(null);
    }, 1800);
  }, []);

  const externalJumpAttemptsRef = useRef<{ id: string | null; count: number }>({
    id: null,
    count: 0,
  });

  useEffect(() => {
    if (!externalJumpMessageId) {
      externalJumpAttemptsRef.current = { id: null, count: 0 };
      return;
    }
    if (externalJumpAttemptsRef.current.id !== externalJumpMessageId) {
      externalJumpAttemptsRef.current = { id: externalJumpMessageId, count: 0 };
    }
    const container = scrollContainerRef.current;
    const target = findMessageElement(container, externalJumpMessageId);
    if (target) {
      handleJumpToMessage(externalJumpMessageId);
      onExternalJumpHandled?.();
      return;
    }
    if (
      hasMoreOlder &&
      !isLoadingOlder &&
      onLoadOlder &&
      externalJumpAttemptsRef.current.count < 5
    ) {
      externalJumpAttemptsRef.current.count += 1;
      onLoadOlder();
    } else if (!hasMoreOlder || externalJumpAttemptsRef.current.count >= 5) {
      onExternalJumpHandled?.();
    }
  }, [
    externalJumpMessageId,
    messages.length,
    hasMoreOlder,
    isLoadingOlder,
    onLoadOlder,
    handleJumpToMessage,
    onExternalJumpHandled,
  ]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 120;
    isNearBottomRef.current = nearBottom;
    setShowJumpToBottom(!nearBottom && messages.length > 0);

    if (el.scrollTop <= 48 && hasMoreOlder && !isLoadingOlder && onLoadOlder) {
      prevScrollHeightRef.current = el.scrollHeight;
      onLoadOlder();
    }
  }, [hasMoreOlder, isLoadingOlder, messages.length, onLoadOlder]);

  // Bảo toàn vị trí cuộn khi nạp thêm tin nhắn cũ ở đầu danh sách, và tự cuộn xuống đáy khi có tin mới
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const firstId = messages[0]?.id ?? null;
    const lastMsg = messages[messages.length - 1];
    const lastId = lastMsg?.id ?? null;

    if (
      prevFirstMsgIdRef.current &&
      firstId &&
      firstId !== prevFirstMsgIdRef.current &&
      prevScrollHeightRef.current > 0
    ) {
      const diff = el.scrollHeight - prevScrollHeightRef.current;
      if (diff > 0) {
        el.scrollTop += diff;
      }
      prevScrollHeightRef.current = 0;
    } else if (!prevLastMsgIdRef.current && lastId) {
      // Lần đầu mở hội thoại -> cuộn ngay xuống tin nhắn mới nhất
      el.scrollTop = el.scrollHeight;
      isNearBottomRef.current = true;
      setShowJumpToBottom(false);
    } else if (lastId && lastId !== prevLastMsgIdRef.current) {
      const isMine = Boolean(currentUserId && lastMsg?.senderId === currentUserId);
      if (isMine || isNearBottomRef.current) {
        bottomAnchorRef.current?.scrollIntoView({ behavior: 'smooth' });
        setShowJumpToBottom(false);
      } else {
        setShowJumpToBottom(true);
      }
    }

    prevFirstMsgIdRef.current = firstId;
    prevLastMsgIdRef.current = lastId;
  }, [messages, currentUserId]);

  // Nếu đang ở gần đáy và đối phương bắt đầu gõ hoặc AI đang stream -> giữ khung chat cuộn xuống đáy
  useEffect(() => {
    if (
      (typingUsers.length > 0 || Boolean(autoScrollTrigger)) &&
      isNearBottomRef.current
    ) {
      bottomAnchorRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [typingUsers.length, autoScrollTrigger]);

  const scrollToBottom = () => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: 'smooth' });
    setShowJumpToBottom(false);
  };

  if (isLoading) {
    return (
      <div className="flex flex-1 flex-col justify-end gap-3 p-4 bg-background min-h-0 overflow-hidden animate-pulse">
        <div className="flex justify-start">
          <div className="h-10 w-52 rounded-2xl bg-card border border-border" />
        </div>
        <div className="flex justify-end">
          <div className="h-10 w-64 rounded-2xl bg-secondary/70" />
        </div>
        <div className="flex justify-start">
          <div className="h-16 w-72 rounded-2xl bg-card border border-border" />
        </div>
        <div className="flex justify-end">
          <div className="h-10 w-44 rounded-2xl bg-secondary/70" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 bg-background min-h-0">
        <ErrorState
          title="Không thể tải lịch sử tin nhắn"
          description="Kết nối tạm thời bị gián đoạn. Vui lòng thử tải lại tin nhắn."
          onRetry={onRetry}
          className="w-full max-w-md"
        />
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center bg-background min-h-0">
        <div className="max-w-md space-y-3 rounded-2xl border border-border bg-card p-6 shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
            {isLocked ? (
              <ChatLockIcon className="h-6 w-6" />
            ) : (
              <ChatBubbleOutlineIcon className="h-6 w-6" />
            )}
          </div>
          <h4 className="text-sm font-semibold text-foreground">
            {emptyTitle ||
              (isLocked
                ? 'Hội thoại đang ở chế độ chỉ xem lịch sử'
                : 'Chưa có tin nhắn nào')}
          </h4>
          <p className="text-xs text-muted leading-relaxed">
            {emptyDescription ||
              (isLocked
                ? 'Hội thoại này hiện đã khóa gửi tin nhắn mới.'
                : 'Hãy gửi tin nhắn, hình ảnh, video, bản ghi âm hoặc chia sẻ bài viết để bắt đầu cuộc trò chuyện.')}
          </p>
          {emptyExtra}
        </div>
        {typingUsers.length > 0 && (
          <div className="mt-4 w-full max-w-2xl flex justify-start">
            <ChatTypingIndicator typingUsers={typingUsers} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-0 bg-background flex flex-col">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        tabIndex={0}
        aria-label="Vùng hiển thị tin nhắn"
        className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-4 space-y-2.5 min-h-0 focus-visible:outline-none"
      >
        {hasMoreOlder && onLoadOlder && (
          <div className="flex justify-center pb-1">
            <Button
              type="button"
              variant="outline"
              disabled={isLoadingOlder}
              onClick={() => {
                if (scrollContainerRef.current) {
                  prevScrollHeightRef.current =
                    scrollContainerRef.current.scrollHeight;
                }
                onLoadOlder();
              }}
              className="h-8 rounded-full px-3.5 text-xs"
            >
              {isLoadingOlder ? (
                <>
                  <LoadingSpinner size="sm" />
                  <span>Đang tải tin nhắn cũ...</span>
                </>
              ) : (
                <span>Tải tin nhắn cũ hơn</span>
              )}
            </Button>
          </div>
        )}

        {messages.map((msg, index) => {
          const currentDateKey = getDateKey(msg.createdAt);
          const prevDateKey =
            index > 0 ? getDateKey(messages[index - 1].createdAt) : '';
          const dateLabel =
            currentDateKey && currentDateKey !== prevDateKey
              ? formatDateDivider(msg.createdAt)
              : '';

          const isOutgoing = Boolean(
            currentUserId && msg.senderId === currentUserId,
          );

          return (
            <React.Fragment key={msg.id}>
              {dateLabel && (
                <div className="flex justify-center my-2">
                  <span className="text-[11px] font-medium text-muted bg-card border border-border/80 rounded-full px-3 py-0.5 shadow-xs select-none">
                    {dateLabel}
                  </span>
                </div>
              )}

              <ChatMessageBubble
                message={msg}
                currentUserId={currentUserId}
                isOutgoing={isOutgoing}
                showSenderMeta={showSenderMeta}
                showTimestamp={visibleTimestampIds.has(msg.id)}
                isHighlighted={highlightedMessageId === msg.id}
                isLocked={isLocked}
                isSenderBlockedByMe={Boolean(
                  !isOutgoing && blockedSenderIds?.has(msg.senderId),
                )}
                isReplySenderBlockedByMe={Boolean(
                  msg.replyTo?.senderId &&
                    blockedSenderIds?.has(msg.replyTo.senderId),
                )}
                onOpenLightbox={onOpenLightbox}
                onOpenPost={onOpenPost}
                onOpenUserProfile={onOpenUserProfile}
                onReplyMessage={onReplyMessage}
                onForwardMessage={onForwardMessage}
                onReactMessage={onReactMessage}
                onRemoveMessageReaction={onRemoveMessageReaction}
                onOpenMessageReactions={onOpenMessageReactions}
                onRetryMessage={onRetryMessage}
                onRemoveFailedMessage={onRemoveFailedMessage}
                onRecallMessage={onRecallMessage}
                onJumpToMessage={handleJumpToMessage}
              />

              {onOpenMessageSummary &&
                summaryPlacements.get(msg.id)?.map((summary) => (
                  <ChatMessageSummaryMarker
                    key={summary.id}
                    summary={summary}
                    onOpen={onOpenMessageSummary}
                  />
                ))}
            </React.Fragment>
          );
        })}

        <ChatTypingIndicator typingUsers={typingUsers} />

        {bottomContent}

        <div ref={bottomAnchorRef} aria-hidden="true" />
      </div>

      {showJumpToBottom && (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="Cuộn xuống tin nhắn mới nhất"
          className="absolute bottom-3 right-4 z-10 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-primary shadow-md hover:bg-secondary/50 transition-colors cursor-pointer"
        >
          <ChatChevronDownIcon className="h-3.5 w-3.5" />
          <span>Xuống cuối</span>
        </button>
      )}
    </div>
  );
};
