import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppImage, LoadingSpinner, formatDate } from '@/core';
import {
  useInfiniteConversationMediaQuery,
  type ConversationMediaFilter,
  type ConversationMediaItem,
  type MessageConversationScope,
} from '@/features/messages';
import { ChatAudioPlayer } from './ChatAudioPlayer';
import {
  ChatCloseIcon,
  ChatDownloadIcon,
  ChatFileIcon,
  ChatImageIcon,
  ChatPlayIcon,
  ChatPostLinkIcon,
} from './ChatIcons';
import { downloadChatAttachment, formatChatFileSize } from './chatMessageHelpers';
import type { ChatMediaLightboxItem } from './ChatMediaLightboxModal';
import { ChatPostEmbedCard } from './ChatPostEmbedCard';

const MODAL_FILTER_OPTIONS: Array<{
  value: ConversationMediaFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'IMAGE', label: 'Ảnh' },
  { value: 'VIDEO', label: 'Video' },
  { value: 'AUDIO', label: 'Thoại' },
  { value: 'FILE', label: 'Tệp' },
  { value: 'POST', label: 'Bài viết' },
];

export interface ChatSharedMediaModalProps {
  isOpen: boolean;
  onClose: () => void;
  scope: MessageConversationScope | null | undefined;
  conversationId: string | null | undefined;
  initialFilter: ConversationMediaFilter;
  onOpenLightbox?: (items: ChatMediaLightboxItem[], index: number) => void;
  onOpenPost?: (postId: string) => void;
}

export const ChatSharedMediaModal: React.FC<ChatSharedMediaModalProps> = ({
  isOpen,
  onClose,
  scope,
  conversationId,
  initialFilter,
  onOpenLightbox,
  onOpenPost,
}) => {
  const [filter, setFilter] = useState<ConversationMediaFilter>(initialFilter);
  const scrollRootRef = useRef<HTMLDivElement>(null);
  const loadMoreTriggerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setFilter(initialFilter);
    }
  }, [initialFilter, isOpen]);

  const mediaQuery = useInfiniteConversationMediaQuery(
    scope,
    conversationId,
    filter,
    { enabled: isOpen && Boolean(scope && conversationId), limit: 24 },
  );

  const items: ConversationMediaItem[] = useMemo(
    () =>
      Array.isArray(mediaQuery.data?.pages)
        ? mediaQuery.data.pages.flatMap((p) =>
            Array.isArray(p?.items)
              ? p.items.filter((item): item is ConversationMediaItem => Boolean(item))
              : [],
          )
        : [],
    [mediaQuery.data],
  );

  const counts = mediaQuery.data?.pages[0]?.counts ?? {
    all: 0,
    image: 0,
    video: 0,
    audio: 0,
    file: 0,
    post: 0,
  };

  useEffect(() => {
    if (!isOpen) return;
    const triggerEl = loadMoreTriggerRef.current;
    const rootEl = scrollRootRef.current;
    if (!triggerEl || !rootEl) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0]?.isIntersecting &&
          mediaQuery.hasNextPage &&
          !mediaQuery.isFetchingNextPage
        ) {
          void mediaQuery.fetchNextPage();
        }
      },
      { root: rootEl, rootMargin: '160px' },
    );

    observer.observe(triggerEl);
    return () => observer.disconnect();
  }, [
    isOpen,
    mediaQuery.fetchNextPage,
    mediaQuery.hasNextPage,
    mediaQuery.isFetchingNextPage,
  ]);

  if (!isOpen) return null;

  const visualLightboxItems: ChatMediaLightboxItem[] = items
    .filter(
      (item): item is ConversationMediaItem & { url: string; type: 'IMAGE' | 'VIDEO' } =>
        (item.type === 'IMAGE' || item.type === 'VIDEO') && Boolean(item.url),
    )
    .map((item) => ({
      id: item.id,
      type: item.type,
      url: item.url,
      thumbnailUrl: item.thumbnailUrl,
      fileName: item.fileName,
      mimeType: item.mimeType,
      size: item.size,
      duration: item.duration,
      senderName: item.senderName,
      senderAvatarUrl: item.senderAvatarUrl ?? null,
      createdAt: item.createdAt,
    }));

  const countByFilter: Record<ConversationMediaFilter, number> = {
    ALL: counts.all,
    IMAGE: counts.image,
    VIDEO: counts.video,
    AUDIO: counts.audio,
    FILE: counts.file ?? 0,
    POST: counts.post,
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tất cả phương tiện và bài viết trong hội thoại"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/60 p-3 sm:p-6 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
              <ChatImageIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground">
                Phương tiện & Bài viết đã chia sẻ
              </h3>
              <p className="text-xs text-muted tabular-nums">
                {countByFilter[filter]} mục trong mục này
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng kho phương tiện hội thoại"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground cursor-pointer transition-colors"
          >
            <ChatCloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* 6 Tabs on 1 row */}
        <div className="border-b border-border px-4 py-2.5 sm:px-6">
          <div
            role="tablist"
            aria-label="Lọc tất cả phương tiện hội thoại"
            className="grid grid-cols-6 gap-1 rounded-xl border border-border bg-background p-1"
          >
            {MODAL_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={filter === opt.value}
                onClick={() => setFilter(opt.value)}
                className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                  filter === opt.value
                    ? 'bg-card text-primary shadow-xs border border-border'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                {opt.label} ({countByFilter[opt.value]})
              </button>
            ))}
          </div>
        </div>

        {/* Infinite Scroll Content */}
        <div
          ref={scrollRootRef}
          className="flex-1 overflow-y-auto p-4 sm:p-6 min-h-0"
        >
          {mediaQuery.isLoading ? (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 animate-pulse">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div
                  key={idx}
                  className="aspect-square rounded-xl border border-border bg-background"
                />
              ))}
            </div>
          ) : mediaQuery.isError ? (
            <div className="rounded-xl border border-error/30 bg-error/10 p-4 text-center text-xs text-error">
              Không thể tải danh sách phương tiện. Vui lòng thử lại sau.
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-2xl border border-dashed border-border bg-background/60 p-6 text-center text-xs text-muted">
              Chưa có mục nào thuộc bộ lọc này trong cuộc hội thoại.
            </div>
          ) : (
            <div className="space-y-5">
              {(filter === 'ALL' || filter === 'IMAGE' || filter === 'VIDEO') && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {items
                    .filter((i) => i.type === 'IMAGE' || i.type === 'VIDEO')
                    .map((item) => {
                      const lightboxIdx = visualLightboxItems.findIndex(
                        (att) => att.id === item.id || att.url === item.url,
                      );

                      if (item.type === 'IMAGE' && item.url) {
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              onOpenLightbox?.(
                                visualLightboxItems,
                                lightboxIdx >= 0 ? lightboxIdx : 0,
                              )
                            }
                            aria-label={`Xem hình ảnh ${item.fileName || 'đã gửi'}`}
                            className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-foreground cursor-pointer hover:border-primary/50 transition-colors"
                          >
                            <AppImage
                              src={item.url}
                              alt={item.fileName || 'Ảnh đã gửi'}
                              objectFit="contain"
                              className="h-full w-full object-contain rounded-none transition-transform duration-200 group-hover:scale-105"
                            />
                          </button>
                        );
                      }

                      if (item.type === 'VIDEO' && item.url) {
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              onOpenLightbox?.(
                                visualLightboxItems,
                                lightboxIdx >= 0 ? lightboxIdx : 0,
                              )
                            }
                            aria-label={`Xem video ${item.fileName || 'đã gửi'}`}
                            className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-foreground block w-full cursor-pointer hover:border-primary/50 transition-colors"
                          >
                            <video
                              src={item.url}
                              muted
                              playsInline
                              preload="metadata"
                              className="h-full w-full object-contain bg-foreground pointer-events-none"
                            />
                            <span className="absolute inset-0 flex items-center justify-center bg-foreground/25 text-card group-hover:bg-foreground/35 transition-colors">
                              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-foreground/65">
                                <ChatPlayIcon className="h-5 w-5 translate-x-0.5" />
                              </span>
                            </span>
                          </button>
                        );
                      }
                      return null;
                    })}
                </div>
              )}

              {(filter === 'ALL' || filter === 'AUDIO') &&
                items.some((i) => i.type === 'AUDIO') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {items
                      .filter((i) => i.type === 'AUDIO' && Boolean(i.url))
                      .map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-border bg-background p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-[11px] text-muted">
                            <span className="truncate font-semibold text-foreground">
                              {item.senderName}
                            </span>
                            <span className="tabular-nums">
                              {formatDate(item.createdAt)}
                            </span>
                          </div>
                          <ChatAudioPlayer
                            src={item.url as string}
                            initialDuration={item.duration}
                            variant="preview"
                          />
                        </div>
                      ))}
                  </div>
                )}

              {(filter === 'ALL' || filter === 'FILE') &&
                items.some((i) => i.type === 'FILE') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {items
                      .filter((i) => i.type === 'FILE' && Boolean(i.url))
                      .map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center gap-3 rounded-xl border border-border bg-background p-3"
                        >
                          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                            <ChatFileIcon className="h-5 w-5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-foreground">
                              {item.fileName || 'Tệp đính kèm'}
                            </p>
                            <p className="text-[11px] text-muted">
                              {item.senderName} · {formatChatFileSize(item.size) || 'Tài liệu'} ·{' '}
                              {formatDate(item.createdAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadChatAttachment({
                                id: item.id,
                                type: 'FILE',
                                url: item.url as string,
                                fileName: item.fileName,
                                mimeType: item.mimeType,
                                size: item.size,
                              })
                            }
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground hover:bg-secondary/60 hover:text-primary cursor-pointer"
                          >
                            <ChatDownloadIcon className="h-3.5 w-3.5" />
                            <span>Tải xuống</span>
                          </button>
                        </div>
                      ))}
                  </div>
                )}

              {(filter === 'ALL' || filter === 'POST') &&
                items.some((i) => i.type === 'POST') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {items
                      .filter((i) => i.type === 'POST')
                      .map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-border bg-background p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between text-[11px] text-muted">
                            <span className="inline-flex items-center gap-1 font-semibold text-foreground truncate">
                              <ChatPostLinkIcon className="h-3.5 w-3.5 text-primary shrink-0" />
                              {item.senderName}
                            </span>
                            <span className="tabular-nums">
                              {formatDate(item.createdAt)}
                            </span>
                          </div>
                          <ChatPostEmbedCard
                            post={item.sharedPost}
                            postId={item.sharedPost?.id}
                            variant="preview"
                            onOpenPost={(pid) => {
                              onOpenPost?.(pid);
                              onClose();
                            }}
                          />
                        </div>
                      ))}
                  </div>
                )}

              <div
                ref={loadMoreTriggerRef}
                className="flex h-8 items-center justify-center"
              >
                {mediaQuery.isFetchingNextPage && (
                  <div className="inline-flex items-center gap-2 text-xs text-muted">
                    <LoadingSpinner size="sm" />
                    <span>Đang tải thêm...</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
