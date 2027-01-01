import React, { useEffect, useMemo, useState } from 'react';
import { AppImage, LoadingSpinner } from '@/core';
import {
  MESSAGE_REACTION_TYPES,
  useMessageReactionsQuery,
  type ChatMessage,
  type MessageReactionType,
  type MessageReactorSummary,
} from '@/features/messages';
import { ChatCloseIcon } from './ChatIcons';
import {
  CHAT_REACTION_OPTIONS,
  ChatReactionIcon,
  getChatReactionMeta,
} from './ChatReactionEmotes';

export interface ChatMessageReactionsModalProps {
  isOpen: boolean;
  message: ChatMessage | null;
  currentUserId?: string | null;
  isLocked?: boolean;
  onClose: () => void;
  onRemoveReaction?: (
    message: ChatMessage,
    type?: MessageReactionType,
  ) => void;
  onOpenUserProfile?: (userId: string) => void;
}

type ReactionFilterTab = 'ALL' | MessageReactionType;

export const ChatMessageReactionsModal: React.FC<
  ChatMessageReactionsModalProps
> = ({
  isOpen,
  message,
  currentUserId,
  isLocked = false,
  onClose,
  onRemoveReaction,
  onOpenUserProfile,
}) => {
  const [activeTab, setActiveTab] = useState<ReactionFilterTab>('ALL');

  const reactionsQuery = useMessageReactionsQuery(message?.id, {
    enabled: isOpen && Boolean(message?.id) && !message?.id.startsWith('temp-'),
    initialData: message?.reactions,
  });

  const summary = message?.reactions ?? reactionsQuery.data;

  useEffect(() => {
    if (isOpen) {
      setActiveTab('ALL');
    }
  }, [isOpen, message?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const availableTabs = useMemo(() => {
    if (!summary) return [];
    return CHAT_REACTION_OPTIONS.filter(
      (opt) => (summary.breakdown?.[opt.type] ?? 0) > 0,
    );
  }, [summary]);

  useEffect(() => {
    if (
      activeTab !== 'ALL' &&
      summary &&
      (summary.breakdown?.[activeTab] ?? 0) <= 0
    ) {
      setActiveTab('ALL');
    }
  }, [activeTab, summary]);

  const filteredReactors = useMemo<MessageReactorSummary[]>(() => {
    const all = Array.isArray(summary?.reactors) ? summary.reactors : [];
    if (activeTab === 'ALL') return all;
    return all
      .filter((r) => (r?.breakdown?.[activeTab] ?? 0) > 0)
      .sort(
        (a, b) =>
          (b?.breakdown?.[activeTab] ?? 0) - (a?.breakdown?.[activeTab] ?? 0) ||
          (b?.lastReactedAt ?? '').localeCompare(a?.lastReactedAt ?? ''),
      );
  }, [activeTab, summary?.reactors]);

  if (!isOpen || !message) return null;

  const totalCount = summary?.totalCount ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-reactions-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl animate-slide-up">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-border px-4 py-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <h3
              id="chat-reactions-modal-title"
              className="text-base font-semibold text-foreground"
            >
              Biểu cảm
            </h3>
            {totalCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary-active tabular-nums">
                {totalCount}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng danh sách biểu cảm"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ChatCloseIcon className="h-4 w-4" />
          </button>
        </header>

        {/* Filter Tabs */}
        {totalCount > 0 && (
          <div
            role="tablist"
            aria-label="Lọc theo loại biểu cảm"
            className="flex items-center gap-1 overflow-x-auto border-b border-border px-3 py-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ALL'}
              onClick={() => setActiveTab('ALL')}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                activeTab === 'ALL'
                  ? 'bg-secondary text-primary-active'
                  : 'text-muted hover:bg-background hover:text-foreground'
              }`}
            >
              <span>Tất cả</span>
              <span className="tabular-nums">{totalCount}</span>
            </button>

            {availableTabs.map((opt) => {
              const count = summary?.breakdown?.[opt.type] ?? 0;
              const isSelected = activeTab === opt.type;
              return (
                <button
                  key={opt.type}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-label={`${opt.label} (${count})`}
                  onClick={() => setActiveTab(opt.type)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    isSelected
                      ? 'bg-secondary text-primary-active'
                      : 'text-muted hover:bg-background hover:text-foreground'
                  }`}
                >
                  <ChatReactionIcon type={opt.type} size={16} />
                  <span className="tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-[180px]">
          {reactionsQuery.isLoading && !summary ? (
            <div className="flex items-center justify-center py-10">
              <LoadingSpinner size="md" />
            </div>
          ) : filteredReactors.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <p className="text-sm font-medium text-foreground">
                Chưa có biểu cảm nào
              </p>
              <p className="mt-1 text-xs text-muted">
                Các biểu cảm được thả trên tin nhắn sẽ hiển thị tại đây.
              </p>
            </div>
          ) : (
            filteredReactors.map((reactor) => {
              const isMe = Boolean(
                currentUserId && reactor.userId === currentUserId,
              );
              const safeFullName = (reactor.fullName ?? '').trim() || 'Người dùng Lyora';
              const initial = safeFullName.charAt(0).toUpperCase() || 'L';
              const reactorTypes = MESSAGE_REACTION_TYPES.filter(
                (t) => (reactor?.breakdown?.[t] ?? 0) > 0,
              ).sort(
                (a, b) =>
                  (reactor?.breakdown?.[b] ?? 0) - (reactor?.breakdown?.[a] ?? 0),
              );
              const displayCount =
                activeTab === 'ALL'
                  ? reactor.totalCount
                  : (reactor?.breakdown?.[activeTab] ?? 0);

              const canOpenProfile = Boolean(onOpenUserProfile && !isMe);

              return (
                <div
                  key={reactor.userId}
                  className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 hover:bg-background/80 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {canOpenProfile ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenUserProfile?.(reactor.userId);
                        }}
                        className="relative shrink-0 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        aria-label={`Xem hồ sơ của ${reactor.fullName}`}
                      >
                        {reactor.avatarUrl ? (
                          <AppImage
                            src={reactor.avatarUrl}
                            alt={reactor.fullName}
                            rounded
                            className="h-9 w-9 border border-border"
                          />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-secondary text-xs font-bold text-primary-active">
                            {initial}
                          </div>
                        )}
                      </button>
                    ) : (
                      <div className="relative shrink-0">
                        {reactor.avatarUrl ? (
                          <AppImage
                            src={reactor.avatarUrl}
                            alt={reactor.fullName}
                            rounded
                            className="h-9 w-9 border border-border"
                          />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-secondary text-xs font-bold text-primary-active">
                            {initial}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {canOpenProfile ? (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenUserProfile?.(reactor.userId);
                            }}
                            className="truncate text-sm font-medium text-foreground hover:text-primary hover:underline cursor-pointer text-left"
                          >
                            {reactor.fullName}
                          </button>
                        ) : (
                          <span className="truncate text-sm font-medium text-foreground">
                            {reactor.fullName}
                          </span>
                        )}
                        {isMe && (
                          <span className="inline-flex shrink-0 items-center rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-primary-active">
                            Bạn
                          </span>
                        )}
                      </div>
                      {isMe && !isLocked && onRemoveReaction && (
                        <button
                          type="button"
                          onClick={() =>
                            onRemoveReaction(
                              message,
                              activeTab === 'ALL' ? undefined : activeTab,
                            )
                          }
                          className="mt-0.5 text-[11px] font-medium text-muted hover:text-error transition-colors cursor-pointer"
                        >
                          {activeTab === 'ALL'
                            ? 'Nhấn để gỡ cảm xúc'
                            : `Gỡ ${getChatReactionMeta(activeTab).label.toLowerCase()}`}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="inline-flex items-center gap-0.5">
                      {activeTab === 'ALL' ? (
                        reactorTypes.slice(0, 3).map((t) => (
                          <ChatReactionIcon key={t} type={t} size={18} />
                        ))
                      ) : (
                        <ChatReactionIcon type={activeTab} size={18} />
                      )}
                    </span>
                    <span className="min-w-[20px] text-right text-xs font-semibold text-foreground tabular-nums">
                      {displayCount}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
