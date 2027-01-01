import type { PaginationMeta } from '@/core';
import type { TextMentionInput } from '@/features/hashtags/types/hashtag.types';
import {
  flagPostViolationSchema,
  hidePostModerationSchema,
  rejectPostAppealSchema,
  rejectPostModerationReviewSchema,
  removeModerationReasonSchema,
  submitPostModerationReviewSchema,
  suggestPostContentSchema,
  updatePostSchema,
  updateSharedPostSchema,
} from '../models/post.model';
import { postRepository, type IPostRepository } from '../repositories/post.repository';
import type {
  AdminPostAppealHistoryQueryParams,
  AdminPostAppealItem,
  AdminPostAppealsQueryParams,
  AdminPostDetail,
  AdminPostModerationReviewItem,
  AdminPostModerationReviewsQueryParams,
  AdminPostsQueryParams,
  AdminPostStatistics,
  AdminTopLikedPostItem,
  AdminTopLikedPostsQueryParams,
  AdminTopLikedPostsResponse,
  ApprovePostModerationReviewResponse,
  CreatePostAppealPayload,
  CreatePostPayload,
  PaginatedAdminPostAppealHistoryResult,
  PaginatedAdminPostAppealsResult,
  PaginatedAdminPostModerationReviewsResult,
  PaginatedAdminPostsResult,
  PaginatedPostCommentsResult,
  PaginatedPostReactionsResult,
  PaginatedPostSharesResult,
  PaginatedPostsResult,
  Post,
  PostAppealSummary,
  PostAuthor,
  PostComment,
  PostCommentsQueryParams,
  PostMediaItem,
  PostReactionsQueryParams,
  PostSharesQueryParams,
  PostsQueryParams,
  PostSuggestionsResult,
  ReactionBreakdown,
  ReactionType,
  SharePostPayload,
  ReactionUpdateMode,
  SubmitPostModerationReviewPayload,
  SubmitPostModerationReviewResponse,
  SuggestPostContentPayload,
  UpdatePostPayload,
} from '../types/post.types';

export interface IPostService {
  getPosts(params: PostsQueryParams): Promise<PaginatedPostsResult>;
  getPostById(postId: string): Promise<Post>;
  getPostComments(
    postId: string,
    params: PostCommentsQueryParams,
  ): Promise<PaginatedPostCommentsResult>;
  createPostAppeal(payload: CreatePostAppealPayload): Promise<PostAppealSummary>;
  getFriends(): Promise<PostAuthor[]>;
  uploadMedia(files: File[]): Promise<PostMediaItem[]>;
  createPost(payload: CreatePostPayload): Promise<Post>;
  deletePost(postId: string): Promise<void>;
  updatePost(payload: UpdatePostPayload): Promise<Post>;
  suggestContent(payload: SuggestPostContentPayload): Promise<PostSuggestionsResult>;
  reactPost(
    postId: string,
    reactionType: ReactionType | null,
    mode?: ReactionUpdateMode,
  ): Promise<Post>;
  getPostReactions(
    postId: string,
    params: PostReactionsQueryParams,
  ): Promise<PaginatedPostReactionsResult>;
  reactComment(
    postId: string,
    commentId: string,
    reactionType: ReactionType,
  ): Promise<PostComment>;
  getCommentReactions(
    postId: string,
    commentId: string,
    params: PostReactionsQueryParams,
  ): Promise<PaginatedPostReactionsResult>;
  getPostShares(
    postId: string,
    params: PostSharesQueryParams,
  ): Promise<PaginatedPostSharesResult>;
  toggleBookmark(postId: string): Promise<Post>;
  sharePost(
    postId: string,
    payload?: Omit<SharePostPayload, 'postId'>,
  ): Promise<Post>;
  hidePost(postId: string): Promise<{ hidden: boolean }>;
  unhidePost(postId: string): Promise<{ hidden: boolean }>;
  addComment(
    postId: string,
    content: string,
    media?: PostMediaItem | null,
    parentId?: string | null,
    mentions?: TextMentionInput[],
  ): Promise<PostComment>;
  deleteComment(
    postId: string,
    commentId: string,
  ): Promise<{
    deletedCommentId: string;
    deletedCount: number;
    commentsCount: number;
  }>;
  getAdminPostStatistics(): Promise<AdminPostStatistics>;
  getAdminPosts(params: AdminPostsQueryParams): Promise<PaginatedAdminPostsResult>;
  getAdminPostDetail(postId: string): Promise<AdminPostDetail>;
  hidePostAsAdmin(postId: string, reason: string): Promise<AdminPostDetail>;
  restorePostAsAdmin(postId: string): Promise<AdminPostDetail>;
  flagPostViolationAsAdmin(postId: string, reason: string): Promise<AdminPostDetail>;
  unflagPostViolationAsAdmin(postId: string): Promise<AdminPostDetail>;
  removePostAsAdmin(postId: string, reason?: string): Promise<void>;
  removeCommentAsAdmin(
    postId: string,
    commentId: string,
    reason?: string,
  ): Promise<void>;
  getAdminPostAppeals(
    params?: AdminPostAppealsQueryParams,
  ): Promise<PaginatedAdminPostAppealsResult>;
  getAdminPostAppealsHistory(
    postId: string,
    params?: AdminPostAppealHistoryQueryParams,
  ): Promise<PaginatedAdminPostAppealHistoryResult>;
  restorePostAppealAsAdmin(appealId: string): Promise<AdminPostAppealItem>;
  rejectPostAppealAsAdmin(
    appealId: string,
    evidence: string,
  ): Promise<AdminPostAppealItem>;
}

function createEmptyBreakdown(): ReactionBreakdown {
  return { LIKE: 0, LOVE: 0, HAHA: 0, WOW: 0, SAD: 0, ANGRY: 0 };
}

function normalizeHashtagList(tags?: string[]): string[] {
  if (!tags || tags.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const cleaned = raw.trim().replace(/^#+/, '').trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

export class PostService implements IPostService {
  private repository: IPostRepository;

  constructor(repository: IPostRepository = postRepository) {
    this.repository = repository;
  }

  async getPosts(params: PostsQueryParams): Promise<PaginatedPostsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 5;

    const response = await this.repository.getPosts({
      ...params,
      page,
      limit,
    });

    const items = response.data ?? [];
    const fallbackMeta: PaginationMeta = {
      page,
      limit,
      totalItems: items.length,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: page > 1,
    };

    return {
      items,
      meta: response.meta ?? fallbackMeta,
    };
  }

  async getPostById(postId: string): Promise<Post> {
    const response = await this.repository.getPostById(postId);
    return response.data;
  }

  async getPostComments(
    postId: string,
    params: PostCommentsQueryParams = {},
  ): Promise<PaginatedPostCommentsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const response = await this.repository.getPostComments(postId, {
      page,
      limit,
    });
    const items = response.data ?? [];
    return {
      items,
      meta: response.meta ?? {
        page,
        limit,
        totalItems: items.length,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: page > 1,
      },
    };
  }

  async createPostAppeal(
    payload: CreatePostAppealPayload,
  ): Promise<PostAppealSummary> {
    const response = await this.repository.createPostAppeal(payload);
    return response.data;
  }

  async getFriends(): Promise<PostAuthor[]> {
    const response = await this.repository.getFriends();
    return response.data ?? [];
  }

  async uploadMedia(files: File[]): Promise<PostMediaItem[]> {
    if (files.length === 0) return [];
    const response = await this.repository.uploadMedia(files);
    return response.data ?? [];
  }

  async createPost(payload: CreatePostPayload): Promise<Post> {
    const response = await this.repository.createPost(payload);
    return response.data;
  }

  async deletePost(postId: string): Promise<void> {
    await this.repository.deletePost(postId);
  }

  async updatePost(payload: UpdatePostPayload): Promise<Post> {
    const schema = payload.isSharedPost ? updateSharedPostSchema : updatePostSchema;
    const parsed = schema.safeParse({
      content: payload.content,
      visibility: payload.visibility,
      media: payload.media,
    });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Nội dung bài viết chưa hợp lệ',
      );
    }

    const response = await this.repository.updatePost(payload.postId, {
      content: parsed.data.content,
      visibility: parsed.data.visibility,
      media: parsed.data.media,
      taggedUserIds: payload.taggedUserIds ?? [],
      ...(payload.mentions !== undefined ? { mentions: payload.mentions } : {}),
    });
    return response.data;
  }

  async suggestContent(
    payload: SuggestPostContentPayload,
  ): Promise<PostSuggestionsResult> {
    const parsed = suggestPostContentSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Thông tin gợi ý chưa hợp lệ',
      );
    }

    const taggedUserNames = (parsed.data.taggedUserNames ?? [])
      .map((name) => name.trim())
      .filter(Boolean);
    const mediaItems = parsed.data.mediaItems ?? [];
    const mediaFiles = parsed.data.mediaFiles ?? [];

    const cleanPayload: SuggestPostContentPayload = {
      tone: parsed.data.tone,
      ...(parsed.data.topic ? { topic: parsed.data.topic } : {}),
      ...(parsed.data.currentContent
        ? { currentContent: parsed.data.currentContent }
        : {}),
      ...(parsed.data.visibility ? { visibility: parsed.data.visibility } : {}),
      ...(taggedUserNames.length > 0 ? { taggedUserNames } : {}),
      ...(mediaItems.length > 0 ? { mediaItems } : {}),
      ...(mediaFiles.length > 0 ? { mediaFiles } : {}),
    };

    const response = await this.repository.suggestContent(cleanPayload);
    return response.data;
  }

  async reactPost(
    postId: string,
    reactionType: ReactionType | null,
    mode?: ReactionUpdateMode,
  ): Promise<Post> {
    const response = await this.repository.reactPost(postId, reactionType, mode);
    return response.data;
  }

  async getPostReactions(
    postId: string,
    params: PostReactionsQueryParams,
  ): Promise<PaginatedPostReactionsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 6;
    const response = await this.repository.getPostReactions(postId, {
      ...params,
      page,
      limit,
    });
    const items = response.data ?? [];
    const breakdown = createEmptyBreakdown();
    for (const item of items) {
      breakdown[item.reactionType] = (breakdown[item.reactionType] ?? 0) + 1;
    }
    return {
      items,
      meta: response.meta ?? {
        page,
        limit,
        totalItems: items.length,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: page > 1,
      },
      breakdown,
    };
  }

  async reactComment(
    postId: string,
    commentId: string,
    reactionType: ReactionType,
  ): Promise<PostComment> {
    const response = await this.repository.reactComment(
      postId,
      commentId,
      reactionType,
    );
    return response.data;
  }

  async getCommentReactions(
    postId: string,
    commentId: string,
    params: PostReactionsQueryParams,
  ): Promise<PaginatedPostReactionsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 6;
    const response = await this.repository.getCommentReactions(postId, commentId, {
      ...params,
      page,
      limit,
    });
    const items = response.data ?? [];
    const breakdown = createEmptyBreakdown();
    for (const item of items) {
      breakdown[item.reactionType] = (breakdown[item.reactionType] ?? 0) + 1;
    }
    return {
      items,
      meta: response.meta ?? {
        page,
        limit,
        totalItems: items.length,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: page > 1,
      },
      breakdown,
    };
  }

  async getPostShares(
    postId: string,
    params: PostSharesQueryParams,
  ): Promise<PaginatedPostSharesResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const response = await this.repository.getPostShares(postId, {
      ...params,
      page,
      limit,
    });
    const items = response.data ?? [];
    return {
      items,
      meta: response.meta ?? {
        page,
        limit,
        totalItems: items.length,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: page > 1,
      },
    };
  }

  async toggleBookmark(postId: string): Promise<Post> {
    const response = await this.repository.toggleBookmark(postId);
    return response.data;
  }

  async sharePost(
    postId: string,
    payload?: Omit<SharePostPayload, 'postId'>,
  ): Promise<Post> {
    const response = await this.repository.sharePost(postId, payload);
    return response.data;
  }

  async hidePost(postId: string): Promise<{ hidden: boolean }> {
    const response = await this.repository.hidePost(postId);
    return response.data;
  }

  async unhidePost(postId: string): Promise<{ hidden: boolean }> {
    const response = await this.repository.unhidePost(postId);
    return response.data;
  }

  async addComment(
    postId: string,
    content: string,
    media?: PostMediaItem | null,
    parentId?: string | null,
    mentions?: TextMentionInput[],
  ): Promise<PostComment> {
    const response =
      mentions !== undefined
        ? await this.repository.addComment(
            postId,
            content,
            media,
            parentId,
            mentions,
          )
        : await this.repository.addComment(postId, content, media, parentId);
    return response.data;
  }

  async deleteComment(
    postId: string,
    commentId: string,
  ): Promise<{
    deletedCommentId: string;
    deletedCount: number;
    commentsCount: number;
  }> {
    const response = await this.repository.deleteComment(postId, commentId);
    return response.data;
  }

  async getAdminPostStatistics(): Promise<AdminPostStatistics> {
    const response = await this.repository.getAdminPostStatistics();
    return response.data;
  }

  async getAdminTopLikedPosts(
    params: AdminTopLikedPostsQueryParams = {},
  ): Promise<AdminTopLikedPostsResponse> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const cleanParams: AdminTopLikedPostsQueryParams = {
      page,
      limit,
      ...(params.month ? { month: params.month } : {}),
      ...(params.reactionType && params.reactionType !== 'ALL'
        ? { reactionType: params.reactionType }
        : {}),
      ...(params.visibility ? { visibility: params.visibility } : {}),
      ...(params.status && params.status !== 'ALL'
        ? { status: params.status }
        : {}),
      ...(params.search?.trim() ? { search: params.search.trim() } : {}),
    };
    const response = await this.repository.getAdminTopLikedPosts(cleanParams);
    const rawData = response.data as
      | Partial<AdminTopLikedPostsResponse>
      | AdminTopLikedPostItem[]
      | undefined;

    const fallbackMeta: PaginationMeta = response.meta ?? {
      page,
      limit,
      totalItems: 0,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: page > 1,
    };

    if (Array.isArray(rawData)) {
      const totalMonthlyReactions = rawData.reduce(
        (sum, item) => sum + (item.monthlyReactionCount ?? 0),
        0,
      );
      return {
        month: params.month ?? '',
        summary: {
          totalMonthlyReactions,
          rankedPostsCount: fallbackMeta.totalItems || rawData.length,
        },
        items: rawData,
        meta: fallbackMeta,
      };
    }

    const items = Array.isArray(rawData?.items) ? rawData.items : [];
    const meta = rawData?.meta ?? {
      ...fallbackMeta,
      totalItems: fallbackMeta.totalItems || items.length,
    };

    return {
      month: rawData?.month ?? params.month ?? '',
      summary: {
        totalMonthlyReactions: rawData?.summary?.totalMonthlyReactions ?? 0,
        rankedPostsCount:
          rawData?.summary?.rankedPostsCount ?? meta.totalItems ?? items.length,
      },
      items,
      meta,
    };
  }

  async getAdminPosts(
    params: AdminPostsQueryParams = {},
  ): Promise<PaginatedAdminPostsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const cleanHashtags = normalizeHashtagList(params.hashtags);
    const cleanSingleHashtag =
      cleanHashtags.length === 0
        ? params.hashtag?.trim().replace(/^#+/, '').trim() || undefined
        : undefined;
    const cleanParams: AdminPostsQueryParams = {
      page,
      limit,
      ...(params.search?.trim() ? { search: params.search.trim() } : {}),
      ...(cleanSingleHashtag ? { hashtag: cleanSingleHashtag } : {}),
      ...(cleanHashtags.length > 0 ? { hashtags: cleanHashtags } : {}),
      ...(params.status && params.status !== 'ALL'
        ? { status: params.status }
        : {}),
      ...(params.visibility ? { visibility: params.visibility } : {}),
      ...(params.authorRole ? { authorRole: params.authorRole } : {}),
      ...(params.hasMedia ? { hasMedia: params.hasMedia } : {}),
    };

    const response = await this.repository.getAdminPosts(cleanParams);
    const items = response.data ?? [];
    const fallbackMeta: PaginationMeta = {
      page,
      limit,
      totalItems: items.length,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: page > 1,
    };

    return {
      items,
      meta: response.meta ?? fallbackMeta,
    };
  }

  async getAdminPostDetail(postId: string): Promise<AdminPostDetail> {
    const response = await this.repository.getAdminPostDetail(postId);
    return response.data;
  }

  async hidePostAsAdmin(
    postId: string,
    reason: string,
  ): Promise<AdminPostDetail> {
    const parsed = hidePostModerationSchema.safeParse({ reason });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Lý do ẩn bài viết chưa hợp lệ',
      );
    }
    const response = await this.repository.hideAdminPost(
      postId,
      parsed.data.reason,
    );
    return response.data;
  }

  async restorePostAsAdmin(postId: string): Promise<AdminPostDetail> {
    const response = await this.repository.restoreAdminPost(postId);
    return response.data;
  }

  async flagPostViolationAsAdmin(
    postId: string,
    reason: string,
  ): Promise<AdminPostDetail> {
    const parsed = flagPostViolationSchema.safeParse({ reason });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ??
          'Lý do đánh dấu vi phạm chưa hợp lệ',
      );
    }
    const response = await this.repository.flagAdminPostViolation(
      postId,
      parsed.data.reason,
    );
    return response.data;
  }

  async unflagPostViolationAsAdmin(postId: string): Promise<AdminPostDetail> {
    const response = await this.repository.unflagAdminPostViolation(postId);
    return response.data;
  }

  async removePostAsAdmin(postId: string, reason?: string): Promise<void> {
    const parsed = removeModerationReasonSchema.safeParse({ reason });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Lý do gỡ bỏ chưa hợp lệ',
      );
    }
    const cleanReason = parsed.data.reason?.trim() || undefined;
    await this.repository.removeAdminPost(postId, cleanReason);
  }

  async removeCommentAsAdmin(
    postId: string,
    commentId: string,
    reason?: string,
  ): Promise<void> {
    const parsed = removeModerationReasonSchema.safeParse({ reason });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Lý do gỡ bình luận chưa hợp lệ',
      );
    }
    const cleanReason = parsed.data.reason?.trim() || undefined;
    await this.repository.removeAdminComment(postId, commentId, cleanReason);
  }

  async getAdminPostAppeals(
    params: AdminPostAppealsQueryParams = {},
  ): Promise<PaginatedAdminPostAppealsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const cleanParams: AdminPostAppealsQueryParams = {
      page,
      limit,
      ...(params.status && params.status !== 'ALL'
        ? { status: params.status }
        : {}),
      ...(params.search?.trim() ? { search: params.search.trim() } : {}),
    };

    const response = await this.repository.getAdminPostAppeals(cleanParams);
    const items = response.data ?? [];
    return {
      items,
      meta: response.meta ?? {
        page,
        limit,
        totalItems: items.length,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: page > 1,
      },
    };
  }

  async getAdminPostAppealsHistory(
    postId: string,
    params: AdminPostAppealHistoryQueryParams = {},
  ): Promise<PaginatedAdminPostAppealHistoryResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const response = await this.repository.getAdminPostAppealsHistory(postId, {
      page,
      limit,
    });
    const items = response.data ?? [];
    return {
      items,
      meta: response.meta ?? {
        page,
        limit,
        totalItems: items.length,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: page > 1,
      },
    };
  }

  async restorePostAppealAsAdmin(
    appealId: string,
  ): Promise<AdminPostAppealItem> {
    const response = await this.repository.restoreAdminPostAppeal(appealId);
    return response.data;
  }

  async rejectPostAppealAsAdmin(
    appealId: string,
    evidence: string,
  ): Promise<AdminPostAppealItem> {
    const parsed = rejectPostAppealSchema.safeParse({ evidence });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Minh chứng chưa hợp lệ',
      );
    }
    const response = await this.repository.rejectAdminPostAppeal(
      appealId,
      parsed.data.evidence,
    );
    return response.data;
  }

  async submitModerationReview(
    payload: SubmitPostModerationReviewPayload,
  ): Promise<SubmitPostModerationReviewResponse> {
    const parsed = submitPostModerationReviewSchema.safeParse({
      reviewToken: payload.reviewToken,
      authorNote: payload.authorNote,
    });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ??
          'Thông tin gửi yêu cầu kiểm duyệt chưa hợp lệ',
      );
    }

    const cleanNote = parsed.data.authorNote?.trim() || undefined;
    const response = await this.repository.submitModerationReview({
      reviewToken: parsed.data.reviewToken,
      ...(cleanNote ? { authorNote: cleanNote } : {}),
    });
    return response.data;
  }

  async getAdminModerationReviews(
    params: AdminPostModerationReviewsQueryParams = {},
  ): Promise<PaginatedAdminPostModerationReviewsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const cleanParams: AdminPostModerationReviewsQueryParams = {
      page,
      limit,
      ...(params.status && params.status !== 'ALL'
        ? { status: params.status }
        : {}),
      ...(params.reviewId ? { reviewId: params.reviewId } : {}),
      ...(params.severity ? { severity: params.severity } : {}),
      ...(params.actionType ? { actionType: params.actionType } : {}),
      ...(params.search?.trim() ? { search: params.search.trim() } : {}),
    };

    const response = await this.repository.getAdminModerationReviews(cleanParams);
    const items = response.data ?? [];
    return {
      items,
      meta: response.meta ?? {
        page,
        limit,
        totalItems: items.length,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: page > 1,
      },
    };
  }

  async approveModerationReviewAsAdmin(
    reviewId: string,
    adminNote?: string,
  ): Promise<ApprovePostModerationReviewResponse> {
    const cleanNote = adminNote?.trim() || undefined;
    const response = await this.repository.approveAdminModerationReview(
      reviewId,
      cleanNote,
    );
    return response.data;
  }

  async rejectModerationReviewAsAdmin(
    reviewId: string,
    reason: string,
  ): Promise<AdminPostModerationReviewItem> {
    const parsed = rejectPostModerationReviewSchema.safeParse({ reason });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Lý do từ chối chưa hợp lệ',
      );
    }

    const response = await this.repository.rejectAdminModerationReview(
      reviewId,
      parsed.data.reason,
    );
    return response.data;
  }
}

export const postService = new PostService();
