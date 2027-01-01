import React, { useEffect, useId, useRef } from 'react';
import { AppImage, Button, Input } from '@/core';
import {
  SUPPORT_CATEGORY_OPTIONS,
  type SupportRequestCategory,
} from '@/features/support';
import { CloseIcon } from '../home/ClientIcons';
import type {
  CreateSupportRequestFormErrors,
  PendingSupportMediaFile,
} from './client-support.controller';

export interface CreateSupportRequestModalProps {
  isOpen: boolean;
  title: string;
  category: SupportRequestCategory;
  description: string;
  pendingMedia: PendingSupportMediaFile[];
  errors: CreateSupportRequestFormErrors;
  isSubmitting: boolean;
  onClose: () => void;
  onTitleChange: (value: string) => void;
  onCategoryChange: (value: SupportRequestCategory) => void;
  onDescriptionChange: (value: string) => void;
  onPickMediaFiles: (files: FileList | null) => void;
  onRemovePendingMedia: (id: string) => void;
  onSubmit: (event: React.FormEvent) => void;
}

export const CreateSupportRequestModal: React.FC<
  CreateSupportRequestModalProps
> = ({
  isOpen,
  title,
  category,
  description,
  pendingMedia,
  errors,
  isSubmitting,
  onClose,
  onTitleChange,
  onCategoryChange,
  onDescriptionChange,
  onPickMediaFiles,
  onRemovePendingMedia,
  onSubmit,
}) => {
  const modalTitleId = useId();
  const categorySelectId = useId();
  const descriptionId = useId();
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const descriptionErrorId = `${descriptionId}-error`;
  const categoryErrorId = `${categorySelectId}-error`;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const selectedCategoryMeta = SUPPORT_CATEGORY_OPTIONS.find(
    (option) => option.value === category,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={modalTitleId}
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-md space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-border">
          <div className="space-y-1">
            <h2
              id={modalTitleId}
              className="text-lg font-semibold text-foreground"
            >
              Tạo yêu cầu hỗ trợ
            </h2>
            <p className="text-xs text-muted leading-relaxed">
              Mô tả rõ vấn đề bạn đang gặp phải để Quản trị viên tiếp nhận và hỗ trợ đúng chuyên môn.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng hộp thoại tạo yêu cầu hỗ trợ"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground disabled:opacity-50 cursor-pointer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Input
            label="Tiêu đề"
            name="title"
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
            placeholder="Ví dụ: Không thể cập nhật ảnh đại diện hoặc cần giải đáp bài viết"
            maxLength={160}
            disabled={isSubmitting}
            error={errors.title}
          />

          <div className="flex flex-col gap-1.5 w-full text-left">
            <label
              htmlFor={categorySelectId}
              className="text-sm font-medium text-foreground"
            >
              Loại yêu cầu hỗ trợ
            </label>
            <select
              id={categorySelectId}
              name="category"
              value={category}
              disabled={isSubmitting}
              aria-invalid={errors.category ? 'true' : 'false'}
              aria-describedby={errors.category ? categoryErrorId : undefined}
              onChange={(event) =>
                onCategoryChange(event.target.value as SupportRequestCategory)
              }
              className={`w-full rounded-lg border bg-card px-3 py-2 text-sm text-foreground transition-colors duration-150 focus:outline-none focus:ring-2 disabled:bg-background disabled:text-muted/60 disabled:cursor-not-allowed ${
                errors.category
                  ? 'border-error focus:border-error focus:ring-error/25'
                  : 'border-border focus:border-primary focus:ring-primary/40'
              }`}
            >
              {SUPPORT_CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {errors.category ? (
              <span
                id={categoryErrorId}
                role="alert"
                className="text-xs text-error"
              >
                {errors.category}
              </span>
            ) : (
              selectedCategoryMeta && (
                <span className="text-xs text-muted">
                  {selectedCategoryMeta.description}
                </span>
              )
            )}
          </div>

          <div className="flex flex-col gap-1.5 w-full text-left">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={descriptionId}
                className="text-sm font-medium text-foreground"
              >
                Mô tả chi tiết
              </label>
              <span className="text-xs text-muted tabular-nums">
                {description.trim().length}/5.000
              </span>
            </div>
            <textarea
              id={descriptionId}
              name="description"
              rows={5}
              value={description}
              maxLength={5000}
              disabled={isSubmitting}
              aria-invalid={errors.description ? 'true' : 'false'}
              aria-describedby={
                errors.description ? descriptionErrorId : undefined
              }
              onChange={(event) => onDescriptionChange(event.target.value)}
              placeholder="Trình bày cụ thể nội dung cần hỗ trợ, thời điểm phát sinh hoặc mã bài viết liên quan (nếu có)..."
              className={`w-full rounded-lg border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted transition-colors duration-150 focus:outline-none focus:ring-2 disabled:bg-background disabled:text-muted/60 disabled:cursor-not-allowed resize-y ${
                errors.description
                  ? 'border-error focus:border-error focus:ring-error/25'
                  : 'border-border focus:border-primary focus:ring-primary/40'
              }`}
            />
            {errors.description && (
              <span
                id={descriptionErrorId}
                role="alert"
                className="text-xs text-error"
              >
                {errors.description}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-2 w-full text-left">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-foreground">
                Ảnh / Video đính kèm (tùy chọn)
              </span>
              <input
                ref={mediaInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                multiple
                className="sr-only"
                onChange={(e) => {
                  onPickMediaFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => mediaInputRef.current?.click()}
                className="h-8 px-3 text-xs"
              >
                Chọn ảnh / video
              </Button>
            </div>
            {pendingMedia.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {pendingMedia.map((item) => (
                  <div
                    key={item.id}
                    className="relative h-20 w-20 overflow-hidden rounded-xl border border-border bg-background"
                  >
                    {item.type === 'IMAGE' ? (
                      <AppImage
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="h-full w-full rounded-none object-cover"
                      />
                    ) : (
                      <video
                        src={item.previewUrl}
                        muted
                        className="h-full w-full object-cover"
                      />
                    )}
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => onRemovePendingMedia(item.id)}
                      aria-label={`Gỡ ${item.file.name}`}
                      className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-foreground/80 text-card hover:bg-error cursor-pointer"
                    >
                      <CloseIcon className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
            >
              Gửi yêu cầu hỗ trợ
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
