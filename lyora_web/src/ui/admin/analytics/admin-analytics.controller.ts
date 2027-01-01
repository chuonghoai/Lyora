import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isApiError, toast, useDebounce } from '@/core';
import {
  useAdminAiAnalyticsQuery,
  useAdminAiLogsQuery,
  useAdminAiOverviewQuery,
  useAdminAiReportSummaryQuery,
  useExportAdminAiReportMutation,
  type AdminAiExportType,
  type AdminAiFeatureFilter,
  type AdminAiLogFeatureFilter,
  type AdminAiLogStatusFilter,
  type AdminAiRange,
} from '@/features/admin-ai';
import { ROUTES } from '@/routes/paths';

export type AdminAnalyticsMainTab = 'charts' | 'reports';
export type AdminAnalyticsTrendMetric = 'calls' | 'latency';
export type AdminAnalyticsDomainTab = 'tagging' | 'chat' | 'suggestion';

const VALID_RANGES: readonly AdminAiRange[] = ['7d', '30d', '90d'];
const VALID_FEATURES: readonly AdminAiFeatureFilter[] = [
  'ALL',
  'AI_CHAT',
  'POST_MODERATION',
  'POST_SUGGESTION',
  'POST_TAGGING',
  'MESSAGE_SUMMARY',
];

const LOGS_PAGE_SIZE = 15;

export function useAdminAnalyticsController() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab');
  const activeTab: AdminAnalyticsMainTab =
    rawTab === 'reports' ? 'reports' : 'charts';

  const rawRange = searchParams.get('range');
  const range: AdminAiRange = VALID_RANGES.includes(rawRange as AdminAiRange)
    ? (rawRange as AdminAiRange)
    : '7d';

  const rawFeature = searchParams.get('feature');
  const featureFilter: AdminAiFeatureFilter = VALID_FEATURES.includes(
    rawFeature as AdminAiFeatureFilter,
  )
    ? (rawFeature as AdminAiFeatureFilter)
    : 'ALL';

  const [trendMetric, setTrendMetric] =
    useState<AdminAnalyticsTrendMetric>('calls');
  const [domainInsightTab, setDomainInsightTab] =
    useState<AdminAnalyticsDomainTab>('tagging');

  // Bộ lọc nhật ký vận hành AI (Tab Báo cáo & Nhật ký)
  const [logFeatureFilter, setLogFeatureFilter] =
    useState<AdminAiLogFeatureFilter>('ALL');
  const [logStatusFilter, setLogStatusFilter] =
    useState<AdminAiLogStatusFilter>('ALL');
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const debouncedLogSearch = useDebounce(logSearchQuery, 350);
  const [logPage, setLogPage] = useState(1);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  useEffect(() => {
    setLogPage(1);
  }, [range, logFeatureFilter, logStatusFilter, debouncedLogSearch]);

  const overviewQuery = useAdminAiOverviewQuery(range);
  const analyticsQuery = useAdminAiAnalyticsQuery(range, featureFilter);
  const reportSummaryQuery = useAdminAiReportSummaryQuery(range, featureFilter, {
    enabled: activeTab === 'reports',
  });
  const logsQuery = useAdminAiLogsQuery(
    {
      page: logPage,
      limit: LOGS_PAGE_SIZE,
      range,
      feature: logFeatureFilter,
      status: logStatusFilter,
      search: debouncedLogSearch.trim() || undefined,
    },
    { enabled: activeTab === 'reports' },
  );

  const exportMutation = useExportAdminAiReportMutation();

  const updateQueryParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (!value) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const handleSelectTab = (tab: AdminAnalyticsMainTab) => {
    updateQueryParam('tab', tab === 'charts' ? null : tab);
  };

  const handleSelectRange = (nextRange: AdminAiRange) => {
    updateQueryParam('range', nextRange === '7d' ? null : nextRange);
  };

  const handleSelectFeatureFilter = (nextFeature: AdminAiFeatureFilter) => {
    updateQueryParam('feature', nextFeature === 'ALL' ? null : nextFeature);
  };

  const handleSelectTrendMetric = (metric: AdminAnalyticsTrendMetric) => {
    setTrendMetric(metric);
  };

  const handleSelectDomainInsightTab = (tab: AdminAnalyticsDomainTab) => {
    setDomainInsightTab(tab);
  };

  const handleLogFeatureFilterChange = (value: AdminAiLogFeatureFilter) => {
    setLogFeatureFilter(value);
  };

  const handleLogStatusFilterChange = (value: AdminAiLogStatusFilter) => {
    setLogStatusFilter(value);
  };

  const handleLogSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLogSearchQuery(e.target.value);
  };

  const handleClearLogSearch = () => {
    setLogSearchQuery('');
  };

  const handleResetLogFilters = () => {
    setLogFeatureFilter('ALL');
    setLogStatusFilter('ALL');
    setLogSearchQuery('');
    setLogPage(1);
  };

  const handleLogPageChange = (nextPage: number) => {
    const totalPages = logsQuery.data?.meta.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages) return;
    setLogPage(nextPage);
  };

  const handleExportCsv = async (type: AdminAiExportType) => {
    if (exportMutation.isPending) return;
    try {
      const result = await exportMutation.mutateAsync({
        range,
        feature: featureFilter,
        type,
      });
      toast.success(
        `Đã tải xuống ${result.filename} (${result.rowCount.toLocaleString('vi-VN')} dòng dữ liệu).`,
      );
    } catch (error) {
      const message = isApiError(error)
        ? error.message
        : 'Không thể xuất tệp báo cáo CSV lúc này.';
      toast.error(message);
    }
  };

  const handleRefreshAll = async () => {
    if (isManualRefreshing) return;
    setIsManualRefreshing(true);
    try {
      const jobs: Array<Promise<unknown>> = [
        overviewQuery.refetch(),
        analyticsQuery.refetch(),
      ];
      if (activeTab === 'reports') {
        jobs.push(reportSummaryQuery.refetch(), logsQuery.refetch());
      }
      await Promise.all(jobs);
      toast.success('Đã làm mới số liệu phân tích AI.');
    } catch {
      toast.error('Không thể làm mới số liệu phân tích AI.');
    } finally {
      setIsManualRefreshing(false);
    }
  };

  const handleRetryOverview = () => {
    void overviewQuery.refetch();
  };

  const handleRetryAnalytics = () => {
    void analyticsQuery.refetch();
  };

  const handleRetryReports = () => {
    void Promise.all([reportSummaryQuery.refetch(), logsQuery.refetch()]);
  };

  const handleNavigateAiManagement = () => {
    navigate(ROUTES.ADMIN.AI);
  };

  const handleNavigateAiReviewsQueue = () => {
    navigate(`${ROUTES.ADMIN.POSTS}?tab=ai-reviews`);
  };

  const hasActiveLogFilters =
    logFeatureFilter !== 'ALL' ||
    logStatusFilter !== 'ALL' ||
    logSearchQuery.trim().length > 0;

  return {
    activeTab,
    range,
    featureFilter,
    trendMetric,
    domainInsightTab,
    overview: overviewQuery.data ?? null,
    isOverviewLoading: overviewQuery.isLoading,
    isOverviewError: overviewQuery.isError,
    analytics: analyticsQuery.data ?? null,
    isAnalyticsLoading: analyticsQuery.isLoading,
    isAnalyticsFetching: analyticsQuery.isFetching,
    isAnalyticsError: analyticsQuery.isError,
    reportSummary: reportSummaryQuery.data ?? null,
    isReportSummaryLoading: reportSummaryQuery.isLoading,
    isReportSummaryError: reportSummaryQuery.isError,
    logs: logsQuery.data?.items ?? [],
    logsMeta: logsQuery.data?.meta ?? null,
    isLogsLoading: logsQuery.isLoading,
    isLogsFetching: logsQuery.isFetching,
    isLogsError: logsQuery.isError,
    logFeatureFilter,
    logStatusFilter,
    logSearchQuery,
    hasActiveLogFilters,
    isManualRefreshing,
    isExportingCsv: exportMutation.isPending,
    handleSelectTab,
    handleSelectRange,
    handleSelectFeatureFilter,
    handleSelectTrendMetric,
    handleSelectDomainInsightTab,
    handleLogFeatureFilterChange,
    handleLogStatusFilterChange,
    handleLogSearchChange,
    handleClearLogSearch,
    handleResetLogFilters,
    handleLogPageChange,
    handleExportCsv,
    handleRefreshAll,
    handleRetryOverview,
    handleRetryAnalytics,
    handleRetryReports,
    handleNavigateAiManagement,
    handleNavigateAiReviewsQueue,
  };
}

export type AdminAnalyticsController = ReturnType<
  typeof useAdminAnalyticsController
>;
