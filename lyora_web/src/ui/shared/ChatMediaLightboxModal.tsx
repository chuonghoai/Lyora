import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AppImage } from '@/core';
import type { MessageAttachment } from '@/features/messages';
import {
  ChatChevronLeftIcon,
  ChatChevronRightIcon,
  ChatCloseIcon,
} from './ChatIcons';

export interface ChatMediaLightboxItem extends MessageAttachment {
  senderName?: string | null;
  senderAvatarUrl?: string | null;
  createdAt?: string | null;
}

export interface ChatMediaLightboxState {
  items: ChatMediaLightboxItem[];
  index: number;
}

export interface ChatMediaLightboxModalProps {
  lightbox: ChatMediaLightboxState | null;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

function formatLightboxDateTime(isoString?: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const day = date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  return `${time} · ${day}`;
}

export const ChatMediaLightboxModal: React.FC<ChatMediaLightboxModalProps> = ({
  lightbox,
  onClose,
  onPrev,
  onNext,
}) => {
  useEffect(() => {
    if (!lightbox) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowLeft') {
        onPrev();
      } else if (event.key === 'ArrowRight') {
        onNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightbox, onClose, onPrev, onNext]);

  if (!lightbox || lightbox.items.length === 0) return null;

  const currentItem = lightbox.items[lightbox.index];
  if (!currentItem) return null;

  const hasMultiple = lightbox.items.length > 1;
  const senderName = currentItem.senderName?.trim() || null;
  const senderAvatarUrl = currentItem.senderAvatarUrl ?? null;
  const senderInitial = senderName ? senderName.charAt(0).toUpperCase() : 'L';
  const formattedTime = formatLightboxDateTime(currentItem.createdAt);

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        currentItem.type === 'VIDEO' ? 'Xem video phóng to' : 'Xem ảnh phóng to'
      }
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-foreground/80 p-4 sm:p-6 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92vh] max-w-5xl w-full flex-col items-center justify-center gap-3"
      >
        <div className="flex w-full items-center justify-between text-card">
          <span className="rounded-full bg-card/15 px-3 py-1 text-xs font-semibold tabular-nums">
            {lightbox.index + 1} / {lightbox.items.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trình xem phương tiện"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-card/15 text-card hover:bg-card/25 transition-colors cursor-pointer"
          >
            <ChatCloseIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="relative flex w-full items-center justify-center">
          {hasMultiple && (
            <button
              type="button"
              onClick={onPrev}
              aria-label="Phương tiện trước"
              className="absolute left-2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-card/20 text-card hover:bg-card/35 transition-colors cursor-pointer"
            >
              <ChatChevronLeftIcon className="h-5 w-5" />
            </button>
          )}

          {currentItem.type === 'VIDEO' ? (
            <video
              key={currentItem.url}
              src={currentItem.url}
              controls
              autoPlay
              playsInline
              className="max-h-[74vh] max-w-[90vw] w-auto h-auto rounded-2xl bg-foreground/20 object-contain shadow-xl"
            />
          ) : (
            <img
              src={currentItem.url}
              alt={currentItem.fileName || 'Hình ảnh hội thoại'}
              className="max-h-[74vh] max-w-[90vw] w-auto h-auto rounded-2xl object-contain shadow-xl"
            />
          )}

          {hasMultiple && (
            <button
              type="button"
              onClick={onNext}
              aria-label="Phương tiện tiếp theo"
              className="absolute right-2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-card/20 text-card hover:bg-card/35 transition-colors cursor-pointer"
            >
              <ChatChevronRightIcon className="h-5 w-5" />
            </button>
          )}
        </div>

        {(senderName || formattedTime) && (
          <div className="flex items-center gap-2.5 rounded-full bg-card/15 px-3.5 py-1.5 text-card backdrop-blur-sm">
            {senderAvatarUrl ? (
              <AppImage
                src={senderAvatarUrl}
                alt={senderName || 'Người gửi'}
                rounded
                className="h-7 w-7 shrink-0 border border-card/30"
              />
            ) : (
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                {senderInitial}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-2 text-xs">
              {senderName && (
                <span className="font-semibold text-card">{senderName}</span>
              )}
              {formattedTime && (
                <span className="text-card/80 tabular-nums">{formattedTime}</span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalNode, document.body);
  }
  return modalNode;
};
