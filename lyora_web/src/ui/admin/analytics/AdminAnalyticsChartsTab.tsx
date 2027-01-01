import React from 'react';
import { ErrorState } from '@/core';
import {
  AI_CHAT_MESSAGE_TYPE_LABELS,
  AI_CHAT_STATUS_LABELS,
  AI_FEATURE_META,
  formatAiLatency,
  getAiToneLabel,
  getAiTopicLabel,
  type AdminAiFeatureFilter,
} from '@/features/admin-ai';
import { ArrowRightIcon } from '../components/AdminIcons';
import type {
  AdminAnalyticsController,
  AdminAnalyticsDomainTab,
} from './admin-analytics.controller';
import {
  AiHorizontalBarList,
  AiRatioProgressBar,
  AiThinRingChart,
  AiUsageTrendChart,
} from './AdminAnalyticsCharts';

export interface AdminAnalyticsChartsTabProps {
  controller: AdminAnalyticsController;
}

const FEATURE_FILTER_OPTIONS: ReadonlyArray<{
  value: AdminAiFeatureFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Tất cả tính năng' },
  { value: 'AI_CHAT', label: AI_FEATURE_META.AI_CHAT.shortLabel },
  {
    value: 'POST_MODERATION',
    label: AI_FEATURE_META.POST_MODERATION.shortLabel,
  },
  {
    value: 'POST_SUGGESTION',
    label: AI_FEATURE_META.POST_SUGGESTION.shortLabel,
  },
  { value: 'POST_TAGGING', label: AI_FEATURE_META.POST_TAGGING.shortLabel },
  {
    value: 'MESSAGE_SUMMARY',
    label: AI_FEATURE_META.MESSAGE_SUMMARY.shortLabel,
  },
];

const DOMAIN_TABS: ReadonlyArray<{
  value: AdminAnalyticsDomainTab;
  label: string;
}> = [
  { value: 'tagging', label: 'Chủ đề & Gắn thẻ' },
  { value: 'chat', label: 'Trợ lý Lyora AI' },
  { value: 'suggestion', label: 'Gợi ý soạn bài' },
];

export const AdminAnalyticsChartsTab: React.FC<
  AdminAnalyticsChartsTabProps
> = ({ controller }) => {
  if (controller.isAnalyticsLoading) {
    return (
      <div
        aria-label="Đang tải biểu đồ phân tích AI"
        className="space-y-5 animate-pulse"
      >
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 h-80 rounded-xl border border-border bg-card" />
          <div className="xl:col-span-4 h-80 rounded-xl border border-border bg-card" />
        </div>
        <div className="h-64 rounded-xl border border-border bg-card" />
      </div>
    );
  }

  if (controller.isAnalyticsError || !controller.analytics) {
    return (
      <ErrorState
        title="Không thể tải biểu đồ phân tích AI"
        description="Kết nối tới API phân tích AI gặp gián đoạn. Vui lòng thử tải lại."
        onRetry={controller.handleRetryAnalytics}
      />
    );
  }

  const analytics = controller.analytics;
  const featureStatusMap = new Map(
    (controller.overview?.featureStatuses ?? []).map((item) => [
      item.feature,
      item.enabled,
    ]),
  );

  const featureRows = analytics.featureBreakdown.map((item) => {
    const enabled = featureStatusMap.get(item.feature);
    return {
      key: item.feature,
      label: AI_FEATURE_META[item.feature]?.label ?? item.feature,
      value: item.totalCalls,
      sharePct: item.sharePct,
      statusDot:
        enabled === false
          ? ('off' as const)
          : item.errorCalls > 0 &&
              item.successRatePct !== null &&
              item.successRatePct < 90
            ? ('warn' as const)
            : ('on' as const),
      sublabel: `Thành công ${item.successRatePct !== null ? `${item.successRatePct}%` : '—'} · Độ trễ ${formatAiLatency(item.avgLatencyMs)} · ${item.uniqueUsers.toLocaleString('vi-VN')} người dùng`,
    };
  });

  const chat = analytics.chatAnalytics;
  const suggestion = analytics.suggestionAnalytics;
  const tagging = analytics.taggingAnalytics;

  const chatRingSegments = [
    {
      key: 'TEXT',
      label: AI_CHAT_MESSAGE_TYPE_LABELS.TEXT,
      value: chat.byMessageType.find((t) => t.type === 'TEXT')?.count ?? 0,
      sharePct:
        chat.byMessageType.find((t) => t.type === 'TEXT')?.sharePct ?? 0,
      strokeVar: 'var(--pri)',
      dotClass: 'bg-primary',
    },
    {
      key: 'IMAGE',
      label: AI_CHAT_MESSAGE_TYPE_LABELS.IMAGE,
      value: chat.byMessageType.find((t) => t.type === 'IMAGE')?.count ?? 0,
      sharePct:
        chat.byMessageType.find((t) => t.type === 'IMAGE')?.sharePct ?? 0,
      strokeVar: 'var(--status-success)',
      dotClass: 'bg-success',
    },
    {
      key: 'AUDIO',
      label: AI_CHAT_MESSAGE_TYPE_LABELS.AUDIO,
      value: chat.byMessageType.find((t) => t.type === 'AUDIO')?.count ?? 0,
      sharePct:
        chat.byMessageType.find((t) => t.type === 'AUDIO')?.sharePct ?? 0,
      strokeVar: 'var(--status-warning)',
      dotClass: 'bg-warning',
    },
    {
      key: 'POST',
      label: AI_CHAT_MESSAGE_TYPE_LABELS.POST,
      value: chat.byMessageType.find((t) => t.type === 'POST')?.count ?? 0,
      sharePct:
        chat.byMessageType.find((t) => t.type === 'POST')?.sharePct ?? 0,
      strokeVar: 'var(--sec2)',
      dotClass: 'bg-secondary-strong',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Hàng 1: Xu hướng theo ngày (8/12) + Phân bổ 4 tính năng AI (4/12) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <section
          aria-labelledby="ai-trend-heading"
          className="xl:col-span-8 rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2
                id="ai-trend-heading"
                className="text-sm font-semibold text-foreground"
              >
                {controller.trendMetric === 'calls'
                  ? 'Xu hướng lượt gọi AI theo ngày'
                  : 'Xu hướng độ trễ phản hồi AI trung bình'}
              </h2>
              <p className="text-xs text-muted mt-0.5">
                {controller.trendMetric === 'calls'
                  ? 'Đường xanh biểu thị tổng lượt xử lý; cột đỏ sát đáy biểu thị lượt lỗi phát sinh.'
                  : 'Thời gian xử lý trung bình (ms) theo từng ngày tại múi giờ Việt Nam.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Lọc xu hướng theo tính năng AI"
                value={controller.featureFilter}
                onChange={(e) =>
                  controller.handleSelectFeatureFilter(
                    e.target.value as AdminAiFeatureFilter,
                  )
                }
                className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground cursor-pointer focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                {FEATURE_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <div
                role="tablist"
                aria-label="Chọn chỉ số biểu đồ xu hướng"
                className="inline-flex rounded-lg border border-border bg-background p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={controller.trendMetric === 'calls'}
                  onClick={() => controller.handleSelectTrendMetric('calls')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    controller.trendMetric === 'calls'
                      ? 'bg-card text-primary border border-border'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  Lượt gọi
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={controller.trendMetric === 'latency'}
                  onClick={() => controller.handleSelectTrendMetric('latency')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    controller.trendMetric === 'latency'
                      ? 'bg-card text-primary border border-border'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  Độ trễ TB
                </button>
              </div>
            </div>
          </div>

          <AiUsageTrendChart
            series={analytics.dailySeries}
            metric={controller.trendMetric}
          />
        </section>

        <section
          aria-labelledby="ai-feature-breakdown-heading"
          className="xl:col-span-4 rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="ai-feature-breakdown-heading"
                  className="text-sm font-semibold text-foreground"
                >
                  Phân bổ theo 4 tính năng AI
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Tỷ trọng lượt xử lý và độ ổn định của từng phân hệ.
                </p>
              </div>
            </div>

            <AiHorizontalBarList
              rows={featureRows}
              emptyMessage="Chưa có dữ liệu phân bổ theo tính năng AI."
              unitLabel="lượt"
            />
          </div>

          <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
            <span className="text-muted">Chấm xanh: đang bật · Xám: đang tắt</span>
            <button
              type="button"
              onClick={controller.handleNavigateAiManagement}
              className="inline-flex items-center gap-1 font-medium text-primary hover:text-primary-hover hover:underline cursor-pointer"
            >
              <span>Điều khiển AI</span>
              <ArrowRightIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>

      {/* Hàng 2: Phân tích chuyên sâu theo tính năng (Chủ đề | Trợ lý AI | Gợi ý soạn bài) */}
      <section
        aria-labelledby="ai-domain-insights-heading"
        className="rounded-xl border border-border bg-card p-5 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div>
            <h2
              id="ai-domain-insights-heading"
              className="text-sm font-semibold text-foreground"
            >
              Phân tích chuyên sâu theo tính năng
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Chuyển đổi nhanh giữa Chủ đề bài viết, Trợ lý Lyora AI và Gợi ý
              soạn bài.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Chọn nhóm phân tích chuyên sâu"
            className="flex flex-wrap max-w-full sm:inline-flex self-start gap-0.5 rounded-lg border border-border bg-background p-0.5"
          >
            {DOMAIN_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={controller.domainInsightTab === tab.value}
                onClick={() =>
                  controller.handleSelectDomainInsightTab(tab.value)
                }
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  controller.domainInsightTab === tab.value
                    ? 'bg-card text-primary border border-border'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {controller.domainInsightTab === 'tagging' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    Độ phủ gắn chủ đề trên{' '}
                    {tagging.totalActivePosts.toLocaleString('vi-VN')} bài đang
                    hiển thị
                  </span>
                  <span className="font-semibold text-primary tabular-nums">
                    {tagging.coveragePct !== null
                      ? `${tagging.coveragePct}%`
                      : '—'}
                  </span>
                </div>
                <AiRatioProgressBar
                  segments={[
                    {
                      key: 'DONE',
                      label: 'Đã gắn',
                      value: tagging.statusCounts.DONE,
                      barClass: 'bg-primary',
                      dotClass: 'bg-primary',
                    },
                    {
                      key: 'PENDING',
                      label: 'Chờ xử lý',
                      value: tagging.statusCounts.PENDING,
                      barClass: 'bg-secondary-strong',
                      dotClass: 'bg-secondary-strong',
                    },
                    {
                      key: 'SKIPPED',
                      label: 'Bỏ qua (ngắn)',
                      value: tagging.statusCounts.SKIPPED,
                      barClass: 'bg-muted/40',
                      dotClass: 'bg-muted/60',
                    },
                    {
                      key: 'FAILED',
                      label: 'Lỗi',
                      value: tagging.statusCounts.FAILED,
                      barClass: 'bg-error',
                      dotClass: 'bg-error',
                    },
                  ]}
                />
              </div>

              <div className="rounded-lg border border-border bg-background/40 px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="text-muted">Lượt ẩn bài trong kỳ</span>
                <strong className="text-foreground tabular-nums">
                  {tagging.hiddenFeedbackCount.toLocaleString('vi-VN')}
                </strong>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-2">
              <p className="text-xs font-medium text-foreground">
                Top chủ đề bài viết cộng đồng
              </p>
              <AiHorizontalBarList
                rows={tagging.topTopics.map((topic) => ({
                  key: topic.topicKey,
                  label: getAiTopicLabel(topic.topicKey),
                  value: topic.count,
                  sharePct: topic.sharePct,
                }))}
                emptyMessage="Chưa có bài viết nào được AI gắn chủ đề."
                unitLabel="bài"
              />
            </div>
          </div>
        )}

        {controller.domainInsightTab === 'chat' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="grid grid-cols-3 rounded-lg border border-border bg-background/40 divide-x divide-border">
                <div className="p-3 space-y-0.5">
                  <p className="text-[11px] text-muted">Kênh hội thoại AI</p>
                  <p className="text-lg font-semibold text-foreground tabular-nums">
                    {chat.totalConversations.toLocaleString('vi-VN')}
                  </p>
                </div>
                <div className="p-3 space-y-0.5">
                  <p className="text-[11px] text-muted">Lượt hỏi trong kỳ</p>
                  <p className="text-lg font-semibold text-foreground tabular-nums">
                    {chat.userMessagesCount.toLocaleString('vi-VN')}
                  </p>
                </div>
                <div className="p-3 space-y-0.5">
                  <p className="text-[11px] text-muted">Độ trễ trả lời TB</p>
                  <p className="text-lg font-semibold text-foreground tabular-nums">
                    {formatAiLatency(chat.avgLatencyMs)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border text-xs">
                <div className="space-y-1">
                  <p className="font-medium text-foreground">
                    Tỷ lệ theo vai trò người hỏi
                  </p>
                  <div className="flex flex-wrap gap-3 text-muted tabular-nums">
                    {chat.byRole.map((item) => (
                      <span key={item.role}>
                        {item.role === 'SUPER_ADMIN'
                          ? 'Quản trị cấp cao'
                          : item.role === 'ADMIN'
                            ? 'Quản trị viên'
                            : 'Thành viên'}
                        :{' '}
                        <strong className="text-foreground">
                          {item.count} ({item.sharePct}%)
                        </strong>
                      </span>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="font-medium text-foreground">
                    Trạng thái phản hồi AI
                  </p>
                  <div className="flex flex-wrap gap-3 text-muted tabular-nums">
                    {chat.byStatus.map((item) => (
                      <span key={item.status}>
                        {AI_CHAT_STATUS_LABELS[item.status] ?? item.status}:{' '}
                        <strong className="text-foreground">
                          {item.count}
                        </strong>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-2">
              <p className="text-xs font-medium text-foreground">
                Phân bổ định dạng câu hỏi gửi tới Trợ lý AI
              </p>
              <AiThinRingChart
                segments={chatRingSegments}
                centerLabel="câu hỏi"
                centerValue={chat.userMessagesCount}
              />
            </div>
          </div>
        )}

        {controller.domainInsightTab === 'suggestion' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5">
              <div className="grid grid-cols-3 rounded-lg border border-border bg-background/40 divide-x divide-border">
                <div className="p-3 space-y-0.5">
                  <p className="text-[11px] text-muted">Tổng lượt gợi ý</p>
                  <p className="text-lg font-semibold text-foreground tabular-nums">
                    {suggestion.totalCalls.toLocaleString('vi-VN')}
                  </p>
                </div>
                <div className="p-3 space-y-0.5">
                  <p className="text-[11px] text-muted">Có kèm phương tiện</p>
                  <p className="text-lg font-semibold text-foreground tabular-nums">
                    {suggestion.withMediaPct !== null
                      ? `${suggestion.withMediaPct}%`
                      : '—'}
                  </p>
                </div>
                <div className="p-3 space-y-0.5">
                  <p className="text-[11px] text-muted">Chạm hạn mức ngày</p>
                  <p
                    className={`text-lg font-semibold tabular-nums ${
                      suggestion.quotaBlockedCalls > 0
                        ? 'text-warning'
                        : 'text-foreground'
                    }`}
                  >
                    {suggestion.quotaBlockedCalls.toLocaleString('vi-VN')}
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-2">
              <p className="text-xs font-medium text-foreground">
                Giọng điệu bài viết được người dùng lựa chọn
              </p>
              <AiHorizontalBarList
                rows={suggestion.byTone.map((t) => ({
                  key: t.tone,
                  label: getAiToneLabel(t.tone),
                  value: t.count,
                  sharePct: t.sharePct,
                }))}
                emptyMessage="Chưa ghi nhận lượt gọi AI gợi ý nội dung trong khoảng thời gian này."
                unitLabel="lượt"
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
