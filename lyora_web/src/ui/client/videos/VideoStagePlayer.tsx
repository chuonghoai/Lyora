import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useClickOutside } from '@/core';
import type { PostMediaItem } from '@/features/posts';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from '../home/ClientIcons';
import {
  consumePendingPipResume,
  peekPendingPipResume,
  registerVideoPipSession,
  subscribeVideoPipReturn,
} from './video-pip-session';
import {
  formatVideoDuration,
  resolveVideoEndedAction,
  VIDEO_PLAYBACK_RATES,
  type VideoPlaybackRate,
} from './videos.controller';

export interface VideoStagePlayerProps {
  postId: string;
  videos: PostMediaItem[];
  activeClipIndex: number;
  isActivePost: boolean;
  isAutoPlayEnabled: boolean;
  isMuted: boolean;
  playbackRate: VideoPlaybackRate;
  onActivatePost: () => void;
  onPrevClip: () => void;
  onNextClip: () => void;
  onAdvanceNextPost: () => void;
  onSelectClip: (index: number) => void;
  onToggleMute: () => void;
  onMutedChange: (muted: boolean) => void;
  onSelectPlaybackRate: (rate: VideoPlaybackRate) => void;
}

export const VideoStagePlayer: React.FC<VideoStagePlayerProps> = ({
  postId,
  videos,
  activeClipIndex,
  isActivePost,
  isAutoPlayEnabled,
  isMuted,
  playbackRate,
  onActivatePost,
  onPrevClip,
  onNextClip,
  onAdvanceNextPost,
  onSelectClip,
  onToggleMute,
  onMutedChange,
  onSelectPlaybackRate,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const speedMenuRef = useRef<HTMLDivElement | null>(null);
  const isMutedRef = useRef(isMuted);
  const playbackRateRef = useRef(playbackRate);
  const suppressVolumeSyncRef = useRef(false);
  const autoplayFallbackMutedRef = useRef(false);

  const [isSpeedMenuOpen, setIsSpeedMenuOpen] = useState(false);
  const [isUnmutePromptVisible, setIsUnmutePromptVisible] = useState(false);

  const safeIndex = Math.max(0, Math.min(activeClipIndex, Math.max(0, videos.length - 1)));
  const currentVideo = videos[safeIndex];
  const hasMultipleVideos = videos.length > 1;
  const durationLabel = formatVideoDuration(currentVideo?.duration);

  const showSpeedMenu = isSpeedMenuOpen && isActivePost;
  const showUnmutePrompt = isUnmutePromptVisible && !isMuted && isActivePost;

  const closeSpeedMenu = useCallback(() => {
    setIsSpeedMenuOpen(false);
  }, []);

  useClickOutside(speedMenuRef, closeSpeedMenu);

  const applyElementMuted = useCallback((videoEl: HTMLVideoElement, nextMuted: boolean) => {
    suppressVolumeSyncRef.current = true;
    videoEl.muted = nextMuted;
    window.setTimeout(() => {
      suppressVolumeSyncRef.current = false;
    }, 0);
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
            // Chính sách trình duyệt chặn tự phát có tiếng khi vừa tải trang (F5):
            // giữ nguyên nút "Có tiếng" và tạm phát không tiếng cho đến thao tác đầu tiên của người dùng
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

  // Đồng bộ trạng thái tắt/bật tiếng mà không tự ý chạy lại video đang tạm dừng
  useEffect(() => {
    isMutedRef.current = isMuted;
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (isMuted) {
      autoplayFallbackMutedRef.current = false;
    }
    applyElementMuted(videoEl, isMuted);
  }, [isMuted, currentVideo?.url, applyElementMuted]);

  // Đồng bộ tốc độ phát xuyên suốt các clip/bài đăng
  useEffect(() => {
    playbackRateRef.current = playbackRate;
    const videoEl = videoRef.current;
    if (!videoEl) return;
    videoEl.playbackRate = playbackRate;
  }, [playbackRate, currentVideo?.url]);

  // Tự động phát khi chuyển sang bài đăng active (hoặc clip mới), và tạm dừng bài không active (trừ khi đang phát PiP)
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (isActivePost && isAutoPlayEnabled) {
      const pendingResume = peekPendingPipResume();
      if (
        pendingResume &&
        pendingResume.postId === postId &&
        pendingResume.clipIndex === safeIndex &&
        !pendingResume.shouldResumePlay
      ) {
        return;
      }

      if (videoEl.ended) {
        videoEl.currentTime = 0;
      }
      videoEl.playbackRate = playbackRateRef.current;
      attemptPlayWithFallback(videoEl);
    } else if (
      !isActivePost &&
      !videoEl.paused &&
      (typeof document === 'undefined' || document.pictureInPictureElement !== videoEl)
    ) {
      videoEl.pause();
    }
  }, [isActivePost, isAutoPlayEnabled, currentVideo?.url, postId, safeIndex, attemptPlayWithFallback]);

  // Tự động mở lại âm thanh ngay khi người dùng tương tác lần đầu nếu trình duyệt từng chặn autoplay có tiếng
  useEffect(() => {
    if (!showUnmutePrompt) return;

    const handleFirstInteraction = () => {
      const videoEl = videoRef.current;
      autoplayFallbackMutedRef.current = false;
      setIsUnmutePromptVisible(false);
      if (!videoEl || isMutedRef.current) return;
      applyElementMuted(videoEl, false);
      if (videoEl.paused && isAutoPlayEnabled) {
        void videoEl.play().catch(() => undefined);
      }
    };

    window.addEventListener('pointerdown', handleFirstInteraction, { once: true, capture: true });
    window.addEventListener('keydown', handleFirstInteraction, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction, { capture: true });
      window.removeEventListener('keydown', handleFirstInteraction, { capture: true });
    };
  }, [showUnmutePrompt, isAutoPlayEnabled, applyElementMuted]);

  // Đăng ký phiên Picture-in-Picture để nút "Quay lại tab" luôn điều hướng về đúng bài đăng video này
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    const handleEnterPip = () => {
      registerVideoPipSession(videoEl, {
        postId,
        clipIndex: safeIndex,
      });
    };

    videoEl.addEventListener('enterpictureinpicture', handleEnterPip);
    return () => {
      videoEl.removeEventListener('enterpictureinpicture', handleEnterPip);
    };
  }, [postId, safeIndex, currentVideo?.url]);

  // Khôi phục thời điểm phát nếu video đã sẵn sàng metadata khi quay lại từ Picture-in-Picture
  const applyPendingPipResume = useCallback(
    (videoEl: HTMLVideoElement) => {
      const resume = consumePendingPipResume(postId, safeIndex);
      if (!resume) return;

      const maxDuration =
        Number.isFinite(videoEl.duration) && videoEl.duration > 0
          ? Math.max(0, videoEl.duration - 0.1)
          : resume.currentTime;
      videoEl.currentTime = Math.max(0, Math.min(resume.currentTime, maxDuration));
      videoEl.playbackRate = playbackRateRef.current;

      if (resume.shouldResumePlay) {
        attemptPlayWithFallback(videoEl);
      } else if (!videoEl.paused) {
        videoEl.pause();
      }
    },
    [postId, safeIndex, attemptPlayWithFallback],
  );

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !isActivePost || videoEl.readyState < 1) return;
    applyPendingPipResume(videoEl);
  }, [isActivePost, postId, safeIndex, applyPendingPipResume]);

  // Trường hợp component đã sẵn sàng trên /videos trước khi người dùng bấm "Quay lại tab" từ PiP tách rời
  useEffect(() => {
    return subscribeVideoPipReturn((payload) => {
      if (payload.postId !== postId || payload.clipIndex !== safeIndex) return;
      const videoEl = videoRef.current;
      if (!videoEl || videoEl.readyState < 1) return;
      applyPendingPipResume(videoEl);
    });
  }, [postId, safeIndex, applyPendingPipResume]);

  // Đóng menu tốc độ phát khi nhấn phím Escape
  useEffect(() => {
    if (!showSpeedMenu) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSpeedMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSpeedMenu]);

  // Tạm dừng khi ẩn tab trình duyệt, nhưng KHÔNG tạm dừng nếu video đang phát ở chế độ Hình trong hình (PiP)
  useEffect(() => {
    const handleVisibilityChange = () => {
      const videoEl = videoRef.current;
      if (
        document.hidden &&
        videoEl &&
        !videoEl.paused &&
        document.pictureInPictureElement !== videoEl
      ) {
        videoEl.pause();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  if (!currentVideo) {
    return null;
  }

  return (
    <div
      onMouseDown={onActivatePost}
      className="relative flex min-h-[280px] sm:min-h-[400px] lg:h-full w-full items-center justify-center bg-foreground overflow-hidden select-none"
    >
      <video
        key={`${postId}-${currentVideo.id ?? safeIndex}-${currentVideo.url}`}
        ref={videoRef}
        src={currentVideo.url}
        controls
        controlsList="noplaybackrate"
        playsInline
        preload="metadata"
        muted={isMuted}
        onLoadedMetadata={(e) => {
          e.currentTarget.playbackRate = playbackRateRef.current;
          applyPendingPipResume(e.currentTarget);
        }}
        onPlay={onActivatePost}
        onVolumeChange={(e) => {
          if (!isActivePost || suppressVolumeSyncRef.current) return;
          const elementMuted = e.currentTarget.muted || e.currentTarget.volume === 0;
          if (autoplayFallbackMutedRef.current && elementMuted) {
            return;
          }
          if (!elementMuted) {
            autoplayFallbackMutedRef.current = false;
            setIsUnmutePromptVisible(false);
          }
          if (elementMuted !== isMuted) {
            onMutedChange(elementMuted);
          }
        }}
        onEnded={() => {
          const action = resolveVideoEndedAction({
            isActivePost,
            isAutoPlayEnabled,
            activeClipIndex: safeIndex,
            totalClips: videos.length,
          });
          if (action === 'next-clip') {
            onNextClip();
          } else if (action === 'next-post') {
            onAdvanceNextPost();
          }
        }}
        className="w-full h-full max-h-[68dvh] lg:max-h-full object-contain"
      />

      {/* Cụm điều khiển nhanh góc trên trái: Âm thanh + Tốc độ phát (cô lập cuộn chuột) */}
      <div
        data-video-wheel-ignore="true"
        onWheel={(e) => e.stopPropagation()}
        className="absolute left-3 top-3 z-20 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (showUnmutePrompt && videoRef.current) {
              autoplayFallbackMutedRef.current = false;
              setIsUnmutePromptVisible(false);
              applyElementMuted(videoRef.current, false);
              return;
            }
            onToggleMute();
          }}
          aria-label={isMuted ? 'Bật âm thanh video' : 'Tắt âm thanh video'}
          title={isMuted ? 'Bật tiếng (M)' : 'Tắt tiếng (M)'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border/60 bg-card/90 text-foreground shadow-sm hover:bg-card transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {isMuted ? (
            <VolumeOffIcon className="w-4 h-4" />
          ) : (
            <VolumeOnIcon className="w-4 h-4 text-primary" />
          )}
        </button>

        {/* Nút chỉnh tốc độ phát (tua nhanh/chậm) — thay thế menu Shadow DOM tránh cuộn nhầm video */}
        <div ref={speedMenuRef} className="relative">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsSpeedMenuOpen((prev) => !prev);
            }}
            aria-haspopup="menu"
            aria-expanded={showSpeedMenu}
            aria-label={`Tốc độ phát video hiện tại ${playbackRate}x`}
            title="Tùy chỉnh tốc độ phát"
            className={`inline-flex h-9 items-center justify-center rounded-full border px-2.5 text-xs font-semibold tabular-nums shadow-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              playbackRate !== 1 || showSpeedMenu
                ? 'border-secondary-strong bg-secondary text-primary-active'
                : 'border-border/60 bg-card/90 text-foreground hover:bg-card'
            }`}
          >
            {playbackRate}x
          </button>

          {showSpeedMenu && (
            <div
              role="menu"
              aria-label="Chọn tốc độ phát video"
              data-video-wheel-ignore="true"
              onWheel={(e) => e.stopPropagation()}
              className="absolute left-0 top-11 z-30 min-w-[132px] rounded-xl border border-border bg-card p-1.5 shadow-lg"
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
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectPlaybackRate(rate);
                      setIsSpeedMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-secondary text-primary-active font-semibold'
                        : 'text-foreground hover:bg-background'
                    }`}
                  >
                    <span className="tabular-nums">{rate === 1 ? '1x (Chuẩn)' : `${rate}x`}</span>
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
            onClick={(e) => {
              e.stopPropagation();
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
            <VolumeOnIcon className="w-3.5 h-3.5" />
            <span>Nhấn để nghe tiếng</span>
          </button>
        )}
      </div>

      {/* Bộ đếm clip & thời lượng đặt gọn góc trên phải khi có nhiều video hoặc có duration */}
      {(hasMultipleVideos || durationLabel) && (
        <div className="pointer-events-none absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/90 px-2.5 py-1 text-xs font-semibold text-foreground shadow-sm tabular-nums">
          {hasMultipleVideos && (
            <span>
              Video {safeIndex + 1} / {videos.length}
            </span>
          )}
          {hasMultipleVideos && durationLabel && <span aria-hidden="true">·</span>}
          {durationLabel && <span className="text-muted">{durationLabel}</span>}
        </div>
      )}

      {/* Nút mũi tên Trái / Phải nhảy qua lại giữa các video trong cùng 1 bài đăng */}
      {hasMultipleVideos && (
        <>
          <button
            type="button"
            data-video-wheel-ignore="true"
            onClick={(e) => {
              e.stopPropagation();
              onPrevClip();
            }}
            aria-label="Video trước trong bài đăng"
            title="Video trước (←)"
            className="absolute left-3 top-1/2 -translate-y-1/2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card/95 text-foreground shadow-md hover:bg-card hover:text-primary active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ChevronLeftIcon className="w-5 h-5" />
          </button>

          <button
            type="button"
            data-video-wheel-ignore="true"
            onClick={(e) => {
              e.stopPropagation();
              onNextClip();
            }}
            aria-label="Video tiếp theo trong bài đăng"
            title="Video tiếp theo (→)"
            className="absolute right-3 top-1/2 -translate-y-1/2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card/95 text-foreground shadow-md hover:bg-card hover:text-primary active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ChevronRightIcon className="w-5 h-5" />
          </button>

          {/* Thanh chọn nhanh từng clip đặt sát mép trên (không vướng controls của thẻ video ở đáy) */}
          <div
            role="tablist"
            data-video-wheel-ignore="true"
            aria-label="Danh sách video trong bài đăng"
            className="absolute left-1/2 top-3 -translate-x-1/2 z-10 flex items-center gap-1.5 rounded-full border border-border/60 bg-card/90 px-2.5 py-1.5 shadow-sm"
          >
            {videos.map((clip, index) => {
              const isSelected = index === safeIndex;
              return (
                <button
                  key={clip.id ?? `${postId}-clip-${index}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-label={`Chuyển đến video ${index + 1} / ${videos.length}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectClip(index);
                  }}
                  className={`h-2 rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    isSelected
                      ? 'w-6 bg-primary'
                      : 'w-2 bg-muted/45 hover:bg-foreground/60'
                  }`}
                />
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
