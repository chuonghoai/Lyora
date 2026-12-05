import React from 'react';
import { AppImage } from '@/core';
import type { ChatMessage, MessageAttachment } from '@/features/messages';
import { ChatAudioPlayer } from './ChatAudioPlayer';
import { ChatPostEmbedCard } from './ChatPostEmbedCard';

export interface ChatMessageBubbleProps {
  message: ChatMessage;
  isOutgoing: boolean;
  showSenderMeta: boolean;
  onOpenLightbox?: (items: MessageAttachment[], index: number) => void;
  onOpenPost?: (postId: string) => void;
  onOpenUserProfile?: (userId: string) => void;
}

function formatMessageTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

export const ChatMessageBubble: React.FC<ChatMessageBubbleProps> = ({
  message,
  isOutgoing,
  showSenderMeta,
  onOpenLightbox,
  onOpenPost,
  onOpenUserProfile,
}) => {
  const senderName = message.sender?.fullName || 'Người dùng Lyora';
  const senderAvatar = message.sender?.avatarUrl ?? null;
  const senderInitial = senderName.charAt(0).toUpperCase() || 'L';
  const timeFormatted = formatMessageTime(message.createdAt);
  const textContent = message.content?.trim() ?? '';
  const attachments = message.attachments ?? [];

  const renderBubbleContent = () => {
    const bubbleTone = isOutgoing
      ? 'rounded-2xl rounded-br-sm bg-primary text-on-primary shadow-xs'
      : 'rounded-2xl rounded-bl-sm border border-border bg-card text-foreground shadow-xs';

    if (message.type === 'IMAGE') {
      const imageItems = attachments.filter((a) => a.type === 'IMAGE');
      return (
        <div className="space-y-1.5">
          {imageItems.length > 0 && (
            <div
              className={`grid gap-1.5 overflow-hidden rounded-2xl ${
                imageItems.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
              }`}
            >
              {imageItems.map((img, idx) => (
                <button
                  key={img.id || `${img.url}-${idx}`}
                  type="button"
                  onClick={() => onOpenLightbox?.(imageItems, idx)}
                  aria-label={`Xem phóng to ${img.fileName || 'hình ảnh'}`}
                  className={`relative block overflow-hidden rounded-xl border border-border bg-background cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    imageItems.length === 1
                      ? 'max-h-72 max-w-[280px] sm:max-w-[320px]'
                      : 'aspect-square w-32 sm:w-36'
                  }`}
                >
                  <AppImage
                    src={img.url}
                    alt={img.fileName || 'Hình ảnh trong tin nhắn'}
                    className="h-full w-full object-cover rounded-none"
                  />
                </button>
              ))}
            </div>
          )}

          {textContent && (
            <div
              className={`px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap ${bubbleTone}`}
            >
              {textContent}
            </div>
          )}
        </div>
      );
    }

    if (message.type === 'VIDEO') {
      const videoItems = attachments.filter((a) => a.type === 'VIDEO');
      return (
        <div className="space-y-1.5">
          {videoItems.map((vid, idx) => (
            <div
              key={vid.id || `${vid.url}-${idx}`}
              className="overflow-hidden rounded-2xl border border-border bg-foreground/5 max-w-[300px] sm:max-w-[340px]"
            >
              <video
                src={vid.url}
                controls
                playsInline
                preload="metadata"
                className="w-full max-h-64 object-contain bg-foreground/10"
              />
            </div>
          ))}
          {textContent && (
            <div
              className={`px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap ${bubbleTone}`}
            >
              {textContent}
            </div>
          )}
        </div>
      );
    }

    if (message.type === 'AUDIO') {
      const audioItem = attachments.find((a) => a.type === 'AUDIO');
      return (
        <div className={`px-3.5 py-2.5 space-y-2 ${bubbleTone}`}>
          {audioItem && (
            <ChatAudioPlayer
              src={audioItem.url}
              initialDuration={audioItem.duration}
              variant={isOutgoing ? 'outgoing' : 'incoming'}
            />
          )}
          {textContent && (
            <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
              {textContent}
            </p>
          )}
        </div>
      );
    }

    if (message.type === 'POST') {
      return (
        <div className={`p-2.5 space-y-2 w-[260px] sm:w-[300px] ${bubbleTone}`}>
          {textContent && (
            <p className="px-1 text-sm leading-relaxed break-words whitespace-pre-wrap">
              {textContent}
            </p>
          )}
          <ChatPostEmbedCard
            post={message.sharedPost}
            postId={message.sharedPostId}
            variant={isOutgoing ? 'outgoing' : 'incoming'}
            onOpenPost={onOpenPost}
          />
        </div>
      );
    }

    // TEXT
    return (
      <div
        className={`px-4 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap ${bubbleTone}`}
      >
        {message.content}
      </div>
    );
  };

  if (isOutgoing) {
    return (
      <div className="flex justify-end">
        <div className="flex flex-col items-end max-w-[85%] sm:max-w-[70%]">
          {renderBubbleContent()}
          {timeFormatted && (
            <span className="mt-1 text-[10px] text-muted pr-1 tabular-nums">
              {timeFormatted}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2.5 max-w-[85%] sm:max-w-[72%]">
      {showSenderMeta &&
        (onOpenUserProfile ? (
          <button
            type="button"
            onClick={() => onOpenUserProfile(message.senderId)}
            aria-label={`Xem hồ sơ của ${senderName}`}
            className="relative shrink-0 mt-0.5 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {senderAvatar ? (
              <AppImage
                src={senderAvatar}
                alt={senderName}
                rounded
                className="h-8 w-8 border border-border"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-primary-active font-bold text-xs border border-border">
                {senderInitial}
              </div>
            )}
          </button>
        ) : (
          <div className="relative shrink-0 mt-0.5">
            {senderAvatar ? (
              <AppImage
                src={senderAvatar}
                alt={senderName}
                rounded
                className="h-8 w-8 border border-border"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-primary-active font-bold text-xs border border-border">
                {senderInitial}
              </div>
            )}
          </div>
        ))}

      <div className="flex flex-col items-start min-w-0">
        {showSenderMeta &&
          (onOpenUserProfile ? (
            <button
              type="button"
              onClick={() => onOpenUserProfile(message.senderId)}
              className="text-[11px] font-semibold text-muted hover:text-primary hover:underline mb-1 ml-1 truncate max-w-full cursor-pointer text-left"
            >
              {senderName}
            </button>
          ) : (
            <span className="text-[11px] font-semibold text-muted mb-1 ml-1 truncate max-w-full">
              {senderName}
            </span>
          ))}

        {renderBubbleContent()}

        {timeFormatted && (
          <span className="mt-1 text-[10px] text-muted pl-1 tabular-nums">
            {timeFormatted}
          </span>
        )}
      </div>
    </div>
  );
};
