import React from 'react';
import {
  Button,
  EmptyState,
  ErrorState,
  formatDateTime,
  formatRelativeTime,
  LoadingState,
} from '@/core';
import {
  REPORT_REASON_LABELS,
  VIOLATION_WARNING_ACTION_LABELS,
  type ViolationWarning,
} from '@/features/reports';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  BanIcon,
  CheckIcon,
  EyeOffIcon,
  FlagIcon,
  TrashIcon,
} from '../home/ClientIcons';
import { useViolationWarningsController } from './violation-warnings.controller';

const ACTION_STYLES: Record<
  ViolationWarning['action'],
  { icon: React.ReactNode; tone: string }
> = {
  WARN: {
    icon: <AlertTriangleIcon className="h-5 w-5" />,
    tone: 'bg-warning/10 text-warning',
  },
  HIDE_POST: {
    icon: <EyeOffIcon className="h-5 w-5" />,
    tone: 'bg-warning/10 text-warning',
  },
  REMOVE_POST: {
    icon: <TrashIcon className="h-5 w-5" />,
    tone: 'bg-error/10 text-error',
  },
  LOCK_USER: {
    icon: <BanIcon className="h-5 w-5" />,
    tone: 'bg-error/10 text-error',
  },
};

function describeWarning(item: ViolationWarning): string {
  if (item.targetType === 'USER') {
    return item.action === 'LOCK_USER'
      ? 'Tài khoản của bạn đã bị khóa do vi phạm tiêu chuẩn cộng đồng.'
      : 'Tài khoản của bạn bị báo cáo và được Quản trị viên xác nhận có dấu hiệu vi phạm.';
  }
  switch (item.action) {
    case 'HIDE_POST':
      return 'Bài viết của bạn đã bị ẩn khỏi cộng đồng sau khi Quản trị viên xem xét báo cáo.';
    case 'REMOVE_POST':
      return 'Bài viết của bạn đã bị gỡ bỏ sau khi Quản trị viên xem xét báo cáo.';
    default:
      return 'Bài viết của bạn bị báo cáo và được Quản trị viên xác nhận có dấu hiệu vi phạm.';
  }
}

function postStatusLabel(item: ViolationWarning): { label: string; tone: string } | null {
  if (!item.post) return null;
  if (!item.post.isAvailable) {
    return { label: 'Đã bị gỡ', tone: 'bg-error/10 text-error' };
  }
  if (item.post.moderationStatus === 'HIDDEN') {
    return { label: 'Đang bị ẩn', tone: 'bg-warning/10 text-warning' };
  }
  return { label: 'Đang hiển thị', tone: 'bg-secondary text-primary-active' };
}

export const ViolationWarningsView: React.FC = () => {
  const controller = useViolationWarningsController();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={controller.handleNavigateBack}
                aria-label="Quay lại bảng tin"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-background transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <ArrowLeftIcon className="h-4 w-4" />
              </button>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Cảnh cáo vi phạm
              </h1>
              {controller.unreadCount > 0 && (
                <span className="rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-warning">
                  {controller.unreadCount} chưa đọc
                </span>
              )}
            </div>
            <p className="text-sm text-muted leading-relaxed">
              Cảnh cáo Quản trị viên gửi cho bạn sau khi xử lý báo cáo vi phạm. Chỉ mình bạn nhìn thấy
              danh sách này.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            disabled={controller.unreadCount === 0 || controller.isMarkingAllRead}
            onClick={() => void controller.handleMarkAllRead()}
            className="h-9 px-3.5 text-xs"
          >
            <CheckIcon className="h-4 w-4" />
            Đánh dấu tất cả đã đọc
          </Button>
        </div>

        <div
          role="tablist"
          aria-label="Lọc cảnh cáo"
          className="inline-grid grid-cols-2 gap-1 rounded-xl border border-border bg-background p-1"
        >
          {(['ALL', 'UNREAD'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={controller.status === value}
              onClick={() => controller.handleSelectStatus(value)}
              className={`rounded-lg px-4 py-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                controller.status === value
                  ? 'bg-card text-primary shadow-sm'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              {value === 'ALL' ? 'Tất cả' : 'Chưa đọc'}
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Danh sách cảnh cáo vi phạm" className="space-y-3">
        {controller.isLoading ? (
          <LoadingState variant="skeleton-cards" count={3} label="Đang tải cảnh cáo..." />
        ) : controller.isError ? (
          <ErrorState
            title="Không thể tải danh sách cảnh cáo"
            description="Đã xảy ra lỗi khi tải dữ liệu từ hệ thống."
            onRetry={controller.handleRetry}
          />
        ) : controller.items.length === 0 ? (
          <EmptyState
            title={
              controller.status === 'UNREAD'
                ? 'Không có cảnh cáo chưa đọc'
                : 'Bạn chưa nhận cảnh cáo nào'
            }
            description="Hãy tiếp tục chia sẻ nội dung tích cực và tuân thủ tiêu chuẩn cộng đồng của Lyora."
          />
        ) : (
          <>
            {controller.items.map((item) => {
              const style = ACTION_STYLES[item.action] ?? ACTION_STYLES.WARN;
              const actionLabel =
                VIOLATION_WARNING_ACTION_LABELS[item.action] ?? 'Cảnh cáo';
              const postStatus = postStatusLabel(item);
              const isHighlighted = controller.highlightedId === item.id;
              return (
                <article
                  key={item.id}
                  id={`warning-${item.id}`}
                  className={`rounded-2xl border bg-card p-4 sm:p-5 shadow-sm space-y-3 transition-colors ${
                    isHighlighted
                      ? 'border-warning ring-2 ring-warning/30'
                      : item.isRead
                        ? 'border-border'
                        : 'border-warning/40'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${style.tone}`}
                    >
                      {style.icon}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm sm:text-base font-semibold text-foreground">
                          {actionLabel}
                          {item.targetType === 'POST' ? ' · Bài viết' : ' · Tài khoản'}
                        </h2>
                        {!item.isRead && (
                          <span className="rounded-full bg-warning px-2 py-0.5 text-[10px] font-bold uppercase text-on-primary">
                            Mới
                          </span>
                        )}
                        {item.accountLocked && item.action !== 'LOCK_USER' && (
                          <span className="rounded-full bg-error/10 px-2 py-0.5 text-[11px] font-semibold text-error">
                            Kèm khóa tài khoản
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted leading-relaxed">{describeWarning(item)}</p>
                      <time
                        dateTime={item.createdAt}
                        title={formatDateTime(item.createdAt)}
                        className="block text-xs text-muted"
                      >
                        {formatRelativeTime(item.createdAt)}
                      </time>
                    </div>
                  </div>

                  {item.reasons.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-muted">Bị báo cáo vì:</span>
                      {item.reasons.map((reason) => (
                        <span
                          key={reason}
                          className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground"
                        >
                          <FlagIcon className="h-3 w-3 text-warning" />
                          {REPORT_REASON_LABELS[reason] ?? reason}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="rounded-xl border border-warning/30 bg-warning/5 px-3.5 py-2.5">
                    <p className="text-xs font-semibold text-warning mb-1">Lý do từ Quản trị viên</p>
                    <p className="whitespace-pre-line text-sm text-foreground leading-relaxed">
                      {item.note}
                    </p>
                  </div>

                  {item.post && (
                    <div className="rounded-xl border border-border bg-background/50 px-3.5 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted">Bài viết liên quan</span>
                        {postStatus && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${postStatus.tone}`}
                          >
                            {postStatus.label}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-foreground line-clamp-3 whitespace-pre-line">
                        {item.post.excerpt || 'Bài viết có đính kèm phương tiện.'}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {!item.isRead && (
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={controller.isMarkingRead}
                        onClick={() => void controller.handleMarkRead(item.id)}
                        className="h-8 px-3 text-xs"
                      >
                        Đánh dấu đã đọc
                      </Button>
                    )}
                    {item.action === 'LOCK_USER' || (item.post && !item.post.isAvailable) ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={controller.handleNavigateSupport}
                        className="h-8 px-3 text-xs"
                      >
                        Liên hệ hỗ trợ
                      </Button>
                    ) : null}
                    {item.post?.isAvailable && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          controller.handleOpenPost(item.post!.id, item.id, item.isRead)
                        }
                        className="h-8 px-3 text-xs"
                      >
                        {item.post.moderationStatus === 'HIDDEN'
                          ? 'Xem & khiếu nại bài viết'
                          : 'Xem bài viết'}
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}

            {controller.totalPages > 1 && (
              <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted">
                <span className="tabular-nums">
                  Trang {controller.page} / {controller.totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!controller.hasPrevPage || controller.isFetching}
                    onClick={controller.handlePrevPage}
                    className="h-8 px-3 text-xs"
                  >
                    Trang trước
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!controller.hasNextPage || controller.isFetching}
                    onClick={controller.handleNextPage}
                    className="h-8 px-3 text-xs"
                  >
                    Trang sau
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <p className="text-center text-xs text-muted">
        Nếu tiếp tục vi phạm, tài khoản có thể bị hạn chế hoặc khóa. Bạn có thể khiếu nại bài viết bị ẩn
        ngay trên trang chi tiết bài viết.
      </p>
    </div>
  );
};

export default ViolationWarningsView;
