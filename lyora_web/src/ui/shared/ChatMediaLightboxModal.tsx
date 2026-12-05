import React, { useEffect } from 'react';
import { AppImage } from '@/core';
import type { MessageAttachment } from '@/features/messages';
import {
  ChatChevronLeftIcon,
  ChatChevronRightIcon,
  ChatCloseIcon,
} from './ChatIcons';

export interface ChatMediaLightboxState {
  items: MessageAttachment[];
  index: number;
}

export interface ChatMediaLightboxModalProps {
  lightbox: ChatMediaLightboxState | null;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh phóng to"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/85 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] max-w-4xl w-full flex-col items-center justify-center"
      >
        <div className="mb-3 flex w-full items-center justify-between text-card">
          <span className="rounded-full bg-card/15 px-3 py-1 text-xs font-semibold tabular-nums">
            {lightbox.index + 1} / {lightbox.items.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trình xem ảnh"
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
              aria-label="Ảnh trước"
              className="absolute left-2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-card/20 text-card hover:bg-card/35 transition-colors cursor-pointer"
            >
              <ChatChevronLeftIcon className="h-5 w-5" />
            </button>
          )}

          <AppImage
            src={currentItem.url}
            alt={currentItem.fileName || 'Hình ảnh hội thoại'}
            className="max-h-[78vh] max-w-full rounded-xl object-contain"
          />

          {hasMultiple && (
            <button
              type="button"
              onClick={onNext}
              aria-label="Ảnh tiếp theo"
              className="absolute right-2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-card/20 text-card hover:bg-card/35 transition-colors cursor-pointer"
            >
              <ChatChevronRightIcon className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
