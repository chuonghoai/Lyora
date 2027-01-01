import React from 'react';
import { AppImage } from '@/core';
import type {
  MessageAttachment,
  MessageSharedPostPreview,
  MessageType,
} from '@/features/messages';
import {
  ChatAudioWaveIcon,
  ChatFileIcon,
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
  isRecalled?: boolean;
  variant: 'composer' | 'bubble';
  isOutgoing?: boolean;
}

function formatAudioDuration(seconds?: number | null): string {
  const safe = Math.max(0, Math.round(seconds ?? 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const STATIC_WAVE_BARS = [40, 72, 55, 90, 65, 82, 48, 70, 60, 42];

export const ChatReplyPreviewBlock: React.FC<ChatReplyPreviewBlockProps> = ({
  senderName,
  type,
  content,
  attachments = [],
  sharedPost = null,
  isDeleted = false,
  isRecalled = false,
  variant,
  isOutgoing = false,
}) => {
  const safeAttachments = Array.isArray(attachments) ? attachments : [];
  const safeContent = (content ?? '').trim();
  const primaryAtt = safeAttachments[0] ?? null;
  const isBubble = variant === 'bubble';
  const alignClass =
    isBubble && isOutgoing
      ? 'items-end text-right'
      : 'items-start text-left';

  const headerLabel = (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 font-semibold ${
        isBubble ? 'text-xs text-primary-active' : 'text-[11px] text-primary'
      }`}
    >
      {!isBubble && <ChatReplyIcon className="h-3.5 w-3.5 shrink-0 text-primary" />}
      <span className="truncate">Trả lời {senderName}</span>
    </span>
  );

  if (isDeleted || isRecalled) {
    return (
      <div className={`flex min-w-0 max-w-full flex-col gap-1 ${alignClass}`}>
        <span
          className={`max-w-full truncate font-semibold text-foreground/65 ${
            isBubble ? 'text-xs' : 'text-[11px]'
          }`}
        >
          Trả lời {senderName}
        </span>
        <span
          className={`max-w-full truncate italic text-foreground/65 ${
            isBubble ? 'text-sm leading-relaxed' : 'text-xs'
          }`}
        >
          {isRecalled ? 'Tin nhắn đã được thu hồi' : 'Tin nhắn không còn khả dụng'}
        </span>
      </div>
    );
  }

  if (type === 'FILE') {
    return (
      <div className={`flex min-w-0 max-w-full flex-col gap-1 ${alignClass}`}>
        {headerLabel}
        <span
          className={`inline-flex max-w-full items-center gap-1.5 text-foreground/80 ${
            isBubble ? 'text-xs' : 'text-xs'
          }`}
        >
          <ChatFileIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate">
            {primaryAtt?.fileName || 'Tệp đính kèm'}
          </span>
        </span>
      </div>
    );
  }

  // 1. Hình ảnh: tiêu đề "Trả lời [tên]" ở phía trên, hình ảnh phóng to rõ ràng ở phía dưới
  if (type === 'IMAGE' && primaryAtt?.url) {
    return (
      <div className={`flex min-w-0 max-w-full flex-col gap-1.5 ${alignClass}`}>
        {headerLabel}
        <div
          className={`relative shrink-0 overflow-hidden rounded-xl border border-border bg-background ${
            isBubble ? 'h-32 w-32 sm:h-40 sm:w-40' : 'h-16 w-16'
          }`}
        >
          <AppImage
            src={primaryAtt.url}
            alt={primaryAtt.fileName || 'Hình ảnh được trả lời'}
            className="h-full w-full object-cover rounded-none"
          />
          {safeAttachments.length > 1 && (
            <span className="absolute bottom-1.5 right-1.5 rounded-md bg-foreground/75 px-1.5 py-0.5 text-[11px] font-semibold text-card tabular-nums">
              +{safeAttachments.length - 1}
            </span>
          )}
        </div>
      </div>
    );
  }

  // 2. Video: tiêu đề "Trả lời [tên]" ở phía trên, khung video phóng to ở phía dưới
  if (type === 'VIDEO' && primaryAtt?.url) {
    return (
      <div className={`flex min-w-0 max-w-full flex-col gap-1.5 ${alignClass}`}>
        {headerLabel}
        <div
          className={`relative shrink-0 overflow-hidden rounded-xl border border-border bg-foreground/10 ${
            isBubble ? 'h-32 w-48 sm:h-36 sm:w-56' : 'h-16 w-28'
          }`}
        >
          <video
            src={primaryAtt.url}
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover pointer-events-none"
          />
          <span className="absolute inset-0 flex items-center justify-center bg-foreground/25 text-card">
            <span
              className={`inline-flex items-center justify-center rounded-full bg-foreground/65 shadow-sm ${
                isBubble ? 'h-9 w-9' : 'h-7 w-7'
              }`}
            >
              <ChatPlayIcon
                className={`${isBubble ? 'h-4 w-4' : 'h-3.5 w-3.5'} translate-x-0.5`}
              />
            </span>
          </span>
          {safeAttachments.length > 1 && (
            <span className="absolute bottom-1.5 right-1.5 rounded-md bg-foreground/75 px-1.5 py-0.5 text-[11px] font-semibold text-card tabular-nums">
              +{safeAttachments.length - 1}
            </span>
          )}
        </div>
      </div>
    );
  }

  // 3. Âm thanh: tiêu đề "Trả lời [tên]" ở phía trên, khối sóng âm phóng to rõ nét ở phía dưới
  if (type === 'AUDIO' && primaryAtt) {
    return (
      <div className={`flex min-w-0 max-w-full flex-col gap-1.5 ${alignClass}`}>
        {headerLabel}
        <div
          className={`inline-flex items-center rounded-xl border ${
            isBubble
              ? 'gap-3 border-foreground/15 bg-card/75 px-4 py-2.5 text-primary-active'
              : 'gap-2 border-border bg-background px-3 py-1.5 text-primary'
          }`}
        >
          <ChatAudioWaveIcon className={isBubble ? 'h-5 w-5 shrink-0' : 'h-4 w-4 shrink-0'} />
          {isBubble && (
            <span
              aria-hidden="true"
              className="flex h-5 items-center gap-0.5"
            >
              {STATIC_WAVE_BARS.map((heightPct, idx) => (
                <span
                  key={idx}
                  style={{ height: `${heightPct}%` }}
                  className="w-0.5 rounded-full bg-primary/55"
                />
              ))}
            </span>
          )}
          <span
            className={`font-semibold tabular-nums text-foreground ${
              isBubble ? 'text-sm' : 'text-xs'
            }`}
          >
            {formatAudioDuration(primaryAtt.duration)}
          </span>
        </div>
      </div>
    );
  }

  // 4. Bài viết: tiêu đề "Trả lời [tên]" ở phía trên, thẻ xem trước bài viết ở phía dưới
  if (type === 'POST') {
    const postThumb = sharedPost?.media?.find((item) => item.type !== 'AUDIO') ?? null;
    const postAuthorName = sharedPost?.author?.fullName || 'Bài viết Lyora';
    const postText = sharedPost?.content?.trim() || '';

    return (
      <div className={`flex min-w-0 max-w-full flex-col gap-1.5 ${alignClass}`}>
        {headerLabel}
        {!sharedPost || sharedPost.isUnavailable ? (
          <div
            className={`inline-flex items-center gap-2 rounded-xl border border-border bg-background/80 italic text-muted ${
              isBubble ? 'px-3 py-2 text-sm' : 'px-2.5 py-1.5 text-xs'
            }`}
          >
            <ChatPostLinkIcon className="h-4 w-4 shrink-0" />
            <span>Bài viết không tồn tại hoặc đã bị xóa</span>
          </div>
        ) : isBubble ? (
          <div className="w-[240px] sm:w-[280px] max-w-full overflow-hidden rounded-xl border border-foreground/15 bg-card/85 text-left">
            {postThumb?.url && (
              <div className="relative h-28 w-full overflow-hidden border-b border-border/70 bg-card">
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
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-foreground/65">
                        <ChatPlayIcon className="h-4 w-4 translate-x-0.5" />
                      </span>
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
            )}
            <div className="space-y-1 p-2.5">
              <p className="inline-flex max-w-full items-center gap-1.5 text-xs font-semibold text-foreground">
                <ChatPostLinkIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="truncate">{postAuthorName}</span>
              </p>
              {postText && (
                <p className="line-clamp-2 whitespace-pre-line break-words text-sm leading-snug text-foreground/85">
                  {postText}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="flex max-w-[280px] items-center gap-2.5 rounded-xl border border-border bg-background/90 p-2 text-left">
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
              <p className="truncate text-xs font-semibold text-foreground">
                {postAuthorName}
              </p>
              {postText && (
                <p className="line-clamp-1 text-xs text-muted leading-snug">
                  {postText}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // 5. Tin nhắn văn bản: tiêu đề "Trả lời [tên]" ở phía trên, nội dung bằng cỡ chữ tin nhắn thường (text-sm) ở phía dưới
  return (
    <div className={`flex min-w-0 max-w-full flex-col gap-1 ${alignClass}`}>
      {headerLabel}
      {safeContent && (
        <span
          className={`max-w-full break-words whitespace-pre-wrap ${
            isBubble
              ? 'line-clamp-3 text-sm leading-relaxed text-foreground/80'
              : 'truncate text-xs text-muted'
          }`}
        >
          {safeContent}
        </span>
      )}
    </div>
  );
};
