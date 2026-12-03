import React from 'react';
import { Button } from '@/core';
import { RefreshIcon, UserPlusIcon } from '../components/AdminIcons';
import { AdminSearchPickerModal } from './AdminSearchPickerModal';
import { AdminSupportConversationsTab } from './AdminSupportConversationsTab';
import { AdminSupportRequestsTab } from './AdminSupportRequestsTab';
import { useAdminSupportController } from './admin-support.controller';

export const AdminSupportView: React.FC = () => {
  const ctrl = useAdminSupportController();

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-border px-5 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Hỗ trợ người dùng
          </h1>
          <p className="text-sm text-muted">
            Tiếp nhận yêu cầu hỗ trợ, điều phối quản trị viên cộng tác và chuẩn bị không gian hội thoại hỗ trợ.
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
            onClick={ctrl.handleOpenAdminDirectModal}
            className="h-9 px-3.5 py-1.5 text-xs gap-1.5"
          >
            <UserPlusIcon className="w-3.5 h-3.5" />
            <span>Liên hệ Admin khác</span>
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
                ctrl.handleSelectTab('requests');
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
                ctrl.handleSelectTab('requests');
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
                Đã khởi tạo hội thoại hỗ trợ
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                ctrl.handleSelectTab('requests');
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
                ctrl.handleSelectTab('requests');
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

      {/* Main Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Phân khu hỗ trợ người dùng"
        className="flex items-center gap-6 border-b border-border overflow-x-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={ctrl.activeTab === 'requests'}
          onClick={() => ctrl.handleSelectTab('requests')}
          className={`relative inline-flex items-center gap-2 pb-3 text-sm whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-t-md ${
            ctrl.activeTab === 'requests'
              ? 'text-primary font-semibold'
              : 'text-muted font-medium hover:text-foreground'
          }`}
        >
          <span>Yêu cầu hỗ trợ</span>
          {ctrl.stats.pending > 0 && (
            <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-on-primary tabular-nums">
              {ctrl.stats.pending > 99 ? '99+' : ctrl.stats.pending}
            </span>
          )}
          {ctrl.activeTab === 'requests' && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-primary"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={ctrl.activeTab === 'conversations'}
          onClick={() => ctrl.handleSelectTab('conversations')}
          onMouseEnter={ctrl.handlePrefetchConversationsTab}
          onFocus={ctrl.handlePrefetchConversationsTab}
          className={`relative inline-flex items-center gap-2 pb-3 text-sm whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-t-md ${
            ctrl.activeTab === 'conversations'
              ? 'text-primary font-semibold'
              : 'text-muted font-medium hover:text-foreground'
          }`}
        >
          <span>Hội thoại quản trị</span>
          {ctrl.activeTab === 'conversations' && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-primary"
            />
          )}
        </button>
      </div>

      {/* Active Tab Content */}
      {ctrl.activeTab === 'requests' ? (
        <AdminSupportRequestsTab controller={ctrl} />
      ) : (
        <AdminSupportConversationsTab controller={ctrl} />
      )}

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
    </div>
  );
};

export default AdminSupportView;
