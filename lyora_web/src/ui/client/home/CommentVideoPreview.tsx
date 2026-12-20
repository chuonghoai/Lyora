import React, { useState } from 'react';
import type { PostMediaItem } from '@/features/posts';
import { formatVideoDuration } from '../videos/videos.controller';
import { PlayIcon } from './ClientIcons';

export interface CommentVideoPreviewProps {
  media: PostMediaItem;
  onOpen: () => void;
  variant?: 'default' | 'compact';
}

const VARIANT_SIZE_CLASS: Record<'default' | 'compact', string> = {
  default: 'w-[260px] sm:w-[360px] max-w-full h-[200px] sm:h-[250px]',
  compact: 'w-[220px] sm:w-[270px] max-w-full h-[165px] sm:h-[200px]',
};

export const CommentVideoPreview: React.FC<CommentVideoPreviewProps> = ({
  media,
  onOpen,
  variant = 'default',
}) => {
  const [detectedDuration, setDetectedDuration] = useState<number | undefined>(
    undefined,
  );

  const effectiveDuration =
    typeof media.duration === 'number' && Number.isFinite(media.duration) && media.duration > 0
      ? media.duration
      : detectedDuration;
  const durationLabel = formatVideoDuration(effectiveDuration);
  const label = media.alt?.trim() || media.fileName?.trim() || 'video bình luận';

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Mở xem toàn màn hình ${label}`}
      title="Nhấn để mở xem video toàn màn hình"
      className={`group relative block overflow-hidden rounded-xl border border-border bg-foreground shadow-sm transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-card ${VARIANT_SIZE_CLASS[variant]}`}
    >
      <video
        src={media.url}
        muted
        playsInline
        preload="metadata"
        disablePictureInPicture
        tabIndex={-1}
        aria-hidden="true"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (!el.paused) {
            el.pause();
          }
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDetectedDuration(el.duration);
          }
        }}
        onPlay={(e) => {
          e.currentTarget.pause();
        }}
        className="h-full w-full object-contain bg-foreground pointer-events-none select-none"
      />

      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center bg-foreground/25 transition-colors duration-150 group-hover:bg-foreground/35"
      >
        <span className="inline-flex h-13 w-13 items-center justify-center rounded-full border border-border/40 bg-card/95 text-foreground shadow-md transition-all duration-150 group-hover:scale-105 group-hover:bg-card group-hover:text-primary group-active:scale-95">
          <PlayIcon className="h-6 w-6 translate-x-0.5" />
        </span>
      </span>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full border border-card/15 bg-foreground/75 px-2.5 py-0.5 text-[11px] font-semibold text-card tabular-nums"
      >
        <span>Video</span>
        {durationLabel && (
          <>
            <span>·</span>
            <span>{durationLabel}</span>
          </>
        )}
      </span>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 right-2.5 hidden sm:inline-flex items-center rounded-full border border-card/15 bg-foreground/75 px-2.5 py-0.5 text-[11px] font-medium text-card/95 opacity-85 transition-opacity group-hover:opacity-100"
      >
        Xem toàn màn hình
      </span>
    </button>
  );
};
