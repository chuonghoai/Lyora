import React, { useEffect, useId, useRef, useState } from 'react';
import { AppImage, Button, toast } from '@/core';
import { useUploadGroupImageMutation } from '@/features/groups';
import {
  exceedsSizeLimit,
  getFileSizeLimitMessage,
} from '@/features/system';
import { CloseIcon, ImageIcon } from '../home/ClientIcons';

export interface GroupMediaEditModalProps {
  mode: 'avatar' | 'cover' | null;
  groupName: string;
  currentUrl?: string | null;
  isSaving: boolean;
  onClose: () => void;
  onSave: (url: string, mode: 'avatar' | 'cover') => Promise<void>;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const GroupMediaEditModal: React.FC<GroupMediaEditModalProps> = ({
  mode,
  groupName,
  currentUrl,
  isSaving,
  onClose,
  onSave,
}) => {
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const uploadMutation = useUploadGroupImageMutation();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedFile(null);
    setError(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [mode]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!mode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving && !uploadMutation.isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, isSaving, uploadMutation.isPending, onClose]);

  if (!mode) return null;

  const isAvatar = mode === 'avatar';
  const busy = isSaving || uploadMutation.isPending;
  const activePreview = previewUrl ?? currentUrl ?? null;

  const handlePickFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
      setError('Chỉ hỗ trợ tệp ảnh định dạng JPG, PNG hoặc WEBP.');
      return;
    }
    if (exceedsSizeLimit(file, 'groupImageMaxSizeMb')) {
      setError(getFileSizeLimitMessage('Ảnh hội nhóm', 'groupImageMaxSizeMb'));
      return;
    }

    setError(null);
    setSelectedFile(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedFile) {
      setError('Vui lòng chọn một ảnh mới trước khi lưu.');
      return;
    }
    try {
      const uploaded = await uploadMutation.mutateAsync(selectedFile);
      await onSave(uploaded.url, mode);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Không thể tải ảnh lên lúc này. Vui lòng thử lại.';
      setError(message);
      toast.error(message);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={() => {
        if (!busy) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 backdrop-blur-[1px] p-4"
    >
      <form
        onSubmit={(event) => void handleSubmit(event)}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-md space-y-5"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-border">
          <div>
            <h2 id={titleId} className="text-lg font-semibold text-foreground">
              {isAvatar ? 'Thay đổi ảnh đại diện nhóm' : 'Thay đổi ảnh bìa nhóm'}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Hội nhóm: {groupName}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Đóng hộp thoại thay đổi ảnh"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground disabled:opacity-50 cursor-pointer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-4">
          {isAvatar ? (
            <div className="h-36 w-36 overflow-hidden rounded-2xl border-2 border-border bg-secondary flex items-center justify-center">
              {activePreview ? (
                <AppImage
                  src={activePreview}
                  alt={`Xem trước ảnh đại diện ${groupName}`}
                  className="h-full w-full rounded-none object-cover"
                />
              ) : (
                <span className="text-4xl font-bold text-primary-active">
                  {groupName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
          ) : (
            <div className="h-44 w-full overflow-hidden rounded-xl border border-border bg-secondary/50 flex items-center justify-center">
              {activePreview ? (
                <AppImage
                  src={activePreview}
                  alt={`Xem trước ảnh bìa ${groupName}`}
                  className="h-full w-full rounded-none object-cover"
                />
              ) : (
                <span className="text-xs font-medium text-muted">
                  Chưa có ảnh bìa
                </span>
              )}
            </div>
          )}

          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePickFile}
            className="hidden"
          />
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="h-9 px-4 text-xs gap-2"
          >
            <ImageIcon className="w-4 h-4" />
            <span>{selectedFile ? 'Chọn ảnh khác' : 'Chọn ảnh từ thiết bị'}</span>
          </Button>
          {selectedFile && (
            <p className="text-xs text-muted truncate max-w-full">
              Đã chọn: {selectedFile.name}
            </p>
          )}
          <p className="text-[11px] text-muted text-center">
            Hỗ trợ định dạng JPG, PNG hoặc WEBP.
          </p>
          {error && (
            <p role="alert" className="text-xs font-medium text-error text-center">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onClose}
            className="h-9 px-4 text-xs"
          >
            Hủy
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={busy}
            disabled={!selectedFile}
            className="h-9 px-4 text-xs"
          >
            Lưu thay đổi
          </Button>
        </div>
      </form>
    </div>
  );
};
