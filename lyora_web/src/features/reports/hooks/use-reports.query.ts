import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { postKeys } from '@/features/posts/hooks/post.keys';
import { reportService } from '../services/report.service';
import type {
  AccountAppealCredentials,
  AdminAccountAppealsQueryParams,
  AdminReportsQueryParams,
  CreateAccountAppealPayload,
  CreateReportPayload,
  ReportTargetType,
  ResolveReportCasePayload,
} from '../types/report.types';
import { reportKeys } from './report.keys';

export function useCreateReportMutation() {
  return useMutation({
    mutationFn: (payload: CreateReportPayload) => reportService.createReport(payload),
  });
}

export function useAdminReportCasesQuery(params: AdminReportsQueryParams) {
  return useQuery({
    queryKey: reportKeys.adminCases(params),
    queryFn: () => reportService.getAdminCases(params),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useAdminReportCaseQuery(
  target: { targetType: ReportTargetType; targetId: string } | null,
) {
  return useQuery({
    queryKey: target
      ? reportKeys.adminCase(target.targetType, target.targetId)
      : [...reportKeys.admin(), 'case', 'none'],
    queryFn: () => reportService.getAdminCaseDetail(target!.targetType, target!.targetId),
    enabled: Boolean(target),
  });
}

export function useAdminReportStatisticsQuery() {
  return useQuery({
    queryKey: reportKeys.adminStatistics(),
    queryFn: () => reportService.getAdminStatistics(),
    staleTime: 15_000,
  });
}

export function useResolveReportCaseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ResolveReportCasePayload) => reportService.resolveAdminCase(payload),
    onSuccess: (detail) => {
      queryClient.setQueryData(reportKeys.adminCase(detail.targetType, detail.targetId), detail);
      void queryClient.invalidateQueries({ queryKey: reportKeys.admin() });
      void queryClient.invalidateQueries({ queryKey: postKeys.all });
    },
  });
}

export function useAdminAccountAppealsQuery(params: AdminAccountAppealsQueryParams) {
  return useQuery({
    queryKey: reportKeys.adminAccountAppeals(params),
    queryFn: () => reportService.getAdminAccountAppeals(params),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useApproveAccountAppealMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      reportService.approveAccountAppeal(id, note),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reportKeys.admin() });
    },
  });
}

export function useRejectAccountAppealMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      reportService.rejectAccountAppeal(id, note),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reportKeys.admin() });
    },
  });
}

export function useSubmitAccountAppealMutation() {
  return useMutation({
    mutationFn: (payload: CreateAccountAppealPayload) => reportService.submitAccountAppeal(payload),
  });
}

export function useLatestAccountAppealMutation() {
  return useMutation({
    mutationFn: (credentials: AccountAppealCredentials) =>
      reportService.getLatestAccountAppeal(credentials),
  });
}
