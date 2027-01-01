import React from 'react';
import { Button, ErrorState } from '@/core';
import {
  ADMIN_AI_RANGE_OPTIONS,
  formatAiLatency,
} from '@/features/admin-ai';
import {
  ArrowRightIcon,
  DownloadIcon,
  RefreshIcon,
} from '../components/AdminIcons';
import { useAdminAnalyticsController } from './admin-analytics.controller';
import { AdminAnalyticsChartsTab } from './AdminAnalyticsChartsTab';
import { AdminAnalyticsReportsTab } from './AdminAnalyticsReportsTab';

export const AdminAnalyticsView: React.FC = () => {
  const controller = useAdminAnalyticsController();
  const overview = controller.overview;
  const kpis = overview?.kpis;
  const queues = overview?.queues;
  const activeRangeMeta =
    ADMIN_AI_RANGE_OPTIONS.find((opt) => opt.value === controller.range) ??
    ADMIN_AI_RANGE_OPTIONS[0];

  const totalAttentionCount =
    (queues?.pendingAiReviewsCount ?? 0) +
    (queues?.failedTaggingPostsCount ?? 0);

  const latencyDeltaMs =
    kpis &&
    kpis.avgLatencyMs !== null &&
    kpis.previousAvgLatencyMs !== null
      ? kpis.avgLatencyMs - kpis.previousAvgLatencyMs
      : null;

  return (
    <div className="space-y-6">
      {/* Page Title Row */}
      <header className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 border-b border-border px-0 md:px-5 pb-5">
        <div className="space-y-1 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Báo cáo & Phân tích AI
          </h1>
          <p className="text-sm text-muted">
            {overview?.topFinding ??
              'Theo dõi xu hướng sử dụng, hiệu năng các tính năng AI và xuất báo cáo vận hành.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Range Segmented Switch */}
          <div
            role="tablist"
            aria-label="Chọn khung thời gian phân tích AI"
            className="inline-flex rounded-lg border border-border bg-card p-0.5"
          >
            {ADMIN_AI_RANGE_OPTIONS.map((opt) => {
              const active = controller.range === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => controller.handleSelectRange(opt.value)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-secondary text-primary-active font-semibold'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={controller.handleNavigateAiManagement}
            className="h-9 px-3 py-1.5 text-xs gap-1.5"
          >
            <span>Quản lý AI</span>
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
            isLoading={controller.isExportingCsv}
            onClick={() => void controller.handleExportCsv('summary')}
            className="h-9 px-3.5 py-1.5 text-xs gap-1.5"
          >
            {!controller.isExportingCsv && (
              <DownloadIcon className="w-3.5 h-3.5" />
            )}
            <span>Xuất báo cáo CSV</span>
          </Button>
        </div>
      </header>

      {/* 4-Cell Divided KPI Ledger Strip */}
      {controller.isOverviewLoading ? (
        <div
          aria-label="Đang tải chỉ số tổng quan AI"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-border bg-card divide-y sm:divide-y-0 sm:divide-x divide-border"
        >
          {[0, 1, 2, 3].map((slot) => (
            <div key={slot} className="p-5 space-y-2.5 animate-pulse">
              <div className="h-3.5 w-28 rounded bg-secondary/50" />
              <div className="h-7 w-24 rounded bg-secondary/50" />
              <div className="h-3 w-40 rounded bg-border/70" />
            </div>
          ))}
        </div>
      ) : controller.isOverviewError || !overview || !kpis ? (
        <ErrorState
          compact
          title="Không thể tải chỉ số tổng quan AI"
          description="Không lấy được số liệu KPI từ máy chủ phân tích AI."
          onRetry={controller.handleRetryOverview}
        />
      ) : (
        <section aria-label="Chỉ số vận hành AI chính">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-border bg-card divide-y sm:divide-y-0 sm:divide-x divide-border overflow-hidden">
            {/* KPI 1: Tổng lượt xử lý AI */}
            <div className="p-5 space-y-1.5">
              <p className="text-xs font-medium text-muted">
                Tổng lượt xử lý AI
              </p>
              <div className="flex items-baseline gap-2">
                <p className="text-[28px] leading-tight font-semibold tracking-tight text-foreground tabular-nums">
                  {kpis.totalCalls.toLocaleString('vi-VN')}
                </p>
                {kpis.callsChangePct !== null ? (
                  <span
                    className={`text-xs font-medium tabular-nums ${
                      kpis.callsChangePct === 0
                        ? 'text-muted'
                        : 'text-foreground'
                    }`}
                  >
                    {kpis.callsChangePct > 0
                      ? `+${kpis.callsChangePct}%`
                      : `${kpis.callsChangePct}%`}
                  </span>
                ) : kpis.totalCalls > 0 ? (
                  <span className="text-xs text-muted">Mới</span>
                ) : null}
              </div>
              <p className="text-xs text-muted tabular-nums">
                So với {activeRangeMeta.windowText}:{' '}
                {kpis.previousPeriodCalls.toLocaleString('vi-VN')} lượt ·{' '}
                {kpis.activeAiUsers.toLocaleString('vi-VN')} người dùng
              </p>
            </div>

            {/* KPI 2: Tỷ lệ thành công */}
            <div className="p-5 space-y-1.5">
              <p className="text-xs font-medium text-muted">
                Tỷ lệ thành công
              </p>
              <div className="flex items-baseline gap-2">
                <p
                  className={`text-[28px] leading-tight font-semibold tracking-tight tabular-nums ${
                    kpis.successRatePct !== null && kpis.successRatePct < 95
                      ? 'text-warning'
                      : 'text-foreground'
                  }`}
                >
                  {kpis.successRatePct !== null
                    ? `${kpis.successRatePct}%`
                    : '—'}
                </p>
                {kpis.errorCalls > 0 && (
                  <span className="text-xs font-medium text-error tabular-nums">
                    {kpis.errorCalls.toLocaleString('vi-VN')} lỗi
                  </span>
                )}
              </div>
              <p className="text-xs text-muted tabular-nums">
                Model dự phòng:{' '}
                {kpis.fallbackRatePct !== null
                  ? `${kpis.fallbackRatePct}% (${kpis.fallbackCalls.toLocaleString('vi-VN')} lượt)`
                  : '—'}
              </p>
            </div>

            {/* KPI 3: Độ trễ trung bình & P95 */}
            <div className="p-5 space-y-1.5 sm:border-t xl:border-t-0 border-border">
              <p className="text-xs font-medium text-muted">
                Độ trễ phản hồi TB
              </p>
              <div className="flex items-baseline gap-2">
                <p className="text-[28px] leading-tight font-semibold tracking-tight text-foreground tabular-nums">
                  {formatAiLatency(kpis.avgLatencyMs)}
                </p>
                {latencyDeltaMs !== null && latencyDeltaMs !== 0 && (
                  <span
                    className={`text-xs font-medium tabular-nums ${
                      latencyDeltaMs > 0 ? 'text-error' : 'text-success'
                    }`}
                  >
                    {latencyDeltaMs > 0
                      ? `+${latencyDeltaMs} ms`
                      : `${latencyDeltaMs} ms`}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted tabular-nums">
                P95: {formatAiLatency(kpis.p95LatencyMs)} · Tổng token:{' '}
                {kpis.totalTokens !== null
                  ? kpis.totalTokens.toLocaleString('vi-VN')
                  : '—'}
              </p>
            </div>

            {/* KPI 4: Hàng đợi cần chú ý */}
            <div className="p-5 space-y-1.5 sm:border-t xl:border-t-0 border-border">
              <p className="text-xs font-medium text-muted">
                Hàng đợi cần chú ý
              </p>
              <div className="flex items-baseline justify-between gap-2">
                <p
                  className={`text-[28px] leading-tight font-semibold tracking-tight tabular-nums ${
                    totalAttentionCount > 0 ? 'text-error' : 'text-foreground'
                  }`}
                >
                  {totalAttentionCount.toLocaleString('vi-VN')}
                </p>
                {(queues?.pendingAiReviewsCount ?? 0) > 0 ? (
                  <button
                    type="button"
                    onClick={controller.handleNavigateAiReviewsQueue}
                    className="text-xs font-medium text-primary hover:text-primary-hover hover:underline cursor-pointer"
                  >
                    Duyệt bài AI
                  </button>
                ) : (queues?.failedTaggingPostsCount ?? 0) > 0 ? (
                  <button
                    type="button"
                    onClick={controller.handleNavigateAiManagement}
                    className="text-xs font-medium text-primary hover:text-primary-hover hover:underline cursor-pointer"
                  >
                    Xử lý lỗi
                  </button>
                ) : null}
              </div>
              <p className="text-xs text-muted tabular-nums">
                Chờ duyệt AI: {(queues?.pendingAiReviewsCount ?? 0).toLocaleString('vi-VN')} ·
                Gắn chủ đề lỗi: {(queues?.failedTaggingPostsCount ?? 0).toLocaleString('vi-VN')}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Main Mode Tabs: Biểu đồ phân tích | Nhật ký & Xuất báo cáo */}
      <div
        role="tablist"
        aria-label="Chế độ xem báo cáo và phân tích AI"
        className="inline-flex items-center rounded-xl border border-border bg-card p-1 gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={controller.activeTab === 'charts'}
          onClick={() => controller.handleSelectTab('charts')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            controller.activeTab === 'charts'
              ? 'bg-secondary text-primary-active border border-secondary-strong'
              : 'text-muted hover:text-foreground'
          }`}
        >
          <span>Biểu đồ phân tích</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={controller.activeTab === 'reports'}
          onClick={() => controller.handleSelectTab('reports')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            controller.activeTab === 'reports'
              ? 'bg-secondary text-primary-active border border-secondary-strong'
              : 'text-muted hover:text-foreground'
          }`}
        >
          <span>Nhật ký & Xuất báo cáo</span>
        </button>
      </div>

      {controller.activeTab === 'reports' ? (
        <AdminAnalyticsReportsTab controller={controller} />
      ) : (
        <AdminAnalyticsChartsTab controller={controller} />
      )}
    </div>
  );
};

export default AdminAnalyticsView;
