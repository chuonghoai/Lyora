import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import type { PostResponse } from '../../posts/interfaces/post-response.interface';
import type { ProfileMediaViolationDto } from '../../users/dto/flag-profile-media-violation.dto';
import {
  GroupJoinPolicy,
  GroupMemberRole,
  GroupMemberStatus,
  GroupPrivacy,
} from '../enums/group.enums';
import type {
  GroupJoinAnswer,
  GroupJoinQuestion,
  GroupRule,
} from './group-data.interface';

export interface GroupUserSummaryResponse {
  id: string;
  fullName: string;
  email?: string;
  avatarUrl: string | null;
  avatarViolation?: ProfileMediaViolationDto | null;
}

export interface GroupMembershipSnapshotResponse {
  id: string;
  role: GroupMemberRole;
  status: GroupMemberStatus;
  joinedAt: string | null;
  invitedBy: GroupUserSummaryResponse | null;
}

export interface GroupSummaryResponse {
  id: string;
  name: string;
  description: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  privacy: GroupPrivacy;
  joinPolicy: GroupJoinPolicy;
  requirePostApproval: boolean;
  membersCount: number;
  postsCount: number;
  isLocked: boolean;
  lockedReason: string | null;
  isViolationFlagged: boolean;
  violationReason: string | null;
  violationFlaggedAt: string | null;
  avatarViolation: ProfileMediaViolationDto | null;
  coverViolation: ProfileMediaViolationDto | null;
  creator: GroupUserSummaryResponse;
  myMembership: GroupMembershipSnapshotResponse | null;
  pendingRequestsCount?: number;
  pendingPostsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface GroupDetailResponse extends GroupSummaryResponse {
  joinQuestions: GroupJoinQuestion[];
  rules: GroupRule[];
}

export interface GroupMemberResponse {
  id: string;
  userId: string;
  role: GroupMemberRole;
  status: GroupMemberStatus;
  joinedAt: string | null;
  user: GroupUserSummaryResponse;
}

export interface GroupJoinRequestResponse {
  id: string;
  userId: string;
  status: GroupMemberStatus;
  joinAnswers: GroupJoinAnswer[];
  createdAt: string;
  user: GroupUserSummaryResponse;
}

export interface PaginatedGroupsResponse {
  items: GroupSummaryResponse[];
  meta: PaginationMetaDto;
}

export interface PaginatedGroupMembersResponse {
  items: GroupMemberResponse[];
  meta: PaginationMetaDto;
}

export interface PaginatedGroupJoinRequestsResponse {
  items: GroupJoinRequestResponse[];
  meta: PaginationMetaDto;
}

export interface AdminGroupStatisticsResponse {
  totalGroups: number;
  activeGroups: number;
  lockedGroups: number;
  flaggedGroups: number;
  publicGroups: number;
  privateGroups: number;
  moderationEnabledGroups: number;
  totalMembers: number;
  totalGroupPosts: number;
  pendingGroupPostsCount: number;
  groupsCreatedThisMonth: number;
}

export interface AdminGroupItemResponse {
  id: string;
  name: string;
  description: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  privacy: GroupPrivacy;
  joinPolicy: GroupJoinPolicy;
  requirePostApproval: boolean;
  membersCount: number;
  postsCount: number;
  pendingRequestsCount: number;
  pendingPostsCount: number;
  isLocked: boolean;
  lockedReason: string | null;
  lockedAt: string | null;
  lockedBy: GroupUserSummaryResponse | null;
  isViolationFlagged: boolean;
  violationReason: string | null;
  violationFlaggedAt: string | null;
  avatarViolation: ProfileMediaViolationDto | null;
  coverViolation: ProfileMediaViolationDto | null;
  creator: GroupUserSummaryResponse;
  createdAt: string;
  updatedAt: string;
}

export interface AdminGroupDetailResponse extends AdminGroupItemResponse {
  joinQuestions: GroupJoinQuestion[];
  rules: GroupRule[];
}

export interface PaginatedAdminGroupsResponse {
  items: AdminGroupItemResponse[];
  meta: PaginationMetaDto;
}

export interface GroupBulkActionResponse {
  processedCount: number;
}

export interface GroupMyProfileSummaryResponse {
  joinedAt: string | null;
  role: GroupMemberRole;
  publishedCount: number;
  pendingCount: number;
  rejectedCount: number;
}

export interface GroupMyPostsPayloadResponse {
  posts: PostResponse[];
  pagination: PaginationMetaDto;
  summary: GroupMyProfileSummaryResponse;
}
