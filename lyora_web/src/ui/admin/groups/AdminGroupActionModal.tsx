import React, { useEffect, useState } from 'react';
import { Button } from '@/core';
import { adminGroupReasonSchema, type AdminGroupItem } from '@/features/groups';
import { CloseIcon } from '../components/AdminIcons';
import type { AdminGroupActionMode } from './admin-groups.controller';

export interface AdminGroupActionModalProps {
  modalState: { mode: AdminGroupActionMode; group: AdminGroupItem } | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

export const AdminGroupActionModal: React.FC<AdminGroupActionModalProps> = ({
  modalState,
  isSubmitting,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (modalState) {
      setReason('');
      setError(null);
    }
  }, [modalState]);

  if (!modalState) return null;

  const isLock = modalState.mode === 'lock';
  const title = isLock ? 'Tạm khóa hội nhóm' : 'Giải tán hội nhóm';
  const description = isLock
    ? `Hội nhóm "${modalState.group.name}" sẽ tạm ngừng nhận bài viết và thành viên mới cho đến khi được mở khóa.`
    : `Hội nhóm "${modalState.group.name}" sẽ bị xóa khỏi hệ thống và gửi thông báo kèm lý do tới ban quản trị nhóm.`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = adminGroupReasonSchema.safeParse({ reason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Vui lòng nhập lý do hợp lệ.');
      return;
    }
    setError(null);
    await onConfirm(parsed.data.reason);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-md space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-foreground">{title}</h3>
            <p className="text-xs text-muted mt-1 leading-relaxed">{description}</p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground cursor-pointer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="admin-group-action-reason" className="text-sm font-medium text-foreground">
              Lý do áp dụng <span className="text-error">*</span>
            </label>
            <textarea
              id="admin-group-action-reason"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Nhập lý do chi tiết (tối thiểu 5 ký tự)..."
              className={`w-full rounded-lg border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 ${
                error
                  ? 'border-error focus:border-error focus:ring-error/25'
                  : 'border-border focus:border-primary focus:ring-primary/40'
              }`}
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
            <Button
              type="submit"
              variant={isLock ? 'primary' : 'danger'}
              isLoading={isSubmitting}
            >
              {isLock ? 'Xác nhận tạm khóa' : 'Xác nhận giải tán'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
