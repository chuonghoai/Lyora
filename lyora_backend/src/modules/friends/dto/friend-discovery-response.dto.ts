import { PaginationMetaDto } from '../../../common/dto/api-response.dto';

export type FriendRelationshipStatus =
  'NONE' | 'FRIEND' | 'REQUEST_SENT' | 'REQUEST_RECEIVED';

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

export class FriendSuggestionReasonDto {
  type: FriendSuggestionReasonType;
  label: string;
  detail?: string;
}

export class MutualFriendPreviewDto {
  id: string;
  fullName: string;
  avatarUrl: string | null;
}

export class FriendDiscoveryResponseDto {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  workplace: string | null;
  location: string | null;
  friendshipStatus: FriendRelationshipStatus;
  mutualFriendsCount: number;
}

export class FriendSuggestionItemDto extends FriendDiscoveryResponseDto {
  education: string | null;
  hometown: string | null;
  isOnline: boolean;
  distanceKm: number | null;
  matchScore: number;
  reasons: FriendSuggestionReasonDto[];
  sharedTopics: string[];
  mutualFriendPreviews: MutualFriendPreviewDto[];
}

export class FriendSuggestionsViewerContextDto {
  hasNearbyLocation: boolean;
  isNearbyDiscoverable: boolean;
  locationLabel: string | null;
  geoCitySlug: string | null;
  radiusKm: number;
  geoUpdatedAt: string | null;
}

export class FriendSuggestionsPageDto {
  items: FriendSuggestionItemDto[];
  meta: PaginationMetaDto;
  viewerContext: FriendSuggestionsViewerContextDto;
}
