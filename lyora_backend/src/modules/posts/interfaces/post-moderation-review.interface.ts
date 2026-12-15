import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import {
  PostAiModerationSeverity,
  PostAiViolationCategory,
  PostModerationReviewActionType,
  PostModerationReviewStatus,
  PostVisibility,
} from '../enums/post.enums';
import type { PostMediaItem } from './post-media.interface';
import type {
  AdminPostAuthorResponse,
  AdminPostModeratorSummary,
} from './admin-post.interface';
import type { PostTaggedUserResponse } from './post-response.interface';

export interface PostAiModerationBlockDetails {
  reviewId?: string | null;
  reviewToken: string;
  expiresInSeconds: number;
  actionType: PostModerationReviewActionType;
  targetPostId: string | null;
  severity: PostAiModerationSeverity;
  categories: PostAiViolationCategory[];
  summary: string;
  explanation: string;
  isTechnicalFallback: boolean;
}

export interface PostModerationReviewTargetPreview {
  id: string;
  content: string;
  visibility: PostVisibility;
  authorName: string;
  mediaCount: number;
}

export interface PostModerationReviewItemResponse {
  id: string;
  actionType: PostModerationReviewActionType;
  targetPostId: string | null;
  targetPostPreview: PostModerationReviewTargetPreview | null;
  publishedPostId: string | null;
  author: AdminPostAuthorResponse;
  content: string;
  visibility: PostVisibility;
  media: PostMediaItem[];
  taggedUserIds: string[];
  taggedUsers: PostTaggedUserResponse[];
  authorNote: string | null;
  aiSeverity: PostAiModerationSeverity;
  aiCategories: PostAiViolationCategory[];
  aiSummary: string;
  aiExplanation: string;
  aiModel: string | null;
  isTechnicalFallback: boolean;
  status: PostModerationReviewStatus;
  reviewedBy: AdminPostModeratorSummary | null;
  reviewedAt: string | null;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedPostModerationReviews {
  items: PostModerationReviewItemResponse[];
  meta: PaginationMetaDto;
}

export interface SubmitPostModerationReviewResponse {
  id: string;
  status: PostModerationReviewStatus;
  actionType: PostModerationReviewActionType;
  createdAt: string;
}

export interface ApprovePostModerationReviewResponse {
  review: PostModerationReviewItemResponse;
  publishedPostId: string;
}
