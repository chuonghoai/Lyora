import React, { useMemo, useState } from 'react';
import { ErrorState, formatDateTime } from '@/core';
import type {
  AdminPlatformActivity,
  PlatformActivityHourlyPoint,
} from '@/features/system';
import { ActivityIcon } from './AdminIcons';

export type PlatformActivityChartMetric = 'concurrent' | 'requests';

export interface PlatformActivitySectionProps {
  activity: AdminPlatformActivity | null;
  isLoading: boolean;
  isError: boolean;
  metric: PlatformActivityChartMetric;
  onChangeMetric: (metric: PlatformActivityChartMetric) => void;
  onRetry: () => void;
}

function computeNiceTicks(maxValue: number, tickCount = 4): number[] {
  if (!Number.isFinite(maxValue) || maxValue <= 0) {
    return [0, 1, 2, 3, 4];
  }
  const rawStep = maxValue / tickCount;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const residual = rawStep / magnitude;
  const niceResidual =
    residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10;
  const step = Math.max(1, Math.ceil(niceResidual * magnitude));
  const ticks: number[] = [];
  for (let i = 0; i <= tickCount; i += 1) {
    ticks.push(i * step);
  }
  if (ticks[ticks.length - 1] < maxValue) {
    ticks.push((tickCount + 1) * step);
  }
  return ticks;
}

function formatViDateFromKey(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export const PlatformActivitySection: React.FC<PlatformActivitySectionProps> = ({
  activity,
  isLoading,
  isError,
  metric,
  onChangeMetric,
  onRetry,
}) => {
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  const series = activity?.hourlySeries ?? [];

  const { values, ticks, maxY } = useMemo(() => {
    const vals = series.map((pt) =>
      metric === 'concurrent'
        ? pt.peakConcurrentUsers
        : pt.totalRequests + pt.realtimeEvents,
    );
    const maxVal = vals.length > 0 ? Math.max(...vals, 0) : 0;
    const computedTicks = computeNiceTicks(maxVal, 4);
    const top = computedTicks[computedTicks.length - 1] || 4;
    return {
      values: vals,
      ticks: computedTicks,
      maxY: top,
    };
  }, [series, metric]);

  const activePoint: PlatformActivityHourlyPoint | null = useMemo(() => {
    if (hoveredHour !== null) {
      return series.find((pt) => pt.hour === hoveredHour) ?? null;
    }
    return series.find((pt) => pt.isCurrentHour) ?? null;
  }, [hoveredHour, series]);

  if (isLoading) {
    return (
      <section aria-label="Đang tải hoạt động nền tảng" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="h-5 w-48 rounded bg-secondary/50 animate-pulse" />
          <div className="h-7 w-52 rounded bg-border/70 animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-border bg-card divide-y sm:divide-y-0 sm:divide-x divide-border">
          {[0, 1, 2, 3].map((slot) => (
            <div key={slot} className="p-5 space-y-2.5 animate-pulse">
              <div className="h-3.5 w-32 rounded-lg bg-secondary/50" />
              <div className="h-8 w-20 rounded-lg bg-secondary/50" />
              <div className="h-3 w-40 rounded-lg bg-border/70" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="h-52 w-full rounded-lg bg-background animate-pulse" />
        </div>
      </section>
    );
  }

  if (isError || !activity) {
    return (
      <section aria-labelledby="platform-activity-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="platform-activity-heading"
            className="text-base font-semibold text-foreground"
          >
            Hoạt động nền tảng
          </h2>
        </div>

        <ErrorState
          compact
          title="Không thể tải dữ liệu hoạt động nền tảng"
          description="Kết nối tới API giám sát lưu lượng đồng thời của máy chủ đang gặp gián đoạn."
          onRetry={onRetry}
        />
      </section>
    );
  }

  const { current, todaySummary } = activity;
  const totalInteractionsToday =
    todaySummary.totalRequestsToday + todaySummary.totalRealtimeEventsToday;

  const width = 760;
  const height = 216;
  const padLeft = 44;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const slotWidth = plotW / 24;
  const barWidth = Math.max(10, Math.min(20, slotWidth - 6));

  const getY = (val: number): number => {
    if (maxY <= 0) return padTop + plotH;
    const clamped = Math.max(0, Math.min(maxY, val));
    return padTop + plotH - (clamped / maxY) * plotH;
  };

  return (
    <section aria-labelledby="platform-activity-heading" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-primary">
            <ActivityIcon className="w-4 h-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="platform-activity-heading"
                className="text-base font-semibold text-foreground"
              >
                Hoạt động nền tảng
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-success" />
                Đang theo dõi trực tiếp
              </span>
            </div>
            <p className="text-xs text-muted mt-0.5 tabular-nums">
              Ngày {formatViDateFromKey(activity.date)} (GMT+7) · Cập nhật lúc{' '}
              {formatDateTime(activity.sampledAt)}
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Chọn chỉ số biểu đồ hoạt động máy chủ"
          className="inline-flex self-start sm:self-auto rounded-lg border border-border bg-card p-1 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={metric === 'concurrent'}
            onClick={() => onChangeMetric('concurrent')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              metric === 'concurrent'
                ? 'bg-secondary text-primary-active font-semibold'
                : 'text-muted hover:text-foreground'
            }`}
          >
            Đồng thời cao nhất
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={metric === 'requests'}
            onClick={() => onChangeMetric('requests')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              metric === 'requests'
                ? 'bg-secondary text-primary-active font-semibold'
                : 'text-muted hover:text-foreground'
            }`}
          >
            Lưu lượng tương tác
          </button>
        </div>
      </div>

      {/* 4-Cell Divided KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-border bg-card divide-y sm:divide-y-0 sm:divide-x divide-border">
        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-muted">
            Đang truy cập đồng thời
          </p>
          <div className="flex items-baseline gap-2">
            <p className="text-3xl font-bold tracking-tight text-primary tabular-nums">
              {current.concurrentUsers.toLocaleString('vi-VN')}
            </p>
            <span className="text-xs text-muted tabular-nums">
              người · {current.concurrentConnections.toLocaleString('vi-VN')}{' '}
              kết nối
            </span>
          </div>
          <p className="text-xs text-muted tabular-nums">
            Thành viên: {current.onlineClients.toLocaleString('vi-VN')} · Quản
            trị: {current.onlineAdmins.toLocaleString('vi-VN')}
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-muted">
            Đỉnh đồng thời trong ngày
          </p>
          <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
            {todaySummary.peakConcurrentUsers.toLocaleString('vi-VN')}
          </p>
          <p className="text-xs text-muted tabular-nums">
            {todaySummary.peakConcurrentHour !== null
              ? `Đạt đỉnh lúc ${String(todaySummary.peakConcurrentHour).padStart(2, '0')}:00`
              : 'Chưa ghi nhận phiên kết nối đồng thời'}
          </p>
        </div>

        <div className="p-5 space-y-1.5 sm:border-t xl:border-t-0 border-border">
          <p className="text-xs font-medium text-muted">
            Lưu lượng tương tác hôm nay
          </p>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
              {totalInteractionsToday.toLocaleString('vi-VN')}
            </p>
            {current.inFlightHttpRequests > 0 && (
              <span className="text-xs font-medium text-info tabular-nums">
                {current.inFlightHttpRequests} đang xử lý
              </span>
            )}
          </div>
          <p className="text-xs text-muted tabular-nums">
            API: {todaySummary.totalRequestsToday.toLocaleString('vi-VN')} ·
            Thời gian thực:{' '}
            {todaySummary.totalRealtimeEventsToday.toLocaleString('vi-VN')}
          </p>
        </div>

        <div className="p-5 space-y-1.5 sm:border-t xl:border-t-0 border-border">
          <p className="text-xs font-medium text-muted">
            Tài khoản tương tác trong ngày
          </p>
          <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
            {todaySummary.uniqueActiveUsersToday.toLocaleString('vi-VN')}
          </p>
          <p className="text-xs text-muted tabular-nums">
            Trung bình:{' '}
            {todaySummary.avgRequestsPerActiveHour.toLocaleString('vi-VN')}{' '}
            lượt/giờ hoạt động
          </p>
        </div>
      </div>

      {/* 24-Hour Server Activity Bar Chart */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {metric === 'concurrent'
                ? 'Nhịp truy cập đồng thời theo 24 khung giờ'
                : 'Nhịp lưu lượng tương tác máy chủ theo 24 khung giờ'}
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Di chuột vào từng cột giờ để xem chi tiết số người đồng thời, phiên
              kết nối và lưu lượng tương tác.
            </p>
          </div>

          {activePoint && (
            <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs tabular-nums">
              <span className="font-semibold text-foreground">
                Khung {activePoint.label}
                {activePoint.isCurrentHour ? ' (Hiện tại)' : ''}
              </span>
              <span className="text-muted">
                Đỉnh đồng thời:{' '}
                <strong className="text-primary">
                  {activePoint.peakConcurrentUsers.toLocaleString('vi-VN')}
                </strong>
              </span>
              <span className="text-muted">
                Tương tác:{' '}
                <strong className="text-foreground">
                  {(
                    activePoint.totalRequests + activePoint.realtimeEvents
                  ).toLocaleString('vi-VN')}
                </strong>
              </span>
            </div>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            role="img"
            aria-label="Biểu đồ hoạt động máy chủ theo 24 giờ trong ngày"
            viewBox={`0 0 ${width} ${height}`}
            className="w-full min-w-[540px] h-auto block select-none"
            onMouseLeave={() => setHoveredHour(null)}
          >
            {ticks.map((tick) => {
              const y = getY(tick);
              const isBaseline = tick === 0;
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="var(--bd)"
                    strokeWidth={isBaseline ? 1.5 : 1}
                    strokeDasharray={isBaseline ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="var(--mut)"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {tick.toLocaleString('vi-VN')}
                  </text>
                </g>
              );
            })}

            {series.map((pt, idx) => {
              const val = values[idx] ?? 0;
              const xCenter = padLeft + slotWidth * idx + slotWidth / 2;
              const x = xCenter - barWidth / 2;
              const yVal = getY(val);
              const barHeight = Math.max(
                val > 0 ? 4 : pt.isFutureHour ? 2 : 3,
                padTop + plotH - yVal,
              );
              const barY = padTop + plotH - barHeight;
              const isHovered = hoveredHour === pt.hour;
              const showLabel =
                pt.hour % 3 === 0 || pt.hour === 23 || pt.isCurrentHour;

              const fill = pt.isFutureHour
                ? 'var(--bd)'
                : val === 0
                  ? 'var(--bd)'
                  : pt.isCurrentHour || isHovered
                    ? 'var(--pri)'
                    : 'var(--sec2)';

              return (
                <g
                  key={pt.hour}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredHour(pt.hour)}
                >
                  <rect
                    x={padLeft + slotWidth * idx}
                    y={padTop}
                    width={slotWidth}
                    height={plotH}
                    fill="transparent"
                  />
                  <rect
                    x={x}
                    y={barY}
                    width={barWidth}
                    height={barHeight}
                    rx={4}
                    fill={fill}
                  />
                  {pt.isCurrentHour && (
                    <circle
                      cx={xCenter}
                      cy={Math.max(padTop + 4, barY - 6)}
                      r={3}
                      fill="var(--pri)"
                    />
                  )}
                  {showLabel && (
                    <text
                      x={xCenter}
                      y={height - 8}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight={pt.isCurrentHour ? '600' : '400'}
                      fill={pt.isCurrentHour ? 'var(--pri)' : 'var(--mut)'}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {String(pt.hour).padStart(2, '0')}h
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </section>
  );
};
