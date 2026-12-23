import { PostMediaItem } from './post-media.interface';
import type { MentionResponseItem } from '../../hashtags/interfaces/hashtag.interface';
import type { ProfileMediaViolationDto } from '../../users/dto/flag-profile-media-violation.dto';
import {
  GroupMemberRole,
  GroupPostApprovalStatus,
  GroupPrivacy,
} from '../../groups/enums/group.enums';
import {
  PostAppealStatus,
  PostMediaType,
  PostModerationStatus,
  PostReactionType,
  PostShareMode,
  PostVisibility,
} from '../enums/post.enums';

export interface PostViolationFlagResponse {
  reason: string;
  flaggedAt: string | null;
}

/** Cảnh cáo gần nhất của bài viết, chỉ trả về cho chính tác giả. */
export interface PostOwnerWarningResponse {
  id: string;
  action: string;
  reasons: string[];
  note: string;
  isRead: boolean;
  createdAt: string;
}

export interface PostAuthorResponse {
  id: string;
  fullName: string;
  email?: string;
  avatarUrl: string | null;
  avatarViolation?: ProfileMediaViolationDto | null;
}

export interface PostCommentResponse {
  id: string;
  parentId: string | null;
  author: PostAuthorResponse;
  content: string;
  mentions?: MentionResponseItem[];
  media: PostMediaItem | null;
  reactionCount: number;
  reactionBreakdown: Record<PostReactionType, number>;
  userReaction: PostReactionType | null;
  createdAt: string;
}

export interface PostReactionUserResponse {
  id: string;
  user: PostAuthorResponse;
  reactionType: ReactionTypeAlias;
  createdAt: string;
}

type ReactionTypeAlias = PostReactionType;

export interface PostShareUserResponse {
  id: string;
  user: PostAuthorResponse;
  shareMode?: PostShareMode;
  createdAt: string;
}

export interface SharedPostPreviewResponse {
  id: string;
  isUnavailable: boolean;
  author?: PostAuthorResponse;
  content?: string;
  hashtags?: string[];
  mentions?: MentionResponseItem[];
  visibility?: PostVisibility;
  media?: PostMediaItem[];
  moderationStatus?: PostModerationStatus;
  createdAt?: string;
}

export interface PostAppealSummaryResponse {
  id: string;
  status: PostAppealStatus;
  reasonCategory: string;
  reasonDetail: string;
  adminEvidence: string | null;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: { id: string; fullName: string } | null;
}

export interface PostTaggedUserResponse {
  id: string;
  fullName: string;
}

export interface PostGroupSummaryResponse {
  id: string;
  name: string;
  avatarUrl: string | null;
  privacy: GroupPrivacy;
}

export interface PostResponse {
  id: string;
  author: PostAuthorResponse;
  content: string;
  visibility: PostVisibility;
  media: PostMediaItem[];
  taggedUserIds: string[];
  taggedUsers?: PostTaggedUserResponse[];
  hashtags?: string[];
  mentions?: MentionResponseItem[];
  group?: PostGroupSummaryResponse | null;
  groupApprovalStatus?: GroupPostApprovalStatus | null;
  groupRejectionReason?: string | null;
  groupReviewedAt?: string | null;
  groupPinnedAt?: string | null;
  authorGroupRole?: GroupMemberRole | null;
  sharedPostId?: string | null;
  sharedPost?: SharedPostPreviewResponse | null;
  isSharedPostUnavailable?: boolean;
  moderationStatus: PostModerationStatus;
  moderationReason?: string | null;
  moderatedAt?: string | null;
  violationFlag?: PostViolationFlagResponse | null;
  ownerWarning?: PostOwnerWarningResponse | null;
  appeal?: PostAppealSummaryResponse | null;
  appeals?: PostAppealSummaryResponse[];
  reactionCount: number;
  reactionBreakdown: Record<PostReactionType, number>;
  userReaction: PostReactionType | null;
  commentCount: number;
  comments: PostCommentResponse[];
  shareCount: number;
  bookmarkCount: number;
  isBookmarked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityPostSummaryResponse {
  id: string;
  content: string;
  author: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  };
  visibility: PostVisibility;
  mediaPreviewUrl: string | null;
  mediaType: PostMediaType | null;
  reactionsCount: number;
  commentsCount: number;
  sharesCount: number;
  createdAt: string;
}

export interface MyActivityItemResponse {
  id: string;
  type: 'REACTED' | 'COMMENTED' | 'SHARED' | 'SAVED';
  reactionType?: PostReactionType;
  commentId?: string;
  commentContent?: string;
  shareMode?: PostShareMode;
  sharedPostCopyId?: string | null;
  createdAt: string;
  post: ActivityPostSummaryResponse;
}
