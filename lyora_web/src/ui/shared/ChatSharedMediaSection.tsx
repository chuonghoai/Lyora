import React, { useState } from 'react';
import { AppImage, ErrorState, formatRelativeTime } from '@/core';
import {
  useConversationMediaQuery,
  type ConversationMediaFilter,
  type MessageAttachment,
  type MessageConversationScope,
} from '@/features/messages';
import { ChatAudioPlayer } from './ChatAudioPlayer';
import {
  ChatAudioWaveIcon,
  ChatImageIcon,
  ChatPostLinkIcon,
  ChatVideoIcon,
} from './ChatIcons';
import { ChatPostEmbedCard } from './ChatPostEmbedCard';

export interface ChatSharedMediaSectionProps {
  scope: MessageConversationScope;
  conversationId: string;
  onOpenLightbox?: (items: MessageAttachment[], index: number) => void;
  onOpenPost?: (postId: string) => void;
}

const FILTER_OPTIONS: Array<{ value: ConversationMediaFilter; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'IMAGE', label: 'Ảnh' },
  { value: 'VIDEO', label: 'Video' },
  { value: 'AUDIO', label: 'Âm thanh' },
  { value: 'POST', label: 'Bài viết' },
];

export const ChatSharedMediaSection: React.FC<ChatSharedMediaSectionProps> = ({
  scope,
  conversationId,
  onOpenLightbox,
  onOpenPost,
}) => {
  const [filter, setFilter] = useState<ConversationMediaFilter>('ALL');

  const mediaQuery = useConversationMediaQuery(scope, conversationId, filter, {
    limit: 30,
  });

  const data = mediaQuery.data;
  const items = data?.items ?? [];
  const counts = data?.counts ?? { all: 0, image: 0, video: 0, audio: 0, post: 0 };

  const imageAttachments: MessageAttachment[] = items
    .filter((item) => item.type === 'IMAGE' && item.url)
    .map((item) => ({
      id: item.id,
      type: 'IMAGE',
      url: item.url as string,
      fileName: item.fileName,
    }));

  return (
    <section aria-label="Phương tiện và bài viết đã chia sẻ" className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h5 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
          <ChatImageIcon className="h-3.5 w-3.5 text-primary" />
          <span>Phương tiện & Bài viết</span>
        </h5>
        <span className="text-xs text-muted tabular-nums">
          {counts.all} mục
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Lọc phương tiện hội thoại"
        className="flex flex-wrap gap-1 rounded-xl border border-border bg-background p-1"
      >
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={filter === opt.value}
            onClick={() => setFilter(opt.value)}
            className={`flex-1 min-w-[54px] rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              filter === opt.value
                ? 'bg-card text-primary shadow-xs border border-border'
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
        <div className="rounded-xl border border-dashed border-border bg-background/50 p-4 text-center space-y-1.5">
          <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-card border border-border text-muted">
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
                  if (media.type === 'VIDEO' && media.url) {
                    return (
                      <a
                        key={media.id}
                        href={media.url}
                        target="_blank"
                        rel="noreferrer"
                        title={media.fileName || 'Xem video'}
                        className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-foreground/10"
                      >
                        <video
                          src={media.url}
                          preload="metadata"
                          muted
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute bottom-1 right-1 inline-flex items-center justify-center rounded bg-foreground/75 p-1 text-card">
                          <ChatVideoIcon className="h-3 w-3" />
                        </span>
                      </a>
                    );
                  }

                  const imgIdx = imageAttachments.findIndex(
                    (att) => att.id === media.id || att.url === media.url,
                  );

                  return (
                    <button
                      key={media.id}
                      type="button"
                      onClick={() => {
                        if (onOpenLightbox && imageAttachments.length > 0) {
                          onOpenLightbox(
                            imageAttachments,
                            Math.max(0, imgIdx),
                          );
                        }
                      }}
                      className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-background cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <AppImage
                        src={media.thumbnailUrl || media.url || ''}
                        alt={media.fileName || 'Hình ảnh hội thoại'}
                        className="h-full w-full object-cover rounded-none"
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
        </div>
      )}
    </section>
  );
};
