import React, { useEffect } from 'react';
import { Button } from '@/core';
import type { ConversationMessageSummary } from '@/features/messages';
import {
  ChatAiSparkleIcon,
  ChatCloseIcon,
  ChatLockIcon,
} from './ChatIcons';

export interface ChatMessageSummaryModalProps {
  isOpen: boolean;
  summary: ConversationMessageSummary | null;
  conversationTitle?: string;
  isGroup?: boolean;
  onClose: () => void;
}

function formatSummaryDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
}

export const ChatMessageSummaryModal: React.FC<
  ChatMessageSummaryModalProps
> = ({ isOpen, summary, conversationTitle, isGroup = false, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !summary) return null;

  const keyPoints = Array.isArray(summary.keyPoints) ? summary.keyPoints : [];
  const actionItems = Array.isArray(summary.actionItems) ? summary.actionItems : [];
  const participantsSummary = Array.isArray(summary.participantsSummary)
    ? summary.participantsSummary
    : [];

  const scopeText =
    summary.summaryScope === 'UNREAD'
      ? `Tóm tắt ${summary.messageCount} tin nhắn chưa đọc (24 giờ gần đây)`
      : `Tóm tắt ${summary.messageCount} tin nhắn trong 24 giờ gần đây`;

  const fromLabel = formatSummaryDateTime(summary.fromMessageCreatedAt);
  const toLabel = formatSummaryDateTime(summary.anchorMessageCreatedAt);
  const timeRangeText =
    fromLabel && toLabel && fromLabel !== toLabel
      ? `${fromLabel} – ${toLabel}`
      : toLabel || fromLabel;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-message-summary-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-md">
        {/* Header */}
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
              <ChatAiSparkleIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="chat-message-summary-modal-title"
                className="text-base font-semibold text-foreground leading-snug"
              >
                Tóm tắt hội thoại bằng AI
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {conversationTitle && (
                  <span className="truncate text-xs text-muted max-w-[210px]">
                    {conversationTitle}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary/70 px-2 py-0.5 text-[11px] font-medium text-primary-active">
                  <ChatLockIcon className="h-3 w-3" />
                  <span>Chỉ mình bạn thấy</span>
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại tóm tắt"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-background hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ChatCloseIcon className="h-4 w-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Metadata */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs">
            <span className="font-medium text-foreground">{scopeText}</span>
            {timeRangeText && (
              <span className="text-muted">{timeRangeText}</span>
            )}
          </div>

          {/* Topic & Overview */}
          <section className="space-y-1.5 rounded-xl border border-border bg-card p-3.5">
            <h4 className="text-sm font-semibold text-foreground">
              {summary.title}
            </h4>
            <p className="text-sm leading-relaxed text-foreground">
              {summary.overview}
            </p>
          </section>

          {/* Key points */}
          {keyPoints.length > 0 && (
            <section className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
                Các ý chính
              </h4>
              <ul className="space-y-1.5">
                {keyPoints.map((point, index) => (
                  <li
                    key={`${summary.id}-kp-${index}`}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground"
                  >
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Action items */}
          {actionItems.length > 0 && (
            <section className="space-y-2 rounded-xl border border-secondary-strong/60 bg-secondary/40 p-3.5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-primary-active">
                Việc cần làm / Câu hỏi chờ phản hồi
              </h4>
              <ul className="space-y-1.5">
                {actionItems.map((item, index) => (
                  <li
                    key={`${summary.id}-ai-${index}`}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground"
                  >
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary-active"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Participants summary */}
          {participantsSummary.length > 0 && (
            <section className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
                {isGroup ? 'Tóm lược theo thành viên' : 'Tóm lược theo người gửi'}
              </h4>
              <div className="space-y-2">
                {participantsSummary.map((participant, index) => (
                  <div
                    key={`${summary.id}-ps-${index}`}
                    className="rounded-xl border border-border bg-background/70 px-3.5 py-2.5 text-sm"
                  >
                    <p className="font-semibold text-foreground">
                      {participant.senderName}
                    </p>
                    <p className="mt-0.5 text-sm leading-relaxed text-foreground">
                      {participant.summary}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-5 py-3.5">
          <p className="text-xs text-muted">
            Bản tóm tắt này chỉ hiển thị riêng cho tài khoản của bạn.
          </p>
          <Button type="button" variant="primary" onClick={onClose}>
            Đóng
          </Button>
        </footer>
      </div>
    </div>
  );
};
