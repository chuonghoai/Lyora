import React, { useEffect, useRef } from 'react';
import { MAX_AUDIO_RECORDING_SECONDS } from '@/features/messages';
import { ChatStopIcon, ChatTrashIcon } from './ChatIcons';

export interface ChatAudioRecorderBarProps {
  durationSeconds: number;
  levels?: number[];
  onCancel: () => void;
  onStop: () => void;
}

const DEFAULT_BARS = [32, 58, 44, 78, 52, 86, 62, 40, 74, 56, 82, 48, 66, 38, 72, 50, 80, 44, 62, 36];

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const ChatAudioRecorderBar: React.FC<ChatAudioRecorderBarProps> = ({
  durationSeconds,
  levels,
  onCancel,
  onStop,
}) => {
  const bars = levels && levels.length > 0 ? levels : DEFAULT_BARS;
  const stopBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    stopBtnRef.current?.focus();
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 px-3.5 py-2.5 text-foreground"
    >
      <div className="flex items-center gap-2 shrink-0">
        <span
          className="h-2.5 w-2.5 rounded-full bg-error animate-pulse"
          aria-hidden="true"
        />
        <span className="text-xs font-semibold text-error">Đang thu âm</span>
      </div>

      <span className="text-xs font-semibold tabular-nums text-foreground shrink-0">
        {formatDuration(durationSeconds)}
        <span className="font-normal text-muted">
          {' '}
          / {formatDuration(MAX_AUDIO_RECORDING_SECONDS)}
        </span>
      </span>

      <div className="flex h-7 flex-1 items-center gap-[3px] min-w-0" aria-hidden="true">
        {bars.map((heightPct, idx) => (
          <span
            key={idx}
            style={{
              height: `${Math.max(18, Math.min(100, heightPct))}%`,
              animationDelay: `${(idx % 6) * 110}ms`,
            }}
            className="w-[3px] flex-1 rounded-full bg-primary animate-voice-bar"
          />
        ))}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Hủy bản ghi âm"
          className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-background px-3 text-xs font-medium text-muted hover:text-error hover:border-error/40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <ChatTrashIcon className="h-3.5 w-3.5" />
          <span>Hủy</span>
        </button>

        <button
          ref={stopBtnRef}
          type="button"
          onClick={onStop}
          aria-label="Dừng thu âm"
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-error px-3 text-xs font-semibold text-on-primary hover:bg-error/90 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40"
        >
          <ChatStopIcon className="h-3.5 w-3.5" />
          <span>Dừng</span>
        </button>
      </div>
    </div>
  );
};
