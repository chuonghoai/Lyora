import React, { useEffect, useState } from 'react';
import { Button } from '@/core';
import type { AdminAccountAppeal } from '@/features/reports';
import { AdminDialog } from '../posts/AdminDialog';

export interface AdminAccountAppealActionModalProps {
  action: { type: 'approve' | 'reject'; appeal: AdminAccountAppeal } | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (note: string) => Promise<boolean>;
}

const MIN_REJECT_NOTE = 10;

export const AdminAccountAppealActionModal: React.FC<AdminAccountAppealActionModalProps> = ({
  action,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNote('');
    setError(null);
  }, [action]);

  const isApprove = action?.type === 'approve';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isApprove && note.trim().length < MIN_REJECT_NOTE) {
      setError(`Vui lòng nhập lý do từ chối tối thiểu ${MIN_REJECT_NOTE} ký tự.`);
      return;
    }
    setError(null);
    await onSubmit(note.trim());
  };

  return (
    <AdminDialog
      open={Boolean(action)}
      onClose={onClose}
      labelledBy="admin-account-appeal-action-title"
      maxWidthClassName="max-w-lg"
      disableDismiss={isSubmitting}
    >
      {action && (
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4 bg-card p-6">
          <div className="space-y-1.5">
            <h2 id="admin-account-appeal-action-title" className="text-lg font-bold text-foreground">
              {isApprove ? 'Chấp nhận khiếu nại và mở khóa' : 'Từ chối khiếu nại'}
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              {isApprove
                ? `Tài khoản ${action.appeal.user.fullName} sẽ được mở khóa ngay và nhận thông báo kết quả.`
                : `Tài khoản ${action.appeal.user.fullName} tiếp tục bị khóa. Lý do từ chối sẽ hiển thị khi người dùng đăng nhập.`}
            </p>
          </div>

          <div className="space-y-1">
            <label htmlFor="account-appeal-note" className="text-sm font-semibold text-foreground">
              {isApprove ? 'Lời nhắn cho người dùng (không bắt buộc)' : 'Lý do từ chối'}
            </label>
            <textarea
              id="account-appeal-note"
              value={note}
              maxLength={1000}
              rows={4}
              onChange={(event) => setNote(event.target.value)}
              placeholder={
                isApprove
                  ? 'Ví dụ: Đã xác minh, vui lòng tuân thủ tiêu chuẩn cộng đồng.'
                  : 'Ví dụ: Tài khoản tiếp tục đăng nội dung lừa đảo sau khi đã bị cảnh cáo.'
              }
              className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-error">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Hủy
            </Button>
            <Button type="submit" variant={isApprove ? 'primary' : 'danger'} isLoading={isSubmitting}>
              {isApprove ? 'Mở khóa tài khoản' : 'Từ chối khiếu nại'}
            </Button>
          </div>
        </form>
      )}
    </AdminDialog>
  );
};
