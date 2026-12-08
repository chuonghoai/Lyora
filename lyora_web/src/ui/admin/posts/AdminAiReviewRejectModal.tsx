import React from 'react';
import { Button, formatDateTime } from '@/core';
import {
  ADMIN_AI_REVIEW_REJECT_PRESETS,
  POST_MODERATION_ACTION_LABELS,
  type AdminPostModerationReviewItem,
} from '@/features/posts';
import { CloseIcon } from '../components/AdminIcons';
import { AdminDialog } from './AdminDialog';

export interface AdminAiReviewRejectModalProps {
  review: AdminPostModerationReviewItem | null;
  reason: string;
  error: string | null;
  isSubmitting: boolean;
  onReasonChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onSelectPreset: (preset: string) => void;
  onClose: () => void;
  onConfirm: (e: React.FormEvent) => void;
}

export const AdminAiReviewRejectModal: React.FC<
  AdminAiReviewRejectModalProps
> = ({
  review,
  reason,
  error,
  isSubmitting,
  onReasonChange,
  onSelectPreset,
  onClose,
  onConfirm,
}) => {
  return (
    <AdminDialog
      open={Boolean(review)}
      onClose={onClose}
      labelledBy="admin-ai-review-reject-modal-title"
      closedBy="any"
      maxWidthClassName="max-w-lg"
      disableDismiss={isSubmitting}
    >
      <div className="flex max-h-[min(88dvh,740px)] flex-col overflow-hidden rounded-2xl bg-card">
        <div className="flex items-start justify-between gap-3 border-b border-border px-6 py-4 shrink-0">
          <div className="space-y-0.5 min-w-0">
            <h1
              id="admin-ai-review-reject-modal-title"
              className="text-base font-semibold text-foreground"
            >
              Từ chối yêu cầu đăng bài viết
            </h1>
            {review && (
              <p className="text-xs text-muted truncate">
                Tác giả:{' '}
                <strong className="font-medium text-foreground">
                  {review.author.fullName}
                </strong>{' '}
                · {POST_MODERATION_ACTION_LABELS[review.actionType]}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại từ chối bài viết"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onConfirm} className="flex-1 overflow-y-auto p-6 space-y-4">
          {review && (
            <div className="rounded-xl border border-border bg-background/60 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted tabular-nums">
                <span className="font-mono">#{review.id.slice(0, 8)}</span>
                <span>{formatDateTime(review.createdAt)}</span>
              </div>
              <p className="text-xs text-foreground line-clamp-3 break-words">
                {review.content.trim() || '(Bài viết đính kèm phương tiện)'}
              </p>
              <p className="text-xs text-warning pt-1 border-t border-border/70">
                <strong>AI tóm tắt:</strong> {review.aiSummary}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-foreground">
              Chọn nhanh lý do phổ biến
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ADMIN_AI_REVIEW_REJECT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => onSelectPreset(preset)}
                  className="rounded-lg border border-border bg-background px-2.5 py-1 text-left text-[11px] text-foreground hover:border-primary hover:bg-secondary/35 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="admin-ai-review-reject-reason"
                className="block text-xs font-medium text-foreground"
              >
                Lý do từ chối gửi tới tác giả <span className="text-error">*</span>
              </label>
              <span className="text-[11px] text-muted tabular-nums">
                {reason.length}/1000
              </span>
            </div>

            <textarea
              id="admin-ai-review-reject-reason"
              rows={4}
              autoFocus
              maxLength={1000}
              value={reason}
              onChange={onReasonChange}
              disabled={isSubmitting}
              placeholder="Nêu rõ lý do bài viết không được phê duyệt để thành viên chỉnh sửa cho phù hợp..."
              className="w-full rounded-lg border border-border bg-card p-3 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 resize-y"
            />
            {error && (
              <p role="alert" className="text-xs text-error">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Hủy
            </Button>
            <Button type="submit" variant="danger" isLoading={isSubmitting}>
              Xác nhận từ chối
            </Button>
          </div>
        </form>
      </div>
    </AdminDialog>
  );
};
