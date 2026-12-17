import React from 'react';
import { Button, formatDateTime, formatRelativeTime } from '@/core';
import type { Post, PostMediaItem } from '@/features/posts';
import { SocialRichText } from '@/ui/shared/SocialRichText';
import { CheckIcon, ClockIcon, CloseIcon } from '../home/ClientIcons';
import { PostAudioPlayer, PostAvatarChip, PostMediaGallery } from '../home/PostCard';

export interface GroupPendingPostCardProps {
  post: Post;
  isBusy?: boolean;
  richTextMode?: 'client' | 'admin';
  onApprove: (postId: string) => void;
  onOpenRejectModal: (post: Post) => void;
  onOpenUserProfile: (userId: string) => void;
  onOpenLightbox: (items: PostMediaItem[], index: number) => void;
}

export const GroupPendingPostCard: React.FC<GroupPendingPostCardProps> = ({
  post,
  isBusy = false,
  richTextMode = 'client',
  onApprove,
  onOpenRejectModal,
  onOpenUserProfile,
  onOpenLightbox,
}) => {
  const audioItems = (post.media ?? []).filter((item) => item.type === 'AUDIO');
  const visualMedia = (post.media ?? []).filter((item) => item.type !== 'AUDIO');

  return (
    <article className="rounded-2xl border border-warning/30 bg-card p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onOpenUserProfile(post.author.id)}
            className="shrink-0 rounded-full cursor-pointer"
          >
            <PostAvatarChip
              name={post.author.fullName}
              avatarUrl={post.author.avatarUrl}
              avatarViolation={post.author.avatarViolation}
            />
          </button>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onOpenUserProfile(post.author.id)}
              className="text-sm font-semibold text-foreground hover:text-primary hover:underline truncate cursor-pointer"
            >
              {post.author.fullName}
            </button>
            <p className="text-xs text-muted flex items-center gap-1.5">
              <ClockIcon className="w-3.5 h-3.5 text-warning" />
              <time dateTime={post.createdAt} title={formatDateTime(post.createdAt)}>
                Gửi {formatRelativeTime(post.createdAt)}
              </time>
            </p>
          </div>
        </div>

        <span className="rounded-full border border-warning/35 bg-warning/10 px-2.5 py-1 text-[11px] font-semibold text-warning">
          Chờ kiểm duyệt
        </span>
      </div>

      {post.content && (
        <div className="rounded-xl border border-border bg-background/50 p-3.5">
          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
            <SocialRichText
              content={post.content}
              mentions={post.mentions}
              mode={richTextMode}
            />
          </p>
        </div>
      )}

      {visualMedia.length > 0 && (
        <PostMediaGallery media={visualMedia} onOpenLightbox={onOpenLightbox} />
      )}

      {audioItems.map((audio, idx) => (
        <PostAudioPlayer key={audio.id ?? `${audio.url}-${idx}`} item={audio} />
      ))}

      <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-border">
        <Button
          type="button"
          variant="outline"
          disabled={isBusy}
          onClick={() => onOpenRejectModal(post)}
          className="h-9 px-3.5 text-xs border-error/40 text-error hover:bg-error/10"
        >
          <CloseIcon className="w-3.5 h-3.5" />
          <span>Từ chối</span>
        </Button>
        <Button
          type="button"
          variant="primary"
          isLoading={isBusy}
          onClick={() => onApprove(post.id)}
          className="h-9 px-4 text-xs"
        >
          <CheckIcon className="w-3.5 h-3.5" />
          <span>Duyệt bài viết</span>
        </Button>
      </div>
    </article>
  );
};
