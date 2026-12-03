import React, { useEffect, useRef } from 'react';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  formatRelativeTime,
} from '@/core';
import {
  getNotificationTypeLabel,
  resolveAdminNotificationRoute,
  type AppNotification,
  type NotificationReadStatusFilter,
} from '@/features/notifications';
import { AdminDialog } from '../posts/AdminDialog';
import {
  BellIcon,
  ChevronRightIcon,
  CloseIcon,
  SearchIcon,
} from './AdminIcons';

const STATUS_FILTER_OPTIONS: ReadonlyArray<{
  value: NotificationReadStatusFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'UNREAD', label: 'Chưa đọc' },
  { value: 'READ', label: 'Đã đọc' },
];

export const NotificationActorAvatar: React.FC<{
  notification: AppNotification;
  sizeClassName?: string;
}> = ({ notification, sizeClassName = 'h-9 w-9' }) => {
  const actorName = notification.actor?.fullName?.trim();
  const avatarUrl = notification.actor?.avatarUrl?.trim();

  if (avatarUrl) {
    return (
      <AppImage
        src={avatarUrl}
        alt={actorName || 'Ảnh đại diện người gửi thông báo'}
        rounded
        className={`${sizeClassName} shrink-0 border border-border`}
      />
    );
  }

  if (actorName) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex ${sizeClassName} shrink-0 items-center justify-center rounded-full border border-secondary-strong bg-secondary text-xs font-semibold text-primary-active`}
      >
        {actorName.charAt(0).toUpperCase()}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex ${sizeClassName} shrink-0 items-center justify-center rounded-full border border-border bg-background text-primary`}
    >
      <BellIcon className="w-4 h-4" />
    </span>
  );
};

export interface AdminNotificationsModalProps {
  open: boolean;
  notifications: AppNotification[];
  totalCount: number;
  unreadCount: number;
  page: number;
  totalPages: number;
  searchQuery: string;
  statusFilter: NotificationReadStatusFilter;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  isMarkingAllRead: boolean;
  onClose: () => void;
  onSearchChange: (value: string) => void;
  onClearSearch: () => void;
  onStatusChange: (status: NotificationReadStatusFilter) => void;
  onResetFilters: () => void;
  onPageChange: (page: number) => void;
  onSelectNotification: (notification: AppNotification) => void;
  onMarkAllRead: () => void;
  onRetry: () => void;
}

export const AdminNotificationsModal: React.FC<AdminNotificationsModalProps> = ({
  open,
  notifications,
  totalCount,
  unreadCount,
  page,
  totalPages,
  searchQuery,
  statusFilter,
  isLoading,
  isFetching,
  isError,
  isMarkingAllRead,
  onClose,
  onSearchChange,
  onClearSearch,
  onStatusChange,
  onResetFilters,
  onPageChange,
  onSelectNotification,
  onMarkAllRead,
  onRetry,
}) => {
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const frameId = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [open]);

  const hasActiveFilter =
    searchQuery.trim().length > 0 || statusFilter !== 'ALL';

  return (
    <AdminDialog
      open={open}
      onClose={onClose}
      labelledBy="admin-all-notifications-title"
      closedBy="any"
      maxWidthClassName="max-w-4xl"
    >
      <div className="flex max-h-[min(88dvh,780px)] flex-col overflow-hidden rounded-2xl bg-card">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="admin-all-notifications-title"
                className="text-lg font-semibold text-foreground"
              >
                Tất cả thông báo quản trị
              </h2>
              {unreadCount > 0 && (
                <span className="inline-flex items-center rounded-full border border-accent/25 bg-accent/10 px-2.5 py-0.5 text-xs font-semibold text-accent tabular-nums">
                  {unreadCount} chưa đọc
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted tabular-nums">
              Tổng cộng {totalCount} thông báo
              {isFetching && !isLoading ? ' • Đang cập nhật...' : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="outline"
                isLoading={isMarkingAllRead}
                onClick={onMarkAllRead}
                className="px-3 py-1.5 text-xs"
              >
                Đánh dấu tất cả đã đọc
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng danh sách thông báo"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Search & Filter Bar */}
        <div className="border-b border-border bg-card px-5 py-3.5 space-y-3 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Tìm kiếm thông báo (Tiếng Việt / English)..."
                aria-label="Tìm kiếm thông báo bằng tiếng Việt hoặc tiếng Anh"
                className="w-full rounded-lg border border-border bg-card pl-9 pr-9 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={onClearSearch}
                  aria-label="Xóa từ khóa tìm kiếm thông báo"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Lọc thông báo theo trạng thái đọc"
              className="inline-flex items-center gap-1.5 shrink-0"
            >
              {STATUS_FILTER_OPTIONS.map((option) => {
                const isActive = statusFilter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onStatusChange(option.value)}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                      isActive
                        ? 'border-secondary-strong bg-secondary text-primary-active'
                        : 'border-border bg-card text-muted hover:bg-background hover:text-foreground'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span className="tabular-nums">
              Hiển thị {notifications.length} / {totalCount} thông báo
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={onResetFilters}
                className="font-semibold text-primary hover:text-primary-hover hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="h-[min(56vh,520px)] overflow-y-auto px-5 py-4 space-y-2.5 bg-background/40">
          {isLoading ? (
            <LoadingState
              variant="skeleton-list"
              count={5}
              label="Đang tải danh sách thông báo..."
            />
          ) : isError ? (
            <ErrorState
              compact
              title="Không thể tải danh sách thông báo"
              description="Kết nối đến máy chủ bị gián đoạn. Vui lòng thử lại."
              onRetry={onRetry}
            />
          ) : notifications.length === 0 ? (
            hasActiveFilter ? (
              <EmptyState
                compact
                icon={<SearchIcon className="w-5 h-5" />}
                title="Không tìm thấy thông báo phù hợp"
                description="Không có thông báo nào khớp với từ khóa hoặc bộ lọc trạng thái hiện tại."
                action={{
                  label: 'Xóa bộ lọc',
                  onClick: onResetFilters,
                  variant: 'outline',
                }}
              />
            ) : (
              <EmptyState
                compact
                icon={<BellIcon className="w-5 h-5" />}
                title="Chưa có thông báo quản trị"
                description="Các thông báo kiểm duyệt, khiếu nại và thông báo hệ thống sẽ hiển thị tại đây."
              />
            )
          ) : (
            notifications.map((item) => {
              const route = resolveAdminNotificationRoute(item);
              const typeLabel = getNotificationTypeLabel(item.type);
              const isRoutable = !route.isSystemFixed && Boolean(route.targetPath);

              const rowBody = (
                <div className="flex items-start gap-3 w-full">
                  <NotificationActorAvatar notification={item} sizeClassName="h-10 w-10" />

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {!item.isRead && (
                          <span
                            aria-label="Chưa đọc"
                            className="h-2 w-2 rounded-full bg-accent shrink-0"
                          />
                        )}
                        <span className="inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground/85">
                          {typeLabel}
                        </span>
                        {item.actor?.fullName && (
                          <span className="text-xs font-medium text-muted truncate">
                            {item.actor.fullName}
                          </span>
                        )}
                      </div>

                      <span className="text-xs text-muted tabular-nums shrink-0">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-foreground line-clamp-1">
                      {item.title}
                    </p>
                    <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>

                    <div className="pt-0.5 flex flex-wrap items-center justify-between gap-2">
                      {isRoutable ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-secondary-strong bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-primary-active">
                          <span>{route.destinationLabel ?? 'Xem chi tiết'}</span>
                          <ChevronRightIcon className="w-3.5 h-3.5" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted">
                          Thông báo hệ thống • Cố định
                        </span>
                      )}

                      {!isRoutable && !item.isRead && (
                        <span className="text-[11px] font-semibold text-primary">
                          Đánh dấu đã đọc
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );

              const baseRowClassName = `w-full rounded-xl border p-3.5 text-left transition-colors ${
                item.isRead
                  ? 'border-border bg-card'
                  : 'border-secondary-strong/70 bg-secondary/25'
              }`;

              if (isRoutable || !item.isRead) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectNotification(item)}
                    className={`${baseRowClassName} cursor-pointer hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40`}
                  >
                    {rowBody}
                  </button>
                );
              }

              return (
                <div key={item.id} className={baseRowClassName}>
                  {rowBody}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <footer className="border-t border-border bg-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-muted tabular-nums">
            Trang {page} / {totalPages} • {totalCount} thông báo
          </p>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={page <= 1 || isLoading || isFetching}
              onClick={() => onPageChange(page - 1)}
              className="px-3 py-1.5 text-xs"
            >
              Trang trước
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={page >= totalPages || isLoading || isFetching}
              onClick={() => onPageChange(page + 1)}
              className="px-3 py-1.5 text-xs"
            >
              Trang sau
            </Button>
          </div>
        </footer>
      </div>
    </AdminDialog>
  );
};
