import React from 'react';
import { Button, EmptyState, ErrorState, formatDateTime } from '@/core';
import {
  AI_ACTOR_ROLE_LABELS,
  AI_FEATURE_LABELS,
  AI_USAGE_STATUS_LABELS,
  formatAiLatency,
  getAiCategoryLabel,
  getAiErrorCodeLabel,
  getAiFeatureLabel,
  getAiToneLabel,
  getAiUsageStatusLabel,
  type AdminAiLogFeatureFilter,
  type AdminAiLogStatusFilter,
  type AdminAiUsageLogItem,
  type AiUsageStatus,
} from '@/features/admin-ai';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DownloadIcon,
  SearchIcon,
} from '../components/AdminIcons';
import type { AdminAnalyticsController } from './admin-analytics.controller';

export interface AdminAnalyticsReportsTabProps {
  controller: AdminAnalyticsController;
}

const LOG_STATUS_BADGE_CLASSES: Record<AiUsageStatus, string> = {
  SUCCESS: 'border-success/30 bg-success/10 text-success',
  STOPPED: 'border-border bg-background text-foreground',
  BLOCKED_SAFETY: 'border-warning/35 bg-warning/10 text-warning',
  RATE_LIMITED: 'border-warning/35 bg-warning/10 text-warning',
  TIMEOUT: 'border-error/30 bg-error/10 text-error',
  ERROR: 'border-error/30 bg-error/10 text-error',
};

function summarizeLogMetadata(item: AdminAiUsageLogItem): string {
  const m = item.metadata ?? {};
  if (item.feature === 'POST_SUGGESTION' && typeof m.tone === 'string') {
    const mediaPart = m.hasMedia === true ? ' · Có tệp đính kèm' : '';
    return `Giọng điệu: ${getAiToneLabel(m.tone)}${mediaPart}`;
  }
  if (item.feature === 'POST_MODERATION') {
    if (m.allowed === true) {
      return m.isTechnicalFallback === true
        ? 'Cho qua (FAIL_OPEN)'
        : 'Đạt tiêu chuẩn';
    }
    if (Array.isArray(m.categories) && m.categories.length > 0) {
      return `Chặn: ${getAiCategoryLabel(String(m.categories[0]))}`;
    }
    return 'Tạm chặn kiểm duyệt';
  }
  if (item.feature === 'POST_TAGGING' && typeof m.batchSize === 'number') {
    const tagged = typeof m.taggedCount === 'number' ? m.taggedCount : 0;
    return `Lô ${m.batchSize} bài · Gắn xong ${tagged}`;
  }
  if (item.feature === 'AI_CHAT' && typeof m.messageType === 'string') {
    return `Đầu vào: ${m.messageType}`;
  }
  if (item.errorCode) {
    return getAiErrorCodeLabel(item.errorCode);
  }
  return '—';
}

export const AdminAnalyticsReportsTab: React.FC<
  AdminAnalyticsReportsTabProps
> = ({ controller }) => {
  const summary = controller.reportSummary;
  const logsMeta = controller.logsMeta;

  return (
    <div className="space-y-5">
      {/* Khối 1: Báo cáo tổng hợp định kỳ & Xuất CSV */}
      <section
        aria-labelledby="ai-report-summary-heading"
        className="rounded-xl border border-border bg-card overflow-hidden"
      >
        <div className="p-5 border-b border-border flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2
              id="ai-report-summary-heading"
              className="text-sm font-semibold text-foreground"
            >
              Báo cáo tổng hợp vận hành AI theo ngày
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Số liệu tổng hợp theo từng ngày và từng tính năng AI trong khung
              thời gian đang chọn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              isLoading={controller.isExportingCsv}
              onClick={() => void controller.handleExportCsv('summary')}
              className="h-9 px-3 py-1.5 text-xs gap-1.5"
            >
              {!controller.isExportingCsv && (
                <DownloadIcon className="w-3.5 h-3.5 text-muted" />
              )}
              <span>Xuất báo cáo tổng hợp (CSV)</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              isLoading={controller.isExportingCsv}
              onClick={() => void controller.handleExportCsv('logs')}
              className="h-9 px-3 py-1.5 text-xs gap-1.5"
            >
              {!controller.isExportingCsv && (
                <DownloadIcon className="w-3.5 h-3.5" />
              )}
              <span>Xuất nhật ký chi tiết (CSV)</span>
            </Button>
          </div>
        </div>

        {controller.isReportSummaryLoading ? (
          <div className="p-5 space-y-2.5 animate-pulse">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="h-10 rounded-lg bg-border/70" />
            ))}
          </div>
        ) : controller.isReportSummaryError ? (
          <div className="p-5">
            <ErrorState
              compact
              title="Không thể tải bảng báo cáo tổng hợp"
              description="Vui lòng thử tải lại bảng tổng hợp vận hành AI."
              onRetry={controller.handleRetryReports}
            />
          </div>
        ) : !summary || summary.rows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              compact
              title="Chưa có dòng báo cáo nào trong khoảng thời gian này"
              description="Các bản ghi tổng hợp theo ngày sẽ tự động xuất hiện ngay khi hệ thống phát sinh lượt gọi AI."
            />
          </div>
        ) : (
          <>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-border bg-background/50 text-muted">
                  <th className="py-2.5 px-5 text-left font-medium">Ngày</th>
                  <th className="py-2.5 px-3 text-left font-medium">
                    Tính năng AI
                  </th>
                  <th className="py-2.5 px-3 text-right font-medium">
                    Tổng lượt
                  </th>
                  <th className="py-2.5 px-3 text-right font-medium">
                    Thành công
                  </th>
                  <th className="py-2.5 px-3 text-right font-medium">
                    Tỷ lệ đạt
                  </th>
                  <th className="py-2.5 px-3 text-right font-medium">Lỗi</th>
                  <th className="py-2.5 px-3 text-right font-medium">
                    Dự phòng
                  </th>
                  <th className="py-2.5 px-3 text-right font-medium">
                    Độ trễ TB
                  </th>
                  <th className="py-2.5 px-5 text-right font-medium">
                    Tổng token
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {summary.rows.slice(0, 30).map((row) => (
                  <tr
                    key={`${row.date}-${row.feature}`}
                    className="hover:bg-background/50 transition-colors"
                  >
                    <td className="py-3 px-5 font-mono text-foreground tabular-nums whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="py-3 px-3 font-medium text-foreground">
                      {getAiFeatureLabel(row.feature)}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-foreground tabular-nums">
                      {row.totalCalls.toLocaleString('vi-VN')}
                    </td>
                    <td className="py-3 px-3 text-right text-foreground tabular-nums">
                      {row.successCalls.toLocaleString('vi-VN')}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <span
                        className={
                          row.successRatePct !== null &&
                          row.successRatePct < 95
                            ? 'font-medium text-warning'
                            : 'text-success font-medium'
                        }
                      >
                        {row.successRatePct !== null
                          ? `${row.successRatePct.toFixed(1)}%`
                          : '—'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <span
                        className={
                          row.errorCalls > 0
                            ? 'font-semibold text-error'
                            : 'text-muted'
                        }
                      >
                        {row.errorCalls.toLocaleString('vi-VN')}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-muted tabular-nums">
                      {row.fallbackCalls.toLocaleString('vi-VN')}
                    </td>
                    <td className="py-3 px-3 text-right text-muted tabular-nums whitespace-nowrap">
                      {formatAiLatency(row.avgLatencyMs)}
                    </td>
                    <td className="py-3 px-5 text-right text-muted tabular-nums">
                      {row.totalTokens !== null
                        ? row.totalTokens.toLocaleString('vi-VN')
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border bg-background/60 font-semibold text-foreground">
                  <td colSpan={2} className="py-3 px-5">
                    Tổng cộng ({summary.rows.length} dòng)
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    {summary.totals.totalCalls.toLocaleString('vi-VN')}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    {summary.totals.successCalls.toLocaleString('vi-VN')}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    {summary.totals.successRatePct !== null
                      ? `${summary.totals.successRatePct.toFixed(1)}%`
                      : '—'}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    {summary.totals.errorCalls.toLocaleString('vi-VN')}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    {summary.totals.fallbackCalls.toLocaleString('vi-VN')}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                    {formatAiLatency(summary.totals.avgLatencyMs)}
                  </td>
                  <td className="py-3 px-5 text-right tabular-nums">
                    {summary.totals.totalTokens !== null
                      ? summary.totals.totalTokens.toLocaleString('vi-VN')
                      : '—'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Mobile Summary Cards */}
          <ul className="md:hidden divide-y divide-border">
            {summary.rows.slice(0, 30).map((row) => (
              <li key={`${row.date}-${row.feature}`} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">
                      {getAiFeatureLabel(row.feature)}
                    </p>
                    <p className="font-mono text-[11px] text-muted tabular-nums">
                      {row.date}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      row.successRatePct !== null && row.successRatePct < 95
                        ? 'bg-warning/10 text-warning'
                        : 'bg-success/10 text-success'
                    }`}
                  >
                    {row.successRatePct !== null
                      ? `Đạt ${row.successRatePct.toFixed(1)}%`
                      : '—'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-background/50 p-2.5 text-[11px] tabular-nums">
                  <div>
                    <p className="text-muted">Tổng lượt</p>
                    <p className="font-semibold text-foreground">
                      {row.totalCalls.toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted">Thành công</p>
                    <p className="font-semibold text-foreground">
                      {row.successCalls.toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted">Lỗi</p>
                    <p className={row.errorCalls > 0 ? 'font-semibold text-error' : 'font-semibold text-muted'}>
                      {row.errorCalls.toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted">Dự phòng</p>
                    <p className="font-medium text-foreground">
                      {row.fallbackCalls.toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted">Độ trễ TB</p>
                    <p className="font-medium text-foreground">
                      {formatAiLatency(row.avgLatencyMs)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted">Token</p>
                    <p className="font-medium text-foreground">
                      {row.totalTokens !== null ? row.totalTokens.toLocaleString('vi-VN') : '—'}
                    </p>
                  </div>
                </div>
              </li>
            ))}
            <li className="p-4 bg-background/60 space-y-2 text-xs">
              <p className="font-semibold text-foreground">
                Tổng cộng ({summary.rows.length} dòng)
              </p>
              <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                <div>
                  <p className="text-muted">Tổng lượt</p>
                  <p className="font-semibold text-foreground">
                    {summary.totals.totalCalls.toLocaleString('vi-VN')}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Thành công</p>
                  <p className="font-semibold text-foreground">
                    {summary.totals.successCalls.toLocaleString('vi-VN')}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Tỷ lệ đạt</p>
                  <p className="font-semibold text-foreground">
                    {summary.totals.successRatePct !== null
                      ? `${summary.totals.successRatePct.toFixed(1)}%`
                      : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Lỗi</p>
                  <p className="font-semibold text-foreground">
                    {summary.totals.errorCalls.toLocaleString('vi-VN')}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Độ trễ TB</p>
                  <p className="font-semibold text-foreground">
                    {formatAiLatency(summary.totals.avgLatencyMs)}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Token</p>
                  <p className="font-semibold text-foreground">
                    {summary.totals.totalTokens !== null
                      ? summary.totals.totalTokens.toLocaleString('vi-VN')
                      : '—'}
                  </p>
                </div>
              </div>
            </li>
          </ul>
          </>
        )}
      </section>

      {/* Khối 2: Nhật ký kỹ thuật vận hành AI (có lọc & phân trang) */}
      <section
        aria-labelledby="ai-logs-heading"
        className="rounded-xl border border-border bg-card overflow-hidden"
      >
        <div className="p-5 border-b border-border space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2
                id="ai-logs-heading"
                className="text-sm font-semibold text-foreground"
              >
                Nhật ký vận hành AI
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Chỉ ghi nhận thông số kỹ thuật (tính năng, mô hình, độ trễ,
                trạng thái) — tuyệt đối không lưu nội dung riêng tư người dùng.
              </p>
            </div>
            {logsMeta && (
              <span className="text-xs text-muted tabular-nums">
                Tổng cộng {logsMeta.totalItems.toLocaleString('vi-VN')} bản ghi
              </span>
            )}
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
            <div className="relative flex-1">
              <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={controller.logSearchQuery}
                onChange={controller.handleLogSearchChange}
                placeholder="Tìm theo tên, email người thực hiện, tên model hoặc mã lỗi..."
                aria-label="Tìm kiếm nhật ký AI"
                className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-8 text-base md:text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              {controller.logSearchQuery && (
                <button
                  type="button"
                  onClick={controller.handleClearLogSearch}
                  aria-label="Xóa từ khóa tìm nhật ký"
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:text-foreground cursor-pointer"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Lọc nhật ký theo tính năng AI"
                value={controller.logFeatureFilter}
                onChange={(e) =>
                  controller.handleLogFeatureFilterChange(
                    e.target.value as AdminAiLogFeatureFilter,
                  )
                }
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground cursor-pointer focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="ALL">Mọi tính năng AI</option>
                {Object.entries(AI_FEATURE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Lọc nhật ký theo trạng thái"
                value={controller.logStatusFilter}
                onChange={(e) =>
                  controller.handleLogStatusFilterChange(
                    e.target.value as AdminAiLogStatusFilter,
                  )
                }
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground cursor-pointer focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="ALL">Mọi trạng thái</option>
                {Object.entries(AI_USAGE_STATUS_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>

              {controller.hasActiveLogFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={controller.handleResetLogFilters}
                  className="h-9 px-2.5 py-1 text-xs"
                >
                  Đặt lại
                </Button>
              )}
            </div>
          </div>
        </div>

        {controller.isLogsLoading ? (
          <div className="p-5 space-y-2.5 animate-pulse">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="h-12 rounded-lg bg-border/70" />
            ))}
          </div>
        ) : controller.isLogsError ? (
          <div className="p-5">
            <ErrorState
              compact
              title="Không thể tải nhật ký vận hành AI"
              description="Vui lòng thử tải lại nhật ký."
              onRetry={controller.handleRetryReports}
            />
          </div>
        ) : controller.logs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              compact
              title={
                controller.hasActiveLogFilters
                  ? 'Không tìm thấy bản ghi nhật ký phù hợp'
                  : 'Chưa có nhật ký vận hành AI'
              }
              description={
                controller.hasActiveLogFilters
                  ? 'Thử thay đổi bộ lọc tính năng, trạng thái hoặc từ khóa tìm kiếm.'
                  : 'Nhật ký sẽ tự động ghi nhận khi có tương tác Trợ lý AI, kiểm duyệt, gợi ý bài viết hoặc gắn chủ đề.'
              }
              action={
                controller.hasActiveLogFilters
                  ? {
                      label: 'Đặt lại bộ lọc',
                      onClick: controller.handleResetLogFilters,
                      variant: 'outline',
                    }
                  : undefined
              }
            />
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border bg-background/50 text-muted">
                    <th className="py-2.5 px-5 text-left font-medium">
                      Thời gian
                    </th>
                    <th className="py-2.5 px-3 text-left font-medium">
                      Tính năng
                    </th>
                    <th className="py-2.5 px-3 text-left font-medium">
                      Tác nhân
                    </th>
                    <th className="py-2.5 px-3 text-left font-medium">
                      Mô hình
                    </th>
                    <th className="py-2.5 px-3 text-left font-medium">
                      Trạng thái
                    </th>
                    <th className="py-2.5 px-3 text-left font-medium">
                      Chi tiết kỹ thuật
                    </th>
                    <th className="py-2.5 px-5 text-right font-medium">
                      Độ trễ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {controller.logs.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-background/50 transition-colors"
                    >
                      <td className="py-3 px-5 text-muted tabular-nums whitespace-nowrap">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="py-3 px-3 font-medium text-foreground whitespace-nowrap">
                        {getAiFeatureLabel(item.feature)}
                      </td>
                      <td className="py-3 px-3">
                        {item.user ? (
                          <div className="min-w-0">
                            <p className="font-medium text-foreground truncate max-w-[180px]">
                              {item.user.fullName}
                            </p>
                            <p className="text-[11px] text-muted truncate max-w-[180px]">
                              {item.user.email}
                            </p>
                          </div>
                        ) : (
                          <span className="text-muted">
                            {item.actorRole
                              ? AI_ACTOR_ROLE_LABELS[item.actorRole]
                              : 'Hệ thống'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] text-foreground">
                            {item.modelName ?? '—'}
                          </span>
                          {item.isFallback && (
                            <span className="rounded-full border border-warning/35 bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium text-warning">
                              Dự phòng
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${LOG_STATUS_BADGE_CLASSES[item.status]}`}
                        >
                          {getAiUsageStatusLabel(item.status)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-muted max-w-[220px] truncate">
                        {summarizeLogMetadata(item)}
                      </td>
                      <td className="py-3 px-5 text-right font-medium text-foreground tabular-nums whitespace-nowrap">
                        {formatAiLatency(item.latencyMs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Detailed Logs Cards */}
            <ul className="md:hidden divide-y divide-border">
              {controller.logs.map((item) => (
                <li key={item.id} className="p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">
                        {getAiFeatureLabel(item.feature)}
                      </p>
                      <p className="text-[11px] text-muted tabular-nums">
                        {formatDateTime(item.createdAt)} · {formatAiLatency(item.latencyMs)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${LOG_STATUS_BADGE_CLASSES[item.status]}`}
                    >
                      {getAiUsageStatusLabel(item.status)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                    <span>
                      Tác nhân:{' '}
                      <strong className="font-medium text-foreground">
                        {item.user
                          ? item.user.fullName
                          : item.actorRole
                            ? AI_ACTOR_ROLE_LABELS[item.actorRole]
                            : 'Hệ thống'}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      Mô hình:{' '}
                      <span className="font-mono text-foreground">
                        {item.modelName ?? '—'}
                      </span>
                      {item.isFallback && (
                        <span className="rounded-full border border-warning/35 bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium text-warning">
                          Dự phòng
                        </span>
                      )}
                    </span>
                  </div>

                  <p className="rounded-lg border border-border bg-background/50 px-2.5 py-1.5 text-[11px] text-muted break-words">
                    {summarizeLogMetadata(item)}
                  </p>
                </li>
              ))}
            </ul>

            {logsMeta && logsMeta.totalPages > 1 && (
              <div className="px-5 py-3 border-t border-border bg-background/30 flex items-center justify-between gap-3 text-xs">
                <span className="text-muted tabular-nums">
                  Trang {logsMeta.page} / {logsMeta.totalPages} ·{' '}
                  {logsMeta.totalItems.toLocaleString('vi-VN')} bản ghi
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={logsMeta.page <= 1 || controller.isLogsFetching}
                    onClick={() =>
                      controller.handleLogPageChange(logsMeta.page - 1)
                    }
                    className="h-8 px-2.5 py-1 text-xs gap-1"
                  >
                    <ChevronLeftIcon className="w-3.5 h-3.5" />
                    <span>Trước</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={
                      logsMeta.page >= logsMeta.totalPages ||
                      controller.isLogsFetching
                    }
                    onClick={() =>
                      controller.handleLogPageChange(logsMeta.page + 1)
                    }
                    className="h-8 px-2.5 py-1 text-xs gap-1"
                  >
                    <span>Sau</span>
                    <ChevronRightIcon className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
