import React, { useMemo, useState } from 'react';
import {
  formatAiLatency,
  formatShortViDate,
  type AdminAiDailySeriesPoint,
} from '@/features/admin-ai';
import type { AdminAnalyticsTrendMetric } from './admin-analytics.controller';

/**
 * Tính các mốc chia trục Y tròn đẹp, luôn bắt đầu từ 0 và cao hơn giá trị lớn nhất.
 */
export function computeNiceTicks(maxValue: number, tickCount = 4): number[] {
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
  if (ticks[ticks.length - 1] <= maxValue) {
    ticks.push((tickCount + 1) * step);
  }
  return ticks;
}

export interface AiUsageTrendChartProps {
  series: AdminAiDailySeriesPoint[];
  metric: AdminAnalyticsTrendMetric;
}

export const AiUsageTrendChart: React.FC<AiUsageTrendChartProps> = ({
  series,
  metric,
}) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const width = 680;
  const height = 228;
  const padLeft = 52;
  const padRight = 16;
  const padTop = 14;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { values, ticks, maxY, xLabelIndices } = useMemo(() => {
    const vals = series.map((pt) =>
      metric === 'calls' ? pt.totalCalls : (pt.avgLatencyMs ?? 0),
    );
    const maxVal = vals.length > 0 ? Math.max(...vals, 0) : 0;
    const computedTicks = computeNiceTicks(maxVal, 4);
    const top = computedTicks[computedTicks.length - 1] || 4;

    const count = series.length;
    const labelIdx = new Set<number>();
    if (count > 0) {
      const targetLabels = Math.min(count, 6);
      if (count <= 7) {
        for (let i = 0; i < count; i += 1) labelIdx.add(i);
      } else {
        const step = Math.max(1, Math.floor((count - 1) / (targetLabels - 1)));
        for (let i = 0; i < count; i += step) labelIdx.add(i);
        labelIdx.add(count - 1);
      }
    }

    return {
      values: vals,
      ticks: computedTicks,
      maxY: top,
      xLabelIndices: labelIdx,
    };
  }, [series, metric]);

  const getX = (index: number): number => {
    if (series.length <= 1) return padLeft + plotW / 2;
    return padLeft + (index / (series.length - 1)) * plotW;
  };

  const getY = (val: number): number => {
    if (maxY <= 0) return padTop + plotH;
    const clamped = Math.max(0, Math.min(maxY, val));
    return padTop + plotH - (clamped / maxY) * plotH;
  };

  const linePoints = series
    .map((_, idx) => `${getX(idx).toFixed(1)},${getY(values[idx]).toFixed(1)}`)
    .join(' ');

  const areaPath =
    series.length > 1
      ? `M ${getX(0).toFixed(1)},${(padTop + plotH).toFixed(1)} ` +
        series
          .map(
            (_, idx) =>
              `L ${getX(idx).toFixed(1)},${getY(values[idx]).toFixed(1)}`,
          )
          .join(' ') +
        ` L ${getX(series.length - 1).toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : '';

  const activePoint =
    hoveredIndex !== null && series[hoveredIndex] ? series[hoveredIndex] : null;
  const hasAnyError = series.some((pt) => pt.errorCalls > 0);
  const allZero = values.every((v) => v === 0);

  return (
    <div className="space-y-2.5">
      <div className="relative w-full">
        <svg
          role="img"
          aria-label={
            metric === 'calls'
              ? 'Biểu đồ đường xu hướng lượt gọi AI theo ngày'
              : 'Biểu đồ đường độ trễ phản hồi AI trung bình theo ngày'
          }
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none overflow-visible"
          onMouseLeave={() => setHoveredIndex(null)}
        >
          {/* Đường lưới ngang & nhãn trục Y */}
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
                  {metric === 'latency'
                    ? tick >= 1000
                      ? `${(tick / 1000).toFixed(1)}s`
                      : `${tick}ms`
                    : tick.toLocaleString('vi-VN')}
                </text>
              </g>
            );
          })}

          {/* Vùng phủ phẳng 8% dưới đường dữ liệu */}
          {areaPath && !allZero && (
            <path d={areaPath} fill="var(--pri)" fillOpacity={0.08} />
          )}

          {/* Cột lỗi nhẹ sát đáy (chỉ vẽ khi metric là calls và có lỗi) */}
          {metric === 'calls' &&
            hasAnyError &&
            series.map((pt, idx) => {
              if (pt.errorCalls <= 0) return null;
              const barW = Math.max(
                4,
                Math.min(12, plotW / Math.max(series.length * 2.2, 1)),
              );
              const barH = Math.max(2, (pt.errorCalls / maxY) * plotH);
              return (
                <rect
                  key={`err-${pt.date}`}
                  x={getX(idx) - barW / 2}
                  y={padTop + plotH - barH}
                  width={barW}
                  height={barH}
                  fill="var(--status-error)"
                  fillOpacity={0.7}
                  rx={1}
                />
              );
            })}

          {/* Đường chính nét thẳng 2px */}
          {series.length > 1 && (
            <polyline
              fill="none"
              stroke="var(--pri)"
              strokeWidth={2}
              strokeLinejoin="miter"
              strokeLinecap="round"
              points={linePoints}
            />
          )}

          {/* Điểm đơn lẻ nếu chỉ có 1 ngày */}
          {series.length === 1 && (
            <circle
              cx={getX(0)}
              cy={getY(values[0])}
              r={4}
              fill="var(--pri)"
            />
          )}

          {/* Nhãn ngày trục X nằm ngang */}
          {series.map((pt, idx) => {
            if (!xLabelIndices.has(idx)) return null;
            const isFirst = idx === 0;
            const isLast = idx === series.length - 1;
            return (
              <text
                key={`x-${pt.date}`}
                x={getX(idx)}
                y={height - 8}
                textAnchor={isFirst ? 'start' : isLast ? 'end' : 'middle'}
                fontSize="11"
                fill="var(--mut)"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formatShortViDate(pt.date)}
              </text>
            );
          })}

          {/* Đường gióng và chấm hover */}
          {hoveredIndex !== null && series[hoveredIndex] && (
            <g pointerEvents="none">
              <line
                x1={getX(hoveredIndex)}
                y1={padTop}
                x2={getX(hoveredIndex)}
                y2={padTop + plotH}
                stroke="var(--mut)"
                strokeWidth={1}
                strokeDasharray="2 2"
              />
              <circle
                cx={getX(hoveredIndex)}
                cy={getY(values[hoveredIndex])}
                r={4.5}
                fill="var(--pri)"
                stroke="var(--card)"
                strokeWidth={2}
              />
            </g>
          )}

          {/* Vùng tương tác theo từng ngày */}
          {series.map((pt, idx) => {
            const sliceW =
              series.length > 1 ? plotW / (series.length - 1) : plotW;
            const x = Math.max(padLeft, getX(idx) - sliceW / 2);
            const rectW = Math.min(width - padRight - x, sliceW);
            return (
              <rect
                key={`hit-${pt.date}`}
                x={x}
                y={padTop}
                width={Math.max(4, rectW)}
                height={plotH}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIndex(idx)}
                onFocus={() => setHoveredIndex(idx)}
                tabIndex={0}
                aria-label={`${formatShortViDate(pt.date)}: ${pt.totalCalls} lượt gọi, ${pt.errorCalls} lỗi, độ trễ ${formatAiLatency(pt.avgLatencyMs)}`}
              />
            );
          })}
        </svg>
      </div>

      {/* Thanh đọc nhanh mốc đang di chuột (không nhảy layout) */}
      <div className="min-h-8 rounded-lg border border-border bg-background/60 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        {activePoint ? (
          <>
            <span className="font-semibold text-foreground tabular-nums">
              Ngày {formatShortViDate(activePoint.date)} ({activePoint.date})
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums text-muted">
              <span>
                Tổng:{' '}
                <strong className="text-foreground">
                  {activePoint.totalCalls.toLocaleString('vi-VN')}
                </strong>
              </span>
              <span>
                Thành công:{' '}
                <strong className="text-success">
                  {activePoint.successCalls.toLocaleString('vi-VN')}
                </strong>
              </span>
              <span>
                Lỗi:{' '}
                <strong
                  className={
                    activePoint.errorCalls > 0
                      ? 'text-error'
                      : 'text-foreground'
                  }
                >
                  {activePoint.errorCalls.toLocaleString('vi-VN')}
                </strong>
              </span>
              <span>
                Dự phòng:{' '}
                <strong className="text-foreground">
                  {activePoint.fallbackCalls.toLocaleString('vi-VN')}
                </strong>
              </span>
              <span>
                Độ trễ TB:{' '}
                <strong className="text-foreground">
                  {formatAiLatency(activePoint.avgLatencyMs)}
                </strong>
              </span>
            </div>
          </>
        ) : (
          <span className="text-muted">
            {allZero
              ? 'Chưa ghi nhận lượt xử lý AI nào trong khung thời gian đang chọn.'
              : 'Di chuột hoặc chọn từng ngày trên biểu đồ để xem chi tiết lượt gọi, lỗi và độ trễ.'}
          </span>
        )}
      </div>
    </div>
  );
};

export interface HorizontalBarRow {
  key: string;
  label: string;
  value: number;
  sharePct: number;
  sublabel?: string;
  statusDot?: 'on' | 'off' | 'warn';
}

export const AiHorizontalBarList: React.FC<{
  rows: HorizontalBarRow[];
  emptyMessage: string;
  unitLabel?: string;
}> = ({ rows, emptyMessage, unitLabel = '' }) => {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-background/40 px-4 py-6 text-center text-xs text-muted">
        {emptyMessage}
      </div>
    );
  }

  const maxVal = Math.max(...rows.map((r) => r.value), 0);

  return (
    <ul className="space-y-3">
      {rows.map((row, idx) => {
        const widthPct = maxVal > 0 ? Math.max(0, (row.value / maxVal) * 100) : 0;
        const barColorClass =
          idx === 0 && row.value > 0 ? 'bg-primary' : 'bg-secondary-strong';

        return (
          <li key={row.key} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                {row.statusDot && (
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      row.statusDot === 'on'
                        ? 'bg-success'
                        : row.statusDot === 'warn'
                          ? 'bg-warning'
                          : 'bg-muted/60'
                    }`}
                  />
                )}
                <span className="font-medium text-foreground truncate">
                  {row.label}
                </span>
              </div>

              <div className="flex items-baseline gap-2 shrink-0 tabular-nums">
                <span className="font-semibold text-foreground">
                  {row.value.toLocaleString('vi-VN')}
                  {unitLabel ? ` ${unitLabel}` : ''}
                </span>
                <span className="text-muted w-11 text-right">
                  {row.sharePct.toFixed(1)}%
                </span>
              </div>
            </div>

            <div className="h-1.5 w-full rounded-full bg-background overflow-hidden">
              {widthPct > 0 && (
                <div
                  className={`h-full rounded-full ${barColorClass} transition-[width] duration-300`}
                  style={{ width: `${widthPct}%` }}
                />
              )}
            </div>

            {row.sublabel && (
              <p className="text-[11px] text-muted tabular-nums">
                {row.sublabel}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
};

export interface ThinRingSegment {
  key: string;
  label: string;
  value: number;
  sharePct: number;
  strokeVar: string;
  dotClass: string;
}

export const AiThinRingChart: React.FC<{
  segments: ThinRingSegment[];
  centerLabel: string;
  centerValue: number;
}> = ({ segments, centerLabel, centerValue }) => {
  const size = 128;
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, s) => sum + s.value, 0);

  const computedArcs = useMemo(() => {
    if (total <= 0) return [];
    let accumulated = 0;
    return segments
      .filter((seg) => seg.value > 0)
      .map((seg) => {
        const ratio = seg.value / total;
        const length = ratio * circumference;
        const offset = accumulated;
        accumulated += length;
        return {
          ...seg,
          dashArray: `${Math.max(1, length - 2)} ${circumference}`,
          dashOffset: -offset,
        };
      });
  }, [segments, total, circumference]);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          role="img"
          aria-label={`${centerLabel}: ${centerValue.toLocaleString('vi-VN')}`}
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--bd)"
            strokeWidth={strokeWidth}
          />
          {computedArcs.map((arc) => (
            <circle
              key={arc.key}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={arc.strokeVar}
              strokeWidth={strokeWidth}
              strokeDasharray={arc.dashArray}
              strokeDashoffset={arc.dashOffset}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
          <span className="text-lg font-semibold text-foreground tabular-nums leading-tight">
            {centerValue.toLocaleString('vi-VN')}
          </span>
          <span className="text-[11px] text-muted">{centerLabel}</span>
        </div>
      </div>

      <table className="w-full text-xs border-collapse">
        <tbody className="divide-y divide-border">
          {segments.map((seg) => (
            <tr key={seg.key}>
              <td className="py-1.5 pr-2">
                <span className="inline-flex items-center gap-2 text-foreground">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${seg.dotClass}`}
                  />
                  <span>{seg.label}</span>
                </span>
              </td>
              <td className="py-1.5 px-2 text-right font-semibold text-foreground tabular-nums">
                {seg.value.toLocaleString('vi-VN')}
              </td>
              <td className="py-1.5 pl-2 text-right text-muted tabular-nums w-12">
                {seg.sharePct.toFixed(1)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export interface RatioSegment {
  key: string;
  label: string;
  value: number;
  barClass: string;
  dotClass: string;
}

export const AiRatioProgressBar: React.FC<{
  segments: RatioSegment[];
}> = ({ segments }) => {
  const total = segments.reduce((sum, s) => sum + s.value, 0);

  return (
    <div className="space-y-2">
      <div
        aria-hidden="true"
        className="flex h-2 w-full overflow-hidden rounded-full bg-background gap-0.5"
      >
        {total > 0 &&
          segments.map((seg) => {
            if (seg.value <= 0) return null;
            const pct = (seg.value / total) * 100;
            return (
              <span
                key={seg.key}
                style={{ width: `${pct}%` }}
                className={seg.barClass}
              />
            );
          })}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted tabular-nums">
        {segments.map((seg) => (
          <span key={seg.key} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${seg.dotClass}`}
            />
            <span>
              {seg.label}{' '}
              <strong className="font-medium text-foreground">
                {seg.value.toLocaleString('vi-VN')}
              </strong>
            </span>
          </span>
        ))}
      </div>
    </div>
  );
};
