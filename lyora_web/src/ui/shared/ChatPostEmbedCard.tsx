import React from 'react';
import { AppImage, formatRelativeTime } from '@/core';
import type { MessageSharedPostPreview } from '@/features/messages';
import { ChatExternalIcon, ChatLockIcon, ChatVideoIcon } from './ChatIcons';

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
  const targetPostId = post?.id || postId || '';

  if (!post || post.isUnavailable) {
    return (
      <div
        role="note"
        className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
          isOutgoing
            ? 'border-on-primary/25 bg-on-primary/10 text-on-primary'
            : 'border-border bg-background/70 text-muted'
        }`}
      >
        <span
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
            isOutgoing
              ? 'border-on-primary/30 bg-on-primary/15 text-on-primary'
              : 'border-border bg-card text-muted'
          }`}
        >
          <ChatLockIcon className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <p className={`font-semibold ${isOutgoing ? 'text-on-primary' : 'text-foreground'}`}>
            Bài viết hiện không khả dụng
          </p>
          <p className="leading-relaxed opacity-90">
            Nội dung này có thể đã bị xóa, ẩn hoặc giới hạn quyền xem.
          </p>
        </div>
      </div>
    );
  }

  const authorName = post.author?.fullName || 'Người dùng Lyora';
  const authorInitial = authorName.charAt(0).toUpperCase() || 'L';
  const visualMedia = (post.media ?? []).filter((m) => m.type !== 'AUDIO');
  const firstMedia = visualMedia[0];
  const contentText = post.content?.trim() ?? '';

  const cardSurface = isOutgoing
    ? 'border-on-primary/25 bg-on-primary/12 text-on-primary'
    : 'border-border bg-background/60 text-foreground';

  const secondaryText = isOutgoing ? 'text-on-primary/80' : 'text-muted';

  return (
    <div className={`overflow-hidden rounded-xl border ${cardSurface}`}>
      {firstMedia && (
        <div className="relative h-36 w-full overflow-hidden border-b border-border/30 bg-background/40">
          {firstMedia.type === 'IMAGE' ? (
            <AppImage
              src={firstMedia.url}
              alt={firstMedia.alt || 'Ảnh bài viết'}
              className="h-full w-full object-cover rounded-none"
            />
          ) : (
            <div className="relative h-full w-full bg-foreground/10">
              <video
                src={firstMedia.url}
                preload="metadata"
                muted
                className="h-full w-full object-cover"
              />
              <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-foreground/75 px-2 py-0.5 text-[10px] font-semibold text-card">
                <ChatVideoIcon className="h-3 w-3" />
                Video
              </span>
            </div>
          )}
          {visualMedia.length > 1 && (
            <span className="absolute right-2 top-2 rounded-full bg-foreground/75 px-2 py-0.5 text-[10px] font-semibold text-card tabular-nums">
              +{visualMedia.length - 1}
            </span>
          )}
        </div>
      )}

      <div className="space-y-2 p-3">
        <div className="flex items-center gap-2 min-w-0">
          {post.author?.avatarUrl ? (
            <AppImage
              src={post.author.avatarUrl}
              alt={authorName}
              rounded
              className="h-7 w-7 shrink-0 border border-border/50"
            />
          ) : (
            <span
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                isOutgoing
                  ? 'bg-on-primary/20 text-on-primary'
                  : 'bg-secondary text-primary-active'
              }`}
            >
              {authorInitial}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold leading-tight">
              {authorName}
            </p>
            {post.createdAt && (
              <p className={`text-[10px] ${secondaryText}`}>
                {formatRelativeTime(post.createdAt)}
              </p>
            )}
          </div>
        </div>

        {contentText && (
          <p className="line-clamp-3 whitespace-pre-line break-words text-xs leading-relaxed">
            {contentText}
          </p>
        )}

        {onOpenPost && targetPostId && (
          <button
            type="button"
            onClick={() => onOpenPost(targetPostId)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              isOutgoing
                ? 'bg-on-primary/20 text-on-primary hover:bg-on-primary/30'
                : 'bg-secondary text-primary-active hover:bg-secondary-strong/50'
            }`}
          >
            <span>Xem bài viết</span>
            <ChatExternalIcon className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
};
