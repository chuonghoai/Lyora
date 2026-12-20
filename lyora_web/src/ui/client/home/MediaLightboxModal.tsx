import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppImage, Button, useClickOutside } from '@/core';
import type { PostMediaItem } from '@/features/posts';
import {
  DEFAULT_VIDEO_MUTED,
  DEFAULT_VIDEO_PLAYBACK_RATE,
  formatVideoDuration,
  VIDEO_PLAYBACK_RATES,
  type VideoPlaybackRate,
} from '../videos/videos.controller';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from './ClientIcons';
import type { PostFeedController } from './post-feed.controller';

export interface MediaLightboxModalProps {
  controller: Pick<
    PostFeedController,
    'lightbox' | 'handleCloseLightbox' | 'handlePrevLightbox' | 'handleNextLightbox'
  >;
}

interface MediaLightboxVideoStageProps {
  item: PostMediaItem;
  index: number;
  total: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

const MediaLightboxVideoStage: React.FC<MediaLightboxVideoStageProps> = ({
  item,
  index,
  total,
  onClose,
  onPrev,
  onNext,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const speedMenuRef = useRef<HTMLDivElement | null>(null);
  const isMutedRef = useRef<boolean>(DEFAULT_VIDEO_MUTED);
  const playbackRateRef = useRef<VideoPlaybackRate>(DEFAULT_VIDEO_PLAYBACK_RATE);
  const suppressVolumeSyncRef = useRef(false);
  const suppressVolumeTimerRef = useRef<number | null>(null);
  const autoplayFallbackMutedRef = useRef(false);

  const [isMuted, setIsMuted] = useState<boolean>(DEFAULT_VIDEO_MUTED);
  const [playbackRate, setPlaybackRate] = useState<VideoPlaybackRate>(
    DEFAULT_VIDEO_PLAYBACK_RATE,
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSpeedMenuOpen, setIsSpeedMenuOpen] = useState(false);
  const [isUnmutePromptVisible, setIsUnmutePromptVisible] = useState(false);
  const [hasVideoError, setHasVideoError] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [detectedDuration, setDetectedDuration] = useState<number | undefined>(
    undefined,
  );

  const hasMultiple = total > 1;
  const effectiveDuration =
    typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration > 0
      ? item.duration
      : detectedDuration;
  const durationLabel = formatVideoDuration(effectiveDuration);
  const showUnmutePrompt = isUnmutePromptVisible && !isMuted && !hasVideoError;
  const isEffectivelyMuted = isMuted || showUnmutePrompt;

  const closeSpeedMenu = useCallback(() => {
    setIsSpeedMenuOpen(false);
  }, []);

  useClickOutside(speedMenuRef, closeSpeedMenu);

  const applyElementMuted = useCallback(
    (videoEl: HTMLVideoElement, nextMuted: boolean) => {
      if (suppressVolumeTimerRef.current !== null) {
        window.clearTimeout(suppressVolumeTimerRef.current);
      }
      suppressVolumeSyncRef.current = true;
      videoEl.muted = nextMuted;
      suppressVolumeTimerRef.current = window.setTimeout(() => {
        suppressVolumeSyncRef.current = false;
        suppressVolumeTimerRef.current = null;
      }, 0);
    },
    [],
  );

  useEffect(() => {
    const videoEl = videoRef.current;
    return () => {
      if (suppressVolumeTimerRef.current !== null) {
        window.clearTimeout(suppressVolumeTimerRef.current);
        suppressVolumeTimerRef.current = null;
      }
      if (videoEl) {
        videoEl.pause();
      }
    };
  }, []);

  const attemptPlayWithFallback = useCallback(
    (videoEl: HTMLVideoElement) => {
      applyElementMuted(videoEl, isMutedRef.current);
      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (!videoEl.muted) {
              autoplayFallbackMutedRef.current = false;
              setIsUnmutePromptVisible(false);
            }
          })
          .catch(() => {
            if (!videoEl.muted && !isMutedRef.current) {
              autoplayFallbackMutedRef.current = true;
              applyElementMuted(videoEl, true);
              setIsUnmutePromptVisible(true);
              void videoEl.play().catch(() => undefined);
            }
          });
      }
    },
    [applyElementMuted],
  );

  const handleToggleMute = useCallback(() => {
    if (showUnmutePrompt && videoRef.current) {
      autoplayFallbackMutedRef.current = false;
      setIsUnmutePromptVisible(false);
      applyElementMuted(videoRef.current, false);
      return;
    }
    setIsMuted((prev) => !prev);
  }, [showUnmutePrompt, applyElementMuted]);

  const handleTogglePlayPause = useCallback(() => {
    const videoEl = videoRef.current;
    if (!videoEl || hasVideoError) return;
    if (videoEl.paused || videoEl.ended) {
      if (videoEl.ended) {
        videoEl.currentTime = 0;
      }
      autoplayFallbackMutedRef.current = false;
      setIsUnmutePromptVisible(false);
      applyElementMuted(videoEl, isMutedRef.current);
      void videoEl.play().catch(() => undefined);
    } else {
      videoEl.pause();
    }
  }, [applyElementMuted, hasVideoError]);

  useEffect(() => {
    isMutedRef.current = isMuted;
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (isMuted) {
      autoplayFallbackMutedRef.current = false;
    }
    applyElementMuted(videoEl, isMuted);
  }, [isMuted, item.url, retryNonce, applyElementMuted]);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    const videoEl = videoRef.current;
    if (!videoEl) return;
    videoEl.playbackRate = playbackRate;
  }, [playbackRate, item.url, retryNonce]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || hasVideoError) return;
    videoEl.playbackRate = playbackRateRef.current;
    attemptPlayWithFallback(videoEl);
  }, [item.url, retryNonce, hasVideoError, attemptPlayWithFallback]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (isSpeedMenuOpen) {
          setIsSpeedMenuOpen(false);
          return;
        }
        onClose();
        return;
      }

      if (hasMultiple && event.key === 'ArrowLeft') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onPrev();
        return;
      }

      if (hasMultiple && event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onNext();
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        handleTogglePlayPause();
        return;
      }

      if (event.key.toLowerCase() === 'm') {
        event.preventDefault();
        event.stopImmediatePropagation();
        handleToggleMute();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [
    hasMultiple,
    isSpeedMenuOpen,
    onClose,
    onPrev,
    onNext,
    handleTogglePlayPause,
    handleToggleMute,
  ]);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="relative flex h-[86dvh] sm:h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-card/15 bg-foreground shadow-md select-none"
    >
      {/* Cụm điều khiển nhanh góc trên trái tựa Video ngắn */}
      <div className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleTogglePlayPause}
          disabled={hasVideoError}
          aria-label={isPlaying ? 'Tạm dừng video' : 'Phát video'}
          title={isPlaying ? 'Tạm dừng (Phím cách)' : 'Phát video (Phím cách)'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border/60 bg-card/90 text-foreground shadow-sm hover:bg-card disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {isPlaying ? (
            <PauseIcon className="h-4 w-4 text-primary" />
          ) : (
            <PlayIcon className="h-4 w-4 translate-x-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={handleToggleMute}
          disabled={hasVideoError}
          aria-label={isEffectivelyMuted ? 'Bật âm thanh video' : 'Tắt âm thanh video'}
          title={isEffectivelyMuted ? 'Bật tiếng (M)' : 'Tắt tiếng (M)'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border/60 bg-card/90 text-foreground shadow-sm hover:bg-card disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {isEffectivelyMuted ? (
            <VolumeOffIcon className="h-4 w-4" />
          ) : (
            <VolumeOnIcon className="h-4 w-4 text-primary" />
          )}
        </button>

        {/* Menu chọn tốc độ phát tựa Video ngắn */}
        <div ref={speedMenuRef} className="relative">
          <button
            type="button"
            disabled={hasVideoError}
            onClick={() => setIsSpeedMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={isSpeedMenuOpen}
            aria-label={`Tốc độ phát video hiện tại ${playbackRate}x`}
            title="Tùy chỉnh tốc độ phát"
            className={`inline-flex h-9 items-center justify-center rounded-full border px-2.5 text-xs font-semibold tabular-nums shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              playbackRate !== 1 || isSpeedMenuOpen
                ? 'border-secondary-strong bg-secondary text-primary-active'
                : 'border-border/60 bg-card/90 text-foreground hover:bg-card'
            }`}
          >
            {playbackRate}x
          </button>

          {isSpeedMenuOpen && (
            <div
              role="menu"
              aria-label="Chọn tốc độ phát video"
              className="absolute left-0 top-11 z-30 min-w-[136px] rounded-xl border border-border bg-card p-1.5 shadow-md"
            >
              <div className="px-2 py-1 text-[11px] font-semibold text-muted">
                Tốc độ phát
              </div>
              {VIDEO_PLAYBACK_RATES.map((rate) => {
                const isSelected = rate === playbackRate;
                return (
                  <button
                    key={rate}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => {
                      setPlaybackRate(rate);
                      setIsSpeedMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-secondary text-primary-active font-semibold'
                        : 'text-foreground hover:bg-background'
                    }`}
                  >
                    <span className="tabular-nums">
                      {rate === 1 ? '1x (Chuẩn)' : `${rate}x`}
                    </span>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-primary"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {showUnmutePrompt && (
          <button
            type="button"
            onClick={() => {
              autoplayFallbackMutedRef.current = false;
              setIsUnmutePromptVisible(false);
              if (videoRef.current) {
                applyElementMuted(videoRef.current, false);
                if (videoRef.current.paused) {
                  void videoRef.current.play().catch(() => undefined);
                }
              }
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-secondary-strong bg-card/95 px-3 text-xs font-semibold text-primary shadow-sm hover:bg-secondary/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <VolumeOnIcon className="h-3.5 w-3.5" />
            <span>Nhấn để nghe tiếng</span>
          </button>
        )}
      </div>

      {/* Góc trên phải: Đếm phương tiện, thời lượng & nút đóng */}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-2">
        {(hasMultiple || durationLabel) && (
          <div className="pointer-events-none inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/90 px-2.5 py-1 text-xs font-semibold text-foreground shadow-sm tabular-nums">
            {hasMultiple && (
              <span>
                {index + 1} / {total}
              </span>
            )}
            {hasMultiple && durationLabel && <span aria-hidden="true">·</span>}
            {durationLabel && <span className="text-muted">{durationLabel}</span>}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng xem video"
          title="Đóng (Esc)"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border/60 bg-card/90 text-foreground shadow-sm hover:bg-card cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Sân khấu phát video toàn khung */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center bg-foreground">
        {hasVideoError ? (
          <div
            role="alert"
            className="mx-4 flex max-w-sm flex-col items-center gap-3 rounded-2xl border border-border bg-card p-6 text-center shadow-md"
          >
            <p className="text-sm font-semibold text-foreground">
              Không thể tải video lúc này
            </p>
            <p className="text-xs text-muted">
              Vui lòng kiểm tra kết nối mạng hoặc thử tải lại video.
            </p>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                setHasVideoError(false);
                setRetryNonce((prev) => prev + 1);
              }}
              className="h-9 px-3.5 text-xs"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              <span>Thử lại</span>
            </Button>
          </div>
        ) : (
          <video
            key={`${item.url}-${retryNonce}`}
            ref={videoRef}
            src={item.url}
            controls
            controlsList="noplaybackrate"
            playsInline
            autoPlay
            preload="auto"
            muted={isMuted}
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = playbackRateRef.current;
              if (
                Number.isFinite(e.currentTarget.duration) &&
                e.currentTarget.duration > 0
              ) {
                setDetectedDuration(e.currentTarget.duration);
              }
            }}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            onError={() => {
              setIsPlaying(false);
              setHasVideoError(true);
            }}
            onVolumeChange={(e) => {
              if (suppressVolumeSyncRef.current) return;
              const elementMuted =
                e.currentTarget.muted || e.currentTarget.volume === 0;
              if (autoplayFallbackMutedRef.current && elementMuted) {
                return;
              }
              if (!elementMuted) {
                autoplayFallbackMutedRef.current = false;
                setIsUnmutePromptVisible(false);
              }
              if (elementMuted !== isMuted) {
                setIsMuted(elementMuted);
              }
            }}
            className="h-full w-full object-contain bg-foreground"
          />
        )}

        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={onPrev}
              aria-label="Phương tiện trước"
              title="Trước (←)"
              className="absolute left-3 top-1/2 -translate-y-1/2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card/95 text-foreground shadow-md hover:bg-card hover:text-primary active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <ChevronLeftIcon className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Phương tiện tiếp theo"
              title="Tiếp theo (→)"
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card/95 text-foreground shadow-md hover:bg-card hover:text-primary active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <ChevronRightIcon className="h-5 w-5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};

interface MediaLightboxImageStageProps {
  item: PostMediaItem;
  index: number;
  total: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

const MediaLightboxImageStage: React.FC<MediaLightboxImageStageProps> = ({
  item,
  index,
  total,
  onClose,
  onPrev,
  onNext,
}) => {
  const hasMultiple = total > 1;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onClose();
      } else if (hasMultiple && event.key === 'ArrowLeft') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onPrev();
      } else if (hasMultiple && event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [hasMultiple, onClose, onPrev, onNext]);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="Đóng xem phương tiện"
        className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-card text-foreground shadow-md hover:bg-background cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <CloseIcon className="h-5 w-5" />
      </button>

      {hasMultiple && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPrev();
          }}
          aria-label="Phương tiện trước"
          className="absolute left-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-card text-foreground shadow-md hover:bg-background cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </button>
      )}

      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-4xl max-h-[85vh] flex flex-col items-center gap-3"
      >
        <AppImage
          src={item.url}
          alt={item.alt || 'Ảnh bài viết'}
          className="max-h-[78vh] w-auto max-w-full rounded-xl object-contain bg-card"
        />
        <span className="rounded-full bg-card/90 px-3 py-1 text-xs font-medium text-foreground tabular-nums">
          {index + 1} / {total}
        </span>
      </div>

      {hasMultiple && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onNext();
          }}
          aria-label="Phương tiện tiếp theo"
          className="absolute right-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-card text-foreground shadow-md hover:bg-background cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <ChevronRightIcon className="h-5 w-5" />
        </button>
      )}
    </>
  );
};

interface MediaLightboxDialogProps {
  items: PostMediaItem[];
  index: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

const MediaLightboxDialog: React.FC<MediaLightboxDialogProps> = ({
  items,
  index,
  onClose,
  onPrev,
  onNext,
}) => {
  const safeIndex = Math.max(0, Math.min(index, Math.max(0, items.length - 1)));
  const currentItem = items[safeIndex];

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  if (!currentItem) {
    return null;
  }

  const isVideo = currentItem.type === 'VIDEO';

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVideo ? 'Xem video toàn màn hình' : 'Xem phương tiện phóng to'}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-foreground/90 backdrop-blur-sm p-2 sm:p-4"
    >
      {isVideo ? (
        <MediaLightboxVideoStage
          key={`${currentItem.id ?? safeIndex}-${currentItem.url}`}
          item={currentItem}
          index={safeIndex}
          total={items.length}
          onClose={onClose}
          onPrev={onPrev}
          onNext={onNext}
        />
      ) : (
        <MediaLightboxImageStage
          item={currentItem}
          index={safeIndex}
          total={items.length}
          onClose={onClose}
          onPrev={onPrev}
          onNext={onNext}
        />
      )}
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalNode, document.body);
  }
  return modalNode;
};

export const MediaLightboxModal: React.FC<MediaLightboxModalProps> = ({
  controller,
}) => {
  if (!controller.lightbox || controller.lightbox.items.length === 0) {
    return null;
  }

  return (
    <MediaLightboxDialog
      items={controller.lightbox.items}
      index={controller.lightbox.index}
      onClose={controller.handleCloseLightbox}
      onPrev={controller.handlePrevLightbox}
      onNext={controller.handleNextLightbox}
    />
  );
};
