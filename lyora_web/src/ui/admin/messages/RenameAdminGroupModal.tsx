import React, { useEffect, useRef } from 'react';
import { AppImage, Button } from '@/core';
import { formatSizeLimitHint, useContentLimits } from '@/features/system';
import {
  CloseIcon,
  ImageIcon,
  TrashIcon,
  UsersIcon,
} from '../components/AdminIcons';
import { AdminDialog } from '../posts/AdminDialog';

export interface RenameAdminGroupModalProps {
  isOpen: boolean;
  subject: string;
  avatarPreviewUrl: string | null;
  errorMessage: string | null;
  isSubmitting: boolean;
  onSubjectChange: (value: string) => void;
  onSelectAvatarFile: (file: File | null) => void;
  onRemoveAvatar: () => void;
  onSubmit: (event: React.FormEvent) => void;
  onClose: () => void;
}

export const RenameAdminGroupModal: React.FC<RenameAdminGroupModalProps> = ({
  isOpen,
  subject,
  avatarPreviewUrl,
  errorMessage,
  isSubmitting,
  onSubjectChange,
  onSelectAvatarFile,
  onRemoveAvatar,
  onSubmit,
  onClose,
}) => {
  const limits = useContentLimits();
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
            Chỉnh sửa thông tin nhóm
          </h2>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại chỉnh sửa thông tin nhóm"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted hover:bg-background hover:text-foreground cursor-pointer disabled:opacity-50"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 space-y-4">
          {/* Group Avatar Picker */}
          <div className="flex items-center gap-4">
            <div className="shrink-0">
              {avatarPreviewUrl ? (
                <AppImage
                  src={avatarPreviewUrl}
                  alt={subject || 'Ảnh đại diện nhóm'}
                  rounded
                  className="h-16 w-16 border border-border object-cover shadow-xs"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full border border-border bg-secondary text-primary-active">
                  <UsersIcon className="w-7 h-7" />
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 min-w-0">
              <p className="text-xs font-semibold text-foreground">
                Ảnh đại diện nhóm
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={isSubmitting}
                  onChange={(e) => {
                    const selected = e.target.files?.[0] ?? null;
                    onSelectAvatarFile(selected);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-secondary-strong hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-primary" />
                  <span>Chọn ảnh đại diện</span>
                </button>

                {avatarPreviewUrl && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={onRemoveAvatar}
                    className="inline-flex items-center gap-1 rounded-lg border border-error/30 bg-card px-2.5 py-1.5 text-xs font-semibold text-error hover:bg-error/10 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
                    <span>Gỡ ảnh</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-muted">
                Hỗ trợ JPG, PNG, WebP hoặc GIF ({formatSizeLimitHint(limits.profileImageMaxSizeMb)}).
              </p>
            </div>
          </div>

          {/* Group Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="rename-admin-group-input"
              className="block text-xs font-semibold text-foreground"
            >
              Tên nhóm <span className="text-error">*</span>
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
            Lưu thay đổi
          </Button>
        </footer>
      </form>
    </AdminDialog>
  );
};
