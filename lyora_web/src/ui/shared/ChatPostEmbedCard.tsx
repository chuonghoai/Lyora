import React from 'react';
import { AppImage, formatRelativeTime } from '@/core';
import type { MessageSharedPostPreview } from '@/features/messages';
import {
  ChatAudioWaveIcon,
  ChatExternalIcon,
  ChatLockIcon,
  ChatPlayIcon,
  ChatPostLinkIcon,
  ChatVideoIcon,
} from './ChatIcons';

export interface ChatPostEmbedCardProps {
  post: MessageSharedPostPreview | null;
  postId?: string | null;
  variant?: 'outgoing' | 'incoming' | 'preview';
  onOpenPost?: (postId: string) => void;
}

export const ChatPostEmbedCard: React.FC<ChatPostEmbedCardProps> = ({
  post,
  postId,
  variant = 'incoming',
  onOpenPost,
}) => {
  const isOutgoing = variant === 'outgoing';
  const isPreview = variant === 'preview';
  const targetPostId = post?.id || postId || '';
  const canOpen = Boolean(onOpenPost && targetPostId);

  const outerBubbleClass = isPreview
    ? 'w-full overflow-hidden rounded-xl border border-border bg-card text-foreground'
    : isOutgoing
      ? 'w-[300px] sm:w-[340px] max-w-full overflow-hidden rounded-2xl rounded-br-sm border border-primary/35 bg-card text-foreground shadow-sm'
      : 'w-[300px] sm:w-[340px] max-w-full overflow-hidden rounded-2xl rounded-bl-sm border border-border bg-card text-foreground shadow-sm';

  if (!post || post.isUnavailable) {
    return (
      <div
        role="note"
        className={`${outerBubbleClass} flex items-start gap-3 p-3.5 text-xs`}
      >
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-background text-muted">
          <ChatLockIcon className="h-4 w-4" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <p className="font-semibold text-foreground">
            Bài viết không tồn tại hoặc đã bị xóa
          </p>
          <p className="leading-relaxed text-muted">
            Nội dung này có thể đã bị xóa vĩnh viễn, bị ẩn hoặc giới hạn quyền xem.
          </p>
        </div>
      </div>
    );
  }

  const authorName = post.author?.fullName || 'Người dùng Lyora';
  const authorInitial = authorName.charAt(0).toUpperCase() || 'L';
  const visualMedia = (post.media ?? []).filter((m) => m.type !== 'AUDIO');
  const audioMedia = (post.media ?? []).filter((m) => m.type === 'AUDIO');
  const displayedVisual = visualMedia.slice(0, 2);
  const remainingVisual = Math.max(0, visualMedia.length - displayedVisual.length);
  const contentText = post.content?.trim() ?? '';

  const handleOpen = () => {
    if (canOpen && onOpenPost) {
      onOpenPost(targetPostId);
    }
  };

  return (
    <article className={outerBubbleClass}>
      {/* Header tác giả bài viết mini */}
      <div
        className={`flex items-center justify-between gap-2.5 ${
          isPreview ? 'px-3 pt-2.5 pb-2' : 'px-3.5 pt-3 pb-2.5'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {post.author?.avatarUrl ? (
            <AppImage
              src={post.author.avatarUrl}
              alt={authorName}
              rounded
              className={`${
                isPreview ? 'h-7 w-7' : 'h-9 w-9'
              } shrink-0 border border-border`}
            />
          ) : (
            <span
              className={`grid shrink-0 place-items-center rounded-full border border-border bg-secondary font-bold text-primary-active ${
                isPreview ? 'h-7 w-7 text-xs' : 'h-9 w-9 text-sm'
              }`}
            >
              {authorInitial}
            </span>
          )}
          <div className="min-w-0">
            <p
              className={`truncate font-semibold leading-tight text-foreground ${
                isPreview ? 'text-xs' : 'text-sm'
              }`}
            >
              {authorName}
            </p>
            {post.createdAt && (
              <p
                className={`text-muted tabular-nums ${
                  isPreview ? 'text-[10px]' : 'text-xs'
                }`}
              >
                {formatRelativeTime(post.createdAt)}
              </p>
            )}
          </div>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            isOutgoing
              ? 'bg-secondary text-primary-active'
              : 'bg-background text-muted'
          }`}
        >
          <ChatPostLinkIcon className="h-3 w-3" />
          <span>Bài viết</span>
        </span>
      </div>

      {/* Nội dung chữ của bài viết */}
      {contentText && (
        <div className={isPreview ? 'px-3 pb-2.5' : 'px-3.5 pb-3'}>
          <p
            className={`whitespace-pre-line break-words text-foreground ${
              isPreview
                ? 'line-clamp-2 text-xs leading-relaxed'
                : 'line-clamp-3 text-sm leading-relaxed'
            }`}
          >
            {contentText}
          </p>
        </div>
      )}

      {/* Khối phương tiện tràn mép ngang như một bài viết mini thực thụ */}
      {displayedVisual.length > 0 && (
        <div
          onClick={canOpen ? handleOpen : undefined}
          className={`relative w-full overflow-hidden border-t border-border/70 bg-foreground ${
            canOpen ? 'cursor-pointer group/media' : ''
          }`}
        >
          {displayedVisual.length === 1 ? (
            (() => {
              const firstMedia = displayedVisual[0];
              if (firstMedia.type === 'IMAGE') {
                return (
                  <AppImage
                    src={firstMedia.url}
                    alt={firstMedia.alt || 'Ảnh bài viết'}
                    objectFit="contain"
                    className={`block w-full object-contain bg-foreground rounded-none transition-transform duration-200 group-hover/media:scale-[1.01] ${
                      isPreview ? 'h-36' : 'h-auto max-h-64 min-h-[168px]'
                    }`}
                  />
                );
              }
              return (
                <div
                  className={`relative w-full bg-foreground ${
                    isPreview ? 'h-36' : 'h-48 sm:h-56'
                  }`}
                >
                  <video
                    src={firstMedia.url}
                    preload="metadata"
                    muted
                    playsInline
                    className="h-full w-full object-contain bg-foreground pointer-events-none"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-foreground/20 group-hover/media:bg-foreground/30 transition-colors">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-foreground/65 text-card shadow-sm">
                      <ChatPlayIcon className="h-5 w-5 translate-x-0.5" />
                    </span>
                  </span>
                  <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-foreground/70 px-2 py-0.5 text-[11px] font-semibold text-card">
                    <ChatVideoIcon className="h-3 w-3" />
                    <span>Video</span>
                  </span>
                </div>
              );
            })()
          ) : (
            <div className="grid grid-cols-2 gap-0.5 bg-border/60">
              {displayedVisual.map((mediaItem, idx) => {
                const isLastWithMore = idx === displayedVisual.length - 1 && remainingVisual > 0;
                return (
                  <div
                    key={mediaItem.id ?? `${mediaItem.url}-${idx}`}
                    className={`relative overflow-hidden bg-foreground ${
                      isPreview ? 'h-28' : 'h-40 sm:h-44'
                    }`}
                  >
                    {mediaItem.type === 'IMAGE' ? (
                      <AppImage
                        src={mediaItem.url}
                        alt={mediaItem.alt || `Ảnh bài viết ${idx + 1}`}
                        objectFit="contain"
                        className="h-full w-full object-contain rounded-none"
                      />
                    ) : (
                      <>
                        <video
                          src={mediaItem.url}
                          preload="metadata"
                          muted
                          playsInline
                          className="h-full w-full object-contain bg-foreground pointer-events-none"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-foreground/20 text-card">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-foreground/65">
                            <ChatPlayIcon className="h-4 w-4 translate-x-0.5" />
                          </span>
                        </span>
                      </>
                    )}
                    {isLastWithMore && (
                      <div className="absolute inset-0 flex items-center justify-center bg-foreground/55">
                        <span className="text-base font-bold text-card tabular-nums">
                          +{remainingVisual}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Chỉ báo nếu bài viết chỉ có tệp âm thanh */}
      {displayedVisual.length === 0 && audioMedia.length > 0 && (
        <div
          className={`flex items-center gap-2 border-t border-border/70 bg-background/60 text-xs font-medium text-muted ${
            isPreview ? 'px-3 py-2' : 'px-3.5 py-2.5'
          }`}
        >
          <ChatAudioWaveIcon className="h-4 w-4 shrink-0 text-primary" />
          <span>
            {audioMedia.length > 1
              ? `Bài viết kèm ${audioMedia.length} tệp âm thanh`
              : 'Bài viết kèm tệp âm thanh'}
          </span>
        </div>
      )}

      {/* Thanh hành động mở chi tiết bài viết gắn liền đáy thẻ */}
      {canOpen && (
        <button
          type="button"
          onClick={handleOpen}
          className={`flex w-full items-center justify-between border-t border-border/70 font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${
            isPreview ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-xs'
          } ${
            isOutgoing
              ? 'bg-secondary/45 text-primary-active hover:bg-secondary/75'
              : 'bg-background/70 text-foreground hover:bg-background'
          }`}
        >
          <span>Xem bài viết</span>
          <ChatExternalIcon className="h-3.5 w-3.5 shrink-0" />
        </button>
      )}
    </article>
  );
};
