import React, { useEffect, useRef } from 'react';
import { Button } from '@/core';
import { CloseIcon } from '../components/AdminIcons';
import { AdminDialog } from '../posts/AdminDialog';

export interface RenameAdminGroupModalProps {
  isOpen: boolean;
  subject: string;
  errorMessage: string | null;
  isSubmitting: boolean;
  onSubjectChange: (value: string) => void;
  onSubmit: (event: React.FormEvent) => void;
  onClose: () => void;
}

export const RenameAdminGroupModal: React.FC<RenameAdminGroupModalProps> = ({
  isOpen,
  subject,
  errorMessage,
  isSubmitting,
  onSubjectChange,
  onSubmit,
  onClose,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const frameId = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [isOpen]);

  return (
    <AdminDialog
      open={isOpen}
      onClose={onClose}
      labelledBy="rename-admin-group-title"
      maxWidthClassName="max-w-md"
      disableDismiss={isSubmitting}
    >
      <form onSubmit={onSubmit} className="rounded-2xl bg-card overflow-hidden">
        <header className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2
            id="rename-admin-group-title"
            className="text-base font-semibold text-foreground"
          >
            Đổi tên nhóm quản trị
          </h2>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại đổi tên nhóm"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted hover:bg-background hover:text-foreground cursor-pointer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="rename-admin-group-input"
              className="block text-xs font-semibold text-foreground"
            >
              Tên nhóm mới <span className="text-error">*</span>
            </label>
            <input
              ref={inputRef}
              id="rename-admin-group-input"
              type="text"
              value={subject}
              onChange={(e) => onSubjectChange(e.target.value)}
              disabled={isSubmitting}
              maxLength={120}
              placeholder="Nhập tên nhóm quản trị..."
              className="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="rounded-lg border border-error/30 bg-error/10 px-3 py-2 text-xs font-medium text-error"
            >
              {errorMessage}
            </p>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2.5 border-t border-border px-5 py-3.5 bg-background/40">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-9 px-3.5 text-xs"
          >
            Hủy
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            className="h-9 px-4 text-xs"
          >
            Lưu tên nhóm
          </Button>
        </footer>
      </form>
    </AdminDialog>
  );
};
