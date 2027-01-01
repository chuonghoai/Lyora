import {
  apiClient,
  CORE_CONSTANTS,
  type ApiResponse,
  webSocketService,
} from '@/core';
import type {
  FriendDiscoveryItem,
  FriendSearchResult,
  FriendSuggestionsQueryParams,
  FriendSuggestionsResult,
  PaginatedFriendsResult,
  UpdateNearbyLocationPayload,
  UpdateNearbyLocationResult,
} from '../types/friend.types';

export interface IFriendsRepository {
  getAcceptedFriends(): Promise<ApiResponse<FriendDiscoveryItem[]>>;
  getAcceptedFriendsPaginated(params?: {
    page?: number;
    limit?: number;
    search?: string;
    excludeBlocked?: boolean;
  }): Promise<ApiResponse<PaginatedFriendsResult>>;
  getSuggestions(
    params?: FriendSuggestionsQueryParams,
  ): Promise<ApiResponse<FriendSuggestionsResult | FriendDiscoveryItem[]>>;
  updateNearbyLocation(
    payload: UpdateNearbyLocationPayload,
  ): Promise<ApiResponse<UpdateNearbyLocationResult>>;
  clearNearbyLocation(): Promise<ApiResponse<UpdateNearbyLocationResult>>;
  dismissSuggestion(userId: string): Promise<ApiResponse<{ dismissed: boolean }>>;
  restoreDismissedSuggestion(
    userId: string,
  ): Promise<ApiResponse<{ restored: boolean }>>;
  search(query: string): Promise<ApiResponse<FriendSearchResult>>;
  getReceivedRequests(): Promise<ApiResponse<FriendDiscoveryItem[]>>;
  getSentRequests(): Promise<ApiResponse<FriendDiscoveryItem[]>>;
  sendRequest(userId: string): Promise<ApiResponse<void>>;
  acceptRequest(userId: string): Promise<ApiResponse<void>>;
  removeRequest(userId: string): Promise<ApiResponse<void>>;
  unfriend(userId: string): Promise<ApiResponse<void>>;
}

export class FriendsRepository implements IFriendsRepository {
  async getAcceptedFriends(): Promise<ApiResponse<FriendDiscoveryItem[]>> {
    return apiClient.get<
      ApiResponse<FriendDiscoveryItem[]>,
      ApiResponse<FriendDiscoveryItem[]>
    >(CORE_CONSTANTS.API_ENDPOINTS.FRIENDS);
  }

  async getAcceptedFriendsPaginated(
    params: {
      page?: number;
      limit?: number;
      search?: string;
      excludeBlocked?: boolean;
    } = {},
  ): Promise<ApiResponse<PaginatedFriendsResult>> {
    return apiClient.get<
      ApiResponse<PaginatedFriendsResult>,
      ApiResponse<PaginatedFriendsResult>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.FRIENDS}/paginated`, {
      params: {
        page: params.page ?? 1,
        limit: params.limit ?? 15,
        ...(params.search?.trim() ? { search: params.search.trim() } : {}),
        ...(params.excludeBlocked ? { excludeBlocked: true } : {}),
      },
    });
  }

  async getSuggestions(
    params: FriendSuggestionsQueryParams = {},
  ): Promise<ApiResponse<FriendSuggestionsResult | FriendDiscoveryItem[]>> {
    return apiClient.get<
      ApiResponse<FriendSuggestionsResult | FriendDiscoveryItem[]>,
      ApiResponse<FriendSuggestionsResult | FriendDiscoveryItem[]>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.FRIENDS}/suggestions`, {
      params: {
        ...(params.mode ? { mode: params.mode } : {}),
        ...(params.radiusKm ? { radiusKm: params.radiusKm } : {}),
        ...(params.page ? { page: params.page } : {}),
        ...(params.limit ? { limit: params.limit } : {}),
        ...(params.refresh ? { refresh: 'true' } : {}),
      },
    });
  }

  async updateNearbyLocation(
    payload: UpdateNearbyLocationPayload,
  ): Promise<ApiResponse<UpdateNearbyLocationResult>> {
    return apiClient.put<
      ApiResponse<UpdateNearbyLocationResult>,
      ApiResponse<UpdateNearbyLocationResult>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.FRIENDS}/suggestions/location`, payload);
  }

  async clearNearbyLocation(): Promise<ApiResponse<UpdateNearbyLocationResult>> {
    return apiClient.delete<
      ApiResponse<UpdateNearbyLocationResult>,
      ApiResponse<UpdateNearbyLocationResult>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.FRIENDS}/suggestions/location`);
  }

  async dismissSuggestion(
    userId: string,
  ): Promise<ApiResponse<{ dismissed: boolean }>> {
    return apiClient.post<
      ApiResponse<{ dismissed: boolean }>,
      ApiResponse<{ dismissed: boolean }>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.FRIENDS}/suggestions/${encodeURIComponent(userId)}/dismiss`,
    );
  }

  async restoreDismissedSuggestion(
    userId: string,
  ): Promise<ApiResponse<{ restored: boolean }>> {
    return apiClient.delete<
      ApiResponse<{ restored: boolean }>,
      ApiResponse<{ restored: boolean }>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.FRIENDS}/suggestions/${encodeURIComponent(userId)}/dismiss`,
    );
  }

  async search(query: string): Promise<ApiResponse<FriendSearchResult>> {
    return apiClient.get<
      ApiResponse<FriendSearchResult>,
      ApiResponse<FriendSearchResult>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.FRIENDS}/search`, {
      params: { q: query.trim(), page: 1, limit: 12 },
    });
  }

  async getReceivedRequests(): Promise<ApiResponse<FriendDiscoveryItem[]>> {
    return apiClient.get<
      ApiResponse<FriendDiscoveryItem[]>,
      ApiResponse<FriendDiscoveryItem[]>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.FRIENDS}/requests/received`);
  }

  async getSentRequests(): Promise<ApiResponse<FriendDiscoveryItem[]>> {
    return apiClient.get<
      ApiResponse<FriendDiscoveryItem[]>,
      ApiResponse<FriendDiscoveryItem[]>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.FRIENDS}/requests/sent`);
  }

  async sendRequest(userId: string): Promise<ApiResponse<void>> {
    await webSocketService.request('friend.request.send', { userId });
    return { success: true, data: undefined };
  }

  async acceptRequest(userId: string): Promise<ApiResponse<void>> {
    await webSocketService.request('friend.request.accept', { userId });
    return { success: true, data: undefined };
  }

  async removeRequest(userId: string): Promise<ApiResponse<void>> {
    await webSocketService.request('friend.request.remove', { userId });
    return { success: true, data: undefined };
  }

  async unfriend(userId: string): Promise<ApiResponse<void>> {
    await webSocketService.request('friend.remove', { userId });
    return { success: true, data: undefined };
  }
}

export const friendsRepository = new FriendsRepository();
