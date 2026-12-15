import React from 'react';
import { Button, formatDateTime } from '@/core';
import type { HashtagStatus } from '@/features/hashtags';
import { CloseIcon } from '../components/AdminIcons';
import type { AdminPostsController } from './admin-posts.controller';
import { AdminDialog } from './AdminDialog';

export interface AdminHashtagModerationModalProps {
  controller: AdminPostsController;
}

const HASHTAG_STATUS_OPTIONS: {
  value: HashtagStatus;
  label: string;
  description: string;
}[] = [
  {
    value: 'ACTIVE',
    label: 'Đang hoạt động',
    description:
      'Cho phép tìm kiếm, gắn thẻ trong bài viết mới và xuất hiện trong danh sách xu hướng.',
  },
  {
    value: 'MUTED',
    label: 'Ẩn khỏi xu hướng',
    description:
      'Người dùng vẫn có thể tìm kiếm hoặc xem bài viết gắn thẻ, nhưng thẻ sẽ bị ẩn khỏi bảng xu hướng và gợi ý.',
  },
  {
    value: 'BLOCKED',
    label: 'Cấm sử dụng',
    description:
      'Chặn đăng mới/cập nhật bài viết chứa thẻ này, ẩn khỏi xu hướng và tắt kết quả lọc công khai.',
  },
];

export const AdminHashtagModerationModal: React.FC<
  AdminHashtagModerationModalProps
> = ({ controller }) => {
  const target = controller.moderatingHashtagTarget;
  const isOpen = target !== null;
  const isBlocked = controller.hashtagModerationStatus === 'BLOCKED';

  return (
    <AdminDialog
      open={isOpen}
      onClose={controller.handleCloseHashtagModerationModal}
      labelledBy="admin-hashtag-moderation-title"
      closedBy="any"
      maxWidthClassName="max-w-lg"
      disableDismiss={controller.isModeratingHashtag}
    >
      <div className="flex max-h-[min(88dvh,720px)] flex-col overflow-hidden rounded-2xl bg-card">
        <div className="flex items-start justify-between gap-3 border-b border-border px-6 py-4 shrink-0">
          <div className="space-y-0.5 min-w-0">
            <h1
              id="admin-hashtag-moderation-title"
              className="text-base font-semibold text-foreground"
            >
              Kiểm duyệt Hashtag
            </h1>
            {target && (
              <p className="text-xs text-muted truncate tabular-nums">
                <span className="font-semibold text-primary">
                  #{target.name}
                </span>{' '}
                · {target.totalPostsCount.toLocaleString('vi-VN')} bài viết (
                {target.recent7dPostsCount.toLocaleString('vi-VN')} trong 7 ngày)
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={controller.isModeratingHashtag}
            onClick={controller.handleCloseHashtagModerationModal}
            aria-label="Đóng hộp thoại kiểm duyệt hashtag"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => void controller.handleConfirmHashtagModeration(e)}
          className="flex-1 overflow-y-auto p-6 space-y-4"
        >
          {target && (target.moderationReason || target.moderatedAt) && (
            <div className="rounded-xl border border-border bg-background/60 p-3 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted">
                  Ghi chú kiểm duyệt hiện tại
                </span>
                {target.moderatedAt && (
                  <span className="text-[11px] text-muted tabular-nums">
                    Cập nhật: {formatDateTime(target.moderatedAt)}
                  </span>
                )}
              </div>
              <p className="text-xs text-foreground whitespace-pre-wrap break-words">
                {target.moderationReason || 'Chưa có ghi chú'}
              </p>
            </div>
          )}

          <div className="space-y-2">
            <span className="block text-xs font-medium text-foreground">
              Trạng thái áp dụng
            </span>
            <div className="space-y-2">
              {HASHTAG_STATUS_OPTIONS.map((opt) => {
                const selected =
                  controller.hashtagModerationStatus === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={controller.isModeratingHashtag}
                    onClick={() =>
                      controller.handleHashtagModerationStatusChange(opt.value)
                    }
                    className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                      selected
                        ? 'border-secondary-strong bg-secondary/50'
                        : 'border-border bg-background/50 hover:bg-card'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          selected ? 'text-primary-active' : 'text-foreground'
                        }`}
                      >
                        {opt.label}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 rounded-full border ${
                          selected
                            ? 'border-primary bg-primary'
                            : 'border-border bg-card'
                        }`}
                      />
                    </div>
                    <p className="mt-1 text-xs text-muted leading-relaxed">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="admin-hashtag-moderation-reason"
                className="block text-xs font-medium text-foreground"
              >
                Lý do / Ghi chú kiểm duyệt{' '}
                {isBlocked ? (
                  <span className="text-error">*</span>
                ) : (
                  <span className="text-muted font-normal">(Tùy chọn)</span>
                )}
              </label>
              <span className="text-[11px] text-muted tabular-nums">
                {controller.hashtagModerationReason.length} / 500
              </span>
            </div>
            <textarea
              id="admin-hashtag-moderation-reason"
              rows={3}
              maxLength={500}
              disabled={controller.isModeratingHashtag}
              value={controller.hashtagModerationReason}
              onChange={controller.handleHashtagModerationReasonChange}
              placeholder={
                isBlocked
                  ? 'Nhập lý do cấm hashtag (tối thiểu 5 ký tự)...'
                  : 'Nhập ghi chú kiểm duyệt nội bộ (nếu có)...'
              }
              className="w-full rounded-xl border border-border bg-card p-3 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            {!isBlocked && (
              <p className="text-[11px] text-muted">
                Ghi chú được lưu để đối chiếu trong bảng Quản lý Hashtag; để trống khi lưu ở trạng thái Đang hoạt động nếu muốn xóa ghi chú cũ.
              </p>
            )}
            {controller.hashtagModerationError && (
              <p role="alert" className="text-xs text-error">
                {controller.hashtagModerationError}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              disabled={controller.isModeratingHashtag}
              onClick={controller.handleCloseHashtagModerationModal}
              className="h-9 px-4 text-xs"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant={isBlocked ? 'danger' : 'primary'}
              isLoading={controller.isModeratingHashtag}
              className="h-9 px-4 text-xs"
            >
              Lưu kiểm duyệt
            </Button>
          </div>
        </form>
      </div>
    </AdminDialog>
  );
};
