import React, { useEffect, useRef, useState } from 'react';
import { ChatPauseIcon, ChatPlayIcon } from './ChatIcons';

export interface ChatAudioPlayerProps {
  src: string;
  initialDuration?: number | null;
  variant?: 'outgoing' | 'incoming' | 'preview';
  compact?: boolean;
}

const WAVE_HEIGHTS = [34, 62, 46, 84, 52, 92, 68, 42, 76, 54, 88, 60, 40, 74, 50, 82, 46, 66, 38, 56];
const SPEED_OPTIONS = [1, 1.5, 2] as const;

function formatAudioDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const rounded = Math.floor(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const ChatAudioPlayer: React.FC<ChatAudioPlayerProps> = ({
  src,
  initialDuration = null,
  variant = 'incoming',
  compact = false,
}) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(initialDuration ?? 0);
  const [speedIdx, setSpeedIdx] = useState(0);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(initialDuration ?? 0);
    setSpeedIdx(0);
    if (audioRef.current) {
      audioRef.current.playbackRate = 1;
    }
  }, [src, initialDuration]);

  const handleTogglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
      return;
    }
    try {
      await el.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  };

  const handleCycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEED_OPTIONS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEED_OPTIONS[nextIdx];
    }
  };

  const handleSeek = (ratio: number) => {
    const el = audioRef.current;
    const total = duration > 0 ? duration : el?.duration ?? 0;
    if (!el || !Number.isFinite(total) || total <= 0) return;
    const targetTime = Math.max(0, Math.min(total, ratio * total));
    el.currentTime = targetTime;
    setCurrentTime(targetTime);
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  const isOutgoing = variant === 'outgoing';
  const isPreview = variant === 'preview';

  const containerCls = isOutgoing
    ? 'text-on-primary'
    : isPreview
      ? 'rounded-xl border border-border bg-background/80 px-3 py-2 text-foreground'
      : 'text-foreground';

  const playButtonCls = isOutgoing
    ? 'bg-on-primary text-primary hover:bg-on-primary/90'
    : 'bg-primary text-on-primary hover:bg-primary-hover';

  const speedCls = isOutgoing
    ? 'bg-on-primary/20 text-on-primary hover:bg-on-primary/30'
    : 'bg-secondary text-primary-active hover:bg-secondary-strong/50';

  const timeCls = isOutgoing ? 'text-on-primary/85' : 'text-muted';

  return (
    <div
      className={`flex w-full max-w-full min-w-0 items-center gap-2.5 ${compact ? 'sm:min-w-[190px]' : 'sm:min-w-[260px]'} ${containerCls}`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      <button
        type="button"
        onClick={() => void handleTogglePlay()}
        aria-label={isPlaying ? 'Tạm dừng tin nhắn thoại' : 'Phát tin nhắn thoại'}
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${playButtonCls}`}
      >
        {isPlaying ? (
          <ChatPauseIcon className="h-4 w-4" />
        ) : (
          <ChatPlayIcon className="h-4 w-4 translate-x-[1px]" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div
          role="slider"
          tabIndex={0}
          aria-label="Thanh tiến trình âm thanh"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration || 0)}
          aria-valuenow={Math.round(currentTime)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            if (rect.width > 0) {
              handleSeek((e.clientX - rect.left) / rect.width);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              handleSeek(Math.min(1, progress + 0.1));
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              handleSeek(Math.max(0, progress - 0.1));
            }
          }}
          className="flex h-6 items-center gap-[3px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
        >
          {WAVE_HEIGHTS.map((heightPct, idx) => {
            const barRatio = (idx + 1) / WAVE_HEIGHTS.length;
            const isActive = barRatio <= progress;
            return (
              <span
                key={idx}
                style={{ height: `${heightPct}%` }}
                className={`flex-1 rounded-full transition-colors ${
                  isOutgoing
                    ? isActive
                      ? 'bg-on-primary'
                      : 'bg-on-primary/35'
                    : isActive
                      ? 'bg-primary'
                      : 'bg-border'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] tabular-nums">
          <span className={timeCls}>
            {isPlaying || currentTime > 0
              ? formatAudioDuration(currentTime)
              : formatAudioDuration(duration)}
          </span>
          <button
            type="button"
            onClick={handleCycleSpeed}
            aria-label="Thay đổi tốc độ phát"
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${speedCls}`}
          >
            {SPEED_OPTIONS[speedIdx]}x
          </button>
        </div>
      </div>
    </div>
  );
};
