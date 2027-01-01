import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { localStorageService, useAuthStore } from '@/core';
import { friendsService } from '../services/friends.service';
import type {
  FriendDiscoveryItem,
  FriendSearchResult,
  FriendSuggestionItem,
  FriendSuggestionsQueryParams,
  FriendSuggestionsResult,
  UpdateNearbyLocationPayload,
} from '../types/friend.types';
import { friendsKeys } from './friends.keys';

const SENT_FRIEND_REQUESTS_STORAGE_PREFIX = 'lyora_sent_friend_requests';

interface SentFriendRequestRecord {
  userId: string;
  requestedAt: string;
}

function sentRequestsStorageKey(currentUserId?: string): string {
  return `${SENT_FRIEND_REQUESTS_STORAGE_PREFIX}:${currentUserId ?? 'anonymous'}`;
}

export function getSentFriendRequests(
  currentUserId?: string,
): SentFriendRequestRecord[] {
  return (
    localStorageService.getItem<SentFriendRequestRecord[]>(
      sentRequestsStorageKey(currentUserId),
    ) ?? []
  );
}

function rememberSentFriendRequest(targetUserId: string) {
  const currentUserId = useAuthStore.getState().user?.id;
  const existing = getSentFriendRequests(currentUserId);
  const records = [
    { userId: targetUserId, requestedAt: new Date().toISOString() },
    ...existing.filter((record) => record.userId !== targetUserId),
  ].slice(0, 30);
  localStorageService.setItem(sentRequestsStorageKey(currentUserId), records);
}

function invalidateFriendData(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: friendsKeys.all });
  void queryClient.invalidateQueries({ queryKey: friendsKeys.accepted() });
  void queryClient.invalidateQueries({
    queryKey: friendsKeys.receivedRequests(),
  });
  void queryClient.invalidateQueries({
    queryKey: friendsKeys.sentRequests(),
  });
  void queryClient.invalidateQueries({ queryKey: friendsKeys.suggestions() });
  void queryClient.invalidateQueries({ queryKey: ['users', 'profile-page'] });
  void queryClient.invalidateQueries({
    queryKey: ['users', 'friends-directory'],
  });
}

export function updateFriendSearchStatus(
  queryClient: QueryClient,
  userId: string,
  friendshipStatus: FriendDiscoveryItem['friendshipStatus'],
): void {
  queryClient.setQueriesData<FriendSearchResult>(
    { queryKey: friendsKeys.searches() },
    (current) =>
      current
        ? {
            ...current,
            items: current.items.map((item) =>
              item.id === userId ? { ...item, friendshipStatus } : item,
            ),
          }
        : current,
  );
}

function patchSuggestionCache(
  queryClient: QueryClient,
  updater: (items: FriendSuggestionItem[]) => FriendSuggestionItem[],
): void {
  queryClient.setQueriesData<
    FriendSuggestionsResult | InfiniteData<FriendSuggestionsResult> | FriendDiscoveryItem[]
  >({ queryKey: friendsKeys.suggestions() }, (current) => {
    if (!current) return current;
    if (Array.isArray(current)) {
      return updater(current as FriendSuggestionItem[]);
    }
    if ('pages' in current && Array.isArray(current.pages)) {
      return {
        ...current,
        pages: current.pages.map((page) => ({
          ...page,
          items: updater(page.items),
        })),
      };
    }
    if ('items' in current && Array.isArray(current.items)) {
      return {
        ...current,
        items: updater(current.items),
      };
    }
    return current;
  });
}

export function updateFriendSuggestionStatus(
  queryClient: QueryClient,
  userId: string,
  friendshipStatus: FriendDiscoveryItem['friendshipStatus'],
): void {
  patchSuggestionCache(queryClient, (items) =>
    items.map((item) =>
      item.id === userId ? { ...item, friendshipStatus } : item,
    ),
  );
}

export function removeFriendSuggestionFromCache(
  queryClient: QueryClient,
  userId: string,
): void {
  queryClient.setQueriesData<
    FriendSuggestionsResult | InfiniteData<FriendSuggestionsResult> | FriendDiscoveryItem[]
  >({ queryKey: friendsKeys.suggestions() }, (current) => {
    if (!current) return current;
    if (Array.isArray(current)) {
      return (current as FriendSuggestionItem[]).filter(
        (item) => item.id !== userId,
      );
    }
    if ('pages' in current && Array.isArray(current.pages)) {
      const existed = current.pages.some((page) =>
        page.items.some((item) => item.id === userId),
      );
      if (!existed) return current;
      return {
        ...current,
        pages: current.pages.map((page) => ({
          ...page,
          items: page.items.filter((item) => item.id !== userId),
          meta: page.meta
            ? {
                ...page.meta,
                totalItems: Math.max(0, page.meta.totalItems - 1),
              }
            : page.meta,
        })),
      };
    }
    if ('items' in current && Array.isArray(current.items)) {
      const nextItems = current.items.filter((item) => item.id !== userId);
      if (nextItems.length === current.items.length) return current;
      return {
        ...current,
        items: nextItems,
        meta: current.meta
          ? {
              ...current.meta,
              totalItems: Math.max(0, current.meta.totalItems - 1),
            }
          : current.meta,
      };
    }
    return current;
  });
}

export function useFriendSearchQuery(query: string) {
  const normalizedQuery = query.trim();
  return useQuery({
    queryKey: friendsKeys.search(normalizedQuery),
    queryFn: () => friendsService.search(normalizedQuery),
    enabled: normalizedQuery.length >= 2,
    staleTime: 30_000,
  });
}

export function useAcceptedFriendsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: friendsKeys.accepted(),
    queryFn: () => friendsService.getAcceptedFriends(),
    enabled: options?.enabled ?? true,
    staleTime: 30_000,
    refetchOnMount: 'always',
  });
}

export function useInfiniteAcceptedFriendsQuery(
  search = '',
  options?: { enabled?: boolean; limit?: number; excludeBlocked?: boolean },
) {
  const normalizedSearch = search.trim();
  const limit = options?.limit ?? 15;
  const excludeBlocked = options?.excludeBlocked ?? false;
  return useInfiniteQuery({
    queryKey: [
      ...friendsKeys.acceptedPaginated(normalizedSearch),
      excludeBlocked ? "exclude-blocked" : "all",
    ] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      friendsService.getAcceptedFriendsPaginated({
        page: pageParam,
        limit,
        search: normalizedSearch || undefined,
        excludeBlocked: excludeBlocked || undefined,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.meta?.hasNextPage ? (lastPage.meta.page ?? 1) + 1 : undefined,
    enabled: options?.enabled ?? true,
    staleTime: 30_000,
  });
}

export function useFriendSuggestionsQuery(
  params: FriendSuggestionsQueryParams = {},
  options?: { enabled?: boolean },
) {
  const normalized: FriendSuggestionsQueryParams = {
    mode: params.mode ?? 'ALL',
    radiusKm: params.radiusKm ?? 25,
    page: params.page ?? 1,
    limit: params.limit ?? 12,
  };
  return useQuery({
    queryKey: friendsKeys.suggestionsList(normalized),
    queryFn: () => friendsService.getSuggestions(normalized),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
  });
}

export function useInfiniteFriendSuggestionsQuery(
  params: Omit<FriendSuggestionsQueryParams, 'page'> = {},
  options?: { enabled?: boolean },
) {
  const mode = params.mode ?? 'ALL';
  const radiusKm = params.radiusKm ?? 25;
  const limit = params.limit ?? 12;

  return useInfiniteQuery({
    queryKey: friendsKeys.suggestionsInfinite({ mode, radiusKm, limit }),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      friendsService.getSuggestions({
        mode,
        radiusKm,
        page: pageParam,
        limit,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.meta?.hasNextPage ? (lastPage.meta.page ?? 1) + 1 : undefined,
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
  });
}

export function useRefreshFriendSuggestionsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: Omit<FriendSuggestionsQueryParams, 'page' | 'refresh'>) =>
      friendsService.getSuggestions({
        mode: params.mode ?? 'ALL',
        radiusKm: params.radiusKm ?? 25,
        page: 1,
        limit: params.limit ?? 12,
        refresh: true,
      }),
    onSuccess: (freshPage, params) => {
      queryClient.setQueryData<InfiniteData<FriendSuggestionsResult>>(
        friendsKeys.suggestionsInfinite({
          mode: params.mode ?? 'ALL',
          radiusKm: params.radiusKm ?? 25,
          limit: params.limit ?? 12,
        }),
        {
          pages: [freshPage],
          pageParams: [1],
        },
      );
    },
  });
}

export function useDismissFriendSuggestionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => friendsService.dismissSuggestion(userId),
    onMutate: async (userId) => {
      await queryClient.cancelQueries({ queryKey: friendsKeys.suggestions() });
      removeFriendSuggestionFromCache(queryClient, userId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: friendsKeys.suggestions() });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: friendsKeys.suggestions() });
    },
  });
}

export function useRestoreFriendSuggestionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      friendsService.restoreDismissedSuggestion(userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: friendsKeys.suggestions() });
    },
  });
}

export function useUpdateNearbyLocationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateNearbyLocationPayload) =>
      friendsService.updateNearbyLocation(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: friendsKeys.suggestions() });
    },
  });
}

export function useClearNearbyLocationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => friendsService.clearNearbyLocation(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: friendsKeys.suggestions() });
    },
  });
}

export function useReceivedFriendRequestsQuery() {
  return useQuery({
    queryKey: friendsKeys.receivedRequests(),
    queryFn: () => friendsService.getReceivedRequests(),
    staleTime: 30_000,
  });
}

export function useSentFriendRequestsQuery() {
  return useQuery({
    queryKey: friendsKeys.sentRequests(),
    queryFn: () => friendsService.getSentRequests(),
    staleTime: 30_000,
  });
}

export function useSendFriendRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => friendsService.sendRequest(userId),
    onMutate: async (userId) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: friendsKeys.suggestions() }),
        queryClient.cancelQueries({ queryKey: friendsKeys.searches() }),
      ]);
      updateFriendSuggestionStatus(queryClient, userId, 'REQUEST_SENT');
      updateFriendSearchStatus(queryClient, userId, 'REQUEST_SENT');
    },
    onSuccess: (_, userId) => {
      rememberSentFriendRequest(userId);
      invalidateFriendData(queryClient);
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: friendsKeys.searches() });
      void queryClient.invalidateQueries({ queryKey: friendsKeys.suggestions() });
    },
  });
}

export function useAcceptFriendRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => friendsService.acceptRequest(userId),
    onMutate: async (userId) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: friendsKeys.suggestions() }),
        queryClient.cancelQueries({ queryKey: friendsKeys.searches() }),
      ]);
      updateFriendSuggestionStatus(queryClient, userId, 'FRIEND');
      updateFriendSearchStatus(queryClient, userId, 'FRIEND');
    },
    onSuccess: () => invalidateFriendData(queryClient),
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: friendsKeys.searches() });
      void queryClient.invalidateQueries({ queryKey: friendsKeys.suggestions() });
    },
  });
}

export function useRemoveFriendRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => friendsService.removeRequest(userId),
    onMutate: async (userId) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: friendsKeys.suggestions() }),
        queryClient.cancelQueries({ queryKey: friendsKeys.searches() }),
      ]);
      updateFriendSuggestionStatus(queryClient, userId, 'NONE');
      updateFriendSearchStatus(queryClient, userId, 'NONE');
    },
    onSuccess: () => invalidateFriendData(queryClient),
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: friendsKeys.searches() });
      void queryClient.invalidateQueries({ queryKey: friendsKeys.suggestions() });
    },
  });
}

export function useUnfriendMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => friendsService.unfriend(userId),
    onMutate: async (userId) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: friendsKeys.suggestions() }),
        queryClient.cancelQueries({ queryKey: friendsKeys.searches() }),
      ]);
      updateFriendSuggestionStatus(queryClient, userId, 'NONE');
      updateFriendSearchStatus(queryClient, userId, 'NONE');
    },
    onSuccess: () => invalidateFriendData(queryClient),
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: friendsKeys.searches() });
      void queryClient.invalidateQueries({ queryKey: friendsKeys.suggestions() });
    },
  });
}
