import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/core';
import { adminGroupReasonSchema, type AdminGroupItem } from '@/features/groups';
import { CloseIcon } from '../components/AdminIcons';

export type AdminGroupActionMode =
  | 'lock'
  | 'remove'
  | 'flag-group'
  | 'flag-avatar'
  | 'flag-cover';

export type AdminGroupActionTarget = Pick<
  AdminGroupItem,
  | 'id'
  | 'name'
  | 'avatarUrl'
  | 'coverUrl'
  | 'violationReason'
  | 'avatarViolation'
  | 'coverViolation'
>;

export interface AdminGroupActionModalProps {
  modalState: { mode: AdminGroupActionMode; group: AdminGroupActionTarget } | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

const GROUP_ACTION_PRESETS: Record<AdminGroupActionMode, readonly string[]> = {
  lock: [
    'Hội nhóm có nhiều bài viết vi phạm tiêu chuẩn cộng đồng cần tạm ngừng hoạt động để rà soát',
    'Ban quản trị nhóm không kiểm soát nội dung spam, lôi kéo trái quy định',
    'Phát hiện dấu hiệu mạo danh hoặc gây hiểu nhầm nghiêm trọng trong cộng đồng',
    'Nhóm tạm khóa theo yêu cầu xác minh an toàn và quy chế hoạt động',
  ],
  remove: [
    'Hội nhóm tái phạm nhiều lần sau cảnh báo và vi phạm nghiêm trọng chính sách Lyora',
    'Mục đích hoạt động của nhóm phát tán nội dung độc hại hoặc quấy rối cộng đồng',
    'Nhóm giả mạo tổ chức, cá nhân hoặc gây ảnh hưởng tiêu cực kéo dài',
    'Giải tán hội nhóm do không còn đáp ứng điều kiện vận hành cộng đồng an toàn',
  ],
  'flag-group': [
    'Tên, mô tả hoặc định hướng nội dung của hội nhóm có dấu hiệu vi phạm tiêu chuẩn cộng đồng',
    'Hội nhóm xuất hiện nhiều nội dung spam, lôi kéo hoặc thiếu kiểm soát kiểm duyệt',
    'Nội quy hoặc thông tin giới thiệu hội nhóm chứa ngôn từ công kích, không phù hợp',
    'Cảnh báo hội nhóm cần ban quản trị điều chỉnh lại nội dung và quy chế hoạt động',
  ],
  'flag-avatar': [
    'Ảnh đại diện hội nhóm chứa hình ảnh nhạy cảm hoặc không phù hợp thuần phong mỹ tục',
    'Ảnh đại diện có dấu hiệu mạo danh thương hiệu, tổ chức hoặc cá nhân khác',
    'Ảnh đại diện chứa nội dung phản cảm, bạo lực hoặc ngôn từ kích động',
    'Ảnh đại diện vi phạm bản quyền hoặc quy định hiển thị của cộng đồng Lyora',
  ],
  'flag-cover': [
    'Ảnh bìa hội nhóm chứa nội dung nhạy cảm, phản cảm hoặc thiếu chuẩn mực cộng đồng',
    'Ảnh bìa chèn thông tin lừa đảo, spam hoặc liên kết lôi kéo trái quy định',
    'Ảnh bìa có dấu hiệu mạo danh hoặc gây hiểu nhầm nghiêm trọng cho người tham gia',
    'Ảnh bìa chứa hình ảnh bạo lực hoặc kích động thù ghét',
  ],
};

function getModalCopy(mode: AdminGroupActionMode, group: AdminGroupActionTarget) {
  switch (mode) {
    case 'lock':
      return {
        title: 'Tạm khóa hội nhóm',
        description: `Hội nhóm "${group.name}" sẽ tạm ngừng nhận bài viết và thành viên mới cho đến khi được mở khóa.`,
        submitLabel: 'Xác nhận tạm khóa',
        variant: 'primary' as const,
        initialReason: '',
        previewUrl: null,
        previewLabel: null,
      };
    case 'remove':
      return {
        title: 'Giải tán hội nhóm',
        description: `Hội nhóm "${group.name}" sẽ bị xóa khỏi hệ thống và gửi thông báo kèm lý do tới ban quản trị nhóm.`,
        submitLabel: 'Xác nhận giải tán',
        variant: 'danger' as const,
        initialReason: '',
        previewUrl: null,
        previewLabel: null,
      };
    case 'flag-group':
      return {
        title: group.violationReason
          ? 'Cập nhật vi phạm hội nhóm'
          : 'Đánh dấu vi phạm hội nhóm',
        description: `Hội nhóm "${group.name}" sẽ hiển thị nhãn cảnh báo vi phạm công khai và gửi thông báo realtime tới ban quản trị nhóm.`,
        submitLabel: 'Xác nhận đánh dấu vi phạm',
        variant: 'danger' as const,
        initialReason: group.violationReason ?? '',
        previewUrl: null,
        previewLabel: null,
      };
    case 'flag-avatar':
      return {
        title: group.avatarViolation
          ? 'Cập nhật vi phạm ảnh đại diện nhóm'
          : 'Đánh dấu vi phạm ảnh đại diện nhóm',
        description: `Ảnh đại diện của hội nhóm "${group.name}" sẽ được gắn cảnh báo vi phạm kèm lý do và gửi thông báo tới ban quản trị nhóm.`,
        submitLabel: 'Xác nhận đánh dấu vi phạm',
        variant: 'danger' as const,
        initialReason: group.avatarViolation?.reason ?? '',
        previewUrl: group.avatarUrl,
        previewLabel: 'Ảnh đại diện đang kiểm duyệt (bằng chứng)',
      };
    case 'flag-cover':
      return {
        title: group.coverViolation
          ? 'Cập nhật vi phạm ảnh bìa nhóm'
          : 'Đánh dấu vi phạm ảnh bìa nhóm',
        description: `Ảnh bìa của hội nhóm "${group.name}" sẽ được gắn cảnh báo vi phạm kèm lý do và gửi thông báo tới ban quản trị nhóm.`,
        submitLabel: 'Xác nhận đánh dấu vi phạm',
        variant: 'danger' as const,
        initialReason: group.coverViolation?.reason ?? '',
        previewUrl: group.coverUrl,
        previewLabel: 'Ảnh bìa đang kiểm duyệt (bằng chứng)',
      };
  }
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
    if (!modalState) return;
    const copy = getModalCopy(modalState.mode, modalState.group);
    setReason(copy.initialReason);
    setError(null);
  }, [modalState]);

  useEffect(() => {
    if (!modalState) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalState, isSubmitting, onClose]);

  if (!modalState || typeof document === 'undefined') return null;

  const { mode, group } = modalState;
  const copy = getModalCopy(mode, group);
  const presets = GROUP_ACTION_PRESETS[mode];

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

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-group-action-modal-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-md flex flex-col max-h-[min(90dvh,760px)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-6 py-4 shrink-0">
          <div className="min-w-0">
            <h3
              id="admin-group-action-modal-title"
              className="text-base font-bold text-foreground"
            >
              {copy.title}
            </h3>
            <p className="text-xs text-muted mt-0.5 truncate">
              Hội nhóm: <strong className="font-medium text-foreground">{group.name}</strong>
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto p-6 space-y-4">
          {copy.previewUrl && copy.previewLabel && (
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-foreground">
                {copy.previewLabel}
              </span>
              <div className="rounded-xl border border-border bg-background p-2.5 flex items-center justify-center overflow-hidden">
                <img
                  src={copy.previewUrl}
                  alt={copy.previewLabel}
                  className="block max-w-full max-h-52 w-auto h-auto object-contain rounded-lg"
                />
              </div>
            </div>
          )}

          <p className="text-xs text-muted leading-relaxed">{copy.description}</p>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-foreground">
              Chọn nhanh lý do phổ biến
            </span>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((preset) => {
                const isSelected = reason === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setReason(preset);
                      if (error) setError(null);
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                      isSelected
                        ? 'border-secondary-strong bg-secondary text-primary-active font-medium'
                        : 'border-border bg-background text-foreground hover:bg-card'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="admin-group-action-reason"
                className="text-xs font-medium text-foreground"
              >
                Lý do áp dụng <span className="text-error">*</span>
              </label>
              <span className="text-[11px] text-muted tabular-nums">
                {reason.length}/500
              </span>
            </div>
            <textarea
              id="admin-group-action-reason"
              rows={4}
              autoFocus
              maxLength={500}
              value={reason}
              disabled={isSubmitting}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Nhập lý do chi tiết từ 5 đến 500 ký tự..."
              className={`w-full rounded-lg border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 resize-y ${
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
              variant={copy.variant}
              isLoading={isSubmitting}
            >
              {copy.submitLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};
