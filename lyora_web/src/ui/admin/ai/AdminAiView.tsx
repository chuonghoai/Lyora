import React from 'react';
import { Button, ConfirmModal, ErrorState } from '@/core';
import {
  ActivityIcon,
  ArrowRightIcon,
  RefreshIcon,
} from '../components/AdminIcons';
import { useAdminAiController } from './admin-ai.controller';
import { AdminAiFeatureControlPanel } from './AdminAiFeatureControlPanel';
import { AdminAiInfrastructureCard } from './AdminAiInfrastructureCard';

export const AdminAiView: React.FC = () => {
  const controller = useAdminAiController();
  const overview = controller.overview;
  const infra = controller.infrastructure;

  return (
    <div className="space-y-6">
      {/* Page Title Row */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-border px-0 md:px-5 pb-5">
        <div className="space-y-1 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Quản lý tính năng AI
          </h1>
          <p className="text-sm text-muted">
            {overview?.topFinding ??
              'Điều khiển bật/tắt, tham số vận hành và kiểm tra kết nối của 5 tính năng AI trên nền tảng Lyora.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={controller.handleNavigateAnalytics}
            className="h-9 px-3 py-1.5 text-xs gap-1.5"
          >
            <span>Báo cáo & Phân tích</span>
            <ArrowRightIcon className="w-3.5 h-3.5 text-muted" />
          </Button>

          <Button
            type="button"
            variant="outline"
            isLoading={controller.isManualRefreshing}
            onClick={() => void controller.handleRefreshAll()}
            className="h-9 px-3 py-1.5 text-xs gap-1.5"
          >
            {!controller.isManualRefreshing && (
              <RefreshIcon className="w-3.5 h-3.5 text-muted" />
            )}
            <span>Làm mới</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            isLoading={controller.isCheckingHealth}
            onClick={() => void controller.handleRunHealthCheck()}
            className="h-9 px-3.5 py-1.5 text-xs gap-1.5"
          >
            {!controller.isCheckingHealth && (
              <ActivityIcon className="w-3.5 h-3.5" />
            )}
            <span>Kiểm tra kết nối AI</span>
          </Button>
        </div>
      </header>

      {controller.isLoading ? (
        <div className="space-y-5" aria-label="Đang tải quản lý tính năng AI">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-border bg-card divide-y sm:divide-y-0 sm:divide-x divide-border">
            {[0, 1, 2, 3].map((slot) => (
              <div key={slot} className="p-5 space-y-2.5 animate-pulse">
                <div className="h-3.5 w-28 rounded bg-secondary/50" />
                <div className="h-7 w-24 rounded bg-secondary/50" />
                <div className="h-3 w-40 rounded bg-border/70" />
              </div>
            ))}
          </div>
          <div className="h-56 rounded-xl border border-border bg-card animate-pulse" />
          <div className="h-96 rounded-xl border border-border bg-card animate-pulse" />
        </div>
      ) : controller.isError ? (
        <ErrorState
          title="Không thể tải cấu hình tính năng AI"
          description="Kết nối tới máy chủ quản trị AI gặp gián đoạn hoặc phiên làm việc đã hết hạn."
          onRetry={controller.handleRetryLoad}
        />
      ) : (
        <>
          {/* 4-Cell Divided KPI Ledger Strip */}
          {controller.isOverviewError ? (
            <ErrorState
              title="Không thể tải thống kê tổng quan AI"
              description="Kết nối tới dữ liệu tổng quan AI gặp gián đoạn. Vui lòng thử lại."
              onRetry={controller.handleRetryOverview}
            />
          ) : (
            <section aria-label="Trạng thái vận hành AI hiện hành">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-border bg-card divide-y sm:divide-y-0 sm:divide-x divide-border overflow-hidden">
              <div className="p-5 space-y-1.5">
                <p className="text-xs font-medium text-muted">
                  Tính năng AI đang bật
                </p>
                <div className="flex items-baseline gap-1.5">
                  <p className="text-[28px] leading-tight font-semibold tracking-tight text-foreground tabular-nums">
                    {overview?.activeFeaturesCount ?? 0}
                  </p>
                  <span className="text-sm text-muted tabular-nums">
                    /{overview?.totalFeaturesCount ?? 5}
                  </span>
                </div>
                <p className="text-xs text-muted">
                  Bảng tin đề xuất:{' '}
                  <span className="font-medium text-foreground">
                    {overview?.feedRankingEnabled ? 'Đang bật' : 'Đang tắt'}
                  </span>
                </p>
              </div>

              <div className="p-5 space-y-1.5">
                <p className="text-xs font-medium text-muted">
                  Lượt xử lý AI (7 ngày)
                </p>
                <p className="text-[28px] leading-tight font-semibold tracking-tight text-foreground tabular-nums">
                  {(overview?.kpis.totalCalls ?? 0).toLocaleString('vi-VN')}
                </p>
                <p className="text-xs text-muted tabular-nums">
                  Tỷ lệ thành công:{' '}
                  <span className="font-medium text-foreground">
                    {overview?.kpis.successRatePct !== null &&
                    overview?.kpis.successRatePct !== undefined
                      ? `${overview.kpis.successRatePct}%`
                      : '—'}
                  </span>
                </p>
              </div>

              <div className="p-5 space-y-1.5 sm:border-t xl:border-t-0 border-border">
                <p className="text-xs font-medium text-muted">
                  Bài viết chờ duyệt AI
                </p>
                <div className="flex items-baseline justify-between gap-2">
                  <p
                    className={`text-[28px] leading-tight font-semibold tracking-tight tabular-nums ${
                      (overview?.queues.pendingAiReviewsCount ?? 0) > 0
                        ? 'text-error'
                        : 'text-foreground'
                    }`}
                  >
                    {(
                      overview?.queues.pendingAiReviewsCount ?? 0
                    ).toLocaleString('vi-VN')}
                  </p>
                  <button
                    type="button"
                    onClick={controller.handleNavigateAiReviewsQueue}
                    className="text-xs font-medium text-primary hover:text-primary-hover hover:underline cursor-pointer"
                  >
                    Xem hàng đợi
                  </button>
                </div>
                <p className="text-xs text-muted">
                  {(overview?.queues.pendingAiReviewsCount ?? 0) > 0
                    ? 'Bài bị AI chặn đang chờ Admin xét duyệt'
                    : 'Không có bài viết nào tồn đọng'}
                </p>
              </div>

              <div className="p-5 space-y-1.5 sm:border-t xl:border-t-0 border-border">
                <p className="text-xs font-medium text-muted">
                  Hạ tầng mô hình
                </p>
                <p className="text-base font-semibold font-mono text-foreground truncate pt-1">
                  {infra?.primaryModel ?? '—'}
                </p>
                <p className="text-xs text-muted truncate">
                  Dự phòng:{' '}
                  <span className="font-mono text-foreground">
                    {infra?.fallbackModel ?? '—'}
                  </span>
                </p>
              </div>
            </div>
          </section>
          )}

          <AdminAiInfrastructureCard controller={controller} />

          {controller.isSettingsError ? (
            <ErrorState
              title="Không thể tải cấu hình tính năng AI"
              description="Không thể lấy cấu hình AI hiện hành từ máy chủ. Vui lòng thử lại."
              onRetry={controller.handleRetrySettings}
            />
          ) : (
            <AdminAiFeatureControlPanel controller={controller} />
          )}
        </>
      )}

      <ConfirmModal
        isOpen={controller.isRiskySaveConfirmOpen}
        title="Xác nhận thay đổi chính sách kiểm duyệt AI?"
        description={controller.riskySaveWarningText}
        confirmLabel="Xác nhận lưu cấu hình"
        cancelLabel="Quay lại"
        variant="danger"
        isLoading={controller.isSaving}
        onConfirm={() => void controller.handleConfirmRiskySave()}
        onCancel={controller.handleCancelRiskySave}
      />
    </div>
  );
};

export default AdminAiView;
