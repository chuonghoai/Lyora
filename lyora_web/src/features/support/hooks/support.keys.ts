import type {
  AdminSearchAdminsQueryParams,
  AdminSupportConversationsQueryParams,
  AdminSupportRequestsQueryParams,
  ClientSupportConversationsQueryParams,
  ClientSupportRequestsQueryParams,
} from '../types/support.types';

export function normalizeQueryParams<T extends object>(
  params: T,
): Record<string, string | number | boolean> {
  const normalized: Record<string, string | number | boolean> = {};
  const sortedKeys = Object.keys(params).sort();

  for (const key of sortedKeys) {
    const rawValue = (params as Record<string, unknown>)[key];
    if (rawValue === undefined || rawValue === null) continue;
    if (typeof rawValue === 'string') {
      const trimmed = rawValue.trim();
      if (!trimmed || trimmed === 'ALL') continue;
      normalized[key] = trimmed;
      continue;
    }
    if (typeof rawValue === 'number' || typeof rawValue === 'boolean') {
      normalized[key] = rawValue;
    }
  }

  return normalized;
}

export const supportKeys = {
  all: ['support'] as const,
  client: () => [...supportKeys.all, 'client'] as const,
  clientRequests: () => [...supportKeys.client(), 'requests'] as const,
  clientRequestList: (params: ClientSupportRequestsQueryParams = {}) =>
    [...supportKeys.clientRequests(), normalizeQueryParams(params)] as const,
  clientRequestDetail: (id: string) =>
    [...supportKeys.clientRequests(), 'detail', id] as const,
  clientConversations: () =>
    [...supportKeys.client(), 'conversations'] as const,
  clientConversationLists: () =>
    [...supportKeys.clientConversations(), 'list'] as const,
  clientConversationList: (params: ClientSupportConversationsQueryParams = {}) =>
    [
      ...supportKeys.clientConversationLists(),
      normalizeQueryParams(params),
    ] as const,
  clientConversationDetail: (id: string) =>
    [...supportKeys.clientConversations(), 'detail', id] as const,
  admin: () => [...supportKeys.all, 'admin'] as const,
  adminPendingCount: () => [...supportKeys.admin(), 'pending-count'] as const,
  adminRequests: () => [...supportKeys.admin(), 'requests'] as const,
  adminRequestList: (params: AdminSupportRequestsQueryParams = {}) =>
    [...supportKeys.adminRequests(), normalizeQueryParams(params)] as const,
  adminRequestDetail: (id: string) =>
    [...supportKeys.adminRequests(), 'detail', id] as const,
  adminConversations: () => [...supportKeys.admin(), 'conversations'] as const,
  adminConversationLists: () =>
    [...supportKeys.adminConversations(), 'list'] as const,
  adminConversationList: (params: AdminSupportConversationsQueryParams = {}) =>
    [
      ...supportKeys.adminConversationLists(),
      normalizeQueryParams(params),
    ] as const,
  adminConversationDetail: (id: string) =>
    [...supportKeys.adminConversations(), 'detail', id] as const,
  adminDirectLookup: (targetAdminId: string) =>
    [...supportKeys.adminConversations(), 'direct-lookup', targetAdminId] as const,
  adminConversationMembers: (id: string) =>
    [...supportKeys.adminConversations(), 'members', id] as const,
  adminSearchAdmins: (params: AdminSearchAdminsQueryParams = {}) =>
    [...supportKeys.admin(), 'admins', normalizeQueryParams(params)] as const,
};
