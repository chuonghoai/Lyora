import { QueryClient, type InfiniteData } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import {
  formatRelativeTime,
  resolveRoleAccess,
  type ApiError,
} from '@/core';
import {
  formatAdminPostSummary,
  resolveEffectiveSharedPost,
} from '@/ui/admin/components/AdminSharedPostCard';
import {
  adminPostStatisticsSchema,
  applyOptimisticCommentReactionToCache,
  applyOptimisticPostReactionToCache,
  applyOptimisticReaction,
  buildFinalPostAppealPayload,
  captureReactionCacheSnapshot,
  createCommentSchema,
  createPostAppealFormSchema,
  createPostSchema,
  getTopReactions,
  hidePostModerationSchema,
  parseAiModerationBlockError,
  postKeys,
  PostService,
  prependPostToCachedPages,
  rejectPostAppealSchema,
  rejectPostModerationReviewSchema,
  restoreReactionCacheSnapshot,
  sharePostFeedSchema,
  submitPostModerationReviewSchema,
  suggestPostContentSchema,
  updatePostSchema,
  updateSharedPostSchema,
  type AdminPostDetail,
  type AdminPostModerationReviewItem,
  type AdminPostStatistics,
  type IPostRepository,
  type PaginatedPostCommentsResult,
  type PaginatedPostsResult,
  type Post,
  type PostComment,
} from '@/features/posts';
import { getAdminPostDetailPath, ROUTES } from '@/routes/paths';

const MOCK_POST: Post = {
  id: 'post-1',
  author: {
    id: 'user-1',
    fullName: 'Nguyễn Minh Anh',
    email: 'minhanh@lyora.vn',
    avatarUrl: 'https://example.com/avatar.jpg',
  },
  content: 'Bài viết thử nghiệm từ Backend API',
  visibility: 'PUBLIC',
  media: [],
  reactionCount: 3,
  reactionBreakdown: {
    LIKE: 2,
    LOVE: 1,
    HAHA: 0,
    WOW: 0,
    SAD: 0,
    ANGRY: 0,
  },
  userReaction: 'LIKE',
  commentCount: 0,
  comments: [],
  shareCount: 1,
  bookmarkCount: 2,
  isBookmarked: false,
  createdAt: new Date().toISOString(),
};

describe('Posts Feature, Schemas & Role Access Guard', () => {
  it('postKeys generates deterministic hierarchical query keys', () => {
    expect(postKeys.all).toEqual(['posts']);
    expect(postKeys.lists()).toEqual(['posts', 'list']);
    expect(postKeys.friends()).toEqual(['posts', 'friends']);
    expect(postKeys.reactionsForPost('post-1')).toEqual([
      'posts',
      'reactions',
      'post-1',
    ]);
    expect(postKeys.reactions('post-1', { page: 1, limit: 6 })).toEqual([
      'posts',
      'reactions',
      'post-1',
      { page: 1, limit: 6 },
    ]);
    expect(
      postKeys.commentReactionsForComment('post-1', 'cmt-1'),
    ).toEqual(['posts', 'comment-reactions', 'post-1', 'cmt-1']);
    expect(
      postKeys.commentReactions('post-1', 'cmt-1', { page: 1, limit: 6 }),
    ).toEqual([
      'posts',
      'comment-reactions',
      'post-1',
      'cmt-1',
      { page: 1, limit: 6 },
    ]);
    expect(postKeys.sharesForPost('post-1')).toEqual([
      'posts',
      'shares',
      'post-1',
    ]);
    expect(postKeys.shares('post-1', { page: 1, limit: 10 })).toEqual([
      'posts',
      'shares',
      'post-1',
      { page: 1, limit: 10 },
    ]);
    expect(postKeys.list({ filter: 'saved', limit: 5 })).toEqual([
      'posts',
      'list',
      { filter: 'saved', limit: 5 },
    ]);
  });

  it('validates createPostSchema and createCommentSchema with Vietnamese errors', () => {
    const emptyPost = createPostSchema.safeParse({
      content: '   ',
      visibility: 'PUBLIC',
      media: [],
    });
    expect(emptyPost.success).toBe(false);
    if (!emptyPost.success) {
      expect(emptyPost.error.issues[0]?.message).toContain('Vui lòng nhập nội dung');
    }

    const mediaOnlyPost = createPostSchema.safeParse({
      content: '',
      visibility: 'PRIVATE',
      media: [{ url: 'https://example.com/pic.jpg', type: 'IMAGE' }],
    });
    expect(mediaOnlyPost.success).toBe(true);

    const friendsPost = createPostSchema.safeParse({
      content: 'Chia sẻ với bạn bè thân thiết',
      visibility: 'FRIENDS',
      media: [],
    });
    expect(friendsPost.success).toBe(true);

    const emptyComment = createCommentSchema.safeParse({ content: '  ', media: null });
    expect(emptyComment.success).toBe(false);

    const mediaOnlyComment = createCommentSchema.safeParse({
      content: '',
      media: { url: 'blob:http://localhost/video.mp4', type: 'VIDEO' },
    });
    expect(mediaOnlyComment.success).toBe(true);
  });

  it('PostService returns live API data when repository succeeds', async () => {
    const mockRepo: IPostRepository = {
      getPosts: vi.fn().mockResolvedValue({
        success: true,
        data: [MOCK_POST],
        meta: {
          page: 1,
          limit: 5,
          totalItems: 1,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      }),
      getPostById: vi.fn().mockResolvedValue({ success: true, data: MOCK_POST }),
      getPostComments: vi.fn(),
      createPostAppeal: vi.fn(),
      getFriends: vi.fn().mockResolvedValue({ success: true, data: [] }),
      createPost: vi.fn().mockResolvedValue({ success: true, data: MOCK_POST }),
      deletePost: vi.fn().mockResolvedValue({ success: true, data: null }),
      updatePost: vi.fn().mockResolvedValue({ success: true, data: MOCK_POST }),
      suggestContent: vi.fn(),
      uploadMedia: vi.fn(),
      reactPost: vi.fn(),
      getPostReactions: vi.fn(),
      reactComment: vi.fn(),
      getCommentReactions: vi.fn(),
      getPostShares: vi.fn(),
      toggleBookmark: vi.fn(),
      sharePost: vi.fn(),
      hidePost: vi.fn(),
      unhidePost: vi.fn(),
      addComment: vi.fn(),
      getAdminPostStatistics: vi.fn(),
      getAdminTopLikedPosts: vi.fn(),
      getAdminPosts: vi.fn(),
      getAdminPostDetail: vi.fn(),
      hideAdminPost: vi.fn(),
      restoreAdminPost: vi.fn(),
      flagAdminPostViolation: vi.fn(),
      unflagAdminPostViolation: vi.fn(),
      removeAdminPost: vi.fn(),
      removeAdminComment: vi.fn(),
      getAdminPostAppeals: vi.fn(),
      getAdminPostAppealsHistory: vi.fn(),
      restoreAdminPostAppeal: vi.fn(),
      rejectAdminPostAppeal: vi.fn(),
      submitModerationReview: vi.fn(),
      getAdminModerationReviews: vi.fn(),
      approveAdminModerationReview: vi.fn(),
      deleteComment: vi.fn(),
      rejectAdminModerationReview: vi.fn(),
    };

    const service = new PostService(mockRepo);
    const result = await service.getPosts({ page: 1, limit: 5 });

    expect(mockRepo.getPosts).toHaveBeenCalledTimes(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.id).toBe('post-1');
  });

  it('PostService propagates 404 errors without falling back to preview/mock data', async () => {
    const notFoundError: ApiError = {
      statusCode: 404,
      message: 'Cannot GET /posts',
      error: 'NotFound',
    };

    const mockRepo: IPostRepository = {
      getPosts: vi.fn().mockRejectedValue(notFoundError),
      getPostById: vi.fn().mockRejectedValue(notFoundError),
      getPostComments: vi.fn().mockRejectedValue(notFoundError),
      createPostAppeal: vi.fn().mockRejectedValue(notFoundError),
      getFriends: vi.fn().mockRejectedValue(notFoundError),
      createPost: vi.fn().mockRejectedValue(notFoundError),
      deletePost: vi.fn().mockRejectedValue(notFoundError),
      updatePost: vi.fn().mockRejectedValue(notFoundError),
      suggestContent: vi.fn().mockRejectedValue(notFoundError),
      uploadMedia: vi.fn(),
      reactPost: vi.fn().mockRejectedValue(notFoundError),
      getPostReactions: vi.fn().mockRejectedValue(notFoundError),
      reactComment: vi.fn().mockRejectedValue(notFoundError),
      getCommentReactions: vi.fn().mockRejectedValue(notFoundError),
      getPostShares: vi.fn().mockRejectedValue(notFoundError),
      toggleBookmark: vi.fn().mockRejectedValue(notFoundError),
      sharePost: vi.fn().mockRejectedValue(notFoundError),
      hidePost: vi.fn().mockRejectedValue(notFoundError),
      unhidePost: vi.fn().mockRejectedValue(notFoundError),
      addComment: vi.fn().mockRejectedValue(notFoundError),
      getAdminPostStatistics: vi.fn().mockRejectedValue(notFoundError),
      getAdminTopLikedPosts: vi.fn().mockRejectedValue(notFoundError),
      getAdminPosts: vi.fn().mockRejectedValue(notFoundError),
      getAdminPostDetail: vi.fn().mockRejectedValue(notFoundError),
      hideAdminPost: vi.fn().mockRejectedValue(notFoundError),
      restoreAdminPost: vi.fn().mockRejectedValue(notFoundError),
      flagAdminPostViolation: vi.fn().mockRejectedValue(notFoundError),
      unflagAdminPostViolation: vi.fn().mockRejectedValue(notFoundError),
      removeAdminPost: vi.fn().mockRejectedValue(notFoundError),
      removeAdminComment: vi.fn().mockRejectedValue(notFoundError),
      getAdminPostAppeals: vi.fn().mockRejectedValue(notFoundError),
      getAdminPostAppealsHistory: vi.fn().mockRejectedValue(notFoundError),
      restoreAdminPostAppeal: vi.fn().mockRejectedValue(notFoundError),
      rejectAdminPostAppeal: vi.fn().mockRejectedValue(notFoundError),
      submitModerationReview: vi.fn().mockRejectedValue(notFoundError),
      getAdminModerationReviews: vi.fn().mockRejectedValue(notFoundError),
      approveAdminModerationReview: vi.fn().mockRejectedValue(notFoundError),
      deleteComment: vi.fn(),
      rejectAdminModerationReview: vi.fn().mockRejectedValue(notFoundError),
    };

    const service = new PostService(mockRepo);
    await expect(service.getFriends()).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.getPosts({ page: 1, limit: 5 })).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(
      service.createPost({
        content: 'Bài viết mới trong giao diện Client Home',
        visibility: 'PUBLIC',
        media: [],
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.reactPost('post-1', 'LOVE')).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(service.toggleBookmark('post-1')).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(service.sharePost('post-1')).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(
      service.addComment('post-1', 'Bình luận thử nghiệm', {
        url: 'https://example.com/comment.jpg',
        type: 'IMAGE',
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      service.getPostReactions('post-1', { page: 1, limit: 6 }),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      service.getPostShares('post-1', { page: 1, limit: 10 }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('PostService rethrows real non-404 API errors (e.g. 401/500)', async () => {
    const serverError: ApiError = {
      statusCode: 500,
      message: 'Lỗi máy chủ',
      error: 'InternalServerError',
    };
    const mockRepo: IPostRepository = {
      getPosts: vi.fn().mockRejectedValue(serverError),
      getPostById: vi.fn().mockRejectedValue(serverError),
      getPostComments: vi.fn(),
      createPostAppeal: vi.fn(),
      getFriends: vi.fn().mockRejectedValue(serverError),
      createPost: vi.fn(),
      deletePost: vi.fn(),
      updatePost: vi.fn(),
      suggestContent: vi.fn(),
      uploadMedia: vi.fn(),
      reactPost: vi.fn(),
      getPostReactions: vi.fn(),
      reactComment: vi.fn(),
      getCommentReactions: vi.fn(),
      getPostShares: vi.fn(),
      toggleBookmark: vi.fn(),
      sharePost: vi.fn(),
      hidePost: vi.fn(),
      unhidePost: vi.fn(),
      addComment: vi.fn(),
      getAdminPostStatistics: vi.fn(),
      getAdminTopLikedPosts: vi.fn(),
      getAdminPosts: vi.fn(),
      getAdminPostDetail: vi.fn(),
      hideAdminPost: vi.fn(),
      restoreAdminPost: vi.fn(),
      flagAdminPostViolation: vi.fn(),
      unflagAdminPostViolation: vi.fn(),
      removeAdminPost: vi.fn(),
      removeAdminComment: vi.fn(),
      getAdminPostAppeals: vi.fn(),
      getAdminPostAppealsHistory: vi.fn(),
      restoreAdminPostAppeal: vi.fn(),
      rejectAdminPostAppeal: vi.fn(),
      submitModerationReview: vi.fn(),
      getAdminModerationReviews: vi.fn(),
      approveAdminModerationReview: vi.fn(),
      deleteComment: vi.fn(),
      rejectAdminModerationReview: vi.fn(),
    };

    const service = new PostService(mockRepo);
    await expect(service.getPosts({ page: 1, limit: 5 })).rejects.toMatchObject({
      statusCode: 500,
    });
  });

  it('resolveRoleAccess strictly prevents CLIENT from accessing admin routes', () => {
    const clientToAdmin = resolveRoleAccess({
      isAuthenticated: true,
      userRole: 'CLIENT',
      allowedRoles: ['ADMIN'],
      requireAuth: true,
    });
    expect(clientToAdmin.allowed).toBe(false);
    if (!clientToAdmin.allowed) {
      expect(clientToAdmin.redirectTo).toBe(ROUTES.CLIENT.ROOT);
      expect(clientToAdmin.reason).toBe('FORBIDDEN');
      expect(clientToAdmin.warningMessage).toBeTruthy();
    }

    const guestToClient = resolveRoleAccess({
      isAuthenticated: false,
      userRole: null,
      allowedRoles: ['CLIENT'],
      requireAuth: true,
    });
    expect(guestToClient.allowed).toBe(false);
    if (!guestToClient.allowed) {
      expect(guestToClient.redirectTo).toBe(ROUTES.AUTH.LOGIN);
      expect(guestToClient.reason).toBe('UNAUTHENTICATED');
    }

    const adminToClient = resolveRoleAccess({
      isAuthenticated: true,
      userRole: 'ADMIN',
      allowedRoles: ['CLIENT'],
      requireAuth: true,
    });
    expect(adminToClient.allowed).toBe(false);
    if (!adminToClient.allowed) {
      expect(adminToClient.redirectTo).toBe(ROUTES.ADMIN.DASHBOARD);
    }

    const clientToClient = resolveRoleAccess({
      isAuthenticated: true,
      userRole: 'CLIENT',
      allowedRoles: ['CLIENT'],
      requireAuth: true,
    });
    expect(clientToClient.allowed).toBe(true);
  });

  it('validates AUDIO media and uploads files through the repository', async () => {
    const audioPost = createPostSchema.safeParse({
      content: '',
      visibility: 'PUBLIC',
      media: [
        {
          id: 'audio-1',
          url: 'https://res.cloudinary.com/demo/video/upload/voice.webm',
          type: 'AUDIO',
          duration: 12,
        },
      ],
    });
    expect(audioPost.success).toBe(true);

    const uploaded = [
      { id: 'cld-1', url: 'https://res.cloudinary.com/demo/image/upload/a.jpg', type: 'IMAGE' as const },
    ];
    const mockRepo = {
      uploadMedia: vi.fn().mockResolvedValue({ success: true, data: uploaded }),
    } as unknown as IPostRepository;

    const service = new PostService(mockRepo);
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    expect(await service.uploadMedia([file])).toEqual(uploaded);
    expect(mockRepo.uploadMedia).toHaveBeenCalledWith([file]);
    expect(await service.uploadMedia([])).toEqual([]);
  });

  it('formats relative time and extracts top reactions accurately', () => {
    expect(formatRelativeTime(new Date())).toBe('Vừa xong');
    const top = getTopReactions(MOCK_POST.reactionBreakdown);
    expect(top.map((r) => r.type)).toEqual(['LIKE', 'LOVE']);
  });

  it('validates suggestPostContentSchema with Vietnamese errors and full post context', () => {
    const emptyInput = suggestPostContentSchema.safeParse({
      topic: '   ',
      currentContent: '',
      tone: 'FRIENDLY',
    });
    expect(emptyInput.success).toBe(false);
    if (!emptyInput.success) {
      expect(emptyInput.error.issues[0]?.message).toBe(
        'Vui lòng nhập ý chính, viết vài dòng hoặc đính kèm ảnh/video/ghi âm để AI gợi ý',
      );
    }

    const tooLongTopic = suggestPostContentSchema.safeParse({
      topic: 'a'.repeat(2001),
      tone: 'CONCISE',
    });
    expect(tooLongTopic.success).toBe(false);

    const longTopicOk = suggestPostContentSchema.safeParse({
      topic: 'a'.repeat(2000),
      tone: 'CONCISE',
    });
    expect(longTopicOk.success).toBe(true);

    const topicOnly = suggestPostContentSchema.safeParse({
      topic: '  Đi Đà Lạt cuối tuần  ',
      tone: 'FRIENDLY',
    });
    expect(topicOnly.success).toBe(true);

    const contentOnly = suggestPostContentSchema.safeParse({
      currentContent: 'Hôm nay trời xanh mây trắng',
      tone: 'INSPIRING',
    });
    expect(contentOnly.success).toBe(true);

    const mediaOnly = suggestPostContentSchema.safeParse({
      topic: '',
      currentContent: '',
      tone: 'FRIENDLY',
      mediaItems: [{ type: 'IMAGE', fileName: 'hoang-hon.jpg' }],
    });
    expect(mediaOnly.success).toBe(true);
  });

  it('PostService.suggestContent validates, trims, forwards full context, and does not fallback on 404', async () => {
    const suggestionResult = {
      tone: 'FRIENDLY' as const,
      suggestions: [
        { id: 'sug-1', content: 'Cuối tuần lên Đà Lạt săn mây thôi!' },
        { id: 'sug-2', content: 'Ai đi Đà Lạt hít thở không khí lạnh không?' },
        { id: 'sug-3', content: 'Gói ghém chút bình yên mang về từ Đà Lạt.' },
      ],
    };

    const mockRepo = {
      suggestContent: vi.fn().mockResolvedValue({
        success: true,
        data: suggestionResult,
      }),
    } as unknown as IPostRepository;

    const service = new PostService(mockRepo);
    const data = await service.suggestContent({
      topic: '  Đà Lạt cuối tuần  ',
      currentContent: '   ',
      tone: 'FRIENDLY',
    });

    expect(mockRepo.suggestContent).toHaveBeenCalledWith({
      tone: 'FRIENDLY',
      topic: 'Đà Lạt cuối tuần',
    });
    expect(data).toEqual(suggestionResult);

    const photo = new File(['img-bytes'], 'da-lat.jpg', { type: 'image/jpeg' });
    await service.suggestContent({
      tone: 'INSPIRING',
      visibility: 'FRIENDS',
      taggedUserNames: ['  Minh Anh ', ''],
      mediaItems: [{ type: 'IMAGE', fileName: 'da-lat.jpg' }],
      mediaFiles: [photo],
    });
    expect(mockRepo.suggestContent).toHaveBeenLastCalledWith({
      tone: 'INSPIRING',
      visibility: 'FRIENDS',
      taggedUserNames: ['Minh Anh'],
      mediaItems: [{ type: 'IMAGE', fileName: 'da-lat.jpg' }],
      mediaFiles: [photo],
    });

    await expect(
      service.suggestContent({ topic: '', currentContent: '', tone: 'FRIENDLY' }),
    ).rejects.toThrow(
      'Vui lòng nhập ý chính, viết vài dòng hoặc đính kèm ảnh/video/ghi âm để AI gợi ý',
    );

    const notFoundError: ApiError = {
      statusCode: 404,
      message: 'Cannot POST /posts/ai-suggestions',
      error: 'NotFound',
    };
    const failingRepo = {
      suggestContent: vi.fn().mockRejectedValue(notFoundError),
    } as unknown as IPostRepository;
    const failingService = new PostService(failingRepo);

    await expect(
      failingService.suggestContent({ topic: 'Cà phê sáng', tone: 'FUNNY' }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('supports Admin Post Management keys, schemas, and service operations', async () => {
    expect(postKeys.adminAll()).toEqual(['posts', 'admin']);
    expect(postKeys.adminStats()).toEqual(['posts', 'admin', 'statistics']);
    expect(postKeys.adminList({ page: 1, status: 'HIDDEN' })).toEqual([
      'posts',
      'admin',
      'list',
      { page: 1, status: 'HIDDEN' },
    ]);
    expect(postKeys.adminDetail('post-1')).toEqual([
      'posts',
      'admin',
      'detail',
      'post-1',
    ]);

    expect(hidePostModerationSchema.safeParse({ reason: 'abc' }).success).toBe(
      false,
    );
    expect(
      hidePostModerationSchema.safeParse({
        reason: 'Vi phạm quy tắc cộng đồng',
      }).success,
    ).toBe(true);

    const mockStats: AdminPostStatistics = {
      totalPosts: 12,
      activePosts: 10,
      hiddenPosts: 2,
      pendingAppealsCount: 1,
      pendingAiReviewsCount: 3,
      postsToday: 3,
      postsThisMonth: 9,
      withMediaCount: 5,
      adminPostsCount: 2,
      visibilityBreakdown: { PUBLIC: 8, FRIENDS: 2, PRIVATE: 2 },
    };

    const mockDetail: AdminPostDetail = {
      id: 'post-admin-1',
      author: {
        id: 'user-1',
        fullName: 'Nguyễn Minh Anh',
        email: 'minhanh@lyora.vn',
        avatarUrl: null,
        role: 'CLIENT',
      },
      content: 'Bài viết cần kiểm duyệt',
      visibility: 'PUBLIC',
      media: [],
      taggedUserIds: [],
      moderationStatus: 'HIDDEN',
      moderationReason: 'Nội dung quảng cáo trái phép',
      moderatedAt: new Date().toISOString(),
      moderatedBy: {
        id: 'admin-1',
        fullName: 'Quản Trị',
        email: 'admin@lyora.vn',
      },
      reactionCount: 0,
      reactionBreakdown: {
        LIKE: 0,
        LOVE: 0,
        HAHA: 0,
        WOW: 0,
        SAD: 0,
        ANGRY: 0,
      },
      commentCount: 0,
      comments: [],
      shareCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const adminRepo = {
      getAdminPostStatistics: vi
        .fn()
        .mockResolvedValue({ success: true, data: mockStats }),
      getAdminPosts: vi
        .fn()
        .mockResolvedValue({ success: true, data: [mockDetail] }),
      getAdminPostDetail: vi
        .fn()
        .mockResolvedValue({ success: true, data: mockDetail }),
      hideAdminPost: vi
        .fn()
        .mockResolvedValue({ success: true, data: mockDetail }),
      restoreAdminPost: vi.fn().mockResolvedValue({
        success: true,
        data: {
          ...mockDetail,
          moderationStatus: 'ACTIVE',
          moderationReason: null,
        },
      }),
      removeAdminPost: vi
        .fn()
        .mockResolvedValue({ success: true, data: null }),
      removeAdminComment: vi
        .fn()
        .mockResolvedValue({ success: true, data: null }),
      getAdminPostAppealsHistory: vi.fn().mockResolvedValue({
        success: true,
        data: [
          {
            id: 'appeal-2',
            postId: 'post-admin-1',
            roundNumber: 2,
            appellant: {
              id: 'user-1',
              fullName: 'Nguyễn Minh Anh',
              email: 'minhanh@lyora.vn',
              avatarUrl: null,
              role: 'CLIENT',
            },
            reasonCategory: 'Nhầm lẫn',
            reasonDetail: 'Khiếu nại lần 2 bổ sung chi tiết',
            status: 'PENDING',
            adminEvidence: null,
            resolvedAt: null,
            resolvedBy: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
        meta: {
          page: 1,
          limit: 10,
          totalItems: 2,
          totalPages: 2,
          hasNextPage: true,
          hasPrevPage: false,
        },
      }),
    } as unknown as IPostRepository;

    const service = new PostService(adminRepo);
    expect(await service.getAdminPostStatistics()).toEqual(mockStats);

    const listRes = await service.getAdminPosts({
      page: 1,
      limit: 10,
      search: '  kiểm duyệt ',
      status: 'ALL',
    });
    expect(adminRepo.getAdminPosts).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      search: 'kiểm duyệt',
    });
    expect(listRes.items).toHaveLength(1);

    await service.getAdminPosts({
      page: 1,
      limit: 10,
      hashtags: [' #Lyora ', 'congnghe', 'lyora', '  ', '##'],
    });
    expect(adminRepo.getAdminPosts).toHaveBeenLastCalledWith({
      page: 1,
      limit: 10,
      hashtags: ['Lyora', 'congnghe'],
    });

    await service.getAdminPosts({
      page: 1,
      limit: 10,
      hashtags: [' ', '##'],
    });
    expect(adminRepo.getAdminPosts).toHaveBeenLastCalledWith({
      page: 1,
      limit: 10,
    });

    await expect(service.hidePostAsAdmin('post-admin-1', '  ')).rejects.toThrow(
      'Vui lòng nhập lý do ẩn bài viết tối thiểu 5 ký tự',
    );

    const hidden = await service.hidePostAsAdmin(
      'post-admin-1',
      '  Nội dung quảng cáo trái phép  ',
    );
    expect(adminRepo.hideAdminPost).toHaveBeenCalledWith(
      'post-admin-1',
      'Nội dung quảng cáo trái phép',
    );
    expect(hidden.moderationStatus).toBe('HIDDEN');

    const restored = await service.restorePostAsAdmin('post-admin-1');
    expect(restored.moderationStatus).toBe('ACTIVE');

    await service.removePostAsAdmin('post-admin-1', '  Vi phạm lặp lại  ');
    expect(adminRepo.removeAdminPost).toHaveBeenCalledWith(
      'post-admin-1',
      'Vi phạm lặp lại',
    );

    await service.removeCommentAsAdmin('post-admin-1', 'cmt-1', '  Spam  ');
    expect(adminRepo.removeAdminComment).toHaveBeenCalledWith(
      'post-admin-1',
      'cmt-1',
      'Spam',
    );

    expect(postKeys.comments('post-1')).toEqual(['posts', 'comments', 'post-1']);
    expect(postKeys.adminAppeals()).toEqual(['posts', 'admin', 'appeals']);
    expect(postKeys.adminPostAppealHistory('post-admin-1')).toEqual([
      'posts',
      'admin',
      'appeals',
      'history',
      'post-admin-1',
    ]);

    const historyRes = await service.getAdminPostAppealsHistory('post-admin-1', {
      page: 1,
      limit: 10,
    });
    expect(adminRepo.getAdminPostAppealsHistory).toHaveBeenCalledWith(
      'post-admin-1',
      { page: 1, limit: 10 },
    );
    expect(historyRes.items[0]?.roundNumber).toBe(2);
    expect(historyRes.meta.hasNextPage).toBe(true);
    expect(
      createPostAppealFormSchema.safeParse({ reasonKey: 'OTHER', detail: 'ngắn' })
        .success,
    ).toBe(false);
    expect(
      createPostAppealFormSchema.safeParse({
        reasonKey: 'OTHER',
        detail: 'Nội dung này chỉ mang tính chia sẻ cá nhân không vi phạm',
      }).success,
    ).toBe(true);
    expect(
      buildFinalPostAppealPayload('NOT_VIOLATION').reasonCategory,
    ).toBe('Bài viết tuân thủ tiêu chuẩn cộng đồng');
    expect(rejectPostAppealSchema.safeParse({ evidence: 'ngắn' }).success).toBe(
      false,
    );
  });

  it('should validate and update post payload with content, visibility, media and taggedUserIds', async () => {
    const updatedPost: Post = {
      ...MOCK_POST,
      content: 'Nội dung bài viết sau chỉnh sửa',
      visibility: 'FRIENDS',
      media: [
        {
          id: 'cloud-1',
          type: 'IMAGE',
          url: 'https://res.cloudinary.com/demo/image/upload/v1/edited.jpg',
        },
      ],
      taggedUserIds: ['22222222-2222-4222-8222-222222222222'],
      taggedUsers: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          fullName: 'Trần Thị Bình',
        },
      ],
    };

    const repoMock = {
      updatePost: vi.fn().mockResolvedValue({
        success: true,
        statusCode: 200,
        message: 'Cập nhật bài viết thành công',
        data: updatedPost,
        timestamp: new Date().toISOString(),
      }),
    } as unknown as IPostRepository;

    const service = new PostService(repoMock);

    expect(
      updatePostSchema.safeParse({
        content: '   ',
        visibility: 'PUBLIC',
        media: [],
      }).success,
    ).toBe(false);

    await expect(
      service.updatePost({
        postId: 'post-1',
        content: '   ',
        visibility: 'PUBLIC',
        media: [],
        taggedUserIds: [],
      }),
    ).rejects.toThrow(
      'Vui lòng nhập nội dung bài viết hoặc đính kèm ít nhất 1 ảnh, video, bản ghi âm',
    );

    const saved = await service.updatePost({
      postId: 'post-1',
      content: '  Nội dung bài viết sau chỉnh sửa  ',
      visibility: 'FRIENDS',
      media: updatedPost.media,
      taggedUserIds: ['22222222-2222-4222-8222-222222222222'],
    });

    expect(repoMock.updatePost).toHaveBeenCalledWith('post-1', {
      content: 'Nội dung bài viết sau chỉnh sửa',
      visibility: 'FRIENDS',
      media: updatedPost.media,
      taggedUserIds: ['22222222-2222-4222-8222-222222222222'],
    });
    expect(saved.content).toBe('Nội dung bài viết sau chỉnh sửa');
    expect(saved.visibility).toBe('FRIENDS');
    expect(saved.taggedUsers?.[0]?.fullName).toBe('Trần Thị Bình');
  });

  it('PostService.addComment forwards optional parentId when replying to a comment', async () => {
    const mockReply = {
      id: 'cmt-reply-1',
      parentId: 'cmt-root-1',
      author: {
        id: 'user-1',
        fullName: 'Nguyễn Minh Anh',
        avatarUrl: null,
      },
      content: 'Phản hồi bình luận',
      media: null,
      createdAt: new Date().toISOString(),
    };
    const repoMock = {
      addComment: vi.fn().mockResolvedValue({
        success: true,
        data: mockReply,
      }),
    } as unknown as IPostRepository;

    const service = new PostService(repoMock);
    const result = await service.addComment(
      'post-1',
      'Phản hồi bình luận',
      null,
      'cmt-root-1',
    );

    expect(repoMock.addComment).toHaveBeenCalledWith(
      'post-1',
      'Phản hồi bình luận',
      null,
      'cmt-root-1',
    );
    expect(result.parentId).toBe('cmt-root-1');
  });

  it('PostService.reactComment and getCommentReactions call repository and aggregate breakdown', async () => {
    const updatedComment = {
      id: 'cmt-1',
      parentId: null,
      author: {
        id: 'user-1',
        fullName: 'Nguyễn Minh Anh',
        avatarUrl: null,
      },
      content: 'Bình luận hay quá!',
      media: null,
      reactionCount: 1,
      reactionBreakdown: {
        LIKE: 0,
        LOVE: 1,
        HAHA: 0,
        WOW: 0,
        SAD: 0,
        ANGRY: 0,
      },
      userReaction: 'LOVE' as const,
      createdAt: new Date().toISOString(),
    };
    const repoMock = {
      reactComment: vi.fn().mockResolvedValue({
        success: true,
        data: updatedComment,
      }),
      getCommentReactions: vi.fn().mockResolvedValue({
        success: true,
        data: [
          {
            id: 'cr-1',
            user: {
              id: 'user-2',
              fullName: 'Trần Thị Bình',
              avatarUrl: null,
            },
            reactionType: 'LOVE' as const,
            createdAt: new Date().toISOString(),
          },
        ],
        meta: {
          page: 1,
          limit: 6,
          totalItems: 1,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      }),
    } as unknown as IPostRepository;

    const service = new PostService(repoMock);
    const reacted = await service.reactComment('post-1', 'cmt-1', 'LOVE');
    expect(repoMock.reactComment).toHaveBeenCalledWith(
      'post-1',
      'cmt-1',
      'LOVE',
    );
    expect(reacted.userReaction).toBe('LOVE');

    const reactions = await service.getCommentReactions('post-1', 'cmt-1', {
      page: 1,
      limit: 6,
    });
    expect(repoMock.getCommentReactions).toHaveBeenCalledWith(
      'post-1',
      'cmt-1',
      { page: 1, limit: 6 },
    );
    expect(reactions.items).toHaveLength(1);
    expect(reactions.breakdown.LOVE).toBe(1);
  });

  it('applyOptimisticReaction handles add, switch, toggle off, and missing initial comment stats', () => {
    const added = applyOptimisticReaction({}, 'LIKE');
    expect(added.userReaction).toBe('LIKE');
    expect(added.reactionCount).toBe(1);
    expect(added.reactionBreakdown.LIKE).toBe(1);

    const switched = applyOptimisticReaction(added, 'LOVE');
    expect(switched.userReaction).toBe('LOVE');
    expect(switched.reactionCount).toBe(1);
    expect(switched.reactionBreakdown.LIKE).toBe(0);
    expect(switched.reactionBreakdown.LOVE).toBe(1);

    const toggledOff = applyOptimisticReaction(switched, 'LOVE');
    expect(toggledOff.userReaction).toBeNull();
    expect(toggledOff.reactionCount).toBe(0);
    expect(toggledOff.reactionBreakdown.LOVE).toBe(0);
  });

  it('applyOptimisticPostReactionToCache updates lists/detail synchronously and restores on rollback', () => {
    const queryClient = new QueryClient();
    const listKey = postKeys.list({ filter: 'all', limit: 5 });
    const initialPost: Post = {
      ...MOCK_POST,
      reactionCount: 3,
      userReaction: 'LIKE',
      reactionBreakdown: {
        LIKE: 2,
        LOVE: 1,
        HAHA: 0,
        WOW: 0,
        SAD: 0,
        ANGRY: 0,
      },
    };
    const initialList: InfiniteData<PaginatedPostsResult> = {
      pages: [
        {
          items: [initialPost],
          meta: {
            page: 1,
            limit: 5,
            totalItems: 1,
            totalPages: 1,
            hasNextPage: false,
            hasPrevPage: false,
          },
        },
      ],
      pageParams: [1],
    };

    queryClient.setQueryData(listKey, initialList);
    queryClient.setQueryData(postKeys.detail(initialPost.id), initialPost);

    const snapshot = captureReactionCacheSnapshot(queryClient, initialPost.id, false);
    applyOptimisticPostReactionToCache(queryClient, initialPost.id, 'HAHA');

    const optimisticList = queryClient.getQueryData<InfiniteData<PaginatedPostsResult>>(listKey);
    const optimisticDetail = queryClient.getQueryData<Post>(postKeys.detail(initialPost.id));
    expect(optimisticList?.pages[0]?.items[0]?.userReaction).toBe('HAHA');
    expect(optimisticList?.pages[0]?.items[0]?.reactionCount).toBe(3);
    expect(optimisticList?.pages[0]?.items[0]?.reactionBreakdown.LIKE).toBe(1);
    expect(optimisticList?.pages[0]?.items[0]?.reactionBreakdown.HAHA).toBe(1);
    expect(optimisticDetail?.userReaction).toBe('HAHA');

    restoreReactionCacheSnapshot(queryClient, initialPost.id, snapshot);

    const restoredList = queryClient.getQueryData<InfiniteData<PaginatedPostsResult>>(listKey);
    const restoredDetail = queryClient.getQueryData<Post>(postKeys.detail(initialPost.id));
    expect(restoredList?.pages[0]?.items[0]?.userReaction).toBe('LIKE');
    expect(restoredList?.pages[0]?.items[0]?.reactionBreakdown.HAHA).toBe(0);
    expect(restoredDetail?.userReaction).toBe('LIKE');
  });

  it('applyOptimisticCommentReactionToCache updates root & reply comments across caches and rolls back cleanly', () => {
    const queryClient = new QueryClient();
    const listKey = postKeys.list({ filter: 'all', limit: 5 });
    const rootComment: PostComment = {
      id: 'cmt-root',
      parentId: null,
      author: { id: 'user-2', fullName: 'Trần Bình', avatarUrl: null },
      content: 'Bình luận gốc',
      media: null,
      reactionCount: 0,
      reactionBreakdown: { LIKE: 0, LOVE: 0, HAHA: 0, WOW: 0, SAD: 0, ANGRY: 0 },
      userReaction: null,
      createdAt: new Date().toISOString(),
    };
    const replyComment: PostComment = {
      id: 'cmt-reply',
      parentId: 'cmt-root',
      author: { id: 'user-3', fullName: 'Lê Chi', avatarUrl: null },
      content: 'Phản hồi bình luận',
      media: null,
      reactionCount: 1,
      reactionBreakdown: { LIKE: 1, LOVE: 0, HAHA: 0, WOW: 0, SAD: 0, ANGRY: 0 },
      userReaction: 'LIKE',
      createdAt: new Date().toISOString(),
    };
    const initialPost: Post = {
      ...MOCK_POST,
      commentCount: 2,
      comments: [rootComment, replyComment],
    };

    queryClient.setQueryData<InfiniteData<PaginatedPostsResult>>(listKey, {
      pages: [
        {
          items: [initialPost],
          meta: {
            page: 1,
            limit: 5,
            totalItems: 1,
            totalPages: 1,
            hasNextPage: false,
            hasPrevPage: false,
          },
        },
      ],
      pageParams: [1],
    });
    queryClient.setQueryData(postKeys.detail(initialPost.id), initialPost);
    queryClient.setQueryData<InfiniteData<PaginatedPostCommentsResult>>(
      postKeys.comments(initialPost.id),
      {
        pages: [
          {
            items: [rootComment, replyComment],
            meta: {
              page: 1,
              limit: 10,
              totalItems: 2,
              totalPages: 1,
              hasNextPage: false,
              hasPrevPage: false,
            },
          },
        ],
        pageParams: [1],
      },
    );

    const snapshot = captureReactionCacheSnapshot(queryClient, initialPost.id, true);
    applyOptimisticCommentReactionToCache(queryClient, initialPost.id, 'cmt-root', 'WOW');
    applyOptimisticCommentReactionToCache(queryClient, initialPost.id, 'cmt-reply', 'LIKE');

    const updatedList = queryClient.getQueryData<InfiniteData<PaginatedPostsResult>>(listKey);
    const updatedDetail = queryClient.getQueryData<Post>(postKeys.detail(initialPost.id));
    const updatedComments = queryClient.getQueryData<InfiniteData<PaginatedPostCommentsResult>>(
      postKeys.comments(initialPost.id),
    );

    expect(updatedList?.pages[0]?.items[0]?.comments[0]?.userReaction).toBe('WOW');
    expect(updatedList?.pages[0]?.items[0]?.comments[0]?.reactionCount).toBe(1);
    expect(updatedDetail?.comments[1]?.userReaction).toBeNull();
    expect(updatedDetail?.comments[1]?.reactionCount).toBe(0);
    expect(updatedComments?.pages[0]?.items[0]?.userReaction).toBe('WOW');
    expect(updatedComments?.pages[0]?.items[1]?.userReaction).toBeNull();

    restoreReactionCacheSnapshot(queryClient, initialPost.id, snapshot);

    const restoredComments = queryClient.getQueryData<InfiniteData<PaginatedPostCommentsResult>>(
      postKeys.comments(initialPost.id),
    );
    expect(restoredComments?.pages[0]?.items[0]?.userReaction).toBeNull();
    expect(restoredComments?.pages[0]?.items[0]?.reactionCount).toBe(0);
    expect(restoredComments?.pages[0]?.items[1]?.userReaction).toBe('LIKE');
    expect(restoredComments?.pages[0]?.items[1]?.reactionCount).toBe(1);
  });

  it('validates sharePostFeedSchema and PostService.sharePost supports FEED and LINK modes', async () => {
    const validShare = sharePostFeedSchema.safeParse({
      content: '  Bài này đáng xem  ',
      visibility: 'FRIENDS',
    });
    expect(validShare.success).toBe(true);
    if (validShare.success) {
      expect(validShare.data.content).toBe('Bài này đáng xem');
      expect(validShare.data.visibility).toBe('FRIENDS');
    }

    const tooLongShare = sharePostFeedSchema.safeParse({
      content: 'a'.repeat(5001),
      visibility: 'PUBLIC',
    });
    expect(tooLongShare.success).toBe(false);

    const repoMock = {
      sharePost: vi
        .fn()
        .mockResolvedValueOnce({
          success: true,
          data: { ...MOCK_POST, shareCount: 2 },
        })
        .mockResolvedValueOnce({
          success: true,
          data: { ...MOCK_POST, shareCount: 3 },
        }),
    } as unknown as IPostRepository;

    const service = new PostService(repoMock);
    const feedShare = await service.sharePost('post-1', {
      mode: 'FEED',
      content: 'Hay quá',
      visibility: 'PUBLIC',
    });
    expect(repoMock.sharePost).toHaveBeenCalledWith('post-1', {
      mode: 'FEED',
      content: 'Hay quá',
      visibility: 'PUBLIC',
    });
    expect(feedShare.shareCount).toBe(2);

    const linkShare = await service.sharePost('post-1', { mode: 'LINK' });
    expect(repoMock.sharePost).toHaveBeenCalledWith('post-1', { mode: 'LINK' });
    expect(linkShare.shareCount).toBe(3);
  });

  it('validates updateSharedPostSchema and allows updating repost with empty caption', async () => {
    const validRepostEdit = updateSharedPostSchema.safeParse({
      content: '   ',
      visibility: 'FRIENDS',
      media: [],
    });
    expect(validRepostEdit.success).toBe(true);

    const repoMock = {
      updatePost: vi.fn().mockResolvedValue({
        success: true,
        data: { ...MOCK_POST, content: '', visibility: 'FRIENDS' },
      }),
    } as unknown as IPostRepository;

    const service = new PostService(repoMock);
    const updated = await service.updatePost({
      postId: 'post-1',
      content: '   ',
      visibility: 'FRIENDS',
      media: [],
      taggedUserIds: [],
      isSharedPost: true,
    });

    expect(repoMock.updatePost).toHaveBeenCalledWith('post-1', {
      content: '',
      visibility: 'FRIENDS',
      media: [],
      taggedUserIds: [],
    });
    expect(updated.visibility).toBe('FRIENDS');
  });

  it('resolves and summarizes shared posts cleanly for Admin views even with empty caption', () => {
    const withShared = {
      content: '   ',
      media: [],
      sharedPostId: 'orig-1',
      sharedPost: {
        id: 'orig-1',
        isUnavailable: false,
        author: { id: 'u-2', fullName: 'Trần Minh Khôi' },
        content: 'Nội dung gốc',
        visibility: 'PUBLIC' as const,
        media: [],
      },
    };
    expect(resolveEffectiveSharedPost(withShared)).toEqual(
      withShared.sharedPost,
    );
    expect(formatAdminPostSummary(withShared)).toBe(
      'Đã chia sẻ bài viết của Trần Minh Khôi',
    );

    const orphanedShare = {
      content: '',
      media: [],
      sharedPostId: 'orig-deleted',
      sharedPost: null,
    };
    expect(resolveEffectiveSharedPost(orphanedShare)).toEqual({
      id: 'orig-deleted',
      isUnavailable: true,
    });
    expect(formatAdminPostSummary(orphanedShare)).toBe(
      'Chia sẻ bài viết gốc (hiện không khả dụng)',
    );
  });

  it('parses AI moderation block errors, validates review schemas, and supports Admin AI moderation queue service calls', async () => {
    const validToken = '11111111-1111-4111-8111-111111111111';
    const blockError: ApiError = {
      statusCode: 422,
      message: 'Bài viết chưa thể đăng do phát hiện dấu hiệu vi phạm tiêu chuẩn cộng đồng.',
      error: 'Unprocessable Entity',
      code: 'POST_AI_MODERATION_BLOCKED',
      details: {
        reviewToken: validToken,
        expiresInSeconds: 1800,
        actionType: 'CREATE',
        targetPostId: null,
        severity: 'HIGH',
        categories: ['HARASSMENT', 'HATE_SPEECH'],
        summary: 'Phát hiện ngôn từ xúc phạm cá nhân',
        explanation: 'Nội dung chứa từ ngữ công kích trực tiếp người khác.',
        isTechnicalFallback: false,
      },
    };

    const parsedBlock = parseAiModerationBlockError(blockError);
    expect(parsedBlock).not.toBeNull();
    expect(parsedBlock?.reviewToken).toBe(validToken);
    expect(parsedBlock?.actionType).toBe('CREATE');

    expect(
      parseAiModerationBlockError({
        statusCode: 422,
        message: 'Lỗi khác',
        error: 'BadRequest',
      }),
    ).toBeNull();

    expect(
      submitPostModerationReviewSchema.safeParse({ reviewToken: 'not-a-uuid' }).success,
    ).toBe(false);
    expect(
      submitPostModerationReviewSchema.safeParse({
        reviewToken: validToken,
        authorNote: '  Xin vui lòng xem xét lại ngữ cảnh  ',
      }).success,
    ).toBe(true);

    expect(
      rejectPostModerationReviewSchema.safeParse({ reason: 'abc' }).success,
    ).toBe(false);
    expect(
      rejectPostModerationReviewSchema.safeParse({
        reason: 'Nội dung quảng cáo trái phép chưa phù hợp cộng đồng',
      }).success,
    ).toBe(true);

    expect(
      adminPostStatisticsSchema.safeParse({
        totalPosts: 10,
        activePosts: 8,
        hiddenPosts: 2,
        pendingAppealsCount: 1,
        postsToday: 2,
        postsThisMonth: 5,
        withMediaCount: 4,
        adminPostsCount: 1,
        visibilityBreakdown: { PUBLIC: 7, FRIENDS: 2, PRIVATE: 1 },
      }),
    ).toMatchObject({ success: true, data: { pendingAiReviewsCount: 0 } });

    expect(postKeys.adminModerationReviewsRoot()).toEqual([
      'posts',
      'admin',
      'moderation-reviews',
    ]);
    expect(
      postKeys.adminModerationReviews({ page: 1, status: 'PENDING', actionType: 'SHARE' }),
    ).toEqual([
      'posts',
      'admin',
      'moderation-reviews',
      { page: 1, status: 'PENDING', actionType: 'SHARE' },
    ]);

    const mockReviewItem: AdminPostModerationReviewItem = {
      id: 'rev-1',
      actionType: 'UPDATE',
      targetPostId: 'post-orig-1',
      targetPostPreview: {
        id: 'post-orig-1',
        content: 'Bài viết cũ',
        visibility: 'PUBLIC',
        authorName: 'Nguyễn Minh Anh',
        mediaCount: 0,
      },
      publishedPostId: null,
      author: {
        id: 'user-1',
        fullName: 'Nguyễn Minh Anh',
        email: 'minhanh@lyora.vn',
        avatarUrl: null,
        role: 'CLIENT',
      },
      content: 'Nội dung đã sửa',
      visibility: 'PUBLIC',
      media: [],
      taggedUserIds: [],
      taggedUsers: [],
      authorNote: 'Nhờ Admin kiểm tra giúp',
      aiSeverity: 'MEDIUM',
      aiCategories: ['AI_UNAVAILABLE'],
      aiSummary: 'Hệ thống kiểm duyệt AI đang tạm bận',
      aiExplanation: 'Cần quản trị viên duyệt thủ công.',
      aiModel: null,
      isTechnicalFallback: true,
      status: 'PENDING',
      reviewedBy: null,
      reviewedAt: null,
      adminNote: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const repoMock = {
      submitModerationReview: vi.fn().mockResolvedValue({
        success: true,
        data: {
          id: 'rev-1',
          status: 'PENDING',
          actionType: 'CREATE',
          createdAt: mockReviewItem.createdAt,
        },
      }),
      getAdminModerationReviews: vi.fn().mockResolvedValue({
        success: true,
        data: [mockReviewItem],
        meta: {
          page: 1,
          limit: 10,
          totalItems: 1,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      }),
      approveAdminModerationReview: vi.fn().mockResolvedValue({
        success: true,
        data: {
          review: { ...mockReviewItem, status: 'APPROVED', publishedPostId: 'post-orig-1' },
          publishedPostId: 'post-orig-1',
        },
      }),
      rejectAdminModerationReview: vi.fn().mockResolvedValue({
        success: true,
        data: { ...mockReviewItem, status: 'REJECTED', adminNote: 'Không đạt chuẩn' },
      }),
    } as unknown as IPostRepository;

    const service = new PostService(repoMock);
    const submitRes = await service.submitModerationReview({
      reviewToken: validToken,
      authorNote: '  Ghi chú hợp lệ  ',
    });
    expect(submitRes.id).toBe('rev-1');
    expect(repoMock.submitModerationReview).toHaveBeenCalledWith({
      reviewToken: validToken,
      authorNote: 'Ghi chú hợp lệ',
    });

    const listRes = await service.getAdminModerationReviews({
      page: 1,
      limit: 10,
      status: 'PENDING',
      actionType: 'UPDATE',
    });
    expect(listRes.items).toHaveLength(1);
    expect(listRes.items[0]?.actionType).toBe('UPDATE');

    const approveRes = await service.approveModerationReviewAsAdmin('rev-1', ' Hợp lệ ');
    expect(approveRes.publishedPostId).toBe('post-orig-1');
    expect(repoMock.approveAdminModerationReview).toHaveBeenCalledWith('rev-1', 'Hợp lệ');

    const rejectRes = await service.rejectModerationReviewAsAdmin(
      'rev-1',
      '  Vi phạm tiêu chuẩn cộng đồng  ',
    );
    expect(rejectRes.status).toBe('REJECTED');
    expect(repoMock.rejectAdminModerationReview).toHaveBeenCalledWith(
      'rev-1',
      'Vi phạm tiêu chuẩn cộng đồng',
    );
  });

  it('prependPostToCachedPages chèn bài viết mới ngay vào đầu feed phù hợp và bỏ qua danh sách không khớp bộ lọc', () => {
    const queryClient = new QueryClient();
    const baseMeta = {
      page: 1,
      limit: 5,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    };

    const makeListData = (items: Post[]): InfiniteData<PaginatedPostsResult> => ({
      pages: [{ items, meta: { ...baseMeta, totalItems: items.length } }],
      pageParams: [1],
    });

    const keyAll = postKeys.list({ filter: 'all', limit: 5 });
    const keyOwn = postKeys.list({ filter: 'all', authorId: MOCK_POST.author.id, limit: 5 });
    const keySearch = postKeys.list({ filter: 'all', search: 'tìm kiếm', limit: 5 });
    const keyPrivate = postKeys.list({ filter: 'all', visibility: 'PRIVATE', limit: 5 });
    const keyOtherAuthor = postKeys.list({ filter: 'all', authorId: 'other-user', limit: 5 });
    const keyVideo = postKeys.list({ filter: 'all', mediaType: 'VIDEO', limit: 5 });
    const keyFriends = postKeys.list({ filter: 'friends', limit: 5 });

    queryClient.setQueryData(keyAll, makeListData([MOCK_POST]));
    queryClient.setQueryData(keyOwn, makeListData([MOCK_POST]));
    queryClient.setQueryData(keySearch, makeListData([MOCK_POST]));
    queryClient.setQueryData(keyPrivate, makeListData([]));
    queryClient.setQueryData(keyOtherAuthor, makeListData([]));
    queryClient.setQueryData(keyVideo, makeListData([]));
    queryClient.setQueryData(keyFriends, makeListData([]));

    const newPost: Post = {
      ...MOCK_POST,
      id: 'new-post-1',
      content: 'Bài viết mới vừa đăng',
      visibility: 'PUBLIC',
      media: [],
    };

    prependPostToCachedPages(queryClient, newPost);
    // Gọi lần 2 phải chống trùng lặp
    prependPostToCachedPages(queryClient, newPost);

    expect(queryClient.getQueryData<Post>(postKeys.detail(newPost.id))?.id).toBe(
      newPost.id,
    );
    const updatedAll = queryClient.getQueryData<InfiniteData<PaginatedPostsResult>>(keyAll);
    expect(updatedAll?.pages[0]?.items.map((p) => p.id)).toEqual([
      newPost.id,
      MOCK_POST.id,
    ]);
    expect(updatedAll?.pages[0]?.meta.totalItems).toBe(2);

    const updatedOwn = queryClient.getQueryData<InfiniteData<PaginatedPostsResult>>(keyOwn);
    expect(updatedOwn?.pages[0]?.items.map((p) => p.id)).toEqual([
      newPost.id,
      MOCK_POST.id,
    ]);

    expect(
      queryClient.getQueryData<InfiniteData<PaginatedPostsResult>>(keySearch)?.pages[0]
        ?.items,
    ).toHaveLength(1);
    expect(
      queryClient.getQueryData<InfiniteData<PaginatedPostsResult>>(keyPrivate)?.pages[0]
        ?.items,
    ).toHaveLength(0);
    expect(
      queryClient.getQueryData<InfiniteData<PaginatedPostsResult>>(keyOtherAuthor)
        ?.pages[0]?.items,
    ).toHaveLength(0);
    expect(
      queryClient.getQueryData<InfiniteData<PaginatedPostsResult>>(keyVideo)?.pages[0]
        ?.items,
    ).toHaveLength(0);
    expect(
      queryClient.getQueryData<InfiniteData<PaginatedPostsResult>>(keyFriends)?.pages[0]
        ?.items,
    ).toHaveLength(0);
  });

  it('supports parseAiModerationBlockError with reviewId and fetches monthly top-liked posts leaderboard', async () => {
    const validToken = '22222222-2222-4222-8222-222222222222';
    const reviewId = '33333333-3333-4333-8333-333333333333';
    const parsed = parseAiModerationBlockError({
      statusCode: 422,
      message: 'Bài viết chưa thể đăng',
      error: 'Unprocessable Entity',
      code: 'POST_AI_MODERATION_BLOCKED',
      details: {
        reviewId,
        reviewToken: validToken,
        expiresInSeconds: 1800,
        actionType: 'CREATE',
        targetPostId: null,
        severity: 'HIGH',
        categories: ['HARASSMENT'],
        summary: 'Ngôn từ công kích',
        explanation: 'Nội dung vi phạm.',
        isTechnicalFallback: false,
      },
    });
    expect(parsed?.reviewId).toBe(reviewId);

    expect(
      postKeys.adminTopLiked({ page: 1, limit: 5, month: '2026-12' }),
    ).toEqual([
      'posts',
      'admin',
      'top-liked',
      { page: 1, limit: 5, month: '2026-12' },
    ]);

    const repoMock = {
      getAdminTopLikedPosts: vi.fn().mockResolvedValue({
        success: true,
        data: {
          month: '2026-12',
          summary: { totalMonthlyReactions: 42, rankedPostsCount: 3 },
          items: [
            {
              rank: 1,
              id: 'post-top-1',
              author: {
                id: 'u1',
                fullName: 'Trần Minh Khôi',
                email: 'khoi@lyora.vn',
                avatarUrl: null,
                role: 'CLIENT',
              },
              content: 'Bài viết nhiều lượt thích nhất tháng',
              visibility: 'PUBLIC',
              moderationStatus: 'ACTIVE',
              mediaCount: 0,
              thumbnailUrl: null,
              monthlyReactionCount: 20,
              totalReactionCount: 25,
              reactionBreakdown: {
                LIKE: 15,
                LOVE: 5,
                HAHA: 0,
                WOW: 0,
                SAD: 0,
                ANGRY: 0,
              },
              commentCount: 4,
              shareCount: 2,
              createdAt: '2026-12-02T08:00:00.000Z',
            },
          ],
          meta: {
            page: 1,
            limit: 5,
            totalItems: 3,
            totalPages: 1,
            hasNextPage: false,
            hasPrevPage: false,
          },
        },
      }),
    } as unknown as IPostRepository;

    const service = new PostService(repoMock);
    const res = await service.getAdminTopLikedPosts({
      page: 1,
      limit: 5,
      month: '2026-12',
      reactionType: 'ALL',
      status: 'ALL',
      search: '  khôi  ',
    });

    expect(repoMock.getAdminTopLikedPosts).toHaveBeenCalledWith({
      page: 1,
      limit: 5,
      month: '2026-12',
      search: 'khôi',
    });
    expect(res.month).toBe('2026-12');
    expect(res.items[0]?.rank).toBe(1);

    // Defensive fallback if API ever returns array directly in data
    (repoMock.getAdminTopLikedPosts as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      success: true,
      data: [
        {
          rank: 1,
          id: 'post-top-array',
          author: {
            id: 'u1',
            fullName: 'Trần Minh Khôi',
            email: 'khoi@lyora.vn',
            avatarUrl: null,
            role: 'CLIENT',
          },
          content: 'Fallback array',
          visibility: 'PUBLIC',
          moderationStatus: 'ACTIVE',
          mediaCount: 0,
          thumbnailUrl: null,
          monthlyReactionCount: 12,
          totalReactionCount: 12,
          reactionBreakdown: {
            LIKE: 12,
            LOVE: 0,
            HAHA: 0,
            WOW: 0,
            SAD: 0,
            ANGRY: 0,
          },
          commentCount: 0,
          shareCount: 0,
          createdAt: '2026-12-02T08:00:00.000Z',
        },
      ],
      meta: {
        page: 1,
        limit: 5,
        totalItems: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
    });
    const fallbackRes = await service.getAdminTopLikedPosts({
      page: 1,
      limit: 5,
      month: '2026-12',
    });
    expect(fallbackRes.summary.totalMonthlyReactions).toBe(12);
    expect(fallbackRes.items).toHaveLength(1);
  });

  it('getAdminPostDetailPath builds encoded /admin/posts?postId=... URL', () => {
    expect(getAdminPostDetailPath('a0be8366-4273-40d4-a8c1-0d14b22fbb50')).toBe(
      '/admin/posts?postId=a0be8366-4273-40d4-a8c1-0d14b22fbb50',
    );
    expect(getAdminPostDetailPath('  post with space&1  ')).toBe(
      '/admin/posts?postId=post%20with%20space%261',
    );
  });
});
