import React from 'react';
import { AppImage } from '@/core';
import {
  REPORT_ACTION_LABELS,
  REPORT_REASON_LABELS,
  type AdminReportCase,
  type ReportStatus,
  type ReportUserSummary,
} from '@/features/reports';

export const REPORT_STATUS_META: Record<ReportStatus, { label: string; className: string }> = {
  PENDING: { label: 'Chờ xử lý', className: 'bg-warning/10 text-warning' },
  RESOLVED: { label: 'Đã xử lý vi phạm', className: 'bg-error/10 text-error' },
  DISMISSED: { label: 'Không vi phạm', className: 'bg-background text-muted border border-border' },
};

export const StatusChip: React.FC<{ status: ReportStatus }> = ({ status }) => {
  const meta = REPORT_STATUS_META[status] ?? {
    label: status,
    className: 'bg-background text-muted border border-border',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.className}`}
    >
      {meta.label}
    </span>
  );
};

export const ReasonChips: React.FC<{ reasons: AdminReportCase['reasons'] }> = ({ reasons }) => (
  <div className="flex flex-wrap gap-1.5">
    {reasons.map((item) => (
      <span
        key={item.reason}
        className="inline-flex items-center gap-1 rounded-full bg-error/5 border border-error/20 px-2 py-0.5 text-[11px] font-medium text-foreground"
      >
        {REPORT_REASON_LABELS[item.reason] ?? item.reason}
        {item.count > 1 && <span className="text-error tabular-nums">×{item.count}</span>}
      </span>
    ))}
  </div>
);

export const UserAvatar: React.FC<{ user: ReportUserSummary; size?: 'sm' | 'md' }> = ({
  user,
  size = 'md',
}) => {
  const sizeClass = size === 'sm' ? 'h-7 w-7 text-[11px]' : 'h-10 w-10 text-xs';
  return user.avatarUrl ? (
    <AppImage
      src={user.avatarUrl}
      alt={user.fullName}
      rounded
      className={`${sizeClass} shrink-0 border border-border`}
    />
  ) : (
    <span
      className={`grid ${sizeClass} shrink-0 place-items-center rounded-full bg-secondary font-bold text-primary-active border border-border`}
    >
      {user.fullName.charAt(0).toUpperCase()}
    </span>
  );
};

export function describeResolution(item: AdminReportCase): string | null {
  if (!item.resolution) return null;
  const actionKey = item.resolution.action ?? 'NONE';
  const parts = [REPORT_ACTION_LABELS[actionKey] ?? actionKey];
  if (item.resolution.ownerLocked && item.resolution.action !== 'LOCK_USER') {
    parts.push((REPORT_ACTION_LABELS.LOCK_USER ?? 'Khóa tài khoản').toLowerCase());
  }
  return parts.join(' + ');
}

export function excerpt(content: string, max = 160): string {
  const normalized = content.replace(/\s+/g, ' ').trim();
  if (normalized.length <= max) return normalized;
  return `${normalized.slice(0, max - 3)}...`;
}
