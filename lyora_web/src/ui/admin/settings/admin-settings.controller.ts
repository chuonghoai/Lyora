import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore, useDebounce } from '@/core';
import {
  useAdminAiLogsQuery,
  type AdminAiLogFeatureFilter,
  type AdminAiLogStatusFilter,
  type AdminAiRange,
} from '@/features/admin-ai';
import {
  CONTENT_LIMIT_GROUPS,
  contentLimitValuesSchema,
  useAssessSystemHealthMutation,
  useContentLimitSettingsQuery,
  useSystemHealthReportQuery,
  useUpdateContentLimitsMutation,
  type ContentLimitKey,
} from '@/features/system';

export type AdminSettingsTab = 'ai-activity' | 'limits' | 'health';

const ACTIVITY_PAGE_SIZE = 15;
const ACTIVITY_STALE_MS = 15 * 1000;
const LIMIT_FIELDS = CONTENT_LIMIT_GROUPS.flatMap((group) => group.fields);

function getErrorMessage(error: unknown, fallback: string): string {
  return isApiError(error) ? error.message : fallback;
}

export function useAdminSettingsController() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab: AdminSettingsTab =
    tabParam === 'limits' || tabParam === 'health' ? tabParam : 'ai-activity';
  const canEditLimits = useAuthStore((s) => s.user?.role === 'SUPER_ADMIN');

  // --- Nhật ký hoạt động AI ---
  const [activityRange, setActivityRange] = useState<AdminAiRange>('7d');
  const [activityFeature, setActivityFeature] =
    useState<AdminAiLogFeatureFilter>('ALL');
  const [activityStatus, setActivityStatus] =
    useState<AdminAiLogStatusFilter>('ALL');
  const [activitySearch, setActivitySearch] = useState('');
  const [activityPage, setActivityPage] = useState(1);
  const [expandedActivityId, setExpandedActivityId] = useState<string | null>(
    null,
  );
  const debouncedSearch = useDebounce(activitySearch, 350);

  const activityQuery = useAdminAiLogsQuery(
    {
      page: activityPage,
      limit: ACTIVITY_PAGE_SIZE,
      range: activityRange,
      feature: activityFeature,
      status: activityStatus,
      search: debouncedSearch.trim() || undefined,
    },
    { enabled: activeTab === 'ai-activity', staleTime: ACTIVITY_STALE_MS },
  );

  // --- Giới hạn nội dung ---
  const [limitDraft, setLimitDraft] = useState<
    Partial<Record<ContentLimitKey, string>>
  >({});
  const [isUnlimitedConfirmOpen, setIsUnlimitedConfirmOpen] = useState(false);
  const limitsQuery = useContentLimitSettingsQuery(activeTab === 'limits');
  const updateLimits = useUpdateContentLimitsMutation();
  const limitSettings = limitsQuery.data ?? null;

  const getLimitInputValue = (key: ContentLimitKey): string =>
    limitDraft[key] ?? String(limitSettings?.values[key] ?? '');

  const parsedLimits = contentLimitValuesSchema.safeParse(
    Object.fromEntries(
      LIMIT_FIELDS.map(({ key }) => {
        const raw = getLimitInputValue(key).trim();
        return [key, raw === '' ? Number.NaN : Number(raw)];
      }),
    ),
  );
  const limitErrors: Partial<Record<ContentLimitKey, string>> = {};
  if (limitSettings && !parsedLimits.success) {
    for (const issue of parsedLimits.error.issues) {
      limitErrors[issue.path[0] as ContentLimitKey] ??= issue.message;
    }
  }
  const changedLimitKeys = limitSettings
    ? LIMIT_FIELDS.map((field) => field.key).filter(
        (key) =>
          limitDraft[key] !== undefined &&
          limitDraft[key]?.trim() !== String(limitSettings.values[key]),
      )
    : [];

  // --- Tình trạng hệ thống ---
  const healthQuery = useSystemHealthReportQuery(activeTab === 'health');
  const assessHealth = useAssessSystemHealthMutation();

  const handleSelectTab = (tab: AdminSettingsTab) => {
    setSearchParams({ tab });
  };

  const handleActivityRangeChange = (value: AdminAiRange) => {
    setActivityRange(value);
    setActivityPage(1);
  };
  const handleActivityFeatureChange = (value: AdminAiLogFeatureFilter) => {
    setActivityFeature(value);
    setActivityPage(1);
  };
  const handleActivityStatusChange = (value: AdminAiLogStatusFilter) => {
    setActivityStatus(value);
    setActivityPage(1);
  };
  const handleActivitySearchChange = (value: string) => {
    setActivitySearch(value);
    setActivityPage(1);
  };
  const handleResetActivityFilters = () => {
    setActivityFeature('ALL');
    setActivityStatus('ALL');
    setActivitySearch('');
    setActivityPage(1);
  };
  const handleToggleActivityTargets = (id: string) => {
    setExpandedActivityId((current) => (current === id ? null : id));
  };
  const handleRefreshActivity = () => {
    void activityQuery.refetch();
  };

  const handleLimitChange = (key: ContentLimitKey, value: string) => {
    setLimitDraft((current) => ({ ...current, [key]: value }));
  };
  const handleResetLimitDraft = () => setLimitDraft({});
  const handleUseDefaultLimits = () => {
    if (!limitSettings) return;
    setLimitDraft(
      Object.fromEntries(
        LIMIT_FIELDS.map(({ key }) => [key, String(limitSettings.defaults[key])]),
      ),
    );
  };
  const handleSaveLimits = async () => {
    if (!canEditLimits || !parsedLimits.success || changedLimitKeys.length === 0)
      return;
    const values = parsedLimits.data;
    try {
      await updateLimits.mutateAsync(
        Object.fromEntries(changedLimitKeys.map((key) => [key, values[key]])),
      );
      setLimitDraft({});
      toast.success('Đã lưu giới hạn nội dung.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể lưu giới hạn nội dung.'));
    }
  };
  const handleOpenUnlimitedConfirm = () => setIsUnlimitedConfirmOpen(true);
  const handleCloseUnlimitedConfirm = () => setIsUnlimitedConfirmOpen(false);
  const handleSetUnlimited = async (isUnlimited: boolean) => {
    if (!canEditLimits) return;
    try {
      await updateLimits.mutateAsync({ isUnlimited });
      setLimitDraft({});
      setIsUnlimitedConfirmOpen(false);
      toast.success(
        isUnlimited
          ? 'Đã gỡ bỏ mọi giới hạn nội dung.'
          : 'Đã khôi phục giới hạn nội dung.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể cập nhật giới hạn nội dung.'));
    }
  };
  const handleRetryLimits = () => {
    void limitsQuery.refetch();
  };

  const handleRefreshHealth = () => {
    void healthQuery.refetch();
  };
  const handleAssessHealth = () => {
    if (!assessHealth.isPending) assessHealth.mutate();
  };

  return {
    activeTab,
    handleSelectTab,

    activities: activityQuery.data?.items ?? [],
    activityMeta: activityQuery.data?.meta ?? null,
    isActivityLoading: activityQuery.isLoading,
    isActivityFetching: activityQuery.isFetching,
    isActivityError: activityQuery.isError,
    activityRange,
    activityFeature,
    activityStatus,
    activitySearch,
    expandedActivityId,
    hasActivityFilters:
      activityFeature !== 'ALL' ||
      activityStatus !== 'ALL' ||
      activitySearch.trim() !== '',
    handleActivityRangeChange,
    handleActivityFeatureChange,
    handleActivityStatusChange,
    handleActivitySearchChange,
    handleResetActivityFilters,
    handleToggleActivityTargets,
    handleRefreshActivity,
    handleActivityPageChange: setActivityPage,

    canEditLimits,
    limitSettings,
    limitErrors,
    isLimitsLoading: limitsQuery.isLoading,
    isLimitsError: limitsQuery.isError,
    isSavingLimits: updateLimits.isPending,
    hasLimitChanges: changedLimitKeys.length > 0,
    canSaveLimits: changedLimitKeys.length > 0 && parsedLimits.success,
    isUnlimitedConfirmOpen,
    getLimitInputValue,
    handleLimitChange,
    handleResetLimitDraft,
    handleUseDefaultLimits,
    handleSaveLimits,
    handleOpenUnlimitedConfirm,
    handleCloseUnlimitedConfirm,
    handleSetUnlimited,
    handleRetryLimits,

    healthReport: healthQuery.data ?? null,
    isHealthLoading: healthQuery.isLoading,
    isHealthFetching: healthQuery.isFetching,
    isHealthError: healthQuery.isError,
    handleRefreshHealth,
    assessment: assessHealth.data ?? null,
    isAssessing: assessHealth.isPending,
    assessmentError: assessHealth.isError
      ? getErrorMessage(
          assessHealth.error,
          'AI chưa thể đánh giá hệ thống lúc này. Vui lòng thử lại sau.',
        )
      : null,
    handleAssessHealth,
  };
}

export type AdminSettingsController = ReturnType<
  typeof useAdminSettingsController
>;
