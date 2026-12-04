import { useMemo } from 'react';
import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { supportService } from '../services/support.service';
import type {
  AddSupportMemberPayload,
  AdminSearchAdminsQueryParams,
  AdminSupportConversationsQueryParams,
  AdminSupportRequestsQueryParams,
  ClientSupportConversationsQueryParams,
  ClientSupportRequestsQueryParams,
  CreateAdminDirectConversationPayload,
  CreateAdminGroupConversationPayload,
  CreateSupportRequestPayload,
  RemoveSupportMemberPayload,
  SupportConversationDetail,
  SupportRequestDetail,
  UpdateAdminGroupSubjectPayload,
  UpdateSupportRequestStatusPayload,
} from '../types/support.types';
import { supportKeys } from './support.keys';

const SUPPORT_CACHE_STALE_TIME_MS = 2 * 60 * 1000;
const SUPPORT_ADMINS_STALE_TIME_MS = 5 * 60 * 1000;
const SUPPORT_PENDING_COUNT_STALE_TIME_MS = 60 * 1000;

function primeAdminRequestCaches(
  queryClient: QueryClient,
  data: SupportRequestDetail,
): void {
  queryClient.setQueryData(supportKeys.adminRequestDetail(data.id), data);
  void queryClient.invalidateQueries({ queryKey: supportKeys.adminRequests() });
  void queryClient.invalidateQueries({
    queryKey: supportKeys.adminPendingCount(),
  });
  void queryClient.invalidateQueries({
    queryKey: supportKeys.adminConversations(),
  });
}

function primeAdminConversationCaches(
  queryClient: QueryClient,
  data: SupportConversationDetail,
): void {
  queryClient.setQueryData(supportKeys.adminConversationDetail(data.id), data);
  queryClient.setQueryData(
    supportKeys.adminConversationMembers(data.id),
    data.members,
  );
  void queryClient.invalidateQueries({
    queryKey: supportKeys.adminConversations(),
  });
  if (data.requestId) {
    void queryClient.invalidateQueries({
      queryKey: supportKeys.adminRequests(),
    });
  }
}

export function useClientSupportRequestsQuery(
  params: ClientSupportRequestsQueryParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: supportKeys.clientRequestList(params),
    queryFn: () => supportService.getClientRequests(params),
    placeholderData: keepPreviousData,
    staleTime: SUPPORT_CACHE_STALE_TIME_MS,
    enabled: options?.enabled ?? true,
  });
}

export function useClientSupportRequestDetailQuery(
  requestId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const id = requestId?.trim() ?? '';
  return useQuery({
    queryKey: supportKeys.clientRequestDetail(id),
    queryFn: () => supportService.getClientRequestDetail(id),
    enabled: Boolean(id) && (options?.enabled ?? true),
    staleTime: SUPPORT_CACHE_STALE_TIME_MS,
  });
}

export function useClientSupportConversationsQuery(
  params: ClientSupportConversationsQueryParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: supportKeys.clientConversationList(params),
    queryFn: () => supportService.getClientConversations(params),
    placeholderData: keepPreviousData,
    staleTime: SUPPORT_CACHE_STALE_TIME_MS,
    enabled: options?.enabled ?? true,
  });
}

export function useClientSupportConversationDetailQuery(
  conversationId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const id = conversationId?.trim() ?? '';
  return useQuery({
    queryKey: supportKeys.clientConversationDetail(id),
    queryFn: () => supportService.getClientConversationDetail(id),
    enabled: Boolean(id) && (options?.enabled ?? true),
    staleTime: SUPPORT_CACHE_STALE_TIME_MS,
  });
}

export function useCreateSupportRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSupportRequestPayload) =>
      supportService.createRequest(payload),
    onSuccess: (data) => {
      queryClient.setQueryData(supportKeys.clientRequestDetail(data.id), data);
      void queryClient.invalidateQueries({
        queryKey: supportKeys.clientRequests(),
      });
    },
  });
}

export function useAdminSupportPendingCountQuery(options?: {
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: supportKeys.adminPendingCount(),
    queryFn: () => supportService.getAdminPendingCount(),
    staleTime: SUPPORT_PENDING_COUNT_STALE_TIME_MS,
    enabled: options?.enabled ?? true,
  });
}

export function useAdminSupportRequestsQuery(
  params: AdminSupportRequestsQueryParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: supportKeys.adminRequestList(params),
    queryFn: () => supportService.getAdminRequests(params),
    placeholderData: keepPreviousData,
    staleTime: SUPPORT_CACHE_STALE_TIME_MS,
    enabled: options?.enabled ?? true,
  });
}

export function useAdminSupportRequestDetailQuery(
  requestId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const id = requestId?.trim() ?? '';
  return useQuery({
    queryKey: supportKeys.adminRequestDetail(id),
    queryFn: () => supportService.getAdminRequestDetail(id),
    enabled: Boolean(id) && (options?.enabled ?? true),
    staleTime: SUPPORT_CACHE_STALE_TIME_MS,
  });
}

export function useAcceptSupportRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) =>
      supportService.acceptSupportRequest(requestId),
    onSuccess: (data) => {
      primeAdminRequestCaches(queryClient, data);
    },
  });
}

export function useUpdateSupportRequestStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, status, note }: UpdateSupportRequestStatusPayload) =>
      supportService.updateSupportRequestStatus(requestId, status, note),
    onSuccess: (data) => {
      primeAdminRequestCaches(queryClient, data);
    },
  });
}

export function useAdminSupportSearchAdminsQuery(
  params: AdminSearchAdminsQueryParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: supportKeys.adminSearchAdmins(params),
    queryFn: () => supportService.searchAdmins(params),
    placeholderData: keepPreviousData,
    staleTime: SUPPORT_ADMINS_STALE_TIME_MS,
    enabled: options?.enabled ?? true,
  });
}

export function useAdminSupportConversationsQuery(
  params: AdminSupportConversationsQueryParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: supportKeys.adminConversationList(params),
    queryFn: () => supportService.getAdminConversations(params),
    placeholderData: keepPreviousData,
    staleTime: SUPPORT_CACHE_STALE_TIME_MS,
    enabled: options?.enabled ?? true,
  });
}

export function useAdminSupportConversationDetailQuery(
  conversationId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const id = conversationId?.trim() ?? '';
  return useQuery({
    queryKey: supportKeys.adminConversationDetail(id),
    queryFn: () => supportService.getAdminConversationDetail(id),
    enabled: Boolean(id) && (options?.enabled ?? true),
    staleTime: SUPPORT_CACHE_STALE_TIME_MS,
  });
}

export function useAdminSupportConversationMembersQuery(
  conversationId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const id = conversationId?.trim() ?? '';
  return useQuery({
    queryKey: supportKeys.adminConversationMembers(id),
    queryFn: () => supportService.getAdminConversationMembers(id),
    enabled: Boolean(id) && (options?.enabled ?? true),
    staleTime: SUPPORT_CACHE_STALE_TIME_MS,
  });
}

export function useCreateAdminDirectConversationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAdminDirectConversationPayload) =>
      supportService.createOrGetAdminDirectConversation(payload),
    onSuccess: (data) => {
      primeAdminConversationCaches(queryClient, data);
    },
  });
}

export function useCreateAdminGroupConversationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAdminGroupConversationPayload) =>
      supportService.createAdminGroupConversation(payload),
    onSuccess: (data) => {
      primeAdminConversationCaches(queryClient, data);
    },
  });
}

export function useUpdateAdminGroupSubjectMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId, subject }: UpdateAdminGroupSubjectPayload) =>
      supportService.updateAdminGroupSubject(conversationId, subject),
    onSuccess: (data) => {
      primeAdminConversationCaches(queryClient, data);
    },
  });
}

export function useLeaveAdminGroupConversationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (conversationId: string) =>
      supportService.leaveAdminGroupConversation(conversationId),
    onSuccess: (_, conversationId) => {
      queryClient.removeQueries({
        queryKey: supportKeys.adminConversationDetail(conversationId),
      });
      void queryClient.invalidateQueries({
        queryKey: supportKeys.adminConversations(),
      });
    },
  });
}

export function useAddSupportCollaboratorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId, adminId }: AddSupportMemberPayload) =>
      supportService.addAdminCollaborator(conversationId, adminId),
    onSuccess: (data) => {
      primeAdminConversationCaches(queryClient, data);
    },
  });
}

export function useRemoveSupportCollaboratorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId, adminId }: RemoveSupportMemberPayload) =>
      supportService.removeAdminCollaborator(conversationId, adminId),
    onSuccess: (data) => {
      primeAdminConversationCaches(queryClient, data);
      void queryClient.invalidateQueries({
        queryKey: supportKeys.adminRequests(),
      });
    },
  });
}

export function useInitiatePostAppealOutreachMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (appealId: string) =>
      supportService.initiatePostAppealOutreach(appealId),
    onSuccess: (data) => {
      primeAdminConversationCaches(queryClient, data);
    },
  });
}

export function useSupportCacheActions() {
  const queryClient = useQueryClient();

  return useMemo(
    () => ({
      prefetchAdminRequestDetail: (id: string) => {
        const normalizedId = id.trim();
        if (!normalizedId) return Promise.resolve();
        return queryClient.prefetchQuery({
          queryKey: supportKeys.adminRequestDetail(normalizedId),
          queryFn: () => supportService.getAdminRequestDetail(normalizedId),
          staleTime: SUPPORT_CACHE_STALE_TIME_MS,
        });
      },
      prefetchAdminConversationDetail: (id: string) => {
        const normalizedId = id.trim();
        if (!normalizedId) return Promise.resolve();
        return queryClient.prefetchQuery({
          queryKey: supportKeys.adminConversationDetail(normalizedId),
          queryFn: () =>
            supportService.getAdminConversationDetail(normalizedId),
          staleTime: SUPPORT_CACHE_STALE_TIME_MS,
        });
      },
      prefetchAdminConversations: (
        params: AdminSupportConversationsQueryParams = {},
      ) =>
        queryClient.prefetchQuery({
          queryKey: supportKeys.adminConversationList(params),
          queryFn: () => supportService.getAdminConversations(params),
          staleTime: SUPPORT_CACHE_STALE_TIME_MS,
        }),
      prefetchClientRequestDetail: (id: string) => {
        const normalizedId = id.trim();
        if (!normalizedId) return Promise.resolve();
        return queryClient.prefetchQuery({
          queryKey: supportKeys.clientRequestDetail(normalizedId),
          queryFn: () => supportService.getClientRequestDetail(normalizedId),
          staleTime: SUPPORT_CACHE_STALE_TIME_MS,
        });
      },
      prefetchClientConversationDetail: (id: string) => {
        const normalizedId = id.trim();
        if (!normalizedId) return Promise.resolve();
        return queryClient.prefetchQuery({
          queryKey: supportKeys.clientConversationDetail(normalizedId),
          queryFn: () =>
            supportService.getClientConversationDetail(normalizedId),
          staleTime: SUPPORT_CACHE_STALE_TIME_MS,
        });
      },
      prefetchClientConversations: (
        params: ClientSupportConversationsQueryParams = {},
      ) =>
        queryClient.prefetchQuery({
          queryKey: supportKeys.clientConversationList(params),
          queryFn: () => supportService.getClientConversations(params),
          staleTime: SUPPORT_CACHE_STALE_TIME_MS,
        }),
      invalidateAdminSupport: () =>
        queryClient.invalidateQueries({
          queryKey: supportKeys.admin(),
        }),
    }),
    [queryClient],
  );
}
