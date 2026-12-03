import React, { useEffect, useRef } from 'react';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/core';
import type { SupportUserSummary } from '@/features/support';
import { CloseIcon, SearchIcon, UsersIcon } from '../components/AdminIcons';
import { AdminDialog } from '../posts/AdminDialog';
import type { AdminSupportPickerMode } from './admin-support.controller';

export interface AdminSearchPickerModalProps {
  mode: AdminSupportPickerMode;
  searchQuery: string;
  admins: SupportUserSummary[];
  isLoading: boolean;
  isError: boolean;
  pickingAdminId: string | null;
  isSubmitting: boolean;
  onSearchChange: (value: string) => void;
  onClearSearch: () => void;
  onRetry: () => void;
  onSelectAdmin: (admin: SupportUserSummary) => void;
  onClose: () => void;
}

export const AdminSearchPickerModal: React.FC<AdminSearchPickerModalProps> = ({
  mode,
  searchQuery,
  admins,
  isLoading,
  isError,
  pickingAdminId,
  isSubmitting,
  onSearchChange,
  onClearSearch,
  onRetry,
  onSelectAdmin,
  onClose,
}) => {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isOpen = Boolean(mode);

  useEffect(() => {
    if (!isOpen) return;
    const frameId = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [isOpen]);

  const isDirectMode = mode === 'ADMIN_DIRECT';
  const title = isDirectMode
    ? 'Liên hệ quản trị viên khác'
    : 'Thêm quản trị viên hỗ trợ';
  const subtitle = isDirectMode
    ? 'Chọn một quản trị viên đang hoạt động để mở hoặc tiếp tục hội thoại nội bộ 1-1.'
    : 'Chọn quản trị viên để mời tham gia hỗ trợ cùng hội thoại hiện tại.';

  return (
    <AdminDialog
      open={isOpen}
      onClose={onClose}
      labelledBy="admin-support-picker-title"
      closedBy="any"
      maxWidthClassName="max-w-xl"
      disableDismiss={isSubmitting}
    >
      <div className="flex max-h-[min(86dvh,680px)] flex-col overflow-hidden rounded-2xl bg-card">
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 shrink-0">
          <div className="min-w-0 space-y-0.5">
            <h2
              id="admin-support-picker-title"
              className="text-base font-semibold text-foreground"
            >
              {title}
            </h2>
            <p className="text-xs text-muted leading-relaxed">{subtitle}</p>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại chọn quản trị viên"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </header>

        <div className="border-b border-border px-5 py-3.5 shrink-0 bg-card">
          <div className="relative">
            <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              disabled={isSubmitting}
              placeholder="Tìm quản trị viên theo họ tên hoặc email..."
              aria-label="Tìm kiếm quản trị viên đang hoạt động"
              className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-8 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={onClearSearch}
                aria-label="Xóa từ khóa tìm quản trị viên"
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:text-foreground cursor-pointer"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
          {isLoading ? (
            <LoadingState
              variant="skeleton-list"
              count={4}
              label="Đang tìm danh sách quản trị viên..."
            />
          ) : isError ? (
            <ErrorState
              compact
              title="Không thể tải danh sách quản trị viên"
              description="Vui lòng thử lại để tìm kiếm tài khoản quản trị đang hoạt động."
              onRetry={onRetry}
            />
          ) : admins.length === 0 ? (
            <EmptyState
              compact
              icon={<UsersIcon className="w-5 h-5" />}
              title="Không tìm thấy quản trị viên phù hợp"
              description={
                searchQuery.trim()
                  ? 'Thử nhập tên hoặc email khác để tìm quản trị viên đang hoạt động.'
                  : 'Hiện chưa có thêm quản trị viên khả dụng để chọn.'
              }
            />
          ) : (
            <ul className="space-y-2">
              {admins.map((admin) => {
                const isPickingThis = isSubmitting && pickingAdminId === admin.id;
                const initial = admin.fullName?.trim().charAt(0).toUpperCase() || 'Q';

                return (
                  <li
                    key={admin.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/40 p-3 hover:bg-background/80 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        {admin.avatarUrl ? (
                          <AppImage
                            src={admin.avatarUrl}
                            alt={admin.fullName}
                            rounded
                            className="h-10 w-10 border border-border"
                          />
                        ) : (
                          <span className="grid h-10 w-10 place-items-center rounded-full border border-secondary-strong bg-secondary text-xs font-semibold text-primary-active">
                            {initial}
                          </span>
                        )}
                        {admin.isOnline && (
                          <span
                            title="Đang trực tuyến"
                            aria-label="Đang trực tuyến"
                            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card"
                          />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground truncate">
                            {admin.fullName}
                          </span>
                          <span className="inline-flex items-center rounded-full border border-secondary-strong bg-secondary px-2 py-0.5 text-[11px] font-medium text-primary-active">
                            Quản trị viên
                          </span>
                        </div>
                        <p className="text-xs text-muted truncate">{admin.email}</p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      isLoading={isPickingThis}
                      disabled={isSubmitting}
                      onClick={() => onSelectAdmin(admin)}
                      className="h-8 shrink-0 px-3 py-1 text-xs"
                    >
                      {isDirectMode ? 'Mở hội thoại' : 'Thêm vào'}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="flex items-center justify-end border-t border-border px-5 py-3 bg-card shrink-0">
          <Button
            type="button"
            variant="ghost"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-8 px-3 text-xs"
          >
            Đóng
          </Button>
        </footer>
      </div>
    </AdminDialog>
  );
};
