import React from 'react';
import { Button } from '@/core';
import {
  POST_AI_SEVERITY_LABELS,
  POST_AI_VIOLATION_CATEGORY_LABELS,
  POST_MODERATION_ACTION_LABELS,
  type PostAiModerationBlockDetails,
} from '@/features/posts';

const AlertShieldCheckIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.85}
    className={className}
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 3 4.5 6v6c0 4.8 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.7 7.5-9.5V6L12 3Z"
    />
    <path strokeLinecap="round" strokeLinejoin="round" d="m9 12 2 2 4-4" />
  </svg>
);

const AlertCloseIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    className={className}
    aria-hidden="true"
  >
    <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
  </svg>
);

const AlertSendIcon: React.FC<{ className?: string }> = ({
  className = 'w-3.5 h-3.5',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    className={className}
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z"
    />
  </svg>
);

export interface PostAiModerationAlertProps {
  blockDetails: PostAiModerationBlockDetails;
  authorNote: string;
  isSubmittingReview: boolean;
  onAuthorNoteChange: (value: string) => void;
  onDismiss: () => void;
  onSubmitToAdmin: () => void;
}

export const PostAiModerationAlert: React.FC<PostAiModerationAlertProps> = ({
  blockDetails,
  authorNote,
  isSubmittingReview,
  onAuthorNoteChange,
  onDismiss,
  onSubmitToAdmin,
}) => {
  const isTechnicalFallback = blockDetails.isTechnicalFallback;
  const isAutoReportedToAdmin =
    !isTechnicalFallback && Boolean(blockDetails.reviewId);

  const containerClass = isTechnicalFallback
    ? 'border-warning/40 bg-warning/10'
    : 'border-error/35 bg-error/5';
  const badgeClass = isTechnicalFallback
    ? 'border-warning/40 bg-warning/15 text-warning'
    : 'border-error/35 bg-error/10 text-error';
  const accentTextClass = isTechnicalFallback ? 'text-warning' : 'text-error';

  const heading = isTechnicalFallback
    ? 'Hệ thống kiểm duyệt AI đang tạm bận'
    : 'Nội dung chưa thể đăng do phát hiện dấu hiệu vi phạm';

  return (
    <section
      role="alert"
      aria-live="polite"
      className={`rounded-2xl border p-4 space-y-3 ${containerClass}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${badgeClass}`}
          >
            <AlertShieldCheckIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className={`text-sm font-semibold ${accentTextClass}`}>
                {heading}
              </h3>
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}
              >
                {POST_AI_SEVERITY_LABELS[blockDetails.severity]}
              </span>
              <span className="inline-flex items-center rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted">
                {POST_MODERATION_ACTION_LABELS[blockDetails.actionType]}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-medium text-foreground">
              {blockDetails.summary}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isSubmittingReview}
          onClick={onDismiss}
          aria-label="Đóng thông báo kiểm duyệt AI"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:bg-card hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
        >
          <AlertCloseIcon className="w-4 h-4" />
        </button>
      </div>

      {blockDetails.categories.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {blockDetails.categories.map((category) => (
            <span
              key={category}
              className="inline-flex items-center rounded-lg border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-foreground"
            >
              {POST_AI_VIOLATION_CATEGORY_LABELS[category] ?? category}
            </span>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-border bg-card px-3 py-2.5 text-xs sm:text-sm text-foreground leading-relaxed whitespace-pre-wrap break-words">
        {blockDetails.explanation}
      </div>

      {isAutoReportedToAdmin && (
        <p className="rounded-xl border border-info/30 bg-info/10 px-3 py-2 text-xs text-foreground">
          Bài viết bị chặn đã được hệ thống AI báo cáo tới quản trị viên tại hàng chờ duyệt AI. Bạn có thể chỉnh sửa lại nội dung hoặc gửi thêm lời giải thích bên dưới.
        </p>
      )}

      <div className="space-y-1.5">
        <label
          htmlFor={`ai-moderation-note-${blockDetails.reviewToken}`}
          className="block text-xs font-medium text-foreground"
        >
          Lời nhắn gửi quản trị viên (tùy chọn)
        </label>
        <textarea
          id={`ai-moderation-note-${blockDetails.reviewToken}`}
          rows={2}
          maxLength={1000}
          disabled={isSubmittingReview}
          value={authorNote}
          onChange={(e) => onAuthorNoteChange(e.target.value)}
          placeholder="Giải thích thêm ngữ cảnh nếu bạn cho rằng AI đánh giá nhầm..."
          className="w-full resize-none rounded-xl border border-border bg-card px-3 py-2 text-xs sm:text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
        />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          disabled={isSubmittingReview}
          onClick={onDismiss}
          className="text-xs sm:text-sm"
        >
          Chỉnh sửa lại
        </Button>
        <Button
          type="button"
          variant="primary"
          isLoading={isSubmittingReview}
          disabled={isSubmittingReview}
          onClick={onSubmitToAdmin}
          className="gap-1.5 text-xs sm:text-sm"
        >
          <AlertSendIcon className="w-3.5 h-3.5" />
          <span>
            {isAutoReportedToAdmin
              ? 'Gửi lời giải thích cho Admin'
              : 'Gửi bài viết cho Admin'}
          </span>
        </Button>
      </div>
    </section>
  );
};
