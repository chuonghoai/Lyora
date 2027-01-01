import React, { useState } from 'react';
import { AppImage, ErrorState, formatRelativeTime } from '@/core';
import {
  useConversationMediaQuery,
  type ConversationMediaFilter,
  type MessageConversationScope,
} from '@/features/messages';
import { ChatAudioPlayer } from './ChatAudioPlayer';
import {
  ChatAudioWaveIcon,
  ChatChevronRightIcon,
  ChatDownloadIcon,
  ChatFileIcon,
  ChatImageIcon,
  ChatPlayIcon,
  ChatPostLinkIcon,
  ChatVideoIcon,
} from './ChatIcons';
import { downloadChatAttachment, formatChatFileSize } from './chatMessageHelpers';
import type { ChatMediaLightboxItem } from './ChatMediaLightboxModal';
import { ChatPostEmbedCard } from './ChatPostEmbedCard';
import { ChatSharedMediaModal } from './ChatSharedMediaModal';

export interface ChatSharedMediaSectionProps {
  scope: MessageConversationScope;
  conversationId: string;
  onOpenLightbox?: (items: ChatMediaLightboxItem[], index: number) => void;
  onOpenPost?: (postId: string) => void;
}

const FILTER_OPTIONS: Array<{ value: ConversationMediaFilter; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'IMAGE', label: 'Ảnh' },
  { value: 'VIDEO', label: 'Video' },
  { value: 'AUDIO', label: 'Thoại' },
  { value: 'FILE', label: 'Tệp' },
  { value: 'POST', label: 'Bài viết' },
];

export const ChatSharedMediaSection: React.FC<ChatSharedMediaSectionProps> = ({
  scope,
  conversationId,
  onOpenLightbox,
  onOpenPost,
}) => {
  const [filter, setFilter] = useState<ConversationMediaFilter>('ALL');
  const [isAllModalOpen, setIsAllModalOpen] = useState(false);

  const mediaQuery = useConversationMediaQuery(scope, conversationId, filter, {
    limit: 8,
  });

  const data = mediaQuery.data;
  const items = data?.items ?? [];
  const counts = data?.counts ?? { all: 0, image: 0, video: 0, audio: 0, file: 0, post: 0 };

  const visualLightboxItems: ChatMediaLightboxItem[] = items
    .filter(
      (item): item is typeof item & { url: string; type: 'IMAGE' | 'VIDEO' } =>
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

  return (
    <section aria-label="Phương tiện và bài viết đã chia sẻ" className="p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h5 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted min-w-0">
          <ChatImageIcon className="h-3.5 w-3.5 text-primary shrink-0" />
          <span className="truncate">Phương tiện & Bài viết</span>
        </h5>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted tabular-nums">
            {counts.all} mục
          </span>
          {counts.all > 0 && (
            <button
              type="button"
              onClick={() => setIsAllModalOpen(true)}
              className="inline-flex items-center gap-0.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              <span>Tất cả</span>
              <ChatChevronRightIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-background/60 p-2.5 space-y-2.5">
        <div
          role="tablist"
          aria-label="Lọc phương tiện hội thoại"
          className="grid grid-cols-6 gap-1 rounded-xl border border-border bg-card p-1"
        >
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={filter === opt.value}
              onClick={() => setFilter(opt.value)}
              className={`rounded-lg px-1 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                filter === opt.value
                  ? 'bg-secondary text-primary-active shadow-xs'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {mediaQuery.isLoading ? (
          <div className="grid grid-cols-3 gap-1.5 animate-pulse">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-square rounded-lg bg-secondary/40 border border-border/50"
              />
            ))}
          </div>
        ) : mediaQuery.isError ? (
          <ErrorState
            compact
            title="Không thể tải phương tiện"
            description="Vui lòng thử lại sau."
            onRetry={() => void mediaQuery.refetch()}
          />
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/70 p-4 text-center space-y-1.5">
            <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-background border border-border text-muted">
              {filter === 'VIDEO' ? (
                <ChatVideoIcon className="h-4 w-4" />
              ) : filter === 'AUDIO' ? (
                <ChatAudioWaveIcon className="h-4 w-4" />
              ) : filter === 'POST' ? (
                <ChatPostLinkIcon className="h-4 w-4" />
              ) : (
                <ChatImageIcon className="h-4 w-4" />
              )}
            </div>
            <p className="text-xs font-medium text-foreground">
              Chưa có dữ liệu phù hợp
            </p>
            <p className="text-[11px] text-muted leading-relaxed">
              Ảnh, video, bản ghi âm và bài viết chia sẻ trong hội thoại sẽ hiển thị tại đây.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Lưới Ảnh & Video */}
            {items.some((i) => i.type === 'IMAGE' || i.type === 'VIDEO') && (
              <div className="grid grid-cols-3 gap-1.5">
                {items
                  .filter((i) => i.type === 'IMAGE' || i.type === 'VIDEO')
                  .map((media) => {
                    const mediaIdx = visualLightboxItems.findIndex(
                      (att) => att.id === media.id || att.url === media.url,
                    );

                    if (media.type === 'VIDEO' && media.url) {
                      return (
                        <button
                          key={media.id}
                          type="button"
                          onClick={() => {
                            if (onOpenLightbox && visualLightboxItems.length > 0) {
                              onOpenLightbox(
                                visualLightboxItems,
                                Math.max(0, mediaIdx),
                              );
                            }
                          }}
                          aria-label={`Xem video ${media.fileName || 'đã chia sẻ'}`}
                          title={media.fileName || 'Xem video'}
                          className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        >
                          <video
                            src={media.url}
                            preload="metadata"
                            muted
                            playsInline
                            className="h-full w-full object-contain bg-foreground pointer-events-none"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-foreground/25 text-card group-hover:bg-foreground/35 transition-colors">
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-foreground/65">
                              <ChatPlayIcon className="h-3.5 w-3.5 translate-x-0.5" />
                            </span>
                          </span>
                        </button>
                      );
                    }

                    return (
                      <button
                        key={media.id}
                        type="button"
                        onClick={() => {
                          if (onOpenLightbox && visualLightboxItems.length > 0) {
                            onOpenLightbox(
                              visualLightboxItems,
                              Math.max(0, mediaIdx),
                            );
                          }
                        }}
                        className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <AppImage
                          src={media.thumbnailUrl || media.url || ''}
                          alt={media.fileName || 'Hình ảnh hội thoại'}
                          objectFit="contain"
                          className="h-full w-full object-contain rounded-none"
                        />
                      </button>
                    );
                  })}
              </div>
            )}

          {/* Danh sách Audio */}
          {items.some((i) => i.type === 'AUDIO') && (
            <div className="space-y-2">
              {items
                .filter((i) => i.type === 'AUDIO' && i.url)
                .map((audio) => (
                  <div
                    key={audio.id}
                    className="rounded-xl border border-border bg-background/50 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px] text-muted">
                      <span className="font-medium text-foreground truncate">
                        {audio.senderName}
                      </span>
                      <span className="tabular-nums shrink-0">
                        {formatRelativeTime(audio.createdAt)}
                      </span>
                    </div>
                    <ChatAudioPlayer
                      src={audio.url as string}
                      initialDuration={audio.duration}
                      variant="incoming"
                      compact
                    />
                  </div>
                ))}
            </div>
          )}

          {/* Danh sách Tệp tài liệu */}
          {items.some((i) => i.type === 'FILE') && (
            <div className="space-y-2">
              {items
                .filter((i) => i.type === 'FILE' && i.url)
                .map((fileItem) => (
                  <div
                    key={fileItem.id}
                    className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-2.5"
                  >
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                      <ChatFileIcon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-foreground">
                        {fileItem.fileName || 'Tệp đính kèm'}
                      </p>
                      <p className="text-[10px] text-muted">
                        {formatChatFileSize(fileItem.size) || 'Tài liệu'} · {formatRelativeTime(fileItem.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadChatAttachment({
                          id: fileItem.id,
                          type: 'FILE',
                          url: fileItem.url as string,
                          fileName: fileItem.fileName,
                          mimeType: fileItem.mimeType,
                          size: fileItem.size,
                        })
                      }
                      aria-label={`Tải xuống ${fileItem.fileName || 'tệp'}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted hover:text-primary cursor-pointer"
                    >
                      <ChatDownloadIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
            </div>
          )}

          {/* Danh sách Bài viết đã chia sẻ */}
          {items.some((i) => i.type === 'POST') && (
            <div className="space-y-2">
              {items
                .filter((i) => i.type === 'POST')
                .map((postItem) => (
                  <div key={postItem.id} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-muted px-0.5">
                      <span className="font-medium text-foreground truncate">
                        {postItem.senderName} đã chia sẻ
                      </span>
                      <span className="tabular-nums shrink-0">
                        {formatRelativeTime(postItem.createdAt)}
                      </span>
                    </div>
                    <ChatPostEmbedCard
                      post={postItem.sharedPost}
                      variant="incoming"
                      onOpenPost={onOpenPost}
                    />
                  </div>
                ))}
            </div>
          )}
          {/* Nút xem tất cả khi còn nhiều mục hơn preview 8 */}
          {counts.all > 0 && (
            <button
              type="button"
              onClick={() => setIsAllModalOpen(true)}
              className="flex w-full items-center justify-center gap-1 rounded-xl border border-border bg-card py-1.5 text-xs font-semibold text-primary hover:bg-secondary/50 transition-colors cursor-pointer"
            >
              <span>Xem tất cả ({counts.all})</span>
              <ChatChevronRightIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
      </div>

      <ChatSharedMediaModal
        isOpen={isAllModalOpen}
        onClose={() => setIsAllModalOpen(false)}
        scope={scope}
        conversationId={conversationId}
        initialFilter={filter}
        onOpenLightbox={onOpenLightbox}
        onOpenPost={onOpenPost}
      />
    </section>
  );
};
