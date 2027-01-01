import {
  DEFAULT_NEARBY_RADIUS_KM,
  updateNearbyLocationSchema,
} from '../models/friend-suggestion.model';
import {
  friendsRepository,
  type IFriendsRepository,
} from '../repositories/friends.repository';
import type {
  FriendDiscoveryItem,
  FriendSearchResult,
  FriendSuggestionItem,
  FriendSuggestionsQueryParams,
  FriendSuggestionsResult,
  PaginatedFriendsResult,
  UpdateNearbyLocationPayload,
  UpdateNearbyLocationResult,
} from '../types/friend.types';

export interface IFriendsService {
  getAcceptedFriends(): Promise<FriendDiscoveryItem[]>;
  getAcceptedFriendsPaginated(params?: {
    page?: number;
    limit?: number;
    search?: string;
    excludeBlocked?: boolean;
  }): Promise<PaginatedFriendsResult>;
  getSuggestions(
    params?: FriendSuggestionsQueryParams,
  ): Promise<FriendSuggestionsResult>;
  updateNearbyLocation(
    payload: UpdateNearbyLocationPayload,
  ): Promise<UpdateNearbyLocationResult>;
  clearNearbyLocation(): Promise<UpdateNearbyLocationResult>;
  dismissSuggestion(userId: string): Promise<{ dismissed: boolean }>;
  restoreDismissedSuggestion(userId: string): Promise<{ restored: boolean }>;
  search(query: string): Promise<FriendSearchResult>;
  getReceivedRequests(): Promise<FriendDiscoveryItem[]>;
  getSentRequests(): Promise<FriendDiscoveryItem[]>;
  sendRequest(userId: string): Promise<void>;
  acceptRequest(userId: string): Promise<void>;
  removeRequest(userId: string): Promise<void>;
  unfriend(userId: string): Promise<void>;
}

function normalizeSuggestionItem(
  item: FriendDiscoveryItem | FriendSuggestionItem,
): FriendSuggestionItem {
  const rich = item as Partial<FriendSuggestionItem>;
  return {
    id: item.id,
    fullName: item.fullName,
    avatarUrl: item.avatarUrl ?? null,
    workplace: item.workplace ?? null,
    location: item.location ?? null,
    education: rich.education ?? null,
    hometown: rich.hometown ?? null,
    friendshipStatus: item.friendshipStatus,
    mutualFriendsCount: item.mutualFriendsCount ?? 0,
    isOnline: Boolean(item.isOnline),
    distanceKm: typeof rich.distanceKm === 'number' ? rich.distanceKm : null,
    matchScore: typeof rich.matchScore === 'number' ? rich.matchScore : 0,
    reasons: Array.isArray(rich.reasons) ? rich.reasons : [],
    sharedTopics: Array.isArray(rich.sharedTopics) ? rich.sharedTopics : [],
    mutualFriendPreviews: Array.isArray(rich.mutualFriendPreviews)
      ? rich.mutualFriendPreviews
      : [],
  };
}

export class FriendsService implements IFriendsService {
  private readonly repository: IFriendsRepository;

  constructor(repository: IFriendsRepository = friendsRepository) {
    this.repository = repository;
  }

  async search(query: string): Promise<FriendSearchResult> {
    return (await this.repository.search(query)).data;
  }

  async getAcceptedFriends(): Promise<FriendDiscoveryItem[]> {
    return (await this.repository.getAcceptedFriends()).data;
  }

  async getAcceptedFriendsPaginated(
    params: {
      page?: number;
      limit?: number;
      search?: string;
      excludeBlocked?: boolean;
    } = {},
  ): Promise<PaginatedFriendsResult> {
    const response = await this.repository.getAcceptedFriendsPaginated(params);
    const raw = response.data as unknown;
    if (Array.isArray(raw)) {
      const items = raw as FriendDiscoveryItem[];
      return {
        items,
        meta: response.meta ?? {
          page: params.page ?? 1,
          limit: params.limit ?? 15,
          totalItems: items.length,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      };
    }
    return (
      (raw as PaginatedFriendsResult | undefined) ?? {
        items: [],
        meta: {
          page: params.page ?? 1,
          limit: params.limit ?? 15,
          totalItems: 0,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      }
    );
  }

  async getSuggestions(
    params: FriendSuggestionsQueryParams = {},
  ): Promise<FriendSuggestionsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 12;
    const radiusKm = params.radiusKm ?? DEFAULT_NEARBY_RADIUS_KM;
    const response = await this.repository.getSuggestions({
      mode: params.mode ?? 'ALL',
      radiusKm,
      page,
      limit,
      refresh: params.refresh,
    });

    const raw = response.data as unknown;
    const defaultViewerContext = {
      hasNearbyLocation: false,
      isNearbyDiscoverable: false,
      locationLabel: null,
      geoCitySlug: null,
      radiusKm,
      geoUpdatedAt: null,
    };

    if (Array.isArray(raw)) {
      const items = (raw as FriendDiscoveryItem[]).map(normalizeSuggestionItem);
      return {
        items,
        meta: response.meta ?? {
          page,
          limit,
          totalItems: items.length,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
        viewerContext: defaultViewerContext,
      };
    }

    const structured = raw as Partial<FriendSuggestionsResult> | undefined;
    const items = Array.isArray(structured?.items)
      ? structured.items.map(normalizeSuggestionItem)
      : [];

    return {
      items,
      meta: structured?.meta ?? {
        page,
        limit,
        totalItems: items.length,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: page > 1,
      },
      viewerContext: structured?.viewerContext ?? defaultViewerContext,
    };
  }

  async updateNearbyLocation(
    payload: UpdateNearbyLocationPayload,
  ): Promise<UpdateNearbyLocationResult> {
    const parsed = updateNearbyLocationSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Tọa độ vị trí không hợp lệ',
      );
    }
    return (await this.repository.updateNearbyLocation(parsed.data)).data;
  }

  async clearNearbyLocation(): Promise<UpdateNearbyLocationResult> {
    return (await this.repository.clearNearbyLocation()).data;
  }

  async dismissSuggestion(userId: string): Promise<{ dismissed: boolean }> {
    return (await this.repository.dismissSuggestion(userId)).data;
  }

  async restoreDismissedSuggestion(
    userId: string,
  ): Promise<{ restored: boolean }> {
    return (await this.repository.restoreDismissedSuggestion(userId)).data;
  }

  async getReceivedRequests(): Promise<FriendDiscoveryItem[]> {
    return (await this.repository.getReceivedRequests()).data;
  }

  async getSentRequests(): Promise<FriendDiscoveryItem[]> {
    return (await this.repository.getSentRequests()).data;
  }

  async sendRequest(userId: string): Promise<void> {
    await this.repository.sendRequest(userId);
  }

  async acceptRequest(userId: string): Promise<void> {
    await this.repository.acceptRequest(userId);
  }

  async removeRequest(userId: string): Promise<void> {
    await this.repository.removeRequest(userId);
  }

  async unfriend(userId: string): Promise<void> {
    await this.repository.unfriend(userId);
  }
}

export const friendsService = new FriendsService();
