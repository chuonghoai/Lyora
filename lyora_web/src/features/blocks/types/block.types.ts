import type { PaginationMeta } from '@/core';

export interface BlockStatus {
  isBlockedByMe: boolean;
  isBlockedByTarget: boolean;
  isAnyBlocked: boolean;
}

export interface BlockedUserSummary {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  workplace: string | null;
  location: string | null;
}

export interface BlockActionResult {
  blockedUserId: string;
  blockedUser: BlockedUserSummary;
  isBlockedByMe: true;
  isFriend: boolean;
  blockedAt: string;
}

export interface UnblockActionResult {
  unblockedUserId: string;
  isBlockedByMe: false;
}

export interface BlockedUserItem {
  id: string;
  blockedUserId: string;
  blockedAt: string;
  isFriend: boolean;
  user: BlockedUserSummary;
}

export interface PaginatedBlockedUsers {
  items: BlockedUserItem[];
  meta: PaginationMeta;
}

export interface BlockedUsersQueryParams {
  page?: number;
  limit?: number;
  search?: string;
}
