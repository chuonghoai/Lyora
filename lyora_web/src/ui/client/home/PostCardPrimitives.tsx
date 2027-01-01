import React, { useRef, useState } from 'react';
import { AppImage, type MediaViolationInfo } from '@/core';
import type { PostMediaItem, PostVisibility } from '@/features/posts';
import {
  GlobeIcon,
  LockIcon,
  PauseIcon,
  PlayIcon,
  UsersIcon,
} from './ClientIcons';

export const PostVisibilityBadge: React.FC<{ visibility: PostVisibility }> = ({
  visibility,
}) => {
  if (visibility === 'PUBLIC') {
    return (
      <span className="inline-flex items-center gap-1">
        <GlobeIcon className="w-3.5 h-3.5" />
        <span>Công khai</span>
      </span>
    );
  }
  if (visibility === 'FRIENDS') {
    return (
      <span className="inline-flex items-center gap-1 text-info">
        <UsersIcon className="w-3.5 h-3.5" />
        <span>Bạn bè</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      <LockIcon className="w-3.5 h-3.5 text-warning" />
      <span>Riêng tư</span>
    </span>
  );
};

export const PostAvatarChip: React.FC<{
  name: string;
  avatarUrl?: string | null;
  sizeClass?: string;
  avatarViolation?: MediaViolationInfo | null;
}> = ({ name, avatarUrl, sizeClass = 'h-10 w-10 text-sm', avatarViolation }) => {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'L';

  const borderClass = avatarViolation
    ? 'border border-error ring-2 ring-error ring-offset-1 ring-offset-card'
    : 'border border-border';

  if (avatarUrl) {
    return (
      <AppImage
        src={avatarUrl}
        alt={name}
        rounded
        className={`${sizeClass} shrink-0 ${borderClass}`}
      />
    );
  }

  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full bg-secondary font-bold text-primary-active ${borderClass} ${sizeClass}`}
    >
      {initials}
    </span>
  );
};

const AUDIO_WAVEFORM_BARS = 36;

function formatAudioTime(totalSeconds: number): string {
  const safe =
    Number.isFinite(totalSeconds) && totalSeconds > 0
      ? Math.floor(totalSeconds)
      : 0;
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function getWaveformBarHeight(index: number): number {
  return (
    22 +
    Math.round(Math.abs(Math.sin(index * 1.7) + Math.cos(index * 0.8)) * 34)
  );
}

export const PostAudioPlayer: React.FC<{
  item: PostMediaItem;
  className?: string;
}> = ({ item, className = '' }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(item.duration ?? 0);

  const progress =
    totalDuration > 0 ? Math.min(1, currentTime / totalDuration) : 0;

  const handleTogglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().catch(() => {
        setIsPlaying(false);
      });
    } else {
      audio.pause();
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || totalDuration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!Number.isFinite(rect.width) || rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const nextTime = ratio * totalDuration;
    if (!Number.isFinite(nextTime)) return;
    audio.currentTime = nextTime;
    setCurrentTime(audio.currentTime);
  };

  const handleSeekByKeyboard = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (e.key === 'ArrowRight') {
      audio.currentTime = Math.min(totalDuration, audio.currentTime + 5);
    }
    if (e.key === 'ArrowLeft') {
      audio.currentTime = Math.max(0, audio.currentTime - 5);
    }
  };

  return (
    <div
      className={`flex items-center gap-3 rounded-xl border border-border bg-secondary/40 px-3 py-2.5 ${className}`}
    >
      <audio
        ref={audioRef}
        src={item.url}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const loaded = e.currentTarget.duration;
          if (Number.isFinite(loaded) && loaded > 0) setTotalDuration(loaded);
        }}
      />

      <button
        type="button"
        onClick={handleTogglePlay}
        aria-label={isPlaying ? 'Tạm dừng bản ghi âm' : 'Phát bản ghi âm'}
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary hover:bg-primary-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        {isPlaying ? (
          <PauseIcon className="w-4 h-4" />
        ) : (
          <PlayIcon className="w-4 h-4 translate-x-0.5" />
        )}
      </button>

      <div
        role="slider"
        tabIndex={0}
        aria-label="Tiến trình bản ghi âm"
        aria-valuemin={0}
        aria-valuemax={Math.round(totalDuration)}
        aria-valuenow={Math.round(currentTime)}
        onClick={handleSeek}
        onKeyDown={handleSeekByKeyboard}
        className="flex h-10 flex-1 cursor-pointer items-center gap-[3px] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        {Array.from({ length: AUDIO_WAVEFORM_BARS }, (_, idx) => (
          <span
            key={idx}
            style={{ height: `${getWaveformBarHeight(idx)}%` }}
            className={`w-[3px] flex-1 rounded-full transition-colors ${
              (idx + 1) / AUDIO_WAVEFORM_BARS <= progress
                ? 'bg-primary'
                : 'bg-border'
            }`}
          />
        ))}
      </div>

      <span className="shrink-0 text-xs font-medium tabular-nums text-muted">
        {formatAudioTime(
          isPlaying || currentTime > 0 ? currentTime : totalDuration,
        )}
      </span>
    </div>
  );
};

const PostMediaTile: React.FC<{
  item: PostMediaItem;
  index: number;
  allMedia: PostMediaItem[];
  extraCount?: number;
  isSingle?: boolean;
  className?: string;
  onOpenLightbox: (items: PostMediaItem[], index: number) => void;
}> = ({
  item,
  index,
  allMedia,
  extraCount = 0,
  isSingle = false,
  className = '',
  onOpenLightbox,
}) => {
  if (item.type === 'VIDEO') {
    return (
      <div
        className={`relative overflow-hidden bg-foreground rounded-xl ${className}`}
      >
        <video
          src={item.url}
          controls
          playsInline
          preload="metadata"
          className={`block w-full object-contain bg-foreground ${
            isSingle ? 'max-h-[460px]' : 'h-full'
          }`}
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpenLightbox(allMedia, index)}
      className={`group relative block w-full h-full overflow-hidden bg-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer ${className}`}
    >
      <AppImage
        src={item.url}
        alt={item.alt || `Ảnh bài viết ${index + 1}`}
        objectFit="contain"
        className={`block w-full object-contain rounded-none group-hover:scale-[1.02] transition-transform duration-200 ${
          isSingle ? 'h-auto max-h-[480px]' : 'h-full'
        }`}
      />
      {extraCount > 0 && (
        <div className="absolute inset-0 bg-foreground/55 flex items-center justify-center">
          <span className="text-2xl font-bold text-card tabular-nums">
            +{extraCount}
          </span>
        </div>
      )}
    </button>
  );
};

const PostVisualGallery: React.FC<{
  media: PostMediaItem[];
  onOpenLightbox: (items: PostMediaItem[], index: number) => void;
}> = ({ media, onOpenLightbox }) => {
  if (media.length === 0) return null;

  if (media.length === 1) {
    return (
      <div className="overflow-hidden rounded-xl border border-border bg-foreground max-h-[480px]">
        <PostMediaTile
          item={media[0]}
          index={0}
          allMedia={media}
          isSingle
          className="max-h-[480px]"
          onOpenLightbox={onOpenLightbox}
        />
      </div>
    );
  }

  if (media.length === 2) {
    return (
      <div className="grid grid-cols-2 gap-1.5 overflow-hidden rounded-xl border border-border">
        {media.map((item, idx) => (
          <PostMediaTile
            key={item.id ?? `${item.url}-${idx}`}
            item={item}
            index={idx}
            allMedia={media}
            className="aspect-[4/4]"
            onOpenLightbox={onOpenLightbox}
          />
        ))}
      </div>
    );
  }

  if (media.length === 3) {
    return (
      <div className="grid grid-cols-2 grid-rows-2 gap-1.5 overflow-hidden rounded-xl border border-border h-[340px] sm:h-[380px]">
        <PostMediaTile
          item={media[0]}
          index={0}
          allMedia={media}
          className="row-span-2 h-full"
          onOpenLightbox={onOpenLightbox}
        />
        <PostMediaTile
          item={media[1]}
          index={1}
          allMedia={media}
          className="h-full"
          onOpenLightbox={onOpenLightbox}
        />
        <PostMediaTile
          item={media[2]}
          index={2}
          allMedia={media}
          className="h-full"
          onOpenLightbox={onOpenLightbox}
        />
      </div>
    );
  }

  const displayFour = media.slice(0, 4);
  const remaining = media.length - 4;

  return (
    <div className="grid grid-cols-2 gap-1.5 overflow-hidden rounded-xl border border-border">
      {displayFour.map((item, idx) => (
        <PostMediaTile
          key={item.id ?? `${item.url}-${idx}`}
          item={item}
          index={idx}
          allMedia={media}
          extraCount={idx === 3 ? remaining : 0}
          className="aspect-[4/3]"
          onOpenLightbox={onOpenLightbox}
        />
      ))}
    </div>
  );
};

export const PostMediaGallery: React.FC<{
  media: PostMediaItem[];
  onOpenLightbox: (items: PostMediaItem[], index: number) => void;
}> = ({ media, onOpenLightbox }) => {
  if (!media || media.length === 0) return null;

  const visualMedia = media.filter((item) => item.type !== 'AUDIO');
  const audioItems = media.filter((item) => item.type === 'AUDIO');

  return (
    <div className="space-y-2">
      <PostVisualGallery media={visualMedia} onOpenLightbox={onOpenLightbox} />
      {audioItems.map((item, idx) => (
        <PostAudioPlayer key={item.id ?? `${item.url}-${idx}`} item={item} />
      ))}
    </div>
  );
};
