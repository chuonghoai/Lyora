import React, { useEffect, useRef, useState } from 'react';
import { AppImage, Button, Input } from '@/core';
import { exceedsSizeLimit, formatSizeLimitHint, useContentLimits } from '@/features/system';
import {
  CloseIcon,
  ImageIcon,
  PencilIcon,
  TrashIcon,
  UsersIcon,
} from './ConversationIcons';

const ALLOWED_AVATAR_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export interface RenameGroupSubmitPayload {
  title: string;
  avatarFile: File | null;
  removeAvatar: boolean;
}

export interface RenameGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTitle: string;
  currentAvatarUrl?: string | null;
  isUpdating: boolean;
  onSubmit: (payload: RenameGroupSubmitPayload) => Promise<void> | void;
}

export const RenameGroupModal: React.FC<RenameGroupModalProps> = ({
  isOpen,
  onClose,
  currentTitle,
  currentAvatarUrl = null,
  isUpdating,
  onSubmit,
}) => {
  const limits = useContentLimits();
  const [title, setTitle] = useState(currentTitle);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(
    currentAvatarUrl,
  );
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);
  const wasOpenRef = useRef(false);

  const revokeObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  // Chỉ khởi tạo lại form khi modal chuyển trạng thái đóng -> mở (tránh reset khi đang submit hoặc nhận realtime)
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      revokeObjectUrl();
      setTitle(currentTitle);
      setAvatarFile(null);
      setAvatarPreviewUrl(currentAvatarUrl ?? null);
      setRemoveAvatar(false);
      setErrorMsg(null);
    } else if (!isOpen && wasOpenRef.current) {
      revokeObjectUrl();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, currentTitle, currentAvatarUrl]);

  // Thu hồi object URL khi component unmount
  useEffect(() => {
    return () => {
      revokeObjectUrl();
    };
  }, []);

  // Lắng nghe phím Escape để đóng modal khi không đang gửi yêu cầu
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isUpdating) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isUpdating, onClose]);

  if (!isOpen) return null;

  const trimmedTitle = title.trim();
  const titleChanged = trimmedTitle !== currentTitle.trim();
  const avatarChanged = Boolean(avatarFile) || (removeAvatar && Boolean(currentAvatarUrl));
  const hasAnyChange = titleChanged || avatarChanged;

  const handleSelectFile = (file: File | null) => {
    if (!file) return;
    if (!ALLOWED_AVATAR_MIMES.has(file.type.toLowerCase())) {
      setErrorMsg('Chỉ hỗ trợ tệp ảnh định dạng JPG, PNG, WEBP hoặc GIF.');
      return;
    }
    if (exceedsSizeLimit(file, 'profileImageMaxSizeMb')) {
      setErrorMsg(`Dung lượng ảnh đại diện nhóm ${formatSizeLimitHint(limits.profileImageMaxSizeMb)}.`);
      return;
    }
    revokeObjectUrl();
    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;
    setAvatarFile(file);
    setAvatarPreviewUrl(nextUrl);
    setRemoveAvatar(false);
    setErrorMsg(null);
  };

  const handleRemoveAvatar = () => {
    revokeObjectUrl();
    setAvatarFile(null);
    setAvatarPreviewUrl(null);
    setRemoveAvatar(Boolean(currentAvatarUrl));
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (trimmedTitle.length < 2 || trimmedTitle.length > 100) {
      setErrorMsg('Tên nhóm phải có độ dài từ 2 đến 100 ký tự.');
      return;
    }
    if (!hasAnyChange) {
      onClose();
      return;
    }

    try {
      await onSubmit({
        title: trimmedTitle,
        avatarFile,
        removeAvatar: !avatarFile && removeAvatar,
      });
      onClose();
    } catch {
      // Lỗi đã được controller xử lý và hiển thị toast
    }
  };

  const isSaveDisabled =
    isUpdating ||
    trimmedTitle.length < 2 ||
    trimmedTitle.length > 100 ||
    !hasAnyChange;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rename-group-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-foreground/40 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={() => {
        if (!isUpdating) onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-card rounded-2xl shadow-xl border border-border flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <PencilIcon className="h-4.5 w-4.5" />
            </div>
            <h3
              id="rename-group-title"
              className="text-base font-bold text-foreground"
            >
              Chỉnh sửa thông tin nhóm
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isUpdating) onClose();
            }}
            disabled={isUpdating}
            aria-label="Đóng cửa sổ"
            className="p-1 rounded-lg text-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Group Avatar Picker */}
          <div className="flex items-center gap-4">
            <div className="shrink-0">
              {avatarPreviewUrl ? (
                <AppImage
                  src={avatarPreviewUrl}
                  alt={trimmedTitle || 'Ảnh đại diện nhóm'}
                  rounded
                  className="h-16 w-16 border border-border object-cover shadow-xs"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full border border-border bg-secondary text-primary">
                  <UsersIcon className="h-7 w-7" />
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
                  disabled={isUpdating}
                  onChange={(e) => {
                    const selected = e.target.files?.[0] ?? null;
                    handleSelectFile(selected);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-secondary-strong hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-primary" />
                  <span>Chọn ảnh đại diện</span>
                </button>

                {avatarPreviewUrl && (
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={handleRemoveAvatar}
                    className="inline-flex items-center gap-1 rounded-lg border border-error/30 bg-card px-2.5 py-1.5 text-xs font-semibold text-error hover:bg-error/10 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                    <span>Gỡ ảnh</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-muted">
                Hỗ trợ JPG, PNG, WebP hoặc GIF ({formatSizeLimitHint(limits.profileImageMaxSizeMb)}).
              </p>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 text-xs text-error bg-error/10 border border-error/20 rounded-xl"
            >
              {errorMsg}
            </div>
          )}

          <div>
            <label
              htmlFor="rename-group-input"
              className="block text-xs font-semibold text-foreground mb-1.5"
            >
              Tên nhóm <span className="text-error">*</span>
            </label>
            <Input
              id="rename-group-input"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="Nhập tên nhóm mới..."
              maxLength={100}
              autoFocus
              className="w-full text-sm"
              disabled={isUpdating}
            />
            <div className="flex justify-between items-center mt-1 text-[11px] text-muted">
              <span>Độ dài từ 2 đến 100 ký tự</span>
              <span>{title.length} / 100</span>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isUpdating}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSaveDisabled}
              isLoading={isUpdating}
            >
              Lưu thay đổi
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
