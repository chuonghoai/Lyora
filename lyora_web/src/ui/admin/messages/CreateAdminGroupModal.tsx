import React, { useEffect, useRef } from 'react';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/core';
import type { SupportUserSummary } from '@/features/support';
import {
  CheckCircleIcon,
  CloseIcon,
  SearchIcon,
  UsersIcon,
} from '../components/AdminIcons';
import { AdminDialog } from '../posts/AdminDialog';

export interface CreateAdminGroupModalProps {
  isOpen: boolean;
  subject: string;
  selectedMemberIds: string[];
  searchQuery: string;
  admins: SupportUserSummary[];
  isLoadingAdmins: boolean;
  isAdminsError: boolean;
  errorMessage: string | null;
  isSubmitting: boolean;
  onSubjectChange: (value: string) => void;
  onSearchChange: (value: string) => void;
  onToggleMember: (adminId: string) => void;
  onRetryAdmins: () => void;
  onSubmit: (event: React.FormEvent) => void;
  onClose: () => void;
}

export const CreateAdminGroupModal: React.FC<CreateAdminGroupModalProps> = ({
  isOpen,
  subject,
  selectedMemberIds,
  searchQuery,
  admins,
  isLoadingAdmins,
  isAdminsError,
  errorMessage,
  isSubmitting,
  onSubjectChange,
  onSearchChange,
  onToggleMember,
  onRetryAdmins,
  onSubmit,
  onClose,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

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
      labelledBy="create-admin-group-title"
      maxWidthClassName="max-w-xl"
      disableDismiss={isSubmitting}
    >
      <form
        onSubmit={onSubmit}
        className="flex max-h-[min(88dvh,720px)] flex-col overflow-hidden rounded-2xl bg-card"
      >
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 shrink-0">
          <div className="space-y-0.5 min-w-0">
            <h2
              id="create-admin-group-title"
              className="text-base font-semibold text-foreground"
            >
              Tạo nhóm hội thoại quản trị
            </h2>
            <p className="text-xs text-muted leading-relaxed">
              Nhóm nội bộ Admin cần tối thiểu 3 thành viên (bạn và ít nhất 2 quản trị viên khác). Không hỗ trợ thêm Client.
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại tạo nhóm quản trị"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted hover:bg-background hover:text-foreground cursor-pointer disabled:opacity-50"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 space-y-4 border-b border-border shrink-0">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-group-subject-input"
              className="block text-xs font-semibold text-foreground"
            >
              Tên nhóm quản trị <span className="text-error">*</span>
            </label>
            <input
              ref={inputRef}
              id="admin-group-subject-input"
              type="text"
              value={subject}
              onChange={(e) => onSubjectChange(e.target.value)}
              disabled={isSubmitting}
              placeholder="Ví dụ: Điều phối xử lý khiếu nại..."
              maxLength={120}
              className="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="admin-group-member-search"
                className="block text-xs font-semibold text-foreground"
              >
                Chọn quản trị viên tham gia <span className="text-error">*</span>
              </label>
              <span
                className={`text-xs font-medium tabular-nums ${
                  selectedMemberIds.length >= 2 ? 'text-primary' : 'text-muted'
                }`}
              >
                Tối thiểu 2 quản trị viên (đã chọn {selectedMemberIds.length})
              </span>
            </div>

            <div className="relative">
              <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="admin-group-member-search"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                disabled={isSubmitting}
                placeholder="Tìm quản trị viên theo tên hoặc email..."
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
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

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
          {isLoadingAdmins ? (
            <LoadingState
              variant="skeleton-list"
              count={4}
              label="Đang tải danh sách quản trị viên..."
            />
          ) : isAdminsError ? (
            <ErrorState
              compact
              title="Không thể tải danh sách quản trị viên"
              onRetry={onRetryAdmins}
            />
          ) : admins.length === 0 ? (
            <EmptyState
              compact
              icon={<UsersIcon className="w-5 h-5" />}
              title="Không tìm thấy quản trị viên khả dụng"
              description={
                searchQuery.trim()
                  ? 'Thử nhập từ khóa khác để tìm quản trị viên.'
                  : 'Chưa có quản trị viên khác đang hoạt động.'
              }
            />
          ) : (
            <ul className="space-y-2">
              {admins.map((admin) => {
                const isSelected = selectedMemberIds.includes(admin.id);
                const initial =
                  admin.fullName?.trim().charAt(0).toUpperCase() || 'Q';

                return (
                  <li key={admin.id}>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      aria-pressed={isSelected}
                      onClick={() => onToggleMember(admin.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-primary bg-secondary/50'
                          : 'border-border bg-background/40 hover:bg-background'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {admin.avatarUrl ? (
                          <AppImage
                            src={admin.avatarUrl}
                            alt={admin.fullName}
                            rounded
                            className="h-9 w-9 border border-border shrink-0"
                          />
                        ) : (
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-secondary-strong bg-secondary text-xs font-semibold text-primary-active">
                            {initial}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {admin.fullName}
                          </p>
                          <p className="text-xs text-muted truncate">
                            {admin.email}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          isSelected
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-border bg-card text-muted'
                        }`}
                      >
                        {isSelected && <CheckCircleIcon className="w-3 h-3" />}
                        <span>{isSelected ? 'Đã chọn' : 'Chọn'}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2.5 border-t border-border px-5 py-3.5 bg-background/40 shrink-0">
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
            disabled={
              isSubmitting ||
              subject.trim().length < 2 ||
              selectedMemberIds.length < 2
            }
            isLoading={isSubmitting}
            className="h-9 px-4 text-xs"
          >
            Tạo nhóm Admin
          </Button>
        </footer>
      </form>
    </AdminDialog>
  );
};
