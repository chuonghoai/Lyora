import React from 'react';
import { Button, ErrorState, formatDateTime, LoadingState } from '@/core';
import {
  formatMs,
  formatUptime,
  getLatencyLoadPct,
  SYSTEM_FINDING_SEVERITY_LABELS,
  SYSTEM_OVERALL_LABELS,
  SYSTEM_SERVICE_META,
  SYSTEM_SERVICE_STATUS_LABELS,
  SYSTEM_SPEED_LABELS,
  type SystemFindingSeverity,
  type SystemHealthAssessment,
  type SystemOverallStatus,
  type SystemServiceHealth,
  type SystemServiceStatus,
} from '@/features/system';
import { RefreshIcon, SparklesIcon } from '../components/AdminIcons';
import type { AdminSettingsController } from './admin-settings.controller';

const OVERALL_CLASSES: Record<SystemOverallStatus, string> = {
  HEALTHY: 'text-success',
  WARNING: 'text-warning',
  CRITICAL: 'text-error',
};

const STATUS_CLASSES: Record<SystemServiceStatus, string> = {
  OPERATIONAL: 'bg-success/10 text-success',
  SLOW: 'bg-warning/10 text-warning',
  DOWN: 'bg-error/10 text-error',
  NOT_CONFIGURED: 'bg-secondary text-foreground',
};

const SEVERITY_CLASSES: Record<SystemFindingSeverity, string> = {
  INFO: 'bg-secondary text-foreground',
  WARNING: 'bg-warning/10 text-warning',
  CRITICAL: 'bg-error/10 text-error',
};

const ServiceRow: React.FC<{ service: SystemServiceHealth }> = ({ service }) => {
  const meta = SYSTEM_SERVICE_META[service.service] ?? {
    label: service.service,
    role: 'Dịch vụ hệ thống',
  };
  const statusClass =
    STATUS_CLASSES[service.status] ?? 'bg-secondary text-foreground';
  const statusLabel =
    SYSTEM_SERVICE_STATUS_LABELS[service.status] ?? service.status;
  const isSlow = service.speed === 'SLOW';

  return (
    <li className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_minmax(0,1.2fr)] lg:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{meta.label}</h3>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusClass}`}
          >
            {statusLabel}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted">{meta.role}</p>
        {service.status !== 'OPERATIONAL' && (
          <p className="mt-1 text-xs text-foreground">{service.message}</p>
        )}
      </div>

      <div>
        <p className="text-xs text-muted">Thời gian kết nối</p>
        <p className="mt-0.5 text-lg font-semibold text-foreground tabular-nums">
          {formatMs(service.connectMs)}
        </p>
      </div>

      <div>
        <p className="text-xs text-muted">Độ trễ phản hồi</p>
        <p className="mt-0.5 text-lg font-semibold text-foreground tabular-nums">
          {formatMs(service.latencyMs)}
        </p>
        {service.sampleCount > 1 && (
          <p className="text-[11px] text-muted tabular-nums">
            {formatMs(service.minLatencyMs)} – {formatMs(service.maxLatencyMs)},{' '}
            {service.sampleCount} lần đo
          </p>
        )}
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-muted">Tốc độ</span>
          <span
            className={`font-semibold ${isSlow ? 'text-warning' : 'text-foreground'}`}
          >
            {service.speed
              ? (SYSTEM_SPEED_LABELS[service.speed] ?? service.speed)
              : '—'}
          </span>
        </div>
        <div
          aria-hidden="true"
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-border"
        >
          <div
            className={`h-full rounded-full ${isSlow ? 'bg-warning' : 'bg-success'}`}
            style={{ width: `${getLatencyLoadPct(service)}%` }}
          />
        </div>
        <p className="mt-1 text-[11px] text-muted tabular-nums">
          Bị coi là chậm từ {formatMs(service.slowThresholdMs)}
        </p>
      </div>
    </li>
  );
};

const AssessmentResult: React.FC<{ assessment: SystemHealthAssessment }> = ({
  assessment,
}) => (
  <div className="space-y-4">
    <div>
      <p
        className={`text-sm font-semibold ${OVERALL_CLASSES[assessment.overallStatus] ?? 'text-foreground'}`}
      >
        {SYSTEM_OVERALL_LABELS[assessment.overallStatus] ??
          assessment.overallStatus}
      </p>
      <p className="mt-1 max-w-prose text-sm leading-relaxed text-foreground">
        {assessment.summary}
      </p>
    </div>
    {assessment.findings.length > 0 && (
      <ul className="divide-y divide-border border-y border-border">
        {assessment.findings.map((finding, index) => (
          <li key={`${finding.service}-${index}`} className="space-y-1 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${SEVERITY_CLASSES[finding.severity] ?? 'bg-secondary text-foreground'}`}
              >
                {SYSTEM_FINDING_SEVERITY_LABELS[finding.severity] ??
                  finding.severity}
              </span>
              <span className="text-xs text-muted">
                {finding.service === 'SYSTEM'
                  ? 'Toàn hệ thống'
                  : (SYSTEM_SERVICE_META[finding.service]?.label ??
                    finding.service)}
              </span>
            </div>
            <p className="text-sm font-medium text-foreground">{finding.title}</p>
            <p className="max-w-prose text-sm text-muted">{finding.detail}</p>
            {finding.recommendation && (
              <p className="max-w-prose text-sm text-foreground">
                <span className="font-medium">Nên làm:</span>{' '}
                {finding.recommendation}
              </p>
            )}
          </li>
        ))}
      </ul>
    )}
    <p className="text-xs text-muted">
      Đánh giá lúc {formatDateTime(assessment.assessedAt)}
      {assessment.modelName ? ` bằng ${assessment.modelName}` : ''}. AI có thể
      nhầm, hãy đối chiếu với số đo phía trên.
    </p>
  </div>
);

export const SystemHealthTab: React.FC<{
  controller: AdminSettingsController;
}> = ({ controller }) => {
  const report = controller.healthReport;
  const showAssessment =
    controller.isAssessing ||
    controller.assessment !== null ||
    controller.assessmentError !== null;

  return (
    <div className="space-y-5">
      <section
        aria-label="Kết nối dịch vụ"
        className="overflow-hidden rounded-xl border border-border bg-card"
      >
        <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              className={`text-base font-semibold ${report ? (OVERALL_CLASSES[report.overallStatus] ?? 'text-foreground') : 'text-foreground'}`}
            >
              {report
                ? (SYSTEM_OVERALL_LABELS[report.overallStatus] ??
                  report.overallStatus)
                : 'Tình trạng kết nối'}
            </h2>
            {report && (
              <p className="mt-0.5 text-xs text-muted tabular-nums">
                Đo lúc {formatDateTime(report.checkedAt)} · Máy chủ chạy{' '}
                {formatUptime(report.uptimeSeconds)} · Bộ nhớ{' '}
                {report.memoryUsedMb.toLocaleString('vi-VN')} MB
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={controller.handleRefreshHealth}
              disabled={controller.isHealthFetching || controller.isAssessing}
              className="h-9 gap-1.5 px-3 text-xs"
            >
              <RefreshIcon
                className={`h-3.5 w-3.5 ${controller.isHealthFetching ? 'animate-spin motion-reduce:animate-none' : ''}`}
              />
              <span>{controller.isHealthFetching ? 'Đang đo' : 'Đo lại'}</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={controller.handleAssessHealth}
              isLoading={controller.isAssessing}
              className="h-9 gap-1.5 px-3 text-xs"
            >
              {!controller.isAssessing && (
                <SparklesIcon className="h-3.5 w-3.5" />
              )}
              <span>AI đánh giá</span>
            </Button>
          </div>
        </div>

        {report ? (
          <ul className="divide-y divide-border">
            {report.services.map((service) => (
              <ServiceRow key={service.service} service={service} />
            ))}
          </ul>
        ) : controller.isHealthError ? (
          <div className="p-5">
            <ErrorState
              compact
              title="Không thể đo tình trạng hệ thống"
              description="Vui lòng thử lại sau ít phút."
              onRetry={controller.handleRefreshHealth}
            />
          </div>
        ) : (
          <div className="p-5">
            <LoadingState label="Đang đo kết nối tới các dịch vụ..." />
          </div>
        )}
      </section>

      {report && controller.isHealthError && (
        <p role="alert" className="text-xs text-error">
          Lần đo mới nhất không thành công, số liệu trên là của lần đo trước.
        </p>
      )}

      {showAssessment && (
        <section
          aria-label="Kết quả AI đánh giá"
          aria-live="polite"
          aria-busy={controller.isAssessing}
          className="rounded-xl border border-border bg-card p-5"
        >
          <h2 className="mb-3 text-base font-semibold text-foreground">
            AI đánh giá hệ thống
          </h2>
          {controller.isAssessing ? (
            <LoadingState
              compact
              label="AI đang đo lại các dịch vụ và phân tích..."
            />
          ) : controller.assessmentError ? (
            <ErrorState
              compact
              title="Chưa thể đánh giá"
              description={controller.assessmentError}
              onRetry={controller.handleAssessHealth}
            />
          ) : controller.assessment ? (
            <AssessmentResult assessment={controller.assessment} />
          ) : null}
        </section>
      )}
    </div>
  );
};
