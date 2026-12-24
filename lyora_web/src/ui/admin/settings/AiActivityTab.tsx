import React from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  EmptyState,
  ErrorState,
  formatDateTime,
  LoadingState,
} from '@/core';
import {
  ADMIN_AI_RANGE_OPTIONS,
  AI_ACTOR_ROLE_LABELS,
  AI_FEATURE_LABELS,
  AI_USAGE_STATUS_LABELS,
  describeAiActivity,
  formatAiLatency,
  getAiErrorCodeLabel,
  getAiFeatureLabel,
  getAiUsageStatusLabel,
  type AdminAiActivityTarget,
  type AdminAiLogFeatureFilter,
  type AdminAiLogStatusFilter,
  type AdminAiRange,
  type AdminAiUsageLogItem,
  type AiUsageStatus,
} from '@/features/admin-ai';
import {
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  RefreshIcon,
  SearchIcon,
} from '../components/AdminIcons';
import type { AdminSettingsController } from './admin-settings.controller';
import { getAiActivityTargetPath } from './aiActivityLinks';

const VISIBLE_TARGETS = 3;

const STATUS_CLASSES: Record<AiUsageStatus, string> = {
  SUCCESS: 'bg-success/10 text-success',
  STOPPED: 'bg-secondary text-foreground',
  BLOCKED_SAFETY: 'bg-warning/10 text-warning',
  RATE_LIMITED: 'bg-warning/10 text-warning',
  TIMEOUT: 'bg-error/10 text-error',
  ERROR: 'bg-error/10 text-error',
};

const SELECT_CLASS =
  'h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground cursor-pointer focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40';

const ROW_CLASS =
  'flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:gap-4';

const ActivityBody: React.FC<{ item: AdminAiUsageLogItem }> = ({ item }) => (
  <>
    <time
      dateTime={item.createdAt}
      className="shrink-0 text-xs text-muted tabular-nums sm:w-32"
    >
      {formatDateTime(item.createdAt)}
    </time>
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium text-foreground">
        {describeAiActivity(item)}
      </p>
      <p className="mt-0.5 truncate text-xs text-muted">
        {getAiFeatureLabel(item.feature)} ·{' '}
        {item.user?.fullName ??
          (item.actorRole ? AI_ACTOR_ROLE_LABELS[item.actorRole] : 'Hệ thống')}{' '}
        · {formatAiLatency(item.latencyMs)}
        {item.errorCode ? ` · ${getAiErrorCodeLabel(item.errorCode)}` : ''}
      </p>
    </div>
    <span
      className={`w-fit shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_CLASSES[item.status]}`}
    >
      {getAiUsageStatusLabel(item.status)}
    </span>
  </>
);

const TargetLink: React.FC<{ target: AdminAiActivityTarget }> = ({ target }) => {
  const path = getAiActivityTargetPath(target);
  return path ? (
    <Link
      to={path}
      className="block max-w-full truncate rounded text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      {target.label}
    </Link>
  ) : (
    <span className="block max-w-full truncate text-xs text-muted">
      {target.label} (không còn tồn tại)
    </span>
  );
};

const ActivityRow: React.FC<{
  item: AdminAiUsageLogItem;
  controller: AdminSettingsController;
}> = ({ item, controller }) => {
  const targets = item.targets ?? [];
  const singlePath =
    targets.length === 1 ? getAiActivityTargetPath(targets[0]) : null;

  if (singlePath) {
    return (
      <li>
        <Link
          to={singlePath}
          className={`${ROW_CLASS} group transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40`}
        >
          <ActivityBody item={item} />
          <span className="flex min-w-0 shrink-0 items-center justify-between gap-2 text-xs font-medium text-primary sm:w-56">
            <span className="truncate group-hover:underline">
              {targets[0].label}
            </span>
            <ArrowRightIcon className="h-3.5 w-3.5 shrink-0" />
          </span>
        </Link>
      </li>
    );
  }

  const isExpanded = controller.expandedActivityId === item.id;
  const visible = isExpanded ? targets : targets.slice(0, VISIBLE_TARGETS);

  return (
    <li className={ROW_CLASS}>
      <ActivityBody item={item} />
      <div className="min-w-0 shrink-0 space-y-1 sm:w-56">
        {targets.length === 0 ? (
          <span className="text-xs text-muted">Không có nội dung liên quan</span>
        ) : (
          visible.map((target, index) => (
            <TargetLink
              key={`${target.type}-${target.id ?? index}`}
              target={target}
            />
          ))
        )}
        {targets.length > VISIBLE_TARGETS && (
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => controller.handleToggleActivityTargets(item.id)}
            className="cursor-pointer rounded text-xs text-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {isExpanded
              ? 'Thu gọn'
              : `Xem thêm ${targets.length - VISIBLE_TARGETS} mục`}
          </button>
        )}
      </div>
    </li>
  );
};

export const AiActivityTab: React.FC<{
  controller: AdminSettingsController;
}> = ({ controller }) => {
  const meta = controller.activityMeta;

  return (
    <section
      aria-label="Nhật ký hoạt động AI"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="space-y-3 border-b border-border p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs text-muted">
            Bấm vào một hoạt động để mở nội dung liên quan. Nhật ký không lưu nội
            dung tin nhắn riêng tư.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={controller.handleRefreshActivity}
            disabled={controller.isActivityFetching}
            className="h-9 shrink-0 gap-1.5 px-3 text-xs"
          >
            <RefreshIcon className="h-3.5 w-3.5" />
            <span>Làm mới</span>
          </Button>
        </div>
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={controller.activitySearch}
              onChange={(e) =>
                controller.handleActivitySearchChange(e.target.value)
              }
              placeholder="Tìm theo người thực hiện, mô hình hoặc mã lỗi"
              aria-label="Tìm kiếm hoạt động AI"
              className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Khoảng thời gian"
              value={controller.activityRange}
              onChange={(e) =>
                controller.handleActivityRangeChange(
                  e.target.value as AdminAiRange,
                )
              }
              className={SELECT_CLASS}
            >
              {ADMIN_AI_RANGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Lọc theo tính năng AI"
              value={controller.activityFeature}
              onChange={(e) =>
                controller.handleActivityFeatureChange(
                  e.target.value as AdminAiLogFeatureFilter,
                )
              }
              className={SELECT_CLASS}
            >
              <option value="ALL">Mọi tính năng AI</option>
              {Object.entries(AI_FEATURE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="Lọc theo trạng thái"
              value={controller.activityStatus}
              onChange={(e) =>
                controller.handleActivityStatusChange(
                  e.target.value as AdminAiLogStatusFilter,
                )
              }
              className={SELECT_CLASS}
            >
              <option value="ALL">Mọi trạng thái</option>
              {Object.entries(AI_USAGE_STATUS_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            {controller.hasActivityFilters && (
              <Button
                type="button"
                variant="ghost"
                onClick={controller.handleResetActivityFilters}
                className="h-9 px-2.5 text-xs"
              >
                Đặt lại
              </Button>
            )}
          </div>
        </div>
      </div>

      {controller.isActivityLoading ? (
        <div className="p-5">
          <LoadingState variant="skeleton-list" count={5} />
        </div>
      ) : controller.isActivityError ? (
        <div className="p-5">
          <ErrorState
            compact
            title="Không thể tải nhật ký hoạt động AI"
            description="Vui lòng thử tải lại."
            onRetry={controller.handleRefreshActivity}
          />
        </div>
      ) : controller.activities.length === 0 ? (
        <div className="p-6">
          <EmptyState
            compact
            title={
              controller.hasActivityFilters
                ? 'Không tìm thấy hoạt động phù hợp'
                : 'AI chưa có hoạt động nào trong khoảng thời gian này'
            }
            description={
              controller.hasActivityFilters
                ? 'Thử đổi bộ lọc hoặc từ khóa tìm kiếm.'
                : 'Hoạt động mới xuất hiện khi AI kiểm duyệt, gợi ý, gắn chủ đề hoặc trò chuyện.'
            }
          />
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {controller.activities.map((item) => (
            <ActivityRow key={item.id} item={item} controller={controller} />
          ))}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-xs">
          <span className="text-muted tabular-nums">
            Trang {meta.page} / {meta.totalPages} ·{' '}
            {meta.totalItems.toLocaleString('vi-VN')} hoạt động
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              disabled={meta.page <= 1 || controller.isActivityFetching}
              onClick={() => controller.handleActivityPageChange(meta.page - 1)}
              className="h-8 gap-1 px-2.5 text-xs"
            >
              <ChevronLeftIcon className="h-3.5 w-3.5" />
              <span>Trước</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={
                meta.page >= meta.totalPages || controller.isActivityFetching
              }
              onClick={() => controller.handleActivityPageChange(meta.page + 1)}
              className="h-8 gap-1 px-2.5 text-xs"
            >
              <span>Sau</span>
              <ChevronRightIcon className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
};
