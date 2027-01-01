import type { MediaViolationInfo, PaginationMeta } from '@/core';
import type { Post } from '@/features/posts';

export type GroupPrivacy = 'PUBLIC' | 'PRIVATE';
export type GroupJoinPolicy = 'OPEN' | 'APPROVAL_REQUIRED' | 'QUESTIONS_REQUIRED';
export type GroupMemberRole = 'OWNER' | 'ADMIN' | 'MEMBER';
export type GroupMemberStatus = 'PENDING' | 'APPROVED' | 'INVITED';
export type GroupListScope = 'discover' | 'joined' | 'managed' | 'invited';
export type GroupListSortBy = 'popular' | 'recent';
export type AdminGroupStatusFilter = 'ALL' | 'ACTIVE' | 'LOCKED' | 'VIOLATED';
export type AdminGroupPostFilter = 'ALL' | 'ACTIVE' | 'HIDDEN' | 'VIOLATED' | 'PINNED';

export interface GroupJoinQuestion {
  id: string;
  question: string;
  required: boolean;
}

export interface GroupRule {
  id: string;
  title: string;
  description: string;
}

export interface GroupJoinAnswer {
  questionId: string;
  question: string;
  answer: string;
}

export interface GroupUserSummary {
  id: string;
  fullName: string;
  email?: string;
  avatarUrl: string | null;
  avatarViolation?: MediaViolationInfo | null;
}

export interface GroupMembershipSnapshot {
  id: string;
  role: GroupMemberRole;
  status: GroupMemberStatus;
  joinedAt: string | null;
  invitedBy: GroupUserSummary | null;
}

export interface GroupSummary {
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
  avatarViolation: MediaViolationInfo | null;
  coverViolation: MediaViolationInfo | null;
  creator: GroupUserSummary;
  myMembership: GroupMembershipSnapshot | null;
  pendingRequestsCount?: number;
  pendingPostsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface GroupDetail extends GroupSummary {
  joinQuestions: GroupJoinQuestion[];
  rules: GroupRule[];
}

export interface GroupMemberItem {
  id: string;
  userId: string;
  role: GroupMemberRole;
  status: GroupMemberStatus;
  joinedAt: string | null;
  user: GroupUserSummary;
}

export interface GroupJoinRequestItem {
  id: string;
  userId: string;
  status: GroupMemberStatus;
  joinAnswers: GroupJoinAnswer[];
  createdAt: string;
  user: GroupUserSummary;
}

export interface PaginatedGroupsResult {
  items: GroupSummary[];
  meta: PaginationMeta;
}

export interface PaginatedGroupMembersResult {
  items: GroupMemberItem[];
  meta: PaginationMeta;
}

export interface PaginatedGroupJoinRequestsResult {
  items: GroupJoinRequestItem[];
  meta: PaginationMeta;
}

export interface PaginatedGroupPostsResult {
  items: Post[];
  meta: PaginationMeta;
}

export interface GroupsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  scope?: GroupListScope;
  privacy?: GroupPrivacy;
  sortBy?: GroupListSortBy;
}

export interface GroupMembersQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: GroupMemberRole;
}

export interface CreateGroupPayload {
  name: string;
  description?: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  privacy?: GroupPrivacy;
  joinPolicy?: GroupJoinPolicy;
  requirePostApproval?: boolean;
  joinQuestions?: Array<{ id?: string; question: string; required?: boolean }>;
  rules?: Array<{ id?: string; title: string; description?: string }>;
}

export type UpdateGroupPayload = Partial<CreateGroupPayload>;

export interface JoinGroupPayload {
  answers?: Array<{ questionId: string; answer: string }>;
}

export interface GroupBulkActionResult {
  processedCount: number;
}

export type GroupMyPostsStatus = 'published' | 'rejected';

export interface GroupMyPostsQueryParams {
  page?: number;
  limit?: number;
  status?: GroupMyPostsStatus;
}

export interface GroupMyProfileSummary {
  joinedAt: string | null;
  role: GroupMemberRole;
  publishedCount: number;
  pendingCount: number;
  rejectedCount: number;
}

export interface GroupMyPostsResult {
  posts: Post[];
  pagination: PaginationMeta;
  summary: GroupMyProfileSummary;
}

export interface AdminGroupStatistics {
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

export interface AdminGroupItem {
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
  lockedBy: GroupUserSummary | null;
  isViolationFlagged: boolean;
  violationReason: string | null;
  violationFlaggedAt: string | null;
  avatarViolation: MediaViolationInfo | null;
  coverViolation: MediaViolationInfo | null;
  creator: GroupUserSummary;
  createdAt: string;
  updatedAt: string;
}

export interface AdminGroupDetail extends AdminGroupItem {
  joinQuestions: GroupJoinQuestion[];
  rules: GroupRule[];
}

export interface PaginatedAdminGroupsResult {
  items: AdminGroupItem[];
  meta: PaginationMeta;
}

export interface AdminGroupsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  privacy?: GroupPrivacy;
  joinPolicy?: GroupJoinPolicy;
  status?: AdminGroupStatusFilter;
  requirePostApproval?: 'true' | 'false';
}

export interface AdminGroupPostsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  filter?: AdminGroupPostFilter;
}

export interface AdminUpdateGroupSettingsPayload {
  privacy?: GroupPrivacy;
  joinPolicy?: GroupJoinPolicy;
  requirePostApproval?: boolean;
  joinQuestions?: Array<{ id?: string; question: string; required?: boolean }>;
}
