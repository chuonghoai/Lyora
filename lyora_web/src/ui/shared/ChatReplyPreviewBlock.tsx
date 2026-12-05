import React from 'react';
import { AppImage } from '@/core';
import type {
  MessageAttachment,
  MessageSharedPostPreview,
  MessageType,
} from '@/features/messages';
import {
  ChatAudioWaveIcon,
  ChatPlayIcon,
  ChatPostLinkIcon,
  ChatReplyIcon,
} from './ChatIcons';

export interface ChatReplyPreviewBlockProps {
  senderName: string;
  type: MessageType;
  content: string;
  attachments?: MessageAttachment[];
  sharedPost?: MessageSharedPostPreview | null;
  isDeleted?: boolean;
  variant: 'composer' | 'bubble';
  isOutgoing?: boolean;
}

function formatAudioDuration(seconds?: number | null): string {
  const safe = Math.max(0, Math.round(seconds ?? 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const ChatReplyPreviewBlock: React.FC<ChatReplyPreviewBlockProps> = ({
  senderName,
  type,
  content,
  attachments = [],
  sharedPost = null,
  isDeleted = false,
  variant,
  isOutgoing = false,
}) => {
  const primaryAtt = attachments[0] ?? null;
  const isBubble = variant === 'bubble';

  if (isDeleted) {
    return (
      <div className="flex min-w-0 flex-col">
        <span className="max-w-full truncate text-[11px] font-semibold text-muted">
          Trả lời {senderName}
        </span>
        <span className="max-w-full truncate text-[11px] italic text-muted">
          Tin nhắn không còn khả dụng
        </span>
      </div>
    );
  }

  // 1. Hình ảnh: phóng to rõ ràng, không hiển thị text thừa "Đã gửi một hình ảnh"
  if (type === 'IMAGE' && primaryAtt?.url) {
    return (
      <div
        className={`flex items-center gap-2.5 min-w-0 ${
          isBubble && isOutgoing ? 'flex-row-reverse text-right' : 'text-left'
        }`}
      >
        <div
          className={`relative shrink-0 overflow-hidden rounded-xl border border-border bg-background ${
            isBubble ? 'h-16 w-16 sm:h-20 sm:w-20' : 'h-14 w-14'
          }`}
        >
          <AppImage
            src={primaryAtt.url}
            alt={primaryAtt.fileName || 'Hình ảnh được trả lời'}
            className="h-full w-full object-cover rounded-none"
          />
          {attachments.length > 1 && (
            <span className="absolute bottom-1 right-1 rounded bg-foreground/75 px-1.5 py-0.5 text-[10px] font-semibold text-card">
              +{attachments.length - 1}
            </span>
          )}
        </div>
        <div className="min-w-0">
          <span className="block max-w-full truncate text-[11px] font-semibold text-primary">
            Trả lời {senderName}
          </span>
        </div>
      </div>
    );
  }

  // 2. Video: phóng to khung video tạm dừng kèm nút Play, không hiển thị text thừa "Đã gửi một video"
  if (type === 'VIDEO' && primaryAtt?.url) {
    return (
      <div
        className={`flex items-center gap-2.5 min-w-0 ${
          isBubble && isOutgoing ? 'flex-row-reverse text-right' : 'text-left'
        }`}
      >
        <div
          className={`relative shrink-0 overflow-hidden rounded-xl border border-border bg-foreground/10 ${
            isBubble ? 'h-16 w-24 sm:h-20 sm:w-28' : 'h-14 w-20'
          }`}
        >
          <video
            src={primaryAtt.url}
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover pointer-events-none"
          />
          <span className="absolute inset-0 flex items-center justify-center bg-foreground/30 text-card">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-foreground/65">
              <ChatPlayIcon className="h-3.5 w-3.5 translate-x-0.5" />
            </span>
          </span>
          {attachments.length > 1 && (
            <span className="absolute bottom-1 right-1 rounded bg-foreground/75 px-1.5 py-0.5 text-[10px] font-semibold text-card">
              +{attachments.length - 1}
            </span>
          )}
        </div>
        <div className="min-w-0">
          <span className="block max-w-full truncate text-[11px] font-semibold text-primary">
            Trả lời {senderName}
          </span>
        </div>
      </div>
    );
  }

  // 3. Âm thanh: hiển thị khối sóng âm phóng rõ + thời lượng, không hiển thị "Đã gửi một tin nhắn thoại"
  if (type === 'AUDIO' && primaryAtt) {
    return (
      <div
        className={`flex flex-col gap-1 min-w-0 ${
          isBubble && isOutgoing ? 'items-end text-right' : 'items-start text-left'
        }`}
      >
        <span className="max-w-full truncate text-[11px] font-semibold text-primary">
          Trả lời {senderName}
        </span>
        <span
          className={`inline-flex items-center gap-2 rounded-xl border border-border bg-background text-primary ${
            isBubble ? 'px-3 py-2' : 'px-2.5 py-1.5'
          }`}
        >
          <ChatAudioWaveIcon className={isBubble ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
          <span className="text-xs font-semibold tabular-nums text-foreground">
            {formatAudioDuration(primaryAtt.duration)}
          </span>
        </span>
      </div>
    );
  }

  // 4. Bài viết: hiển thị chính thông tin bài viết được trả lời, không hiển thị "Đã chia sẻ một bài viết"
  if (type === 'POST') {
    const postThumb = sharedPost?.media?.[0];
    const postAuthorName = sharedPost?.author?.fullName || 'Bài viết Lyora';
    const postText = sharedPost?.content?.trim() || '';

    return (
      <div
        className={`flex flex-col gap-1 min-w-0 max-w-full ${
          isBubble && isOutgoing ? 'items-end text-right' : 'items-start text-left'
        }`}
      >
        <span className="max-w-full truncate text-[11px] font-semibold text-primary">
          Trả lời {senderName}
        </span>
        {!sharedPost || sharedPost.isUnavailable ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background/80 px-2.5 py-1.5 text-[11px] italic text-muted">
            <ChatPostLinkIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Bài viết không còn khả dụng</span>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-background/90 p-2 max-w-[260px] sm:max-w-[300px] text-left">
            {postThumb?.url ? (
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-card">
                {postThumb.type === 'VIDEO' ? (
                  <>
                    <video
                      src={postThumb.url}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-cover pointer-events-none"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-foreground/25 text-card">
                      <ChatPlayIcon className="h-3.5 w-3.5" />
                    </span>
                  </>
                ) : (
                  <AppImage
                    src={postThumb.url}
                    alt={`Bài viết của ${postAuthorName}`}
                    className="h-full w-full object-cover rounded-none"
                  />
                )}
              </div>
            ) : (
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                <ChatPostLinkIcon className="h-4 w-4" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-semibold text-foreground">
                {postAuthorName}
              </p>
              {postText && (
                <p className="line-clamp-2 text-[11px] text-muted leading-snug">
                  {postText}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // 5. Tin nhắn văn bản (hoặc fallback)
  return (
    <div className="flex min-w-0 items-center gap-2">
      {!isBubble && (
        <ChatReplyIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
      )}
      <div className="flex min-w-0 flex-col">
        <span className="max-w-full truncate text-[11px] font-semibold text-primary">
          Trả lời {senderName}
        </span>
        {content.trim() && (
          <span className="max-w-full truncate text-[11px] text-muted">
            {content.trim()}
          </span>
        )}
      </div>
    </div>
  );
};
