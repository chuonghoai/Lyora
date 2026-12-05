import React from 'react';
import { Button } from '@/core';
import webIconSymbol from '@/core/assets/web_icon_symbol.svg';
import type { AiStreamUiState } from '@/features/ai-chat';

export interface AiStreamingBubbleProps {
  streamState: AiStreamUiState;
  onStopStreaming: () => void;
  onRetryStream: () => void;
}

export const AiStreamingBubble: React.FC<AiStreamingBubbleProps> = ({
  streamState,
  onStopStreaming,
  onRetryStream,
}) => {
  if (streamState.phase === 'IDLE') return null;

  if (streamState.phase === 'ERROR') {
    return (
      <div className="flex justify-start" role="alert">
        <div className="flex items-start gap-2.5 max-w-[85%] sm:max-w-[72%] lg:max-w-[66%]">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-secondary-strong/70 bg-secondary p-1.5">
            <img
              src={webIconSymbol}
              alt=""
              aria-hidden="true"
              className="h-full w-full"
            />
          </div>

          <div className="rounded-2xl rounded-bl-sm border border-error/30 bg-error/10 px-4 py-3 text-sm text-foreground space-y-2.5">
            <p className="text-xs font-semibold text-error">
              Lyora AI chưa thể phản hồi
            </p>
            <p className="text-xs text-foreground leading-relaxed">
              {streamState.errorMessage ||
                'Kết nối tới trợ lý tạm thời gián đoạn. Bạn vui lòng thử lại nhé.'}
            </p>
            {streamState.retryable && streamState.userMessageId && (
              <Button
                type="button"
                variant="outline"
                onClick={onRetryStream}
                className="h-8 px-3 py-1 text-xs"
              >
                Thử lại
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isThinking = streamState.phase === 'THINKING';

  return (
    <div className="flex justify-start" aria-busy="true">
      <div className="flex items-start gap-2.5 min-w-0 max-w-[85%] sm:max-w-[72%] lg:max-w-[66%]">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-secondary-strong/70 bg-secondary p-1.5">
          <img
            src={webIconSymbol}
            alt=""
            aria-hidden="true"
            className="h-full w-full"
          />
        </div>

        <div className="flex flex-col items-start min-w-0 max-w-full">
          <span className="text-[11px] font-semibold text-primary-active mb-1 ml-1">
            Lyora AI
          </span>

          <div className="max-w-full rounded-2xl rounded-bl-sm border border-border bg-card px-4 py-2.5 text-sm leading-relaxed text-foreground shadow-xs">
            {isThinking ? (
              <div className="flex items-center gap-2 text-xs text-muted">
                <span>Lyora AI đang suy nghĩ</span>
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary motion-safe:animate-bounce [animation-delay:0ms]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-primary motion-safe:animate-bounce [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-primary motion-safe:animate-bounce [animation-delay:300ms]" />
                </span>
              </div>
            ) : (
              <div className="[overflow-wrap:anywhere] break-words whitespace-pre-wrap">
                {streamState.text}
                <span
                  aria-hidden="true"
                  className="ml-0.5 inline-block h-4 w-1.5 align-middle rounded-xs bg-primary motion-safe:animate-pulse"
                />
              </div>
            )}
          </div>

          {streamState.streamId && (
            <button
              type="button"
              onClick={onStopStreaming}
              className="mt-1.5 ml-1 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-background cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="currentColor"
                className="h-2.5 w-2.5"
              >
                <rect x="3" y="3" width="10" height="10" rx="2" />
              </svg>
              <span>Dừng tạo</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
