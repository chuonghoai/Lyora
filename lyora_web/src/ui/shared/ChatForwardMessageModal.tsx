import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppImage, Button, Input, LoadingSpinner, isApiError, toast } from '@/core';
import {
  formatLastMessagePreview,
  type ChatMessage,
  type MessageConversationScope,
} from '@/features/messages';
import {
  ChatCloseIcon,
  ChatForwardIcon,
  ChatSearchIcon,
} from './ChatIcons';

export interface ForwardTargetConversation {
  id: string;
  scope: MessageConversationScope;
  title: string;
  subtitle?: string | null;
  avatarUrl?: string | null;
  kind?: 'CONVERSATION' | 'NEW_DIRECT_CLIENT' | 'NEW_DIRECT_ADMIN';
  targetUserId?: string;
  isOnline?: boolean;
}

export interface ChatForwardMessageModalProps {
  isOpen: boolean;
  message: ChatMessage | null;
  targets: ForwardTargetConversation[];
  extraTargets?: ForwardTargetConversation[];
  extraSectionTitle?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  isLoadingExtra?: boolean;
  hasMoreExtra?: boolean;
  isFetchingMoreExtra?: boolean;
  onLoadMoreExtra?: () => void;
  onClose: () => void;
  onForwardToTarget: (
    message: ChatMessage,
    target: ForwardTargetConversation,
  ) => Promise<boolean | void>;
}

export const ChatForwardMessageModal: React.FC<
  ChatForwardMessageModalProps
> = ({
  isOpen,
  message,
  targets,
  extraTargets = [],
  extraSectionTitle = 'Chưa có cuộc hội thoại',
  searchValue,
  onSearchChange,
  isLoadingExtra = false,
  hasMoreExtra = false,
  isFetchingMoreExtra = false,
  onLoadMoreExtra,
  onClose,
  onForwardToTarget,
}) => {
  const [localSearch, setLocalSearch] = useState('');
  const [sendingTargetKey, setSendingTargetKey] = useState<string | null>(null);
  const [sentKeys, setSentKeys] = useState<Record<string, boolean>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  const effectiveSearch =
    searchValue !== undefined ? searchValue : localSearch;

  useEffect(() => {
    if (isOpen) {
      setLocalSearch('');
      setSentKeys({});
    }
  }, [isOpen, message?.id]);

  useEffect(() => {
    if (!isOpen || !hasMoreExtra || isFetchingMoreExtra || !onLoadMoreExtra) {
      return;
    }
    const sentinel = loadMoreSentinelRef.current;
    const root = scrollContainerRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMoreExtra();
        }
      },
      { root, rootMargin: '120px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreExtra, isFetchingMoreExtra, isOpen, onLoadMoreExtra, extraTargets.length]);

  const filteredTargets = useMemo(() => {
    const query = effectiveSearch.trim().toLowerCase();
    if (!query) return targets;
    return targets.filter(
      (item) =>
        (item.title ?? '').toLowerCase().includes(query) ||
        (item.subtitle ?? '').toLowerCase().includes(query),
    );
  }, [effectiveSearch, targets]);

  const filteredExtraTargets = useMemo(() => {
    if (onSearchChange) return extraTargets;
    const query = effectiveSearch.trim().toLowerCase();
    if (!query) return extraTargets;
    return extraTargets.filter(
      (item) =>
        (item.title ?? '').toLowerCase().includes(query) ||
        (item.subtitle ?? '').toLowerCase().includes(query),
    );
  }, [effectiveSearch, extraTargets, onSearchChange]);

  if (!isOpen || !message) return null;

  const previewSummary = formatLastMessagePreview(message);

  const handleSearchInput = (value: string) => {
    if (onSearchChange) {
      onSearchChange(value);
    } else {
      setLocalSearch(value);
    }
  };

  const handleSend = async (target: ForwardTargetConversation) => {
    const key = `${target.kind ?? 'CONVERSATION'}:${target.scope}:${target.id}`;
    if (sendingTargetKey) return;
    setSendingTargetKey(key);
    try {
      const result = await onForwardToTarget(message, target);
      if (result !== false) {
        setSentKeys((prev) => ({ ...prev, [key]: true }));
      }
    } catch (error: unknown) {
      toast.error(
        isApiError(error)
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Không thể chuyển tiếp tin nhắn',
      );
    } finally {
      setSendingTargetKey(null);
    }
  };

  const renderTargetRow = (target: ForwardTargetConversation) => {
    const key = `${target.kind ?? 'CONVERSATION'}:${target.scope}:${target.id}`;
    const isSendingThis = sendingTargetKey === key;
    const isAlreadySent = Boolean(sentKeys[key]);
    const safeTitle = (target.title ?? '').trim();
    const initial = safeTitle.charAt(0).toUpperCase() || 'L';

    return (
      <div
        key={key}
        className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/40 px-3 py-2.5"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative shrink-0">
            {target.avatarUrl ? (
              <AppImage
                src={target.avatarUrl}
                alt={target.title}
                rounded
                className="h-9 w-9 border border-border"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-xs font-bold text-primary-active border border-border">
                {initial}
              </div>
            )}
            {target.isOnline && (
              <span
                className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-success"
                aria-label="Đang trực tuyến"
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {target.title}
            </p>
            {target.subtitle && (
              <p className="truncate text-[11px] text-muted">
                {target.subtitle}
              </p>
            )}
          </div>
        </div>

        <Button
          type="button"
          variant={isAlreadySent ? 'outline' : 'primary'}
          disabled={isSendingThis || Boolean(sendingTargetKey) || isAlreadySent}
          onClick={() => {
            void handleSend(target);
          }}
          className="h-8 px-3 text-xs shrink-0"
        >
          {isSendingThis ? (
            <LoadingSpinner size="sm" />
          ) : isAlreadySent ? (
            'Đã gửi'
          ) : (
            'Gửi'
          )}
        </Button>
      </div>
    );
  };

  const hasAnyRows =
    filteredTargets.length > 0 || filteredExtraTargets.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chia sẻ tin nhắn đến hội thoại khác"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
              <ChatForwardIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground">
                Chia sẻ tin nhắn
              </h3>
              <p className="truncate text-xs text-muted">{previewSummary}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại chia sẻ tin nhắn"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground cursor-pointer transition-colors"
          >
            <ChatCloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="border-b border-border px-4 py-3">
          <Input
            value={effectiveSearch}
            onChange={(e) => handleSearchInput(e.target.value)}
            placeholder="Tìm kiếm cuộc hội thoại hoặc người nhận..."
            aria-label="Tìm kiếm cuộc hội thoại để chia sẻ"
            endAdornment={<ChatSearchIcon className="h-4 w-4 text-muted" />}
          />
        </div>

        {/* Target List */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto p-3 space-y-3"
        >
          {!hasAnyRows && !isLoadingExtra ? (
            <div className="rounded-xl border border-dashed border-border bg-background/60 p-6 text-center text-xs text-muted">
              Không tìm thấy hội thoại hoặc người nhận phù hợp để chuyển tiếp tin nhắn.
            </div>
          ) : (
            <>
              {filteredTargets.length > 0 && (
                <div className="space-y-1.5">
                  <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Cuộc hội thoại hiện có
                  </p>
                  {filteredTargets.map(renderTargetRow)}
                </div>
              )}

              {(filteredExtraTargets.length > 0 || isLoadingExtra) && (
                <div className="space-y-1.5">
                  <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {extraSectionTitle}
                  </p>
                  {filteredExtraTargets.map(renderTargetRow)}
                  {isLoadingExtra && (
                    <div className="flex items-center justify-center py-3">
                      <LoadingSpinner size="sm" />
                    </div>
                  )}
                </div>
              )}

              {hasMoreExtra && (
                <div
                  ref={loadMoreSentinelRef}
                  className="flex items-center justify-center py-2"
                >
                  {isFetchingMoreExtra && <LoadingSpinner size="sm" />}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
