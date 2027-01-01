import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AppImage,
  Button,
  ErrorState,
  formatDateTime,
  formatRelativeTime,
  LoadingState,
} from '@/core';
import {
  REPORT_REASON_LABELS,
  type AdminReportCaseDetail,
  type ReportTargetType,
  type ResolveReportAction,
} from '@/features/reports';
import { getAdminPostDetailPath, getAdminUserDetailPath } from '@/routes/paths';
import { AdminDialog } from '../posts/AdminDialog';
import { describeResolution, ReasonChips, StatusChip, UserAvatar } from './reportUi';

interface ActionOption {
  value: ResolveReportAction;
  label: string;
  description: string;
  tone: 'neutral' | 'warning' | 'danger';
}

const ACTION_OPTIONS: Record<ReportTargetType, ActionOption[]> = {
  POST: [
    {
      value: 'DISMISS',
      label: 'Không vi phạm',
      description: 'Đóng các báo cáo, giữ nguyên bài viết.',
      tone: 'neutral',
    },
    {
      value: 'WARN',
      label: 'Cảnh cáo tác giả',
      description: 'Giữ bài viết, gửi thông báo cảnh cáo cho tác giả.',
      tone: 'warning',
    },
    {
      value: 'HIDE_POST',
      label: 'Ẩn bài viết',
      description: 'Ẩn khỏi cộng đồng. Tác giả vẫn có thể khiếu nại để được xem xét lại.',
      tone: 'danger',
    },
    {
      value: 'REMOVE_POST',
      label: 'Gỡ bài viết',
      description: 'Xóa bài viết vĩnh viễn khỏi hệ thống.',
      tone: 'danger',
    },
  ],
  USER: [
    {
      value: 'DISMISS',
      label: 'Không vi phạm',
      description: 'Đóng các báo cáo, tài khoản hoạt động bình thường.',
      tone: 'neutral',
    },
    {
      value: 'WARN',
      label: 'Cảnh cáo tài khoản',
      description: 'Gửi thông báo cảnh cáo, chưa áp dụng hạn chế.',
      tone: 'warning',
    },
    {
      value: 'LOCK_USER',
      label: 'Khóa tài khoản',
      description: 'Đăng xuất và chặn đăng nhập. Người dùng có thể gửi khiếu nại từ màn hình đăng nhập.',
      tone: 'danger',
    },
  ],
};

const MIN_NOTE = 10;

export interface AdminReportCaseModalProps {
  open: boolean;
  detail: AdminReportCaseDetail | null;
  isLoading: boolean;
  isError: boolean;
  isResolving: boolean;
  onClose: () => void;
  onResolve: (input: {
    action: ResolveReportAction;
    note: string;
    lockOwner: boolean;
  }) => Promise<boolean>;
}

export const AdminReportCaseModal: React.FC<AdminReportCaseModalProps> = ({
  open,
  detail,
  isLoading,
  isError,
  isResolving,
  onClose,
  onResolve,
}) => {
  const [action, setAction] = useState<ResolveReportAction | null>(null);
  const [note, setNote] = useState('');
  const [lockOwner, setLockOwner] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAction(null);
    setNote('');
    setLockOwner(false);
    setFormError(null);
  }, [open, detail?.key]);

  const isPending = detail?.status === 'PENDING';
  const needsNote = action !== null && action !== 'DISMISS';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!action) {
      setFormError('Vui lòng chọn hình thức xử lý.');
      return;
    }
    if (needsNote && note.trim().length < MIN_NOTE) {
      setFormError(`Vui lòng nhập lý do xử lý tối thiểu ${MIN_NOTE} ký tự.`);
      return;
    }
    setFormError(null);
    await onResolve({ action, note: note.trim(), lockOwner });
  };

  return (
    <AdminDialog
      open={open}
      onClose={onClose}
      labelledBy="admin-report-case-title"
      maxWidthClassName="max-w-3xl"
      disableDismiss={isResolving}
    >
      <div className="max-h-[88vh] overflow-y-auto bg-card">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-card px-6 py-4">
          <div className="space-y-1 min-w-0">
            <h2 id="admin-report-case-title" className="text-lg font-bold text-foreground">
              {detail?.targetType === 'USER' ? 'Báo cáo tài khoản' : 'Báo cáo bài viết'}
            </h2>
            {detail && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <StatusChip status={detail.status} />
                <span className="tabular-nums">
                  {detail.reportCount} lượt báo cáo · lần đầu {formatRelativeTime(detail.firstReportedAt)}
                </span>
              </div>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={isResolving}
            className="h-8 px-3 text-xs"
          >
            Đóng
          </Button>
        </header>

        {isLoading ? (
          <div className="p-6">
            <LoadingState variant="skeleton-list" count={3} label="Đang tải chi tiết báo cáo..." />
          </div>
        ) : isError || !detail ? (
          <div className="p-6">
            <ErrorState compact title="Không tải được chi tiết báo cáo" />
          </div>
        ) : (
          <div className="space-y-5 p-6">
            {/* Đối tượng bị báo cáo */}
            {detail.targetType === 'POST' && (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Bài viết bị báo cáo
                </h3>
                {detail.post ? (
                  <div className="rounded-xl border border-border bg-background/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                      <span>Đăng {formatDateTime(detail.post.createdAt)}</span>
                      {detail.post.isDeleted && (
                        <span className="rounded-full bg-error/10 px-2 py-0.5 font-semibold text-error">
                          Đã bị xóa
                        </span>
                      )}
                      {detail.post.moderationStatus === 'HIDDEN' && !detail.post.isDeleted && (
                        <span className="rounded-full bg-warning/10 px-2 py-0.5 font-semibold text-warning">
                          Đang bị ẩn
                        </span>
                      )}
                      {detail.post.isSharedPost && (
                        <span className="rounded-full bg-secondary px-2 py-0.5 font-semibold text-primary-active">
                          Bài chia sẻ
                        </span>
                      )}
                    </div>
                    <p className="whitespace-pre-line break-words text-sm leading-relaxed text-foreground">
                      {detail.post.content || (
                        <span className="italic text-muted">(Không có nội dung chữ)</span>
                      )}
                    </p>
                    {detail.post.media.length > 0 && (
                      <div className="grid grid-cols-3 gap-2">
                        {detail.post.media.slice(0, 6).map((media) =>
                          media.type === 'IMAGE' ? (
                            <AppImage
                              key={media.id}
                              src={media.url}
                              alt={media.alt || 'Ảnh bài viết'}
                              className="aspect-square w-full rounded-lg border border-border object-cover"
                            />
                          ) : (
                            <a
                              key={media.id}
                              href={media.url}
                              target="_blank"
                              rel="noreferrer"
                              className="grid aspect-square place-items-center rounded-lg border border-border bg-card text-xs font-medium text-primary hover:underline"
                            >
                              {media.type === 'VIDEO' ? 'Xem video' : 'Nghe âm thanh'}
                            </a>
                          ),
                        )}
                      </div>
                    )}
                    {!detail.post.isDeleted && (
                      <a
                        href={getAdminPostDetailPath(detail.post.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block text-xs font-semibold text-primary hover:underline"
                      >
                        Mở bài viết ở tab mới
                      </a>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted">Không tìm thấy bài viết.</p>
                )}
              </section>
            )}

            {/* Chủ sở hữu */}
            {detail.owner && (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {detail.targetType === 'POST' ? 'Tác giả' : 'Tài khoản bị báo cáo'}
                </h3>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar user={detail.owner} />
                    <div className="min-w-0">
                      <Link
                        to={getAdminUserDetailPath(detail.owner.id)}
                        className="block truncate text-sm font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        {detail.owner.fullName}
                      </Link>
                      <p className="truncate text-xs text-muted">{detail.owner.email}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        detail.owner.isActive ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
                      }`}
                    >
                      {detail.owner.isActive ? 'Đang hoạt động' : 'Đã bị khóa'}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold tabular-nums ${
                        detail.ownerViolationCount > 0
                          ? 'bg-warning/10 text-warning'
                          : 'bg-background text-muted border border-border'
                      }`}
                      title="Số vụ báo cáo đã bị xác nhận vi phạm trước đây"
                    >
                      {detail.ownerViolationCount} lần vi phạm trước đây
                    </span>
                  </div>
                </div>
              </section>
            )}

            {/* Danh sách báo cáo */}
            <section className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Các lượt báo cáo ({detail.reports.length})
                </h3>
                <ReasonChips reasons={detail.reasons} />
              </div>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {detail.reports.map((report) => (
                  <li key={report.id} className="flex items-start gap-3 p-3">
                    <UserAvatar user={report.reporter} size="sm" />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <Link
                          to={getAdminUserDetailPath(report.reporter.id)}
                          className="font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {report.reporter.fullName}
                        </Link>
                        <span className="text-muted">·</span>
                        <span className="font-medium text-error">
                          {REPORT_REASON_LABELS[report.reason] ?? report.reason}
                        </span>
                        <span className="text-muted">·</span>
                        <time className="text-muted" title={formatDateTime(report.createdAt)}>
                          {formatRelativeTime(report.createdAt)}
                        </time>
                        {report.status !== 'PENDING' && <StatusChip status={report.status} />}
                      </div>
                      {report.description && (
                        <p className="whitespace-pre-line break-words text-sm text-foreground">
                          {report.description}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {/* Kết quả đã xử lý */}
            {detail.resolution && (
              <section className="rounded-xl border border-border bg-background/50 p-4 space-y-1.5 text-sm">
                <p className="font-semibold text-foreground">
                  Kết quả: {describeResolution(detail)}
                </p>
                {detail.resolution.note && (
                  <p className="text-foreground whitespace-pre-line">
                    <span className="text-muted">Lý do: </span>
                    {detail.resolution.note}
                  </p>
                )}
                <p className="text-xs text-muted">
                  {detail.resolution.resolvedBy?.fullName ?? 'Quản trị viên'}
                  {detail.resolution.resolvedAt
                    ? ` · ${formatDateTime(detail.resolution.resolvedAt)}`
                    : ''}
                </p>
              </section>
            )}

            {/* Form xử lý */}
            {isPending && (
              <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3 border-t border-border pt-5">
                <h3 className="text-sm font-semibold text-foreground">Xử lý vi phạm</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(ACTION_OPTIONS[detail.targetType] ?? []).map((option) => {
                    const selected = action === option.value;
                    const toneClass =
                      option.tone === 'danger'
                        ? 'border-error bg-error/5'
                        : option.tone === 'warning'
                          ? 'border-warning bg-warning/5'
                          : 'border-primary bg-secondary';
                    return (
                      <label
                        key={option.value}
                        className={`flex cursor-pointer flex-col gap-0.5 rounded-xl border px-3 py-2.5 transition-colors ${
                          selected ? toneClass : 'border-border hover:bg-background'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="report-action"
                            value={option.value}
                            checked={selected}
                            onChange={() => {
                              setAction(option.value);
                              setFormError(null);
                            }}
                            className="accent-primary"
                          />
                          <span className="text-sm font-semibold text-foreground">{option.label}</span>
                        </span>
                        <span className="pl-5 text-[11px] leading-snug text-muted">
                          {option.description}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {detail.targetType === 'POST' && needsNote && detail.owner?.isActive && (
                  <label className="flex items-start gap-2 rounded-xl border border-error/30 bg-error/5 p-3 text-sm">
                    <input
                      type="checkbox"
                      checked={lockOwner}
                      onChange={(event) => setLockOwner(event.target.checked)}
                      className="mt-0.5 accent-error"
                    />
                    <span>
                      <span className="font-semibold text-foreground">Khóa luôn tài khoản tác giả</span>
                      <span className="block text-[11px] text-muted">
                        Dùng cho vi phạm nghiêm trọng hoặc tái phạm nhiều lần.
                      </span>
                    </span>
                  </label>
                )}

                {action && (
                  <div className="space-y-1">
                    <label htmlFor="report-resolution-note" className="text-sm font-semibold text-foreground">
                      {needsNote ? 'Lý do xử lý (gửi cho người vi phạm)' : 'Ghi chú nội bộ (không bắt buộc)'}
                    </label>
                    <textarea
                      id="report-resolution-note"
                      value={note}
                      maxLength={500}
                      rows={3}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder={
                        needsNote
                          ? 'Ví dụ: Bài viết quảng cáo lừa đảo, vi phạm tiêu chuẩn cộng đồng mục Spam.'
                          : 'Ví dụ: Nội dung không vi phạm, chỉ là tranh luận bình thường.'
                      }
                      className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
                    />
                    <p className="text-right text-[11px] text-muted">{note.length}/500</p>
                  </div>
                )}

                {formError && (
                  <p role="alert" className="text-sm text-error">
                    {formError}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={onClose} disabled={isResolving}>
                    Để sau
                  </Button>
                  <Button
                    type="submit"
                    variant={action && action !== 'DISMISS' ? 'danger' : 'primary'}
                    isLoading={isResolving}
                  >
                    Xác nhận xử lý
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </AdminDialog>
  );
};
