import type { PaginationMeta } from '@/core';

export type FriendshipStatus = 'NONE' | 'FRIEND' | 'REQUEST_SENT' | 'REQUEST_RECEIVED';

export type FriendSuggestionMode = 'ALL' | 'NEARBY' | 'MUTUAL' | 'COMMON';

export type FriendSuggestionReasonType =
  | 'NEARBY_DISTANCE'
  | 'SAME_LOCATION'
  | 'MUTUAL_FRIENDS'
  | 'SAME_EDUCATION'
  | 'SAME_WORKPLACE'
  | 'SAME_HOMETOWN'
  | 'SHARED_INTERESTS'
  | 'SHARED_GROUP'
  | 'RECENT_INTERACTION';

export interface FriendSuggestionReason {
  type: FriendSuggestionReasonType;
  label: string;
  detail?: string;
}

export interface MutualFriendPreview {
  id: string;
  fullName: string;
  avatarUrl: string | null;
}

export interface FriendDiscoveryItem {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  workplace: string | null;
  location: string | null;
  friendshipStatus: FriendshipStatus;
  mutualFriendsCount: number;
  isOnline?: boolean;
  isBlockedByMe?: boolean;
  isBlockedByPartner?: boolean;
}

export interface FriendSuggestionItem extends FriendDiscoveryItem {
  education: string | null;
  hometown: string | null;
  isOnline: boolean;
  distanceKm: number | null;
  matchScore: number;
  reasons: FriendSuggestionReason[];
  sharedTopics: string[];
  mutualFriendPreviews: MutualFriendPreview[];
}

export interface FriendSuggestionsViewerContext {
  hasNearbyLocation: boolean;
  isNearbyDiscoverable: boolean;
  locationLabel: string | null;
  geoCitySlug: string | null;
  radiusKm: number;
  geoUpdatedAt: string | null;
}

export interface FriendSuggestionsQueryParams {
  mode?: FriendSuggestionMode;
  radiusKm?: number;
  page?: number;
  limit?: number;
  refresh?: boolean;
}

export interface FriendSuggestionsResult {
  items: FriendSuggestionItem[];
  meta: PaginationMeta;
  viewerContext: FriendSuggestionsViewerContext;
}

export interface UpdateNearbyLocationPayload {
  latitude: number;
  longitude: number;
  enabled?: boolean;
}

export interface UpdateNearbyLocationResult {
  isNearbyDiscoverable: boolean;
  updatedAt?: string;
}

export interface FriendSearchResult {
  items: FriendDiscoveryItem[];
  totalItems: number;
}

export interface PaginatedFriendsResult {
  items: FriendDiscoveryItem[];
  meta: PaginationMeta;
}
