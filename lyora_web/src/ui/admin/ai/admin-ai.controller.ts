import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isApiError, toast } from '@/core';
import {
  updateAiSettingsSchema,
  useAdminAiOverviewQuery,
  useAdminAiSettingsQuery,
  useRetryFailedAdminAiTaggingMutation,
  useRunAdminAiHealthCheckMutation,
  useRunAdminAiTaggingMutation,
  useUpdateAdminAiSettingsMutation,
  type AdminAiHealthCheckResult,
  type AdminAiTaggingRunResult,
  type EffectiveAiSettings,
  type PostModerationFailMode,
  type UpdateAiSettingsFormValues,
} from '@/features/admin-ai';
import { ROUTES } from '@/routes/paths';

export type AiBooleanSettingKey =
  | 'aiChatEnabled'
  | 'postSuggestionEnabled'
  | 'postModerationEnabled'
  | 'postTaggingEnabled'
  | 'feedRankingEnabled'
  | 'messageSummaryEnabled';

export type AiNumberSettingKey =
  | 'aiChatHistoryLimit'
  | 'aiChatMaxOutputTokens'
  | 'postSuggestionDailyQuotaPerUser'
  | 'postTaggingBatchSize';

function toFormValues(settings: EffectiveAiSettings): UpdateAiSettingsFormValues {
  return {
    aiChatEnabled: settings.aiChatEnabled,
    aiChatHistoryLimit: settings.aiChatHistoryLimit,
    aiChatMaxOutputTokens: settings.aiChatMaxOutputTokens,
    postSuggestionEnabled: settings.postSuggestionEnabled,
    postSuggestionDailyQuotaPerUser: settings.postSuggestionDailyQuotaPerUser,
    postModerationEnabled: settings.postModerationEnabled,
    postModerationFailMode: settings.postModerationFailMode,
    postTaggingEnabled: settings.postTaggingEnabled,
    postTaggingBatchSize: settings.postTaggingBatchSize,
    feedRankingEnabled: settings.feedRankingEnabled,
    messageSummaryEnabled: settings.messageSummaryEnabled,
    updatedNote: '',
  };
}

const DEFAULT_FORM_VALUES: UpdateAiSettingsFormValues = {
  aiChatEnabled: true,
  aiChatHistoryLimit: 14,
  aiChatMaxOutputTokens: 1536,
  postSuggestionEnabled: true,
  postSuggestionDailyQuotaPerUser: 30,
  postModerationEnabled: true,
  postModerationFailMode: 'FAIL_CLOSED',
  postTaggingEnabled: true,
  postTaggingBatchSize: 20,
  feedRankingEnabled: true,
  messageSummaryEnabled: true,
  updatedNote: '',
};

export function useAdminAiController() {
  const navigate = useNavigate();

  const settingsQuery = useAdminAiSettingsQuery();
  const overviewQuery = useAdminAiOverviewQuery('7d');

  const updateSettingsMutation = useUpdateAdminAiSettingsMutation();
  const healthCheckMutation = useRunAdminAiHealthCheckMutation();
  const runTaggingMutation = useRunAdminAiTaggingMutation();
  const retryFailedTaggingMutation = useRetryFailedAdminAiTaggingMutation();

  const [formValues, setFormValues] =
    useState<UpdateAiSettingsFormValues>(DEFAULT_FORM_VALUES);
  const [hasInitializedForm, setHasInitializedForm] = useState(false);
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string>
  >({});
  const [isRiskySaveConfirmOpen, setIsRiskySaveConfirmOpen] = useState(false);
  const [riskySaveWarningText, setRiskySaveWarningText] = useState('');
  const [lastHealthCheck, setLastHealthCheck] =
    useState<AdminAiHealthCheckResult | null>(null);
  const [lastTaggingRun, setLastTaggingRun] =
    useState<AdminAiTaggingRunResult | null>(null);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  const savedRuntime = settingsQuery.data?.runtime ?? null;
  const infrastructure =
    settingsQuery.data?.infrastructure ??
    overviewQuery.data?.infrastructure ??
    null;

  useEffect(() => {
    if (!savedRuntime) return;
    if (!hasInitializedForm) {
      setFormValues(toFormValues(savedRuntime));
      setHasInitializedForm(true);
    }
  }, [savedRuntime, hasInitializedForm]);

  const isDirty = useMemo(() => {
    if (!savedRuntime) return false;
    return (
      formValues.aiChatEnabled !== savedRuntime.aiChatEnabled ||
      formValues.aiChatHistoryLimit !== savedRuntime.aiChatHistoryLimit ||
      formValues.aiChatMaxOutputTokens !== savedRuntime.aiChatMaxOutputTokens ||
      formValues.postSuggestionEnabled !== savedRuntime.postSuggestionEnabled ||
      formValues.postSuggestionDailyQuotaPerUser !==
        savedRuntime.postSuggestionDailyQuotaPerUser ||
      formValues.postModerationEnabled !== savedRuntime.postModerationEnabled ||
      formValues.postModerationFailMode !==
        savedRuntime.postModerationFailMode ||
      formValues.postTaggingEnabled !== savedRuntime.postTaggingEnabled ||
      formValues.postTaggingBatchSize !== savedRuntime.postTaggingBatchSize ||
      formValues.feedRankingEnabled !== savedRuntime.feedRankingEnabled ||
      formValues.messageSummaryEnabled !== savedRuntime.messageSummaryEnabled ||
      (formValues.updatedNote?.trim() ?? '').length > 0
    );
  }, [formValues, savedRuntime]);

  const handleToggleBooleanField = (field: AiBooleanSettingKey) => {
    setFormValues((prev) => ({
      ...prev,
      [field]: !prev[field],
    }));
    setValidationErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleNumberFieldChange = (
    field: AiNumberSettingKey,
    rawValue: string,
  ) => {
    const parsed = rawValue.trim() === '' ? Number.NaN : Number(rawValue);
    setFormValues((prev) => ({
      ...prev,
      [field]: parsed,
    }));
    setValidationErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleFailModeChange = (mode: PostModerationFailMode) => {
    setFormValues((prev) => ({
      ...prev,
      postModerationFailMode: mode,
    }));
  };

  const handleUpdatedNoteChange = (value: string) => {
    setFormValues((prev) => ({
      ...prev,
      updatedNote: value,
    }));
    setValidationErrors((prev) => {
      if (!prev.updatedNote) return prev;
      const next = { ...prev };
      delete next.updatedNote;
      return next;
    });
  };

  const handleResetForm = () => {
    if (!savedRuntime) return;
    setFormValues(toFormValues(savedRuntime));
    setValidationErrors({});
  };

  const performSave = async (validValues: UpdateAiSettingsFormValues) => {
    try {
      const updated = await updateSettingsMutation.mutateAsync({
        ...validValues,
        updatedNote: validValues.updatedNote?.trim() || undefined,
      });
      setFormValues(toFormValues(updated.runtime));
      setValidationErrors({});
      setIsRiskySaveConfirmOpen(false);
      toast.success('Đã lưu cấu hình tính năng AI và áp dụng tức thì.');
    } catch (error) {
      const message = isApiError(error)
        ? error.message
        : 'Không thể lưu cấu hình tính năng AI. Vui lòng thử lại.';
      toast.error(message);
    }
  };

  const handleSubmitSettings = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = updateAiSettingsSchema.safeParse(formValues);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setValidationErrors(nextErrors);
      toast.error('Vui lòng kiểm tra lại các thông số cấu hình AI chưa hợp lệ.');
      return;
    }

    const turningOffModeration =
      savedRuntime?.postModerationEnabled === true &&
      parsed.data.postModerationEnabled === false;
    const switchingToFailOpen =
      parsed.data.postModerationEnabled === true &&
      savedRuntime?.postModerationFailMode !== 'FAIL_OPEN' &&
      parsed.data.postModerationFailMode === 'FAIL_OPEN';

    if (turningOffModeration || switchingToFailOpen) {
      setRiskySaveWarningText(
        turningOffModeration
          ? 'Bạn đang tắt AI Kiểm duyệt bài viết trước khi đăng. Bài viết mới, bản chỉnh sửa và bài chia sẻ của thành viên sẽ được xuất bản trực tiếp không qua bộ lọc AI.'
          : 'Bạn đang chuyển AI Kiểm duyệt sang chế độ Cho phép đăng tạm thời (FAIL_OPEN). Khi dịch vụ AI gián đoạn, bài viết sẽ được đăng thẳng thay vì chuyển vào hàng đợi duyệt thủ công.',
      );
      setIsRiskySaveConfirmOpen(true);
      return;
    }

    await performSave(parsed.data);
  };

  const handleConfirmRiskySave = async () => {
    const parsed = updateAiSettingsSchema.safeParse(formValues);
    if (!parsed.success) {
      setIsRiskySaveConfirmOpen(false);
      return;
    }
    await performSave(parsed.data);
  };

  const handleCancelRiskySave = () => {
    setIsRiskySaveConfirmOpen(false);
  };

  const handleRunHealthCheck = async () => {
    if (healthCheckMutation.isPending) return;
    try {
      const res = await healthCheckMutation.mutateAsync();
      setLastHealthCheck(res);
      if (res.ok) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } catch (error) {
      const message = isApiError(error)
        ? error.message
        : 'Không thể thực hiện kiểm tra kết nối AI.';
      toast.error(message);
    }
  };

  const handleRunTaggingNow = async () => {
    if (runTaggingMutation.isPending) return;
    try {
      const res = await runTaggingMutation.mutateAsync();
      setLastTaggingRun(res);
      if (res.busy) {
        toast.info(
          'Tiến trình AI gắn chủ đề hiện đang chạy. Vui lòng thử lại sau ít giây.',
        );
        return;
      }
      if (res.processed === 0) {
        toast.info('Không có bài viết nào đang chờ gắn chủ đề.');
        return;
      }
      toast.success(
        `Đã xử lý ${res.processed} bài viết (gắn thành công ${res.tagged}, thử lại ${res.retried}, lỗi ${res.failed}).`,
      );
    } catch (error) {
      const message = isApiError(error)
        ? error.message
        : 'Không thể chạy lô AI gắn chủ đề lúc này.';
      toast.error(message);
    }
  };

  const handleRetryFailedTagging = async () => {
    if (retryFailedTaggingMutation.isPending) return;
    try {
      const res = await retryFailedTaggingMutation.mutateAsync();
      if (res.resetCount === 0) {
        toast.info('Hiện không có bài viết gắn chủ đề nào ở trạng thái lỗi.');
        return;
      }
      toast.success(
        `Đã đưa ${res.resetCount.toLocaleString('vi-VN')} bài viết lỗi quay lại hàng đợi chờ gắn chủ đề.`,
      );
    } catch (error) {
      const message = isApiError(error)
        ? error.message
        : 'Không thể đặt lại các bài gắn chủ đề lỗi.';
      toast.error(message);
    }
  };

  const handleRefreshAll = async () => {
    if (isManualRefreshing) return;
    setIsManualRefreshing(true);
    try {
      const [settingsRes, overviewRes] = await Promise.all([
        settingsQuery.refetch(),
        overviewQuery.refetch(),
      ]);
      if (settingsRes.data?.runtime && !isDirty) {
        setFormValues(toFormValues(settingsRes.data.runtime));
      }
      if (settingsRes.isError || overviewRes.isError) {
        toast.error('Không thể làm mới đầy đủ trạng thái AI.');
        return;
      }
      toast.success('Đã cập nhật trạng thái và cấu hình AI mới nhất.');
    } finally {
      setIsManualRefreshing(false);
    }
  };

  const handleRetryLoad = () => {
    void Promise.all([settingsQuery.refetch(), overviewQuery.refetch()]);
  };

  const handleRetrySettings = () => {
    void settingsQuery.refetch();
  };

  const handleRetryOverview = () => {
    void overviewQuery.refetch();
  };

  const handleNavigateAnalytics = () => {
    navigate(ROUTES.ADMIN.ANALYTICS);
  };

  const handleNavigateAiReviewsQueue = () => {
    navigate(`${ROUTES.ADMIN.POSTS}?tab=ai-reviews`);
  };

  return {
    overview: overviewQuery.data ?? null,
    savedRuntime,
    infrastructure,
    formValues,
    validationErrors,
    isDirty,
    isLoading: settingsQuery.isLoading || overviewQuery.isLoading,
    isError: settingsQuery.isError && overviewQuery.isError,
    isSettingsError: settingsQuery.isError,
    isOverviewError: overviewQuery.isError,
    isSaving: updateSettingsMutation.isPending,
    isCheckingHealth: healthCheckMutation.isPending,
    isRunningTagging: runTaggingMutation.isPending,
    isRetryingFailedTagging: retryFailedTaggingMutation.isPending,
    isManualRefreshing,
    isRiskySaveConfirmOpen,
    riskySaveWarningText,
    lastHealthCheck,
    lastTaggingRun,
    handleToggleBooleanField,
    handleNumberFieldChange,
    handleFailModeChange,
    handleUpdatedNoteChange,
    handleResetForm,
    handleSubmitSettings,
    handleConfirmRiskySave,
    handleCancelRiskySave,
    handleRunHealthCheck,
    handleRunTaggingNow,
    handleRetryFailedTagging,
    handleRefreshAll,
    handleRetryLoad,
    handleRetrySettings,
    handleRetryOverview,
    handleNavigateAnalytics,
    handleNavigateAiReviewsQueue,
  };
}

export type AdminAiController = ReturnType<typeof useAdminAiController>;
