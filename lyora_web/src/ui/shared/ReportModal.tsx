import React, { useEffect, useMemo, useState } from 'react';
import { Button, isApiError, toast } from '@/core';
import {
  getReportReasonOptions,
  useCreateReportMutation,
  type ReportReason,
  type ReportTargetType,
} from '@/features/reports';

export interface ReportModalTarget {
  type: ReportTargetType;
  id: string;
  /** Tên tài khoản hoặc trích đoạn bài viết, hiển thị ở đầu modal. */
  label: string;
}

export interface ReportModalProps {
  target: ReportModalTarget | null;
  onClose: () => void;
}

const MAX_DESCRIPTION = 1000;

/**
 * Modal báo cáo vi phạm dùng chung cho bài viết và tài khoản.
 * Tự gọi API, báo kết quả bằng toast rồi đóng lại.
 */
export const ReportModal: React.FC<ReportModalProps> = ({ target, onClose }) => {
  const createReport = useCreateReportMutation();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const options = useMemo(
    () => (target ? getReportReasonOptions(target.type) : []),
    [target],
  );

  useEffect(() => {
    if (!target) return;
    setReason(null);
    setDescription('');
    setError(null);
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !createReport.isPending) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target, createReport.isPending, onClose]);

  if (!target) return null;

  const isPost = target.type === 'POST';
  const descriptionRequired = reason === 'OTHER';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reason) {
      setError('Vui lòng chọn lý do báo cáo.');
      return;
    }
    if (descriptionRequired && !description.trim()) {
      setError('Vui lòng mô tả rõ vi phạm khi chọn "Lý do khác".');
      return;
    }
    setError(null);
    try {
      await createReport.mutateAsync({
        targetType: target.type,
        targetId: target.id,
        reason,
        description: description.trim() || undefined,
      });
      toast.success(
        'Cảm ơn bạn đã báo cáo. Quản trị viên sẽ xem xét và thông báo kết quả cho bạn.',
      );
      onClose();
    } catch (err) {
      const message = isApiError(err) ? err.message : 'Không thể gửi báo cáo, vui lòng thử lại.';
      if (isApiError(err) && err.statusCode === 409) {
        toast.info(message);
        onClose();
        return;
      }
      setError(message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      onClick={() => {
        if (!createReport.isPending) onClose();
      }}
    >
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-md space-y-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="space-y-1.5">
          <h3 id="report-modal-title" className="text-lg font-semibold text-foreground">
            {isPost ? 'Báo cáo bài viết' : 'Báo cáo tài khoản'}
          </h3>
          <p className="text-sm text-muted leading-relaxed">
            {isPost ? 'Bài viết: ' : 'Tài khoản: '}
            <span className="font-medium text-foreground break-words">{target.label}</span>
          </p>
          <p className="text-xs text-muted">
            Báo cáo được gửi ẩn danh, người bị báo cáo sẽ không biết bạn là ai.
          </p>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-foreground mb-1">
            Vấn đề bạn gặp phải là gì?
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {options.map((option) => {
              const selected = reason === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex cursor-pointer flex-col gap-0.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                    selected
                      ? 'border-primary bg-secondary'
                      : 'border-border hover:bg-background'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="report-reason"
                      value={option.value}
                      checked={selected}
                      onChange={() => {
                        setReason(option.value);
                        setError(null);
                      }}
                      className="accent-primary"
                    />
                    <span className="text-sm font-medium text-foreground">{option.label}</span>
                  </span>
                  <span className="pl-5 text-[11px] leading-snug text-muted">
                    {option.description}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="space-y-1">
          <label htmlFor="report-description" className="text-sm font-semibold text-foreground">
            Mô tả thêm {descriptionRequired ? '(bắt buộc)' : '(không bắt buộc)'}
          </label>
          <textarea
            id="report-description"
            value={description}
            maxLength={MAX_DESCRIPTION}
            rows={3}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Cung cấp thêm thông tin giúp Quản trị viên xử lý nhanh hơn..."
            className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
          />
          <p className="text-right text-[11px] text-muted">
            {description.length}/{MAX_DESCRIPTION}
          </p>
        </div>

        {error ? (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={createReport.isPending}
          >
            Hủy
          </Button>
          <Button type="submit" variant="danger" isLoading={createReport.isPending}>
            Gửi báo cáo
          </Button>
        </div>
      </form>
    </div>
  );
};
