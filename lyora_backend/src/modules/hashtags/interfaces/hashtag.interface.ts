import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import { HashtagStatus } from '../enums/hashtag-status.enum';

export interface MentionInputItem {
  userId: string;
  displayName: string;
  offset: number;
  length: number;
}

export interface MentionResponseItem {
  userId: string;
  displayName: string;
  fullName: string;
  avatarUrl?: string | null;
  offset: number;
  length: number;
}

export interface HashtagSummaryResponse {
  id: string;
  name: string;
  normalizedName: string;
  slug: string;
  status: HashtagStatus;
  isFeatured: boolean;
  postsCount: number;
  recentPostsCount?: number;
}

export interface HashtagDetailResponse {
  id: string | null;
  name: string;
  normalizedName: string;
  slug: string;
  status: HashtagStatus;
  isFeatured: boolean;
  postsCount: number;
  moderationReason: string | null;
}

export interface AdminHashtagResponse {
  id: string;
  name: string;
  normalizedName: string;
  slug: string;
  status: HashtagStatus;
  isFeatured: boolean;
  moderationReason: string | null;
  moderatedAt: string | null;
  moderatedById: string | null;
  totalPostsCount: number;
  publicPostsCount: number;
  recent7dPostsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedAdminHashtags {
  items: AdminHashtagResponse[];
  meta: PaginationMetaDto;
}

export interface MentionSuggestionResponse {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  isFriend: boolean;
}
