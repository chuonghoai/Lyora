import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { setContentLimits } from '../models/content-limits.model';
import { systemSettingsService } from '../services/system-settings.service';
import type {
  ContentLimitSettings,
  SystemHealthAssessment,
  SystemHealthReport,
  UpdateContentLimitsPayload,
} from '../types/system-settings.types';
import { systemKeys } from './system.keys';

const CONTENT_LIMITS_STALE_MS = 60 * 1000;

/** Gọi một lần ở layout để cả ứng dụng dùng giới hạn admin đang cấu hình. */
export function useSyncContentLimits(enabled: boolean): void {
  const { data } = useQuery({
    queryKey: systemKeys.contentLimits(),
    queryFn: () => systemSettingsService.getContentLimits(),
    staleTime: CONTENT_LIMITS_STALE_MS,
    refetchOnWindowFocus: true,
    refetchInterval: 5 * CONTENT_LIMITS_STALE_MS,
    enabled,
  });

  useEffect(() => {
    if (data) setContentLimits(data);
  }, [data]);
}

export function useContentLimitSettingsQuery(enabled = true) {
  return useQuery<ContentLimitSettings, Error>({
    queryKey: systemKeys.contentLimitSettings(),
    queryFn: () => systemSettingsService.getContentLimitSettings(),
    staleTime: CONTENT_LIMITS_STALE_MS,
    enabled,
  });
}

export function useUpdateContentLimitsMutation() {
  const queryClient = useQueryClient();
  return useMutation<ContentLimitSettings, Error, UpdateContentLimitsPayload>({
    mutationFn: (payload) =>
      systemSettingsService.updateContentLimitSettings(payload),
    onSuccess: (data) => {
      queryClient.setQueryData(systemKeys.contentLimitSettings(), data);
      queryClient.setQueryData(systemKeys.contentLimits(), data.effective);
    },
  });
}

export function useSystemHealthReportQuery(enabled = true) {
  return useQuery<SystemHealthReport, Error>({
    queryKey: systemKeys.healthReport(),
    queryFn: () => systemSettingsService.getHealthReport(),
    staleTime: 30 * 1000,
    enabled,
  });
}

export function useAssessSystemHealthMutation() {
  const queryClient = useQueryClient();
  return useMutation<SystemHealthAssessment, Error, void>({
    mutationFn: () => systemSettingsService.assessHealth(),
    onSuccess: (data) => {
      queryClient.setQueryData(systemKeys.healthReport(), data.report);
    },
  });
}
