import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
  type UseQueryOptions,
} from '@tanstack/react-query';
import { adminAiService } from '../services/admin-ai.service';
import type {
  AdminAiAnalytics,
  AdminAiCsvExportResult,
  AdminAiExportType,
  AdminAiFeatureFilter,
  AdminAiHealthCheckResult,
  AdminAiLogsQueryParams,
  AdminAiOverview,
  AdminAiRange,
  AdminAiReportSummary,
  AdminAiSettingsResponse,
  AdminAiTaggingRetryResult,
  AdminAiTaggingRunResult,
  PaginatedAdminAiLogs,
  UpdateAiSettingsPayload,
} from '../types/admin-ai.types';
import { adminAiKeys } from './admin-ai.keys';

const DEFAULT_STALE_TIME_MS = 10 * 60 * 1000;

export function useAdminAiOverviewQuery(
  range: AdminAiRange = '7d',
  options?: Omit<UseQueryOptions<AdminAiOverview, Error>, 'queryKey' | 'queryFn'>,
) {
  return useQuery<AdminAiOverview, Error>({
    queryKey: adminAiKeys.overview(range),
    queryFn: () => adminAiService.getOverview(range),
    staleTime: DEFAULT_STALE_TIME_MS,
    ...options,
  });
}

export function useAdminAiAnalyticsQuery(
  range: AdminAiRange = '7d',
  feature: AdminAiFeatureFilter = 'ALL',
  options?: Omit<UseQueryOptions<AdminAiAnalytics, Error>, 'queryKey' | 'queryFn'>,
) {
  return useQuery<AdminAiAnalytics, Error>({
    queryKey: adminAiKeys.analytics(range, feature),
    queryFn: () => adminAiService.getAnalytics({ range, feature }),
    staleTime: DEFAULT_STALE_TIME_MS,
    placeholderData: keepPreviousData,
    ...options,
  });
}

export function useAdminAiSettingsQuery(
  options?: Omit<
    UseQueryOptions<AdminAiSettingsResponse, Error>,
    'queryKey' | 'queryFn'
  >,
) {
  return useQuery<AdminAiSettingsResponse, Error>({
    queryKey: adminAiKeys.settings(),
    queryFn: () => adminAiService.getSettings(),
    staleTime: DEFAULT_STALE_TIME_MS,
    ...options,
  });
}

export function useAdminAiLogsQuery(
  params: AdminAiLogsQueryParams,
  options?: Omit<
    UseQueryOptions<PaginatedAdminAiLogs, Error>,
    'queryKey' | 'queryFn'
  >,
) {
  return useQuery<PaginatedAdminAiLogs, Error>({
    queryKey: adminAiKeys.logs(params),
    queryFn: () => adminAiService.getLogs(params),
    staleTime: DEFAULT_STALE_TIME_MS,
    placeholderData: keepPreviousData,
    ...options,
  });
}

export function useAdminAiReportSummaryQuery(
  range: AdminAiRange = '7d',
  feature: AdminAiFeatureFilter = 'ALL',
  options?: Omit<
    UseQueryOptions<AdminAiReportSummary, Error>,
    'queryKey' | 'queryFn'
  >,
) {
  return useQuery<AdminAiReportSummary, Error>({
    queryKey: adminAiKeys.reportSummary(range, feature),
    queryFn: () => adminAiService.getReportSummary({ range, feature }),
    staleTime: DEFAULT_STALE_TIME_MS,
    placeholderData: keepPreviousData,
    ...options,
  });
}

export function useUpdateAdminAiSettingsMutation(
  options?: Omit<
    UseMutationOptions<
      AdminAiSettingsResponse,
      Error,
      UpdateAiSettingsPayload
    >,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();

  return useMutation<AdminAiSettingsResponse, Error, UpdateAiSettingsPayload>({
    mutationFn: (payload) => adminAiService.updateSettings(payload),
    ...options,
    onSuccess: async (data, variables, onMutateResult, context) => {
      queryClient.setQueryData(adminAiKeys.settings(), data);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminAiKeys.overviews() }),
        queryClient.invalidateQueries({ queryKey: adminAiKeys.analyticsRoot() }),
      ]);
      await options?.onSuccess?.(data, variables, onMutateResult, context);
    },
  });
}

export function useRunAdminAiHealthCheckMutation(
  options?: Omit<
    UseMutationOptions<AdminAiHealthCheckResult, Error, void>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();

  return useMutation<AdminAiHealthCheckResult, Error, void>({
    mutationFn: () => adminAiService.runHealthCheck(),
    ...options,
    onSuccess: async (data, variables, onMutateResult, context) => {
      await queryClient.invalidateQueries({ queryKey: adminAiKeys.logsRoot() });
      await options?.onSuccess?.(data, variables, onMutateResult, context);
    },
  });
}

export function useRunAdminAiTaggingMutation(
  options?: Omit<
    UseMutationOptions<AdminAiTaggingRunResult, Error, void>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();

  return useMutation<AdminAiTaggingRunResult, Error, void>({
    mutationFn: () => adminAiService.runTaggingNow(),
    ...options,
    onSuccess: async (data, variables, onMutateResult, context) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminAiKeys.overviews() }),
        queryClient.invalidateQueries({ queryKey: adminAiKeys.analyticsRoot() }),
        queryClient.invalidateQueries({ queryKey: adminAiKeys.logsRoot() }),
        queryClient.invalidateQueries({ queryKey: adminAiKeys.reportsRoot() }),
      ]);
      await options?.onSuccess?.(data, variables, onMutateResult, context);
    },
  });
}

export function useRetryFailedAdminAiTaggingMutation(
  options?: Omit<
    UseMutationOptions<AdminAiTaggingRetryResult, Error, void>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();

  return useMutation<AdminAiTaggingRetryResult, Error, void>({
    mutationFn: () => adminAiService.retryFailedTagging(),
    ...options,
    onSuccess: async (data, variables, onMutateResult, context) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminAiKeys.overviews() }),
        queryClient.invalidateQueries({ queryKey: adminAiKeys.analyticsRoot() }),
      ]);
      await options?.onSuccess?.(data, variables, onMutateResult, context);
    },
  });
}

export function useExportAdminAiReportMutation(
  options?: Omit<
    UseMutationOptions<
      AdminAiCsvExportResult,
      Error,
      {
        range: AdminAiRange;
        feature?: AdminAiFeatureFilter;
        type: AdminAiExportType;
      }
    >,
    'mutationFn'
  >,
) {
  return useMutation<
    AdminAiCsvExportResult,
    Error,
    {
      range: AdminAiRange;
      feature?: AdminAiFeatureFilter;
      type: AdminAiExportType;
    }
  >({
    mutationFn: (params) => adminAiService.exportReportCsv(params),
    ...options,
  });
}
