import React from 'react';
import { Button } from '@/core';
import {
  CloseIcon,
  MessageSquareIcon,
  RefreshIcon,
} from '../components/AdminIcons';
import { AdminDialog } from '../posts/AdminDialog';
import { AdminSearchPickerModal } from './AdminSearchPickerModal';
import { AdminSupportRequestsTab } from './AdminSupportRequestsTab';
import { useAdminSupportController } from './admin-support.controller';

export const AdminSupportView: React.FC = () => {
  const ctrl = useAdminSupportController();

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-border px-0 md:px-5 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Hỗ trợ người dùng
          </h1>
          <p className="text-sm text-muted">
            Tiếp nhận, xử lý yêu cầu hỗ trợ từ người dùng và phân công quản trị viên cộng tác.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            isLoading={ctrl.isManualRefreshing}
            onClick={() => void ctrl.handleRefreshAll()}
            className="h-9 px-3 py-1.5 text-xs gap-1.5"
          >
            {!ctrl.isManualRefreshing && (
              <RefreshIcon className="w-3.5 h-3.5 text-muted" />
            )}
            <span>Làm mới</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            onClick={ctrl.handleNavigateMessagesPage}
            className="h-9 px-3.5 py-1.5 text-xs gap-1.5"
          >
            <MessageSquareIcon className="w-3.5 h-3.5" />
            <span>Mở hội thoại</span>
          </Button>
        </div>
      </header>

      {/* Live Stats Summary Strip */}
      {ctrl.isStatsLoading ? (
        <div
          aria-label="Đang tải thống kê hỗ trợ"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-border bg-card divide-y sm:divide-y-0 sm:divide-x divide-border"
        >
          {[0, 1, 2, 3].map((slot) => (
            <div key={slot} className="p-5 space-y-2.5 animate-pulse">
              <div className="h-3.5 w-28 rounded bg-secondary/50" />
              <div className="h-7 w-16 rounded bg-secondary/50" />
              <div className="h-3 w-36 rounded bg-border/70" />
            </div>
          ))}
        </div>
      ) : (
        <section aria-label="Thống kê yêu cầu hỗ trợ">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-border bg-card divide-y sm:divide-y-0 sm:divide-x divide-border overflow-hidden">
            <button
              type="button"
              onClick={() => {
                ctrl.handleSelectRequestScope('ALL');
                ctrl.handleSelectRequestStatus('PENDING');
              }}
              className="p-5 text-left space-y-1.5 transition-colors hover:bg-background/50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
            >
              <p className="text-xs font-medium text-muted">Chờ tiếp nhận</p>
              <p className="text-[28px] leading-tight font-semibold tracking-tight text-warning tabular-nums">
                {ctrl.stats.pending.toLocaleString('vi-VN')}
              </p>
              <p className="text-xs text-muted">
                Yêu cầu mới cần quản trị viên tiếp nhận
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                ctrl.handleSelectRequestScope('ALL');
                ctrl.handleSelectRequestStatus('IN_PROGRESS');
              }}
              className="p-5 text-left space-y-1.5 transition-colors hover:bg-background/50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
            >
              <p className="text-xs font-medium text-muted">Đang xử lý</p>
              <p className="text-[28px] leading-tight font-semibold tracking-tight text-info tabular-nums">
                {ctrl.stats.inProgress.toLocaleString('vi-VN')}
              </p>
              <p className="text-xs text-muted">
                Đã liên kết kênh hội thoại hỗ trợ
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                ctrl.handleSelectRequestScope('MINE');
                ctrl.handleSelectRequestStatus('ALL');
              }}
              className="p-5 text-left space-y-1.5 transition-colors hover:bg-background/50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
            >
              <p className="text-xs font-medium text-muted">Do tôi phụ trách</p>
              <p className="text-[28px] leading-tight font-semibold tracking-tight text-primary tabular-nums">
                {ctrl.stats.assignedToMe.toLocaleString('vi-VN')}
              </p>
              <p className="text-xs text-muted">
                Yêu cầu bạn đang đảm nhận chính
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                ctrl.handleSelectRequestScope('ALL');
                ctrl.handleSelectRequestStatus('RESOLVED');
              }}
              className="p-5 text-left space-y-1.5 transition-colors hover:bg-background/50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
            >
              <p className="text-xs font-medium text-muted">
                Đã giải quyết / Đã đóng
              </p>
              <p className="text-[28px] leading-tight font-semibold tracking-tight text-foreground tabular-nums">
                {(ctrl.stats.resolved + ctrl.stats.closed).toLocaleString(
                  'vi-VN',
                )}
              </p>
              <p className="text-xs text-muted tabular-nums">
                {ctrl.stats.resolved} đã giải quyết · {ctrl.stats.closed} đã đóng ·{' '}
                Tổng {ctrl.stats.total}
              </p>
            </button>
          </div>
        </section>
      )}

      {/* Requests Workbench */}
      <AdminSupportRequestsTab controller={ctrl} />

      {/* Admin Search Picker Modal */}
      <AdminSearchPickerModal
        mode={ctrl.pickerMode}
        searchQuery={ctrl.pickerSearchQuery}
        admins={ctrl.searchableAdmins}
        isLoading={ctrl.isSearchingAdmins}
        isError={ctrl.isSearchAdminsError}
        pickingAdminId={ctrl.pickingAdminId}
        isSubmitting={ctrl.isSubmittingPicker}
        onSearchChange={ctrl.handlePickerSearchChange}
        onClearSearch={ctrl.handleClearPickerSearch}
        onRetry={ctrl.handleRetrySearchAdmins}
        onSelectAdmin={(admin) => void ctrl.handleConfirmPickAdmin(admin)}
        onClose={ctrl.handleClosePickerModal}
      />

      {/* Confirm Remove Collaborator Dialog */}
      <AdminDialog
        open={Boolean(ctrl.pendingRemoveMember)}
        onClose={ctrl.handleCancelRemoveCollaborator}
        labelledBy="admin-remove-collaborator-title"
        maxWidthClassName="max-w-md"
        disableDismiss={ctrl.isRemovingCollaborator}
      >
        <div className="rounded-2xl bg-card overflow-hidden">
          <header className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2
              id="admin-remove-collaborator-title"
              className="text-base font-semibold text-foreground"
            >
              Xóa quản trị viên hỗ trợ
            </h2>
            <button
              type="button"
              disabled={ctrl.isRemovingCollaborator}
              onClick={ctrl.handleCancelRemoveCollaborator}
              aria-label="Đóng hộp thoại xác nhận"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted hover:bg-background hover:text-foreground cursor-pointer"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </header>

          <div className="p-5 space-y-2">
            <p className="text-sm text-foreground leading-relaxed">
              Bạn có chắc chắn muốn xóa{' '}
              <strong>
                {ctrl.pendingRemoveMember?.user?.fullName || 'quản trị viên này'}
              </strong>{' '}
              khỏi danh sách hỗ trợ yêu cầu này không?
            </p>
            <p className="text-xs text-muted leading-relaxed">
              Quản trị viên bị xóa sẽ không còn quyền tham gia hoặc theo dõi hội thoại hỗ trợ này.
            </p>
          </div>

          <footer className="flex items-center justify-end gap-2.5 border-t border-border px-5 py-3.5 bg-background/40">
            <Button
              type="button"
              variant="outline"
              disabled={ctrl.isRemovingCollaborator}
              onClick={ctrl.handleCancelRemoveCollaborator}
              className="h-9 px-3.5 text-xs"
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={ctrl.isRemovingCollaborator}
              onClick={() => void ctrl.handleConfirmRemoveCollaborator()}
              className="h-9 px-3.5 text-xs"
            >
              Xóa quản trị viên
            </Button>
          </footer>
        </div>
      </AdminDialog>
    </div>
  );
};

export default AdminSupportView;
