import React from 'react';
import { Button, ErrorState } from '@/core';
import { formatAiLatency, type AdminAiOverview } from '@/features/admin-ai';
import { ArrowRightIcon } from './AdminIcons';

export interface AiStatsSectionProps {
  overview: AdminAiOverview | null;
  isLoading: boolean;
  isError: boolean;
  compactGrid?: boolean;
  onRetry: () => void;
  onNavigateAdminAi: () => void;
  onNavigateAdminAnalytics: () => void;
}

export const AiStatsSection: React.FC<AiStatsSectionProps> = ({
  overview,
  isLoading,
  isError,
  compactGrid = false,
  onRetry,
  onNavigateAdminAi,
  onNavigateAdminAnalytics,
}) => {
  const gridContainerClass = compactGrid
    ? 'grid grid-cols-1 sm:grid-cols-2 flex-1 rounded-xl border border-border bg-card overflow-hidden'
    : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-border bg-card divide-y sm:divide-y-0 sm:divide-x divide-border';

  const getCompactCellClass = (index: number) => {
    if (!compactGrid) {
      return index >= 2
        ? 'p-5 space-y-1.5 sm:border-t xl:border-t-0 border-border'
        : 'p-5 space-y-1.5';
    }
    const base = 'p-5 space-y-1.5';
    if (index === 0) return `${base} border-b border-border sm:border-r`;
    if (index === 1) return `${base} border-b border-border`;
    if (index === 2) return `${base} border-b sm:border-b-0 border-border sm:border-r`;
    return base;
  };

  if (isLoading) {
    return (
      <section
        aria-label="Đang tải thống kê tính năng AI"
        className={compactGrid ? 'flex flex-col gap-4 h-full' : 'space-y-4'}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="h-5 w-44 rounded bg-secondary/50 animate-pulse" />
          <div className="h-4 w-36 rounded bg-border/70 animate-pulse" />
        </div>
        <div className={gridContainerClass}>
          {[0, 1, 2, 3].map((slot) => (
            <div
              key={slot}
              className={`${getCompactCellClass(slot)} animate-pulse`}
            >
              <div className="h-3.5 w-28 rounded-lg bg-secondary/50" />
              <div className="h-8 w-20 rounded-lg bg-secondary/50" />
              <div className="h-3 w-36 rounded-lg bg-border/70" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (isError || !overview) {
    return (
      <section
        aria-labelledby="ai-stats-heading"
        className={compactGrid ? 'flex flex-col gap-4 h-full' : 'space-y-4'}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="ai-stats-heading"
            className="text-base font-semibold text-foreground"
          >
            Sử dụng tính năng AI (7 ngày gần nhất)
          </h2>
          <Button
            type="button"
            variant="outline"
            onClick={onNavigateAdminAi}
            className="h-8 px-3 py-1 text-xs gap-1.5 border-border bg-card text-foreground hover:bg-background"
          >
            <span>Quản lý AI</span>
            <ArrowRightIcon className="w-3.5 h-3.5 text-muted" />
          </Button>
        </div>

        <ErrorState
          compact
          title="Không thể tải thống kê tính năng AI"
          description="Kết nối tới API quản trị AI gặp gián đoạn hoặc phiên đăng nhập chưa hợp lệ."
          onRetry={onRetry}
        />
      </section>
    );
  }

  const { kpis, queues, infrastructure } = overview;

  return (
    <section
      aria-labelledby="ai-stats-heading"
      className={compactGrid ? 'flex flex-col gap-4 h-full' : 'space-y-4'}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2
            id="ai-stats-heading"
            className="text-base font-semibold text-foreground"
          >
            Sử dụng tính năng AI (7 ngày gần nhất)
          </h2>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums ${
              infrastructure.isApiKeyConfigured
                ? 'border-success/30 bg-success/10 text-success'
                : 'border-error/30 bg-error/10 text-error'
            }`}
          >
            {infrastructure.isApiKeyConfigured
              ? `${overview.activeFeaturesCount}/${overview.totalFeaturesCount} tính năng đang bật`
              : 'Chưa cấu hình khóa AI'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onNavigateAdminAi}
            className="h-8 px-3 py-1 text-xs gap-1.5 border-border bg-card text-foreground hover:bg-background"
          >
            <span>Quản lý AI</span>
            <ArrowRightIcon className="w-3.5 h-3.5 text-muted" />
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={onNavigateAdminAnalytics}
            className="h-8 px-3 py-1 text-xs gap-1.5 border-border bg-card text-primary hover:bg-secondary/60"
          >
            <span>Báo cáo & Phân tích</span>
            <ArrowRightIcon className="w-3.5 h-3.5 text-primary" />
          </Button>
        </div>
      </div>

      <div className={gridContainerClass}>
        <div className={getCompactCellClass(0)}>
          <p className="text-xs font-medium text-muted">Tổng lượt xử lý AI</p>
          <p className="text-3xl font-bold tracking-tight text-foreground tabular-nums">
            {kpis.totalCalls.toLocaleString('vi-VN')}
          </p>
          <p className="text-xs text-muted tabular-nums">
            {kpis.activeAiUsers.toLocaleString('vi-VN')} người dùng tương tác
            trong 7 ngày
          </p>
        </div>

        <div className={getCompactCellClass(1)}>
          <p className="text-xs font-medium text-muted">Tỷ lệ thành công</p>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
              {kpis.successRatePct !== null ? `${kpis.successRatePct}%` : '—'}
            </p>
            {kpis.errorCalls > 0 && (
              <span className="text-xs font-semibold text-error tabular-nums">
                {kpis.errorCalls} lỗi
              </span>
            )}
          </div>
          <p className="text-xs text-muted tabular-nums">
            Dự phòng:{' '}
            {kpis.fallbackRatePct !== null ? `${kpis.fallbackRatePct}%` : '—'} ·
            Model:{' '}
            <span className="font-mono text-foreground">
              {infrastructure.primaryModel}
            </span>
          </p>
        </div>

        <div className={getCompactCellClass(2)}>
          <p className="text-xs font-medium text-muted">Độ trễ phản hồi TB</p>
          <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
            {formatAiLatency(kpis.avgLatencyMs)}
          </p>
          <p className="text-xs text-muted tabular-nums">
            Ngưỡng P95: {formatAiLatency(kpis.p95LatencyMs)}
          </p>
        </div>

        <div className={getCompactCellClass(3)}>
          <p className="text-xs font-medium text-muted">Hàng đợi AI tồn đọng</p>
          <p
            className={`text-2xl font-bold tracking-tight tabular-nums ${
              queues.pendingAiReviewsCount + queues.failedTaggingPostsCount > 0
                ? 'text-warning'
                : 'text-foreground'
            }`}
          >
            {(
              queues.pendingAiReviewsCount + queues.failedTaggingPostsCount
            ).toLocaleString('vi-VN')}
          </p>
          <p className="text-xs text-muted tabular-nums">
            Chờ duyệt: {queues.pendingAiReviewsCount.toLocaleString('vi-VN')} ·
            Gắn chủ đề lỗi:{' '}
            {queues.failedTaggingPostsCount.toLocaleString('vi-VN')}
          </p>
        </div>
      </div>
    </section>
  );
};
