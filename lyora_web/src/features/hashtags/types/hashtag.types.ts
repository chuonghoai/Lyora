import type { PaginationMeta } from '@/core';

export type HashtagStatus = 'ACTIVE' | 'MUTED' | 'BLOCKED';

export interface TextMentionInput {
  userId: string;
  displayName: string;
  offset: number;
  length: number;
}

export interface TextMentionItem extends TextMentionInput {
  fullName: string;
  avatarUrl?: string | null;
}

export interface MentionSuggestionUser {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  isFriend: boolean;
}

export interface HashtagSummary {
  id: string;
  name: string;
  normalizedName: string;
  slug: string;
  status: HashtagStatus;
  isFeatured: boolean;
  postsCount: number;
  recentPostsCount?: number;
}

export interface HashtagDetail {
  id: string | null;
  name: string;
  normalizedName: string;
  slug: string;
  status: HashtagStatus;
  isFeatured: boolean;
  postsCount: number;
  moderationReason: string | null;
}

export type AdminHashtagStatusFilter = 'ALL' | HashtagStatus;
export type AdminHashtagSort = 'posts_desc' | 'recent_7d_desc' | 'newest';

export interface AdminHashtagItem {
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

export interface AdminHashtagsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: AdminHashtagStatusFilter;
  featuredOnly?: 'true' | 'false';
  sort?: AdminHashtagSort;
}

export interface PaginatedAdminHashtagsResult {
  items: AdminHashtagItem[];
  meta: PaginationMeta;
}

export interface ModerateHashtagPayload {
  id: string;
  status: HashtagStatus;
  reason?: string;
}

export interface FeatureHashtagPayload {
  id: string;
  isFeatured: boolean;
}
