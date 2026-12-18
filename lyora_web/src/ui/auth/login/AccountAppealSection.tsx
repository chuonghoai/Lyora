import React, { useEffect, useState } from 'react';
import { Button, formatDateTime, isApiError, toast } from '@/core';
import {
  useLatestAccountAppealMutation,
  useSubmitAccountAppealMutation,
  type AccountAppeal,
} from '@/features/reports';

export interface AccountAppealSectionProps {
  credentials: { email: string; password: string };
}

const MIN_REASON = 20;
const MAX_REASON = 2000;

/**
 * Khiếu nại khi tài khoản bị khóa, hiển thị trong modal "Tài khoản đã bị khóa".
 * Dùng lại email + mật khẩu vừa nhập ở form đăng nhập để xác thực chủ tài khoản.
 */
export const AccountAppealSection: React.FC<AccountAppealSectionProps> = ({ credentials }) => {
  const latestMutation = useLatestAccountAppealMutation();
  const submitMutation = useSubmitAccountAppealMutation();
  const [latest, setLatest] = useState<AccountAppeal | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const { mutateAsync: fetchLatest } = latestMutation;
  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    fetchLatest(credentials)
      .then((appeal) => {
        if (!cancelled) setLatest(appeal);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(
          isApiError(err) && err.statusCode === 401
            ? 'Mật khẩu bạn vừa nhập chưa đúng. Hãy nhập đúng mật khẩu rồi đăng nhập lại để gửi khiếu nại.'
            : isApiError(err)
              ? err.message
              : 'Không tải được trạng thái khiếu nại.',
        );
      });
    return () => {
      cancelled = true;
    };
  }, [credentials, fetchLatest]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < MIN_REASON) {
      setFormError(`Vui lòng trình bày tối thiểu ${MIN_REASON} ký tự để Quản trị viên hiểu rõ trường hợp của bạn.`);
      return;
    }
    setFormError(null);
    try {
      const created = await submitMutation.mutateAsync({ ...credentials, reason: trimmed });
      setLatest(created);
      setIsFormOpen(false);
      setReason('');
      toast.success('Đã gửi khiếu nại. Bạn có thể đăng nhập lại sau để xem kết quả.');
    } catch (err) {
      setFormError(isApiError(err) ? err.message : 'Không thể gửi khiếu nại, vui lòng thử lại.');
    }
  };

  if (latestMutation.isPending && !latest) {
    return <p className="text-xs text-muted">Đang kiểm tra trạng thái khiếu nại...</p>;
  }

  if (loadError) {
    return (
      <p className="rounded-xl border border-border bg-background p-3 text-xs text-muted leading-relaxed">
        {loadError}
      </p>
    );
  }

  const canSubmit = !latest || latest.status === 'REJECTED';

  return (
    <div className="space-y-3">
      {latest?.status === 'PENDING' && (
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 space-y-1.5">
          <p className="text-sm font-semibold text-foreground">Khiếu nại đang chờ xem xét</p>
          <p className="text-xs text-muted tabular-nums">
            Gửi lúc {formatDateTime(latest.createdAt)}
          </p>
          <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">
            {latest.reason}
          </p>
          <p className="text-xs text-muted">
            Quản trị viên sẽ phản hồi sớm. Khi khiếu nại được chấp nhận, bạn có thể đăng nhập lại bình thường.
          </p>
        </div>
      )}

      {latest?.status === 'REJECTED' && (
        <div className="rounded-xl border border-error/30 bg-error/5 p-4 space-y-1.5">
          <p className="text-sm font-semibold text-foreground">Khiếu nại gần nhất đã bị từ chối</p>
          {latest.resolvedAt && (
            <p className="text-xs text-muted tabular-nums">
              Phản hồi lúc {formatDateTime(latest.resolvedAt)}
            </p>
          )}
          {latest.adminNote && (
            <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">
              <span className="font-medium">Lý do: </span>
              {latest.adminNote}
            </p>
          )}
        </div>
      )}

      {canSubmit && !isFormOpen && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted leading-relaxed">
            {latest
              ? 'Bạn có thể bổ sung thông tin và gửi khiếu nại mới.'
              : 'Nếu bạn cho rằng đây là nhầm lẫn, hãy gửi khiếu nại để Quản trị viên xem xét lại.'}
          </p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setIsFormOpen(true)}
            className="shrink-0"
          >
            Gửi khiếu nại
          </Button>
        </div>
      )}

      {canSubmit && isFormOpen && (
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-2">
          <label htmlFor="account-appeal-reason" className="text-sm font-semibold text-foreground">
            Nội dung khiếu nại
          </label>
          <textarea
            id="account-appeal-reason"
            value={reason}
            maxLength={MAX_REASON}
            rows={4}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Trình bày vì sao bạn cho rằng tài khoản bị khóa nhầm, hoặc cam kết khắc phục vi phạm..."
            className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
          />
          <div className="flex items-center justify-between text-[11px] text-muted">
            <span>Tối thiểu {MIN_REASON} ký tự</span>
            <span>
              {reason.length}/{MAX_REASON}
            </span>
          </div>
          {formError && (
            <p role="alert" className="text-sm text-error">
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsFormOpen(false)}
              disabled={submitMutation.isPending}
            >
              Hủy
            </Button>
            <Button type="submit" variant="primary" isLoading={submitMutation.isPending}>
              Gửi khiếu nại
            </Button>
          </div>
        </form>
      )}
    </div>
  );
};
