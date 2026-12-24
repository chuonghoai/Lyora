import type { MediaViolationInfo, PaginationMeta } from '@/core';
import type { GroupMemberRole, GroupPrivacy } from '@/features/groups/types/group.types';
import type {
  TextMentionInput,
  TextMentionItem,
} from '@/features/hashtags/types/hashtag.types';

export type PostVisibility = 'PUBLIC' | 'FRIENDS' | 'PRIVATE';

export type GroupPostApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface PostGroupSummary {
  id: string;
  name: string;
  avatarUrl: string | null;
  privacy: GroupPrivacy;
}

export type ReactionType = 'LIKE' | 'LOVE' | 'HAHA' | 'WOW' | 'SAD' | 'ANGRY';

export type PostMediaType = 'IMAGE' | 'VIDEO' | 'AUDIO';

export interface PostMediaItem {
  id?: string;
  url: string;
  type: PostMediaType;
  alt?: string;
  duration?: number;
  fileName?: string;
  size?: number;
}

export interface PostOwnerWarning {
  id: string;
  action: 'WARN' | 'HIDE_POST' | 'REMOVE_POST' | 'LOCK_USER' | string;
  reasons: string[];
  note: string;
  isRead: boolean;
  createdAt: string;
}

export interface PostViolationFlag {
  reason: string;
  flaggedAt: string | null;
}

export interface PostAuthor {
  id: string;
  fullName: string;
  email?: string;
  avatarUrl?: string | null;
  avatarViolation?: MediaViolationInfo | null;
}

export interface PostComment {
  id: string;
  parentId?: string | null;
  author: PostAuthor;
  content: string;
  mentions?: TextMentionItem[];
  media?: PostMediaItem | null;
  reactionCount?: number;
  reactionBreakdown?: ReactionBreakdown;
  userReaction?: ReactionType | null;
  createdAt: string;
}

export type ReactionBreakdown = Record<ReactionType, number>;

export type PostShareMode = 'FEED' | 'LINK';

export interface SharedPostPreview {
  id: string;
  isUnavailable: boolean;
  author?: PostAuthor;
  content?: string;
  hashtags?: string[];
  mentions?: TextMentionItem[];
  visibility?: PostVisibility;
  media?: PostMediaItem[];
  moderationStatus?: PostModerationStatus;
  createdAt?: string;
}

export type PostAppealStatus = 'PENDING' | 'RESTORED' | 'REJECTED';

export type AdminPostAppealStatusFilter = 'ALL' | PostAppealStatus;

export interface PostAppealSummary {
  id: string;
  status: PostAppealStatus;
  reasonCategory: string;
  reasonDetail: string;
  adminEvidence: string | null;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: { id: string; fullName: string } | null;
}

export interface PostTaggedUser {
  id: string;
  fullName: string;
}

export interface Post {
  id: string;
  author: PostAuthor;
  content: string;
  visibility: PostVisibility;
  media: PostMediaItem[];
  taggedUserIds?: string[];
  taggedUsers?: PostTaggedUser[];
  hashtags?: string[];
  mentions?: TextMentionItem[];
  group?: PostGroupSummary | null;
  groupApprovalStatus?: GroupPostApprovalStatus | null;
  groupRejectionReason?: string | null;
  groupReviewedAt?: string | null;
  groupPinnedAt?: string | null;
  authorGroupRole?: GroupMemberRole | null;
  sharedPostId?: string | null;
  sharedPost?: SharedPostPreview | null;
  isSharedPostUnavailable?: boolean;
  moderationStatus?: PostModerationStatus;
  moderationReason?: string | null;
  moderatedAt?: string | null;
  violationFlag?: PostViolationFlag | null;
  /** Cảnh cáo gần nhất của bài viết, backend chỉ trả về cho chính tác giả. */
  ownerWarning?: PostOwnerWarning | null;
  appeal?: PostAppealSummary | null;
  appeals?: PostAppealSummary[];
  reactionCount: number;
  reactionBreakdown: ReactionBreakdown;
  userReaction: ReactionType | null;
  commentCount: number;
  comments: PostComment[];
  shareCount: number;
  bookmarkCount: number;
  isBookmarked: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface PostCommentsQueryParams {
  page?: number;
  limit?: number;
}

export interface PaginatedPostCommentsResult {
  items: PostComment[];
  meta: PaginationMeta;
}

export interface CreatePostAppealPayload {
  postId: string;
  reasonCategory: string;
  reasonDetail: string;
}

export type PostsFeedFilter = 'all' | 'mine' | 'friends' | 'saved' | 'groups';

/**
 * `latest`: mới nhất trước (mặc định).
 * `recommended`: bảng tin đề xuất — backend chỉ áp dụng cho filter all/friends
 * không kèm search/authorId/visibility/mediaType, còn lại tự về `latest`.
 */
export type PostsSortMode = 'latest' | 'recommended' | 'popular';

export interface PostsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  hashtag?: string;
  filter?: PostsFeedFilter;
  groupId?: string;
  authorId?: string;
  visibility?: PostVisibility;
  mediaType?: PostMediaType;
  sort?: PostsSortMode;
}

export interface PaginatedPostsResult {
  items: Post[];
  meta: PaginationMeta;
}

export interface CreatePostPayload {
  content: string;
  visibility: PostVisibility;
  media?: PostMediaItem[];
  taggedUserIds?: string[];
  mentions?: TextMentionInput[];
  groupId?: string;
}

export interface UpdatePostPayload {
  postId: string;
  content: string;
  visibility: PostVisibility;
  media: PostMediaItem[];
  taggedUserIds?: string[];
  mentions?: TextMentionInput[];
  isSharedPost?: boolean;
}

export type ReactionUpdateMode = 'toggle' | 'set';

export interface ReactPostPayload {
  postId: string;
  reactionType: ReactionType | null;
  mode?: ReactionUpdateMode;
}

export interface ReactCommentPayload {
  postId: string;
  commentId: string;
  reactionType: ReactionType;
}

export interface CreateCommentPayload {
  postId: string;
  content: string;
  media?: PostMediaItem | null;
  parentId?: string | null;
  mentions?: TextMentionInput[];
}

export interface PostReactionUser {
  id: string;
  user: PostAuthor;
  reactionType: ReactionType;
  createdAt: string;
}

export interface PostReactionsQueryParams {
  page?: number;
  limit?: number;
  reactionType?: ReactionType;
}

export interface PaginatedPostReactionsResult {
  items: PostReactionUser[];
  meta: PaginationMeta;
  breakdown: ReactionBreakdown;
}

export interface PostShareUser {
  id: string;
  user: PostAuthor;
  shareMode?: PostShareMode;
  createdAt: string;
}

export interface SharePostPayload {
  postId: string;
  mode: PostShareMode;
  content?: string;
  visibility?: PostVisibility;
}

export interface PostSharesQueryParams {
  page?: number;
  limit?: number;
}

export interface PaginatedPostSharesResult {
  items: PostShareUser[];
  meta: PaginationMeta;
}

export type PostSuggestionTone =
  | 'FRIENDLY'
  | 'FUNNY'
  | 'PROFESSIONAL'
  | 'INSPIRING'
  | 'CONCISE';

export interface SuggestPostMediaContextItem {
  type: PostMediaType;
  fileName?: string;
  alt?: string;
  duration?: number;
}

export interface SuggestPostContentPayload {
  topic?: string;
  currentContent?: string;
  tone: PostSuggestionTone;
  visibility?: PostVisibility;
  taggedUserNames?: string[];
  mediaItems?: SuggestPostMediaContextItem[];
  mediaFiles?: File[];
}

export interface PostContentSuggestion {
  id: string;
  content: string;
}

export interface PostSuggestionsResult {
  tone: PostSuggestionTone;
  suggestions: PostContentSuggestion[];
}

export type PostModerationStatus = 'ACTIVE' | 'HIDDEN';

export type AdminPostStatusFilter = 'ALL' | PostModerationStatus;

export type AdminPostAuthorRole = 'SUPER_ADMIN' | 'ADMIN' | 'CLIENT';

export type AdminPostAuthorRoleFilter = 'ALL' | AdminPostAuthorRole;

export type AdminPostVisibilityFilter = 'ALL' | PostVisibility;

export type AdminPostMediaFilter = 'ALL' | 'WITH_MEDIA' | 'TEXT_ONLY';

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

export interface AdminPostAuthor {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  avatarViolation?: MediaViolationInfo | null;
  role: AdminPostAuthorRole;
}

export interface AdminPostModeratorSummary {
  id: string;
  fullName: string;
  email: string;
}

export interface AdminPostComment {
  id: string;
  author: AdminPostAuthor;
  content: string;
  mentions?: TextMentionItem[];
  media: PostMediaItem | null;
  createdAt: string;
}

export interface AdminPostItem {
  id: string;
  author: AdminPostAuthor;
  content: string;
  hashtags?: string[];
  mentions?: TextMentionItem[];
  visibility: PostVisibility;
  media: PostMediaItem[];
  taggedUserIds: string[];
  group?: PostGroupSummary | null;
  groupApprovalStatus?: GroupPostApprovalStatus | null;
  sharedPostId?: string | null;
  sharedPost?: SharedPostPreview | null;
  isSharedPostUnavailable?: boolean;
  moderationStatus: PostModerationStatus;
  moderationReason: string | null;
  moderatedAt: string | null;
  moderatedBy: AdminPostModeratorSummary | null;
  violationFlag?: PostViolationFlag | null;
  reactionCount: number;
  commentCount: number;
  shareCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPostDetail extends AdminPostItem {
  reactionBreakdown: ReactionBreakdown;
  comments: AdminPostComment[];
}

export interface AdminPostsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  hashtag?: string;
  hashtags?: string[];
  status?: AdminPostStatusFilter;
  visibility?: PostVisibility;
  authorRole?: AdminPostAuthorRole;
  hasMedia?: 'true' | 'false';
}

export interface PaginatedAdminPostsResult {
  items: AdminPostItem[];
  meta: PaginationMeta;
}

export interface HideAdminPostPayload {
  postId: string;
  reason: string;
}

export interface FlagAdminPostViolationPayload {
  postId: string;
  reason: string;
}

export interface RemoveAdminPostPayload {
  postId: string;
  reason?: string;
}

export interface RemoveAdminCommentPayload {
  postId: string;
  commentId: string;
  reason?: string;
}

export interface AdminPostAppealItem {
  id: string;
  postId: string;
  post: {
    id: string;
    content: string;
    visibility: PostVisibility;
    media: PostMediaItem[];
    sharedPostId?: string | null;
    sharedPost?: SharedPostPreview | null;
    moderationStatus: PostModerationStatus;
    moderationReason: string | null;
    moderatedAt: string | null;
    createdAt: string;
  };
  appellant: AdminPostAuthor;
  reasonCategory: string;
  reasonDetail: string;
  status: PostAppealStatus;
  adminEvidence: string | null;
  resolvedAt: string | null;
  resolvedBy: AdminPostModeratorSummary | null;
  totalAppealsCount: number;
  hasEvidence: boolean;
  recentAppeals: PostAppealSummary[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminPostAppealsQueryParams {
  page?: number;
  limit?: number;
  status?: AdminPostAppealStatusFilter;
  search?: string;
}

export interface PaginatedAdminPostAppealsResult {
  items: AdminPostAppealItem[];
  meta: PaginationMeta;
}

export interface AdminPostAppealHistoryItem {
  id: string;
  postId: string;
  roundNumber: number;
  appellant: AdminPostAuthor;
  reasonCategory: string;
  reasonDetail: string;
  status: PostAppealStatus;
  adminEvidence: string | null;
  resolvedAt: string | null;
  resolvedBy: AdminPostModeratorSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPostAppealHistoryQueryParams {
  page?: number;
  limit?: number;
}

export interface PaginatedAdminPostAppealHistoryResult {
  items: AdminPostAppealHistoryItem[];
  meta: PaginationMeta;
}

export interface RejectPostAppealPayload {
  appealId: string;
  evidence: string;
}

export type PostModerationReviewActionType = 'CREATE' | 'UPDATE' | 'SHARE';

export type PostModerationReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type AdminPostModerationReviewStatusFilter =
  | 'ALL'
  | PostModerationReviewStatus;

export type PostAiModerationSeverity = 'LOW' | 'MEDIUM' | 'HIGH';

export type PostAiViolationCategory =
  | 'HATE_SPEECH'
  | 'HARASSMENT'
  | 'VIOLENCE'
  | 'ADULT_CONTENT'
  | 'SPAM_COMMERCIAL'
  | 'SCAM_MISINFO'
  | 'PRIVACY_DOXXING'
  | 'SAFETY_POLICY'
  | 'AI_UNAVAILABLE'
  | 'OTHER';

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

export interface SubmitPostModerationReviewPayload {
  reviewToken: string;
  authorNote?: string;
}

export interface SubmitPostModerationReviewResponse {
  id: string;
  status: PostModerationReviewStatus;
  actionType: PostModerationReviewActionType;
  createdAt: string;
}

export interface AdminPostModerationReviewTargetPreview {
  id: string;
  content: string;
  visibility: PostVisibility;
  authorName: string;
  mediaCount: number;
}

export interface AdminPostModerationReviewItem {
  id: string;
  actionType: PostModerationReviewActionType;
  targetPostId: string | null;
  targetPostPreview: AdminPostModerationReviewTargetPreview | null;
  publishedPostId: string | null;
  author: AdminPostAuthor;
  content: string;
  visibility: PostVisibility;
  media: PostMediaItem[];
  taggedUserIds: string[];
  taggedUsers: PostTaggedUser[];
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

export interface AdminPostModerationReviewsQueryParams {
  page?: number;
  limit?: number;
  reviewId?: string;
  status?: AdminPostModerationReviewStatusFilter;
  severity?: PostAiModerationSeverity;
  actionType?: PostModerationReviewActionType;
  search?: string;
}

export interface PaginatedAdminPostModerationReviewsResult {
  items: AdminPostModerationReviewItem[];
  meta: PaginationMeta;
}

export interface ApprovePostModerationReviewPayload {
  reviewId: string;
  adminNote?: string;
}

export interface ApprovePostModerationReviewResponse {
  review: AdminPostModerationReviewItem;
  publishedPostId: string;
}

export interface RejectPostModerationReviewPayload {
  reviewId: string;
  reason: string;
}

export type AdminTopLikedReactionFilter = 'ALL' | ReactionType;

export interface AdminTopLikedPostItem {
  rank: number;
  id: string;
  author: AdminPostAuthor;
  content: string;
  visibility: PostVisibility;
  moderationStatus: PostModerationStatus;
  mediaCount: number;
  thumbnailUrl: string | null;
  monthlyReactionCount: number;
  totalReactionCount: number;
  reactionBreakdown: ReactionBreakdown;
  commentCount: number;
  shareCount: number;
  createdAt: string;
}

export interface AdminTopLikedPostsSummary {
  totalMonthlyReactions: number;
  rankedPostsCount: number;
}

export interface AdminTopLikedPostsQueryParams {
  page?: number;
  limit?: number;
  month?: string;
  reactionType?: AdminTopLikedReactionFilter;
  visibility?: PostVisibility;
  status?: AdminPostStatusFilter;
  search?: string;
}

export interface AdminTopLikedPostsResponse {
  month: string;
  summary: AdminTopLikedPostsSummary;
  items: AdminTopLikedPostItem[];
  meta: PaginationMeta;
}
