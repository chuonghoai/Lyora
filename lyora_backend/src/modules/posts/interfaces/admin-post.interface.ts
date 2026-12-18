import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import { UserRole } from '../../../common/enums/role.enum';
import type { ProfileMediaViolationDto } from '../../users/dto/flag-profile-media-violation.dto';
import {
  PostAppealStatus,
  PostModerationStatus,
  PostReactionType,
  PostVisibility,
} from '../enums/post.enums';
import { PostMediaItem } from './post-media.interface';
import type { MentionResponseItem } from '../../hashtags/interfaces/hashtag.interface';
import type {
  PostAppealSummaryResponse,
  PostGroupSummaryResponse,
  PostViolationFlagResponse,
  SharedPostPreviewResponse,
} from './post-response.interface';

export interface AdminPostStatistics {
  totalPosts: number;
  activePosts: number;
  hiddenPosts: number;
  pendingAppealsCount: number;
  pendingAiReviewsCount: number;
  postsToday: number;
  postsThisMonth: number;
  withMediaCount: number;
  adminPostsCount: number;
  visibilityBreakdown: Record<PostVisibility, number>;
}

export interface AdminPostAuthorResponse {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  avatarViolation?: ProfileMediaViolationDto | null;
  role: UserRole;
}

export interface AdminPostModeratorSummary {
  id: string;
  fullName: string;
  email: string;
}

export interface AdminPostCommentResponse {
  id: string;
  author: AdminPostAuthorResponse;
  content: string;
  mentions?: MentionResponseItem[];
  media: PostMediaItem | null;
  createdAt: string;
}

export interface AdminPostItemResponse {
  id: string;
  author: AdminPostAuthorResponse;
  content: string;
  hashtags?: string[];
  mentions?: MentionResponseItem[];
  visibility: PostVisibility;
  media: PostMediaItem[];
  taggedUserIds: string[];
  group?: PostGroupSummaryResponse | null;
  groupApprovalStatus?: string | null;
  sharedPostId?: string | null;
  sharedPost?: SharedPostPreviewResponse | null;
  isSharedPostUnavailable?: boolean;
  moderationStatus: PostModerationStatus;
  moderationReason: string | null;
  moderatedAt: string | null;
  moderatedBy: AdminPostModeratorSummary | null;
  violationFlag?: PostViolationFlagResponse | null;
  reactionCount: number;
  commentCount: number;
  shareCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPostDetailResponse extends AdminPostItemResponse {
  reactionBreakdown: Record<PostReactionType, number>;
  comments: AdminPostCommentResponse[];
}

export interface PaginatedAdminPosts {
  items: AdminPostItemResponse[];
  meta: PaginationMetaDto;
}

export interface AdminPostAppealItemResponse {
  id: string;
  postId: string;
  post: {
    id: string;
    content: string;
    visibility: PostVisibility;
    media: PostMediaItem[];
    sharedPostId?: string | null;
    sharedPost?: SharedPostPreviewResponse | null;
    moderationStatus: PostModerationStatus;
    moderationReason: string | null;
    moderatedAt: string | null;
    createdAt: string;
  };
  appellant: AdminPostAuthorResponse;
  reasonCategory: string;
  reasonDetail: string;
  status: PostAppealStatus;
  adminEvidence: string | null;
  resolvedAt: string | null;
  resolvedBy: AdminPostModeratorSummary | null;
  totalAppealsCount: number;
  hasEvidence: boolean;
  recentAppeals: PostAppealSummaryResponse[];
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedAdminPostAppeals {
  items: AdminPostAppealItemResponse[];
  meta: PaginationMetaDto;
}

export interface AdminPostAppealHistoryItemResponse {
  id: string;
  postId: string;
  roundNumber: number;
  appellant: AdminPostAuthorResponse;
  reasonCategory: string;
  reasonDetail: string;
  status: PostAppealStatus;
  adminEvidence: string | null;
  resolvedAt: string | null;
  resolvedBy: AdminPostModeratorSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedAdminPostAppealHistory {
  items: AdminPostAppealHistoryItemResponse[];
  meta: PaginationMetaDto;
}

export interface AdminTopLikedPostItemResponse {
  rank: number;
  id: string;
  author: AdminPostAuthorResponse;
  content: string;
  visibility: PostVisibility;
  moderationStatus: PostModerationStatus;
  mediaCount: number;
  thumbnailUrl: string | null;
  monthlyReactionCount: number;
  totalReactionCount: number;
  reactionBreakdown: Record<PostReactionType, number>;
  commentCount: number;
  shareCount: number;
  createdAt: string;
}

export interface AdminTopLikedPostsSummaryResponse {
  totalMonthlyReactions: number;
  rankedPostsCount: number;
}

export interface AdminTopLikedPostsResponse {
  month: string;
  summary: AdminTopLikedPostsSummaryResponse;
  items: AdminTopLikedPostItemResponse[];
  meta: PaginationMetaDto;
}
