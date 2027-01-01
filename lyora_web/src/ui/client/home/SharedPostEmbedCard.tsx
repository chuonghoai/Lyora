import React from 'react';
import { AppImage, formatDateTime, formatRelativeTime } from '@/core';
import type { PostMediaItem, SharedPostPreview } from '@/features/posts';
import { SocialRichText } from '@/ui/shared/SocialRichText';
import { LockIcon } from './ClientIcons';
import {
  PostAudioPlayer,
  PostAvatarChip,
  PostMediaGallery,
  PostVisibilityBadge,
} from './PostCardPrimitives';

export interface SharedPostEmbedCardProps {
  sharedPost?: SharedPostPreview | null;
  onOpenPost?: (postId: string) => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenLightbox?: (items: PostMediaItem[], index: number) => void;
  compact?: boolean;
}

const CompactPreviewMedia: React.FC<{
  media: PostMediaItem[];
  onOpenLightbox?: (items: PostMediaItem[], index: number) => void;
}> = ({ media, onOpenLightbox }) => {
  if (media.length === 0) return null;

  const visualMedia = media.filter((item) => item.type !== 'AUDIO');
  const audioItems = media.filter((item) => item.type === 'AUDIO');
  const displayedVisual = visualMedia.slice(0, 4);
  const remainingVisual = Math.max(0, visualMedia.length - 4);

  const renderVisualItem = (
    item: PostMediaItem,
    index: number,
    extraCount: number,
    aspectClass: string,
    isSingle: boolean,
  ) => {
    if (item.type === 'VIDEO') {
      return (
        <div
          key={item.id ?? `${item.url}-${index}`}
          className="overflow-hidden rounded-lg border border-border bg-foreground"
        >
          <video
            src={item.url}
            controls
            playsInline
            preload="metadata"
            className={`block w-full object-contain bg-foreground ${aspectClass}`}
          />
        </div>
      );
    }

    const imageBody = (
      <>
        <AppImage
          src={item.url}
          alt={item.alt || `Ảnh đính kèm ${index + 1}`}
          objectFit="contain"
          className={`block w-full object-contain rounded-none ${
            isSingle ? 'h-auto max-h-64' : `h-full ${aspectClass}`
          }`}
        />
        {extraCount > 0 && (
          <div className="absolute inset-0 bg-foreground/55 flex items-center justify-center">
            <span className="text-lg font-bold text-card tabular-nums">
              +{extraCount}
            </span>
          </div>
        )}
      </>
    );

    if (onOpenLightbox) {
      return (
        <button
          key={item.id ?? `${item.url}-${index}`}
          type="button"
          onClick={() => onOpenLightbox(visualMedia, index)}
          className="relative block w-full overflow-hidden rounded-lg border border-border bg-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {imageBody}
        </button>
      );
    }

    return (
      <div
        key={item.id ?? `${item.url}-${index}`}
        className="relative w-full overflow-hidden rounded-lg border border-border bg-foreground"
      >
        {imageBody}
      </div>
    );
  };

  return (
    <div className="space-y-2">
      {displayedVisual.length === 1 &&
        renderVisualItem(displayedVisual[0], 0, 0, 'max-h-64', true)}

      {displayedVisual.length > 1 && (
        <div className="grid grid-cols-2 gap-1.5">
          {displayedVisual.map((item, idx) =>
            renderVisualItem(
              item,
              idx,
              idx === 3 ? remainingVisual : 0,
              'aspect-[4/3]',
              false,
            ),
          )}
        </div>
      )}

      {audioItems.map((item, idx) => (
        <PostAudioPlayer key={item.id ?? `${item.url}-${idx}`} item={item} />
      ))}
    </div>
  );
};

export const SharedPostEmbedCard: React.FC<SharedPostEmbedCardProps> = ({
  sharedPost,
  onOpenPost,
  onOpenUserProfile,
  onOpenLightbox,
  compact = false,
}) => {
  if (!sharedPost || sharedPost.isUnavailable) {
    return (
      <div
        role="note"
        aria-label="Bài viết gốc không tồn tại hoặc đã bị xóa"
        className="rounded-xl border border-border bg-background/60 p-3.5 flex items-start gap-2.5 text-xs text-muted"
      >
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted">
          <LockIcon className="w-4 h-4" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <p className="font-semibold text-foreground">
            Bài viết gốc không tồn tại hoặc đã bị xóa
          </p>
          <p className="leading-relaxed">
            Nội dung này có thể đã bị xóa vĩnh viễn, bị ẩn hoặc tác giả đã thay đổi quyền riêng tư.
          </p>
        </div>
      </div>
    );
  }

  const authorName = sharedPost.author?.fullName || 'Người dùng Lyora';
  const visibility = sharedPost.visibility ?? 'PUBLIC';
  const media = sharedPost.media ?? [];
  const displayContent = sharedPost.content?.trim() ?? '';

  return (
    <div className="rounded-xl border border-border bg-background/40 overflow-hidden transition-colors hover:border-secondary-strong/80">
      <div className={`${compact ? 'p-3.5' : 'p-3.5 sm:p-4'} space-y-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              disabled={!sharedPost.author?.id || !onOpenUserProfile}
              onClick={() => {
                if (sharedPost.author?.id && onOpenUserProfile) {
                  onOpenUserProfile(sharedPost.author.id);
                }
              }}
              aria-label={`Xem hồ sơ của ${authorName}`}
              className="shrink-0 rounded-full cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <PostAvatarChip
                name={authorName}
                avatarUrl={sharedPost.author?.avatarUrl}
                sizeClass="h-8 w-8 text-xs"
                avatarViolation={sharedPost.author?.avatarViolation}
              />
            </button>

            <div className="min-w-0">
              <button
                type="button"
                disabled={!sharedPost.author?.id || !onOpenUserProfile}
                onClick={() => {
                  if (sharedPost.author?.id && onOpenUserProfile) {
                    onOpenUserProfile(sharedPost.author.id);
                  }
                }}
                className="text-xs sm:text-sm font-semibold text-foreground hover:text-primary hover:underline truncate block text-left cursor-pointer disabled:cursor-default disabled:hover:no-underline disabled:hover:text-foreground"
              >
                {authorName}
              </button>

              <div className="flex items-center gap-1.5 text-[11px] text-muted">
                {sharedPost.createdAt && (
                  <>
                    <button
                      type="button"
                      disabled={!onOpenPost}
                      onClick={() => onOpenPost?.(sharedPost.id)}
                      className="hover:underline cursor-pointer disabled:cursor-default"
                    >
                      <time
                        dateTime={sharedPost.createdAt}
                        title={formatDateTime(sharedPost.createdAt)}
                      >
                        {formatRelativeTime(sharedPost.createdAt)}
                      </time>
                    </button>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <PostVisibilityBadge visibility={visibility} />
              </div>
            </div>
          </div>

          {onOpenPost && !compact && (
            <button
              type="button"
              onClick={() => onOpenPost(sharedPost.id)}
              className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-primary hover:bg-secondary/60 transition-colors cursor-pointer"
            >
              Xem bài gốc
            </button>
          )}
        </div>

        {displayContent && (
          <div
            role={onOpenPost && !compact ? 'button' : undefined}
            tabIndex={onOpenPost && !compact ? 0 : undefined}
            onClick={() => {
              if (onOpenPost && !compact) onOpenPost(sharedPost.id);
            }}
            onKeyDown={(e) => {
              if (onOpenPost && !compact && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onOpenPost(sharedPost.id);
              }
            }}
            className={
              onOpenPost && !compact
                ? 'cursor-pointer rounded-lg -mx-1 px-1 py-0.5 hover:bg-card/60 transition-colors'
                : ''
            }
          >
            <p className="whitespace-pre-line text-xs sm:text-sm leading-relaxed text-foreground break-words">
              <SocialRichText
                content={displayContent}
                mentions={sharedPost.mentions}
              />
            </p>
          </div>
        )}

        {media.length > 0 &&
          (compact || !onOpenLightbox ? (
            <CompactPreviewMedia media={media} onOpenLightbox={onOpenLightbox} />
          ) : (
            <PostMediaGallery media={media} onOpenLightbox={onOpenLightbox} />
          ))}
      </div>
    </div>
  );
};
