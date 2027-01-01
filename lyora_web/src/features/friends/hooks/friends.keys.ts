import type { FriendSuggestionsQueryParams } from '../types/friend.types';

export const friendsKeys = {
  all: ['friends'] as const,
  accepted: () => [...friendsKeys.all, 'accepted'] as const,
  acceptedPaginated: (search: string) =>
    [...friendsKeys.all, 'accepted-paginated', search.trim()] as const,
  suggestions: () => [...friendsKeys.all, 'suggestions'] as const,
  suggestionsList: (params: FriendSuggestionsQueryParams = {}) =>
    [
      ...friendsKeys.suggestions(),
      'list',
      {
        mode: params.mode ?? 'ALL',
        radiusKm: params.radiusKm ?? 25,
        page: params.page ?? 1,
        limit: params.limit ?? 12,
      },
    ] as const,
  suggestionsInfinite: (
    params: Omit<FriendSuggestionsQueryParams, 'page'> = {},
  ) =>
    [
      ...friendsKeys.suggestions(),
      'infinite',
      {
        mode: params.mode ?? 'ALL',
        radiusKm: params.radiusKm ?? 25,
        limit: params.limit ?? 12,
      },
    ] as const,
  searches: () => [...friendsKeys.all, 'search'] as const,
  search: (query: string) => [...friendsKeys.all, 'search', query] as const,
  receivedRequests: () => [...friendsKeys.all, 'received-requests'] as const,
  sentRequests: () => [...friendsKeys.all, 'sent-requests'] as const,
};
