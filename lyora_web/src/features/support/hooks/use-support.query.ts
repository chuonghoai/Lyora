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
  PaginatedSupportResult,
  RemoveSupportMemberPayload,
  SupportConversationDetail,
  SupportConversationSummary,
  SupportRequestDetail,
  TransferAdminGroupOwnerPayload,
  UpdateAdminGroupSubjectPayload,
  UpdateSupportRequestStatusPayload,
} from '../types/support.types';
import { supportKeys } from './support.keys';

const SUPPORT_CACHE_STALE_TIME_MS = 2 * 60 * 1000;
const SUPPORT_CONVERSATIONS_LIST_STALE_TIME_MS = 30 * 1000;
const SUPPORT_ADMINS_STALE_TIME_MS = 5 * 60 * 1000;
const SUPPORT_PENDING_COUNT_STALE_TIME_MS = 60 * 1000;

function toConversationSummary(
  detail: SupportConversationDetail,
): SupportConversationSummary {
  return {
    id: detail.id,
    type: detail.type,
    subject: detail.subject,
    avatarUrl: detail.avatarUrl ?? null,
    status: detail.status,
    clientId: detail.clientId,
    relatedEntityType: detail.relatedEntityType,
    relatedEntityId: detail.relatedEntityId,
    createdBy: detail.createdBy,
    primaryAdminId: detail.primaryAdminId,
    closedAt: detail.closedAt,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
    client: detail.client,
    primaryAdmin: detail.primaryAdmin,
    members: detail.members,
    requestId: detail.requestId,
    activeRequestCount: detail.activeRequestCount,
    totalRequestCount: detail.totalRequestCount,
    canSendMessage: detail.canSendMessage,
    isLocked: detail.isLocked,
    lockReason: detail.lockReason,
  };
}

function isMatchingTempAdminDirectPlaceholder(
  item: SupportConversationSummary,
  detail: SupportConversationDetail,
  targetAdminId?: string,
): boolean {
  if (detail.type !== 'ADMIN_DIRECT') return false;
  if (!item.id.startsWith('temp-admin-direct-')) return false;
  if (targetAdminId && item.id.startsWith(`temp-admin-direct-${targetAdminId}-`)) {
    return true;
  }
  const detailActiveIds = new Set(
    detail.members.filter((m) => m.isActive).map((m) => m.userId),
  );
  const itemActiveMembers = item.members.filter((m) => m.isActive);
  if (itemActiveMembers.length > 0 && detailActiveIds.size > 0) {
    return itemActiveMembers.every((m) => detailActiveIds.has(m.userId));
  }
  return false;
}

export function upsertAdminConversationInListCaches(
  queryClient: QueryClient,
  detail: SupportConversationDetail,
  targetAdminId?: string,
): void {
  const summary = toConversationSummary(detail);
  const targetAudience =
    detail.type === 'ADMIN_DIRECT' || detail.type === 'ADMIN_GROUP'
      ? 'ADMIN'
      : 'CLIENT';

  const entries = queryClient.getQueriesData<
    PaginatedSupportResult<SupportConversationSummary>
  >({
    queryKey: supportKeys.adminConversationLists(),
  });

  for (const [queryKey, oldData] of entries) {
    if (!oldData) continue;
    const params =
      (queryKey[queryKey.length - 1] as Record<string, unknown> | undefined) ??
      {};

    if (params.audience && params.audience !== targetAudience) {
      continue;
    }
    if (params.type && params.type !== detail.type) {
      continue;
    }
    if (params.status && params.status !== detail.status) {
      continue;
    }
    if (typeof params.search === 'string' && params.search.trim().length > 0) {
      continue;
    }

    const existingReal = oldData.items.find((item) => item.id === summary.id);
    const matchingTemp = oldData.items.find((item) =>
      isMatchingTempAdminDirectPlaceholder(item, detail, targetAdminId),
    );
    const hadMatchingEntry = Boolean(existingReal || matchingTemp);

    const mergedSummary: SupportConversationSummary = {
      ...summary,
      lastMessage:
        summary.lastMessage ??
        existingReal?.lastMessage ??
        matchingTemp?.lastMessage ??
        null,
      updatedAt:
        summary.lastMessage || !matchingTemp?.lastMessage
          ? summary.updatedAt
          : matchingTemp.updatedAt,
    };

    const nextItems = [
      mergedSummary,
      ...oldData.items.filter(
        (item) =>
          item.id !== summary.id &&
          !isMatchingTempAdminDirectPlaceholder(item, detail, targetAdminId),
      ),
    ];

    queryClient.setQueryData<PaginatedSupportResult<SupportConversationSummary>>(
      queryKey,
      {
        items: nextItems,
        meta: hadMatchingEntry
          ? oldData.meta
          : {
              ...oldData.meta,
              totalItems: oldData.meta.totalItems + 1,
            },
      },
    );
  }
}

function removeAdminConversationFromListCaches(
  queryClient: QueryClient,
  conversationId: string,
): void {
  const entries = queryClient.getQueriesData<
    PaginatedSupportResult<SupportConversationSummary>
  >({
    queryKey: supportKeys.adminConversationLists(),
  });

  for (const [queryKey, oldData] of entries) {
    if (!oldData) continue;
    const hadItem = oldData.items.some((item) => item.id === conversationId);
    if (!hadItem) continue;

    queryClient.setQueryData<PaginatedSupportResult<SupportConversationSummary>>(
      queryKey,
      {
        items: oldData.items.filter((item) => item.id !== conversationId),
        meta: {
          ...oldData.meta,
          totalItems: Math.max(0, oldData.meta.totalItems - 1),
        },
      },
    );
  }
}

function primeAdminRequestCaches(
  queryClient: QueryClient,
  data: SupportRequestDetail,
): Promise<unknown> {
  queryClient.setQueryData(supportKeys.adminRequestDetail(data.id), data);
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: supportKeys.adminRequests() }),
    queryClient.invalidateQueries({
      queryKey: supportKeys.adminPendingCount(),
    }),
    queryClient.invalidateQueries({
      queryKey: supportKeys.adminConversationLists(),
      refetchType: 'all',
    }),
    ...(data.conversationId
      ? [
          queryClient.invalidateQueries({
            queryKey: supportKeys.adminConversationDetail(data.conversationId),
          }),
        ]
      : []),
  ]);
}

function primeAdminConversationCaches(
  queryClient: QueryClient,
  data: SupportConversationDetail,
  targetAdminId?: string,
): Promise<unknown> {
  queryClient.setQueryData(supportKeys.adminConversationDetail(data.id), data);
  queryClient.setQueryData(
    supportKeys.adminConversationMembers(data.id),
    data.members,
  );
  upsertAdminConversationInListCaches(queryClient, data, targetAdminId);

  return Promise.all([
    queryClient.invalidateQueries({
      queryKey: supportKeys.adminConversationLists(),
      refetchType: 'all',
    }),
    ...(data.requestId
      ? [
          queryClient.invalidateQueries({
            queryKey: supportKeys.adminRequests(),
          }),
        ]
      : []),
  ]);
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
    staleTime: SUPPORT_CONVERSATIONS_LIST_STALE_TIME_MS,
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
    enabled: Boolean(id && !id.startsWith('temp-')) && (options?.enabled ?? true),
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
      return queryClient.invalidateQueries({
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
    onSuccess: (data) => primeAdminRequestCaches(queryClient, data),
  });
}

export function useUpdateSupportRequestStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, status, note }: UpdateSupportRequestStatusPayload) =>
      supportService.updateSupportRequestStatus(requestId, status, note),
    onSuccess: (data) => primeAdminRequestCaches(queryClient, data),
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
    staleTime: SUPPORT_CONVERSATIONS_LIST_STALE_TIME_MS,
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
    enabled: Boolean(id && !id.startsWith('temp-')) && (options?.enabled ?? true),
    staleTime: SUPPORT_CACHE_STALE_TIME_MS,
  });
}

export function useAdminDirectLookupQuery(
  targetAdminId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const id = targetAdminId?.trim() ?? '';
  return useQuery({
    queryKey: supportKeys.adminDirectLookup(id),
    queryFn: () => supportService.lookupAdminDirectConversation(id),
    enabled: Boolean(id) && (options?.enabled ?? true),
    staleTime: 0,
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
    onSuccess: (data, variables) => {
      void primeAdminConversationCaches(
        queryClient,
        data,
        variables.targetAdminId,
      );
    },
  });
}

export function useUploadAdminGroupAvatarMutation() {
  return useMutation({
    mutationFn: (file: File) => supportService.uploadAdminGroupAvatar(file),
  });
}

export function useCreateAdminGroupConversationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAdminGroupConversationPayload) =>
      supportService.createAdminGroupConversation(payload),
    onSuccess: (data) => primeAdminConversationCaches(queryClient, data),
  });
}

export function useUpdateAdminGroupSubjectMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      conversationId,
      subject,
      avatarUrl,
    }: UpdateAdminGroupSubjectPayload) =>
      supportService.updateAdminGroupSubject(conversationId, subject, avatarUrl),
    onSuccess: (data) => {
      void primeAdminConversationCaches(queryClient, data);
    },
  });
}

export function useTransferAdminGroupOwnerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      conversationId,
      newOwnerId,
    }: TransferAdminGroupOwnerPayload) =>
      supportService.transferAdminGroupOwner(conversationId, newOwnerId),
    onSuccess: (data) => primeAdminConversationCaches(queryClient, data),
  });
}

export function useLeaveAdminGroupConversationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (conversationId: string) =>
      supportService.leaveAdminGroupConversation(conversationId),
    onSuccess: (_, conversationId) => {
      removeAdminConversationFromListCaches(queryClient, conversationId);
      queryClient.removeQueries({
        queryKey: supportKeys.adminConversationDetail(conversationId),
      });
      return queryClient.invalidateQueries({
        queryKey: supportKeys.adminConversationLists(),
        refetchType: 'all',
      });
    },
  });
}

export function useDissolveAdminGroupConversationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (conversationId: string) =>
      supportService.dissolveAdminGroupConversation(conversationId),
    onSuccess: (_, conversationId) => {
      removeAdminConversationFromListCaches(queryClient, conversationId);
      queryClient.removeQueries({
        queryKey: supportKeys.adminConversationDetail(conversationId),
      });
      return queryClient.invalidateQueries({
        queryKey: supportKeys.adminConversationLists(),
        refetchType: 'all',
      });
    },
  });
}

export function useAddSupportCollaboratorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId, adminId }: AddSupportMemberPayload) =>
      supportService.addAdminCollaborator(conversationId, adminId),
    onSuccess: (data) => primeAdminConversationCaches(queryClient, data),
  });
}

export function useRemoveSupportCollaboratorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId, adminId }: RemoveSupportMemberPayload) =>
      supportService.removeAdminCollaborator(conversationId, adminId),
    onSuccess: (data) =>
      Promise.all([
        primeAdminConversationCaches(queryClient, data),
        queryClient.invalidateQueries({
          queryKey: supportKeys.adminRequests(),
        }),
      ]),
  });
}

export function useInitiatePostAppealOutreachMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (appealId: string) =>
      supportService.initiatePostAppealOutreach(appealId),
    onSuccess: (data) => primeAdminConversationCaches(queryClient, data),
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
          staleTime: SUPPORT_CONVERSATIONS_LIST_STALE_TIME_MS,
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
          staleTime: SUPPORT_CONVERSATIONS_LIST_STALE_TIME_MS,
        }),
      invalidateAdminSupport: () =>
        queryClient.invalidateQueries({
          queryKey: supportKeys.admin(),
        }),
    }),
    [queryClient],
  );
}
