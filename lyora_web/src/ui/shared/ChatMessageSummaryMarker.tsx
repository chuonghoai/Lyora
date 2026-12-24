import React from 'react';
import type { ConversationMessageSummary } from '@/features/messages';
import { ChatAiSparkleIcon } from './ChatIcons';

export interface ChatMessageSummaryMarkerProps {
  summary: ConversationMessageSummary;
  onOpen: (summary: ConversationMessageSummary) => void;
}

export const ChatMessageSummaryMarker: React.FC<
  ChatMessageSummaryMarkerProps
> = ({ summary, onOpen }) => {
  return (
    <div
      data-summary-marker-id={summary.id}
      className="my-3 flex items-center gap-3"
    >
      <div className="h-px flex-1 bg-border" aria-hidden="true" />
      <button
        type="button"
        onClick={() => onOpen(summary)}
        aria-label={`Xem bản tóm tắt AI của ${summary.messageCount} tin nhắn`}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-secondary-strong/70 bg-secondary/70 px-3.5 py-1.5 text-xs font-semibold text-primary-active transition-colors hover:bg-secondary active:bg-secondary-strong/40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <ChatAiSparkleIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
        <span>Tin nhắn đã tóm tắt</span>
        <span className="font-medium text-primary">
          · {summary.messageCount} tin nhắn
        </span>
      </button>
      <div className="h-px flex-1 bg-border" aria-hidden="true" />
    </div>
  );
};
