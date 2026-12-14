import React from 'react';
import { Button, formatDateTime } from '@/core';
import { formatAiLatency } from '@/features/admin-ai';
import {
  ActivityIcon,
  ArrowRightIcon,
  PlayIcon,
  RotateCcwIcon,
} from '../components/AdminIcons';
import type { AdminAiController } from './admin-ai.controller';

export interface AdminAiInfrastructureCardProps {
  controller: AdminAiController;
}

export const AdminAiInfrastructureCard: React.FC<
  AdminAiInfrastructureCardProps
> = ({ controller }) => {
  const infra = controller.infrastructure;
  const queues = controller.overview?.queues;
  const lastCheck = controller.lastHealthCheck;
  const lastTagging = controller.lastTaggingRun;

  return (
    <section
      aria-labelledby="ai-infra-heading"
      className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch"
    >
      {/* Hạ tầng & Kết nối AI (Chỉ đọc + Kiểm tra thực tế) */}
      <div className="xl:col-span-7 rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="ai-infra-heading"
                className="text-base font-semibold text-foreground"
              >
                Hạ tầng kết nối nhà cung cấp AI
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Khóa API và tên mô hình được bảo vệ chỉ đọc từ cấu hình máy chủ
                backend (.env).
              </p>
            </div>

            {infra ? (
              infra.isApiKeyConfigured ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-success"
                  />
                  Đã cấu hình khóa API
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-error/30 bg-error/10 px-2.5 py-0.5 text-xs font-medium text-error">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-error"
                  />
                  Chưa cấu hình khóa API
                </span>
              )
            ) : null}
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 divide-y sm:divide-y-0 border-t border-border pt-3 text-xs">
            <div className="py-2 flex items-center justify-between gap-2 sm:border-b sm:border-border">
              <dt className="text-muted">Nhà cung cấp</dt>
              <dd className="font-medium text-foreground uppercase">
                {infra?.provider ?? '—'}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2 sm:border-b sm:border-border">
              <dt className="text-muted">Model chính</dt>
              <dd className="font-mono text-foreground truncate max-w-[200px]">
                {infra?.primaryModel ?? '—'}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2 sm:border-b sm:border-border">
              <dt className="text-muted">Model dự phòng (Fallback)</dt>
              <dd className="font-mono text-foreground truncate max-w-[200px]">
                {infra?.fallbackModel ?? '—'}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2 sm:border-b sm:border-border">
              <dt className="text-muted">Ngưỡng chờ phản hồi</dt>
              <dd className="text-foreground tabular-nums">
                {infra
                  ? `${Math.round(infra.requestTimeoutMs / 1000)}s chuẩn · ${Math.round(infra.chatStreamTimeoutMs / 1000)}s stream`
                  : '—'}
              </dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          {lastCheck ? (
            <div
              className={[
                'flex-1 rounded-lg border px-3 py-2 text-xs space-y-0.5',
                lastCheck.ok
                  ? 'border-success/30 bg-success/10 text-foreground'
                  : 'border-error/30 bg-error/10 text-error',
              ].join(' ')}
            >
              <p className="font-medium">{lastCheck.message}</p>
              <p className="text-muted tabular-nums">
                Kiểm tra lúc {formatDateTime(lastCheck.checkedAt)} · Độ trễ{' '}
                {formatAiLatency(lastCheck.latencyMs)}
              </p>
            </div>
          ) : (
            <p className="flex-1 rounded-lg border border-dashed border-border bg-background/50 px-3 py-2 text-xs text-muted">
              Nhấn <strong className="font-medium text-foreground">Kiểm tra kết nối AI</strong> để xác minh trực tiếp khả năng phản hồi của mô hình.
            </p>
          )}

          <Button
            type="button"
            variant="outline"
            isLoading={controller.isCheckingHealth}
            onClick={() => void controller.handleRunHealthCheck()}
            className="h-9 shrink-0 px-3.5 py-1.5 text-xs gap-1.5"
          >
            {!controller.isCheckingHealth && (
              <ActivityIcon className="w-3.5 h-3.5 text-muted" />
            )}
            <span>Kiểm tra kết nối AI</span>
          </Button>
        </div>
      </div>

      {/* Thao tác vận hành nhanh Job gắn chủ đề & Hàng đợi AI */}
      <div className="xl:col-span-5 rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Vận hành nhanh hàng đợi AI
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Kích hoạt thủ công tiến trình gắn chủ đề hoặc mở ngay hàng đợi bài
              viết bị AI tạm chặn.
            </p>
          </div>

          <dl className="divide-y divide-border text-xs border-y border-border">
            <div className="py-2.5 flex items-center justify-between gap-2">
              <dt className="text-muted">Bài viết chờ duyệt thủ công (AI chặn)</dt>
              <dd className="flex items-center gap-2">
                <span
                  className={`font-semibold tabular-nums ${
                    (queues?.pendingAiReviewsCount ?? 0) > 0
                      ? 'text-error'
                      : 'text-foreground'
                  }`}
                >
                  {(queues?.pendingAiReviewsCount ?? 0).toLocaleString('vi-VN')}
                </span>
                <button
                  type="button"
                  onClick={controller.handleNavigateAiReviewsQueue}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
                >
                  <span>Mở hàng đợi</span>
                  <ArrowRightIcon className="w-3 h-3" />
                </button>
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-2">
              <dt className="text-muted">Bài viết đang chờ AI gắn chủ đề</dt>
              <dd className="font-semibold text-foreground tabular-nums">
                {(queues?.pendingTaggingPostsCount ?? 0).toLocaleString('vi-VN')}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-2">
              <dt className="text-muted">Bài viết gắn chủ đề thất bại</dt>
              <dd
                className={`font-semibold tabular-nums ${
                  (queues?.failedTaggingPostsCount ?? 0) > 0
                    ? 'text-warning'
                    : 'text-foreground'
                }`}
              >
                {(queues?.failedTaggingPostsCount ?? 0).toLocaleString('vi-VN')}
              </dd>
            </div>
          </dl>

          {lastTagging && (
            <div className="rounded-lg border border-border bg-background/60 px-3 py-2 text-xs text-foreground tabular-nums">
              Lượt chạy gần nhất: xử lý{' '}
              <strong>{lastTagging.processed}</strong> bài · thành công{' '}
              <strong className="text-success">{lastTagging.tagged}</strong> ·
              thử lại <strong>{lastTagging.retried}</strong> · lỗi{' '}
              <strong
                className={lastTagging.failed > 0 ? 'text-error' : ''}
              >
                {lastTagging.failed}
              </strong>{' '}
              (còn chờ {lastTagging.remainingPending}).
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <Button
            type="button"
            variant="secondary"
            isLoading={controller.isRunningTagging}
            disabled={
              !infra?.isApiKeyConfigured ||
              controller.isRetryingFailedTagging
            }
            onClick={() => void controller.handleRunTaggingNow()}
            className="h-9 px-3.5 py-1.5 text-xs gap-1.5"
          >
            {!controller.isRunningTagging && (
              <PlayIcon className="w-3.5 h-3.5" />
            )}
            <span>Chạy gắn chủ đề ngay</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            isLoading={controller.isRetryingFailedTagging}
            disabled={
              (queues?.failedTaggingPostsCount ?? 0) === 0 ||
              controller.isRunningTagging
            }
            onClick={() => void controller.handleRetryFailedTagging()}
            className="h-9 px-3.5 py-1.5 text-xs gap-1.5"
          >
            {!controller.isRetryingFailedTagging && (
              <RotateCcwIcon className="w-3.5 h-3.5 text-muted" />
            )}
            <span>Đưa bài lỗi về hàng đợi</span>
          </Button>
        </div>
      </div>
    </section>
  );
};
