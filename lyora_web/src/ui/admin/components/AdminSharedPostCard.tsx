import React from 'react';
import { AppImage, formatDateTime } from '@/core';
import type { PostMediaItem, SharedPostPreview } from '@/features/posts';
import {
  EyeOffIcon,
  LockIcon,
  ShareIcon,
  ZoomInIcon,
} from './AdminIcons';
import { AdminPostVisibilityChip } from './AdminPostVisibilityChip';
import { SocialRichText } from '../../shared/SocialRichText';

export interface AdminPostSummarySource {
  content: string;
  media?: PostMediaItem[];
  sharedPostId?: string | null;
  sharedPost?: SharedPostPreview | null;
}

export function resolveEffectiveSharedPost(
  source: Pick<AdminPostSummarySource, 'sharedPostId' | 'sharedPost'>,
): SharedPostPreview | null {
  if (source.sharedPost) return source.sharedPost;
  if (source.sharedPostId) {
    return {
      id: source.sharedPostId,
      isUnavailable: true,
    };
  }
  return null;
}

export function summarizeSharedMediaCount(media?: PostMediaItem[]): string | null {
  if (!media || media.length === 0) return null;
  let images = 0;
  let videos = 0;
  let audios = 0;
  for (const item of media) {
    if (item.type === 'IMAGE') images += 1;
    else if (item.type === 'VIDEO') videos += 1;
    else if (item.type === 'AUDIO') audios += 1;
  }
  const parts: string[] = [];
  if (images > 0) parts.push(`${images} ảnh`);
  if (videos > 0) parts.push(`${videos} video`);
  if (audios > 0) parts.push(`${audios} ghi âm`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function formatAdminPostSummary(source: AdminPostSummarySource): string {
  const trimmed = source.content.trim();
  if (trimmed) return trimmed;

  const shared = resolveEffectiveSharedPost(source);
  if (shared) {
    if (shared.isUnavailable) {
      return 'Chia sẻ bài viết gốc (hiện không khả dụng)';
    }
    const origAuthor = shared.author?.fullName?.trim() || 'Người dùng Lyora';
    return `Đã chia sẻ bài viết của ${origAuthor}`;
  }

  if (source.media && source.media.length > 0) {
    return '(Bài viết chỉ đính kèm phương tiện)';
  }

  return '(Bài viết không có nội dung văn bản)';
}

export interface AdminSharedPostCardProps {
  sharedPost: SharedPostPreview | null;
  onOpenOriginalPost?: (postId: string) => void;
  onOpenLightbox?: (items: PostMediaItem[], index: number) => void;
  onHashtagClick?: (tag: string) => void;
  compact?: boolean;
}

export const AdminSharedPostCard: React.FC<AdminSharedPostCardProps> = ({
  sharedPost,
  onOpenOriginalPost,
  onOpenLightbox,
  onHashtagClick,
  compact = false,
}) => {
  if (!sharedPost || sharedPost.isUnavailable) {
    return (
      <div
        role="note"
        aria-label="Bài viết không tồn tại hoặc đã bị xóa"
        className="rounded-xl border border-dashed border-border bg-card p-3.5 flex items-start gap-3 text-xs text-muted"
      >
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-background text-muted">
          <LockIcon className="w-4 h-4" />
        </span>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-foreground">
              Bài viết không tồn tại hoặc đã bị xóa
            </p>
            {sharedPost?.id && (
              <span className="rounded bg-background px-1.5 py-0.5 font-mono text-[11px] border border-border/80">
                #{sharedPost.id.slice(0, 8)}
              </span>
            )}
          </div>
          <p className="leading-relaxed">
            Bài viết gốc được chia sẻ đã bị xóa vĩnh viễn khỏi hệ thống hoặc không còn tồn tại trong cơ sở dữ liệu.
          </p>
        </div>
      </div>
    );
  }

  const authorName = sharedPost.author?.fullName?.trim() || 'Người dùng Lyora';
  const authorEmail = sharedPost.author?.email?.trim() || '';
  const visibility = sharedPost.visibility ?? 'PUBLIC';
  const media = sharedPost.media ?? [];
  const visualMedia = media.filter(
    (item) => item.type === 'IMAGE' || item.type === 'VIDEO',
  );
  const displayContent = sharedPost.content?.trim() ?? '';
  const isOriginalHidden = sharedPost.moderationStatus === 'HIDDEN';

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      {/* Embedded Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-background/40 px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {sharedPost.author?.avatarUrl ? (
            <AppImage
              src={sharedPost.author.avatarUrl}
              alt={authorName}
              rounded
              className="h-8 w-8 shrink-0 border border-border"
            />
          ) : (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border bg-secondary text-xs font-semibold text-primary-active">
              {authorName.charAt(0).toUpperCase()}
            </span>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded border border-secondary-strong bg-secondary/70 px-1.5 py-0.5 text-[10px] font-semibold text-primary-active">
                <ShareIcon className="w-3 h-3" />
                <span>Bài viết gốc</span>
              </span>
              <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
                {authorName}
              </span>
              <AdminPostVisibilityChip visibility={visibility} />
              {isOriginalHidden && (
                <span className="inline-flex items-center gap-1 rounded-full border border-warning/35 bg-warning/10 px-2 py-0.5 text-[10px] font-medium text-warning">
                  <EyeOffIcon className="w-3 h-3" />
                  <span>Đã ẩn</span>
                </span>
              )}
            </div>

            <p className="text-[11px] text-muted truncate tabular-nums">
              {authorEmail ? `${authorEmail} · ` : ''}
              {sharedPost.createdAt
                ? formatDateTime(sharedPost.createdAt)
                : `#${sharedPost.id.slice(0, 8)}`}
            </p>
          </div>
        </div>

        {onOpenOriginalPost && (
          <button
            type="button"
            onClick={() => onOpenOriginalPost(sharedPost.id)}
            className="shrink-0 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-primary hover:bg-secondary/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            Xem bài gốc
          </button>
        )}
      </div>

      {/* Embedded Body */}
      <div className={`${compact ? 'p-3' : 'p-3.5 sm:p-4'} space-y-3`}>
        {displayContent ? (
          <p
            className={`whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground ${
              compact ? 'line-clamp-4' : ''
            }`}
          >
            <SocialRichText
              content={displayContent}
              mentions={sharedPost.mentions}
              mode="admin"
              onHashtagClick={onHashtagClick}
            />
          </p>
        ) : media.length === 0 ? (
          <p className="text-xs italic text-muted">
            Bài viết gốc không có nội dung văn bản.
          </p>
        ) : null}

        {media.length > 0 && (
          <div
            className={`grid gap-2 ${
              media.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
            }`}
          >
            {media.map((item, idx) => {
              const visualIndex = visualMedia.indexOf(item);
              const maxMediaHeight = compact
                ? 'max-h-[260px]'
                : media.length === 1
                  ? 'max-h-[520px]'
                  : 'max-h-[320px]';

              return (
                <div
                  key={item.id ?? `${item.url}-${idx}`}
                  className={`rounded-lg border border-border bg-background/60 overflow-hidden ${
                    item.type === 'AUDIO' && media.length > 1
                      ? 'sm:col-span-2'
                      : ''
                  }`}
                >
                  {item.type === 'IMAGE' ? (
                    onOpenLightbox ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenLightbox(
                            visualMedia,
                            visualIndex >= 0 ? visualIndex : 0,
                          )
                        }
                        title="Nhấn để phóng to ảnh bài viết gốc"
                        className="group relative block w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                      >
                        <AppImage
                          src={item.url}
                          alt={item.alt || `Ảnh bài viết gốc ${idx + 1}`}
                          objectFit="contain"
                          className={`w-full h-auto rounded-none ${maxMediaHeight}`}
                        />
                        <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full border border-border bg-card/90 px-2 py-0.5 text-[11px] font-medium text-foreground shadow-xs opacity-90 group-hover:opacity-100 transition-opacity">
                          <ZoomInIcon className="w-3 h-3 text-primary" />
                          <span>Phóng to</span>
                        </span>
                      </button>
                    ) : (
                      <AppImage
                        src={item.url}
                        alt={item.alt || `Ảnh bài viết gốc ${idx + 1}`}
                        objectFit="contain"
                        className={`w-full h-auto rounded-none ${maxMediaHeight}`}
                      />
                    )
                  ) : item.type === 'VIDEO' ? (
                    <video
                      src={item.url}
                      controls
                      playsInline
                      className={`w-full h-auto object-contain bg-foreground ${maxMediaHeight}`}
                    />
                  ) : (
                    <div className="p-3 space-y-1">
                      <p className="text-xs font-medium text-muted">
                        Bản ghi âm đính kèm
                      </p>
                      <audio src={item.url} controls className="w-full" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
