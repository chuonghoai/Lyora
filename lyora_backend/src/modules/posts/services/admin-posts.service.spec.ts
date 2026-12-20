import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource, Repository } from 'typeorm';
import { UserRole } from '../../../common/enums/role.enum';
import { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { NotificationType } from '../../notifications/entities/notification.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import { User } from '../../users/entities/user.entity';
import { PostAppeal } from '../entities/post-appeal.entity';
import { PostComment } from '../entities/post-comment.entity';
import { PostModerationReview } from '../entities/post-moderation-review.entity';
import { PostReaction } from '../entities/post-reaction.entity';
import { PostShare } from '../entities/post-share.entity';
import { Post } from '../entities/post.entity';
import {
  PostAiModerationSeverity,
  PostAiViolationCategory,
  PostAppealStatus,
  PostModerationReviewActionType,
  PostModerationReviewStatus,
  PostModerationStatus,
  PostVisibility,
} from '../enums/post.enums';
import { FeedRankingService } from './feed-ranking.service';
import { HashtagsService } from '../../hashtags/hashtags.service';
import { AdminPostQueryDto } from '../dto/admin-post-query.dto';
import { AdminTopLikedPostsQueryDto } from '../dto/admin-top-liked-posts-query.dto';
import { AdminPostsService } from './admin-posts.service';

describe('AdminPostsService (Post Supervision & Moderation)', () => {
  const adminUser: AuthenticatedUser = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    email: 'admin@lyora.vn',
    role: UserRole.ADMIN,
  };
  const adminFullName = 'Quản Trị Viên';

  const memberId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const postId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const commentId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

  function createFixture(authorId = memberId): Post {
    return {
      id: postId,
      authorId,
      author: {
        id: authorId,
        fullName: 'Lê Minh Thư',
        email: 'minhthu@lyora.vn',
        avatarUrl: null,
        role: authorId === adminUser.id ? UserRole.ADMIN : UserRole.CLIENT,
      } as User,
      content: 'Nội dung bài viết cần kiểm duyệt trên cộng đồng',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: [],
      moderationStatus: PostModerationStatus.ACTIVE,
      moderationReason: null,
      moderatedAt: null,
      moderatedById: null,
      reactionsCount: 4,
      commentsCount: 2,
      sharesCount: 1,
      createdAt: new Date('2026-11-28T01:00:00.000Z'),
      updatedAt: new Date('2026-11-28T01:00:00.000Z'),
    };
  }

  function setupService() {
    const findPosts = jest.fn().mockResolvedValue([]);
    const findOnePost = jest.fn();
    const savePost = jest.fn();
    const softDeletePost = jest.fn().mockResolvedValue(undefined);
    const createPostQb = jest.fn();

    const postRepo = {
      find: findPosts,
      findOne: findOnePost,
      save: savePost,
      softDelete: softDeletePost,
      createQueryBuilder: createPostQb,
    } as unknown as Repository<Post>;

    const findReactions = jest.fn().mockResolvedValue([]);
    const reactionCreateQb = jest.fn();
    const reactionRepo = {
      find: findReactions,
      createQueryBuilder: reactionCreateQb,
    } as unknown as Repository<PostReaction>;

    const findComments = jest.fn().mockResolvedValue([]);
    const findOneComment = jest.fn();
    const commentRepo = {
      find: findComments,
      findOne: findOneComment,
    } as unknown as Repository<PostComment>;

    const findUsers = jest.fn().mockResolvedValue([
      {
        id: adminUser.id,
        fullName: adminFullName,
        email: adminUser.email,
      },
    ]);
    const userRepo = {
      find: findUsers,
    } as unknown as Repository<User>;

    const txSoftDelete = jest.fn().mockResolvedValue(undefined);
    const txDelete = jest.fn().mockResolvedValue({ affected: 1 });
    const txQuery = jest.fn().mockResolvedValue([]);
    const txUpdateExecute = jest.fn().mockResolvedValue(undefined);
    const txManager = {
      softDelete: txSoftDelete,
      delete: txDelete,
      query: txQuery,
      createQueryBuilder: jest.fn().mockReturnValue({
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        execute: txUpdateExecute,
      }),
    };

    const transactionFn = jest.fn((cb: (mgr: typeof txManager) => unknown) =>
      cb(txManager),
    );
    const dataSource = {
      transaction: transactionFn,
    } as unknown as DataSource;

    const createModerationNotice = jest.fn().mockResolvedValue(undefined);
    const createPostInteractionNotice = jest.fn().mockResolvedValue(undefined);
    const notificationsService = {
      createModerationNotice,
      createPostInteractionNotice,
    } as unknown as NotificationsService;

    const appealFindOne = jest.fn();
    const appealFind = jest.fn().mockResolvedValue([]);
    const appealFindAndCount = jest.fn().mockResolvedValue([[], 0]);
    const appealSave = jest.fn((entity: PostAppeal) => Promise.resolve(entity));
    const appealUpdate = jest.fn().mockResolvedValue(undefined);
    const appealSoftDelete = jest.fn().mockResolvedValue(undefined);
    const appealCount = jest.fn().mockResolvedValue(2);
    const appealCreateQb = jest.fn();
    const appealRepo = {
      findOne: appealFindOne,
      find: appealFind,
      findAndCount: appealFindAndCount,
      save: appealSave,
      update: appealUpdate,
      softDelete: appealSoftDelete,
      count: appealCount,
      createQueryBuilder: appealCreateQb,
    } as unknown as Repository<PostAppeal>;

    const reviewFindOne = jest.fn();
    const reviewSave = jest.fn((entity: PostModerationReview) =>
      Promise.resolve(entity),
    );
    const reviewCount = jest.fn().mockResolvedValue(0);
    const reviewCreateQb = jest.fn();
    const reviewRepo = {
      findOne: reviewFindOne,
      save: reviewSave,
      count: reviewCount,
      createQueryBuilder: reviewCreateQb,
    } as unknown as Repository<PostModerationReview>;

    const shareCreate = jest.fn(
      (data: Partial<PostShare>) => data as PostShare,
    );
    const shareSave = jest.fn((entity: PostShare) => Promise.resolve(entity));
    const shareCount = jest.fn().mockResolvedValue(1);
    const shareRepo = {
      create: shareCreate,
      save: shareSave,
      count: shareCount,
    } as unknown as Repository<PostShare>;

    const feedInvalidate = jest.fn().mockResolvedValue(undefined);
    const feedRankingService = {
      invalidate: feedInvalidate,
    } as unknown as FeedRankingService;

    const syncPostHashtagsMock = jest.fn().mockResolvedValue([]);
    const syncPostMentionsMock = jest
      .fn()
      .mockResolvedValue({ allUserIds: [], newlyAddedUserIds: [] });
    const hashtagsService = {
      syncPostHashtags: syncPostHashtagsMock,
      syncPostMentions: syncPostMentionsMock,
      loadHashtagsByPostIds: jest.fn().mockResolvedValue(new Map()),
      loadMentionsByPostIds: jest.fn().mockResolvedValue(new Map()),
      loadMentionsByCommentIds: jest.fn().mockResolvedValue(new Map()),
      invalidateTrendingCache: jest.fn().mockResolvedValue(undefined),
    } as unknown as HashtagsService;

    const service = new AdminPostsService(
      postRepo,
      reactionRepo,
      commentRepo,
      userRepo,
      dataSource,
      notificationsService,
      appealRepo,
      reviewRepo,
      shareRepo,
      feedRankingService,
      hashtagsService,
    );

    return {
      service,
      findPosts,
      findOnePost,
      savePost,
      softDeletePost,
      createPostQb,
      reactionCreateQb,
      findComments,
      findOneComment,
      findUsers,
      txManager,
      txSoftDelete,
      txDelete,
      txQuery,
      txUpdateExecute,
      createModerationNotice,
      createPostInteractionNotice,
      appealFindOne,
      appealFind,
      appealFindAndCount,
      appealSave,
      appealUpdate,
      appealSoftDelete,
      appealCount,
      appealCreateQb,
      reviewFindOne,
      reviewSave,
      reviewCount,
      reviewCreateQb,
      shareCreate,
      shareSave,
      shareCount,
      feedInvalidate,
      hashtagsService,
      syncPostHashtagsMock,
      syncPostMentionsMock,
    };
  }

  it('getStatistics aggregates real counts and visibility breakdown', async () => {
    const { service, createPostQb, appealCreateQb } = setupService();
    const qbMock = {
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      setParameters: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({
        totalPosts: '15',
        activePosts: '13',
        hiddenPosts: '2',
        postsToday: '3',
        postsThisMonth: '11',
        withMediaCount: '6',
        adminPostsCount: '2',
        publicCount: '10',
        friendsCount: '3',
        privateCount: '2',
      }),
    };
    createPostQb.mockReturnValue(qbMock);
    appealCreateQb.mockReturnValue({
      innerJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ pendingCount: '2' }),
    });

    const stats = await service.getStatistics();
    expect(stats).toEqual({
      totalPosts: 15,
      activePosts: 13,
      hiddenPosts: 2,
      pendingAppealsCount: 2,
      pendingAiReviewsCount: 0,
      postsToday: 3,
      postsThisMonth: 11,
      withMediaCount: 6,
      adminPostsCount: 2,
      visibilityBreakdown: {
        PUBLIC: 10,
        FRIENDS: 3,
        PRIVATE: 2,
      },
    });
  });

  it('findAllPaginated applies filters and maps author email/role for Admin', async () => {
    const { service, createPostQb } = setupService();
    const post = createFixture();
    const andWhere = jest.fn().mockReturnThis();
    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      andWhere,
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[post], 1]),
    };
    createPostQb.mockReturnValue(qbMock);

    const res = await service.findAllPaginated({
      page: 1,
      limit: 10,
      status: PostModerationStatus.ACTIVE,
      visibility: PostVisibility.PUBLIC,
      authorRole: UserRole.CLIENT,
      hasMedia: 'false',
      search: 'kiểm duyệt',
    });

    expect(andWhere).toHaveBeenCalledTimes(6);
    expect(res.meta.totalItems).toBe(1);
    expect(res.items[0]?.author.email).toBe('minhthu@lyora.vn');
    expect(res.items[0]?.author.role).toBe(UserRole.CLIENT);
  });

  it('hidePost sets HIDDEN status, resets prior appeals on new cycle, stores reason, and notifies member author', async () => {
    const {
      service,
      findOnePost,
      savePost,
      appealSoftDelete,
      createModerationNotice,
    } = setupService();
    const memberPost = createFixture(memberId);
    findOnePost.mockResolvedValue(memberPost);
    savePost.mockImplementation((entity: Post) => Promise.resolve(entity));

    const hidden = await service.hidePost(adminUser, postId, {
      reason: 'Ngôn từ thiếu chuẩn mực cộng đồng',
    });

    expect(savePost).toHaveBeenCalledTimes(1);
    expect(appealSoftDelete).toHaveBeenCalledWith({ postId });
    expect(hidden.moderationStatus).toBe(PostModerationStatus.HIDDEN);
    expect(hidden.moderationReason).toBe('Ngôn từ thiếu chuẩn mực cộng đồng');
    expect(createModerationNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberId,
        actorId: adminUser.id,
        type: NotificationType.POST_HIDDEN,
        targetPath: `/post/${postId}`,
      }),
    );

    appealSoftDelete.mockClear();
    createModerationNotice.mockClear();
    const alreadyHiddenPost = createFixture(memberId);
    alreadyHiddenPost.moderationStatus = PostModerationStatus.HIDDEN;
    findOnePost.mockResolvedValue(alreadyHiddenPost);
    await service.hidePost(adminUser, postId, {
      reason: 'Cập nhật lý do ẩn bổ sung',
    });
    expect(appealSoftDelete).not.toHaveBeenCalled();

    createModerationNotice.mockClear();
    const adminOwnPost = createFixture(adminUser.id);
    findOnePost.mockResolvedValue(adminOwnPost);
    await service.hidePost(adminUser, postId, {
      reason: 'Tạm ẩn thông báo cũ',
    });
    expect(createModerationNotice).not.toHaveBeenCalled();
  });

  it('restorePost sets ACTIVE status, clears reason, and sends POST_RESTORED notice', async () => {
    const { service, findOnePost, savePost, createModerationNotice } =
      setupService();
    const post = createFixture(memberId);
    post.moderationStatus = PostModerationStatus.HIDDEN;
    post.moderationReason = 'Lý do cũ';
    findOnePost.mockResolvedValue(post);
    savePost.mockImplementation((entity: Post) => Promise.resolve(entity));

    const restored = await service.restorePost(adminUser, postId);
    expect(restored.moderationStatus).toBe(PostModerationStatus.ACTIVE);
    expect(restored.moderationReason).toBeNull();
    expect(createModerationNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberId,
        type: NotificationType.POST_RESTORED,
        targetPath: `/post/${postId}`,
      }),
    );
  });

  it('removePost hard-deletes post in transaction and sends POST_REMOVED notice', async () => {
    const { service, findOnePost, txDelete, createModerationNotice } =
      setupService();
    findOnePost.mockResolvedValue(createFixture(memberId));

    await service.removePost(adminUser, postId, {
      reason: 'Quảng cáo trái phép lặp lại',
    });

    expect(txDelete).toHaveBeenCalledWith(Post, { id: postId });
    expect(createModerationNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberId,
        type: NotificationType.POST_REMOVED,
        targetPath: null,
      }),
    );
  });

  it('removeComment deletes comment in transaction, updates count, and notifies commenter', async () => {
    const {
      service,
      findOnePost,
      findOneComment,
      txSoftDelete,
      txUpdateExecute,
      createModerationNotice,
    } = setupService();

    findOnePost.mockResolvedValue(createFixture(memberId));
    findOneComment.mockResolvedValueOnce(null);

    await expect(
      service.removeComment(adminUser, postId, commentId),
    ).rejects.toThrow(NotFoundException);

    findOneComment.mockResolvedValueOnce({
      id: commentId,
      postId,
      authorId: memberId,
      content: 'Bình luận vi phạm',
    });

    await service.removeComment(adminUser, postId, commentId, {
      reason: 'Công kích cá nhân',
    });

    expect(txSoftDelete).toHaveBeenCalledWith(PostComment, commentId);
    expect(txUpdateExecute).toHaveBeenCalledTimes(1);
    expect(createModerationNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberId,
        type: NotificationType.COMMENT_REMOVED,
        targetPath: `/post/${postId}`,
      }),
    );
  });

  it('supports getStatistics pendingAppealsCount, grouped getAppeals, getPostAppealsHistory, restoreAppeal and rejectAppeal with evidence', async () => {
    const {
      service,
      createPostQb,
      findOnePost,
      savePost,
      createModerationNotice,
      appealCreateQb,
      appealFindOne,
      appealFind,
      appealFindAndCount,
      appealSave,
      appealUpdate,
    } = setupService();

    const statsQb = {
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      setParameters: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({
        totalPosts: '5',
        activePosts: '3',
        hiddenPosts: '2',
        postsToday: '1',
        postsThisMonth: '5',
        withMediaCount: '2',
        adminPostsCount: '1',
        publicCount: '3',
        friendsCount: '1',
        privateCount: '1',
      }),
    };
    createPostQb.mockReturnValue(statsQb);
    appealCreateQb.mockReturnValueOnce({
      innerJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ pendingCount: '3' }),
    });
    const stats = await service.getStatistics();
    expect(stats.pendingAppealsCount).toBe(3);

    const appealId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const appealOlderId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
    const restoredPostId = '11111111-1111-4111-8111-111111111111';
    const hiddenPost = createFixture(memberId);
    hiddenPost.moderationStatus = PostModerationStatus.HIDDEN;
    hiddenPost.moderationReason = 'Spam';
    const restoredWithEvidencePost = {
      ...createFixture(memberId),
      id: restoredPostId,
      moderationStatus: PostModerationStatus.ACTIVE,
      moderationReason: null,
    } as Post;

    const appealFixture = {
      id: appealId,
      postId,
      post: hiddenPost,
      appellantId: memberId,
      appellant: hiddenPost.author,
      reasonCategory: 'Nhầm lẫn',
      reasonDetail: 'Bài viết chia sẻ kinh nghiệm học tập',
      status: PostAppealStatus.PENDING,
      adminEvidence: null,
      resolvedById: null,
      resolvedBy: null,
      resolvedAt: null,
      createdAt: new Date('2026-11-28T02:00:00.000Z'),
      updatedAt: new Date('2026-11-28T02:00:00.000Z'),
    } as PostAppeal;

    const olderRejectedRound = {
      ...appealFixture,
      id: appealOlderId,
      status: PostAppealStatus.REJECTED,
      adminEvidence: 'Minh chứng lần 1 cho bài viết',
      createdAt: new Date('2026-11-28T01:00:00.000Z'),
      updatedAt: new Date('2026-11-28T01:30:00.000Z'),
      resolvedAt: new Date('2026-11-28T01:30:00.000Z'),
    } as PostAppeal;

    const restoredPostEvidenceAppeal = {
      ...appealFixture,
      id: '22222222-2222-4222-8222-222222222222',
      postId: restoredPostId,
      post: restoredWithEvidencePost,
      status: PostAppealStatus.REJECTED,
      adminEvidence: 'Minh chứng cũ trước khi khôi phục',
      createdAt: new Date('2026-11-28T01:45:00.000Z'),
      updatedAt: new Date('2026-11-28T01:50:00.000Z'),
      resolvedAt: new Date('2026-11-28T01:50:00.000Z'),
    } as PostAppeal;

    const appealsQb = {
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      getMany: jest
        .fn()
        .mockResolvedValue([
          appealFixture,
          olderRejectedRound,
          restoredPostEvidenceAppeal,
        ]),
    };
    appealCreateQb.mockReturnValueOnce(appealsQb);
    const listRes = await service.getAppeals({ page: 1, limit: 10 });
    expect(listRes.items).toHaveLength(2);
    expect(listRes.items[0]?.id).toBe(appealId);
    expect(listRes.items[0]?.totalAppealsCount).toBe(2);
    expect(listRes.items[0]?.hasEvidence).toBe(true);
    expect(listRes.items[0]?.recentAppeals).toHaveLength(2);
    expect(listRes.items[0]?.recentAppeals[0]?.adminEvidence).toBeNull();
    expect(listRes.items[0]?.recentAppeals[1]?.adminEvidence).toBe(
      'Minh chứng lần 1 cho bài viết',
    );

    // Filter RESTORED includes post that had evidence sent and was later restored
    appealCreateQb.mockReturnValueOnce(appealsQb);
    const restoredOnly = await service.getAppeals({
      page: 1,
      limit: 10,
      status: PostAppealStatus.RESTORED,
    });
    expect(restoredOnly.items.map((item) => item.postId)).toEqual([
      restoredPostId,
    ]);
    expect(restoredOnly.items[0]?.hasEvidence).toBe(true);

    // Filter REJECTED excludes posts that have already been restored
    appealCreateQb.mockReturnValueOnce(appealsQb);
    const rejectedOnly = await service.getAppeals({
      page: 1,
      limit: 10,
      status: PostAppealStatus.REJECTED,
    });
    expect(rejectedOnly.items).toHaveLength(0);

    // Paginated post appeal history includes accurate roundNumber
    findOnePost.mockResolvedValueOnce(hiddenPost);
    appealFindAndCount.mockResolvedValueOnce([
      [appealFixture, olderRejectedRound],
      2,
    ]);
    const historyRes = await service.getPostAppealsHistory(postId, {
      page: 1,
      limit: 10,
    });
    expect(historyRes.items.map((item) => item.roundNumber)).toEqual([2, 1]);

    // Reject with concrete evidence
    appealFindOne
      .mockResolvedValueOnce({ ...appealFixture })
      .mockResolvedValueOnce({
        ...appealFixture,
        status: PostAppealStatus.REJECTED,
        adminEvidence: 'Nội dung chứa liên kết quảng cáo trái phép ở đoạn 2.',
        resolvedAt: new Date('2026-11-28T03:00:00.000Z'),
        resolvedBy: {
          id: adminUser.id,
          fullName: adminFullName,
          email: adminUser.email,
        },
      });
    appealFind.mockResolvedValueOnce([
      {
        ...appealFixture,
        status: PostAppealStatus.REJECTED,
        adminEvidence: 'Nội dung chứa liên kết quảng cáo trái phép ở đoạn 2.',
      },
    ]);
    const rejected = await service.rejectAppeal(adminUser, appealId, {
      evidence: 'Nội dung chứa liên kết quảng cáo trái phép ở đoạn 2.',
    });
    expect(appealSave).toHaveBeenCalledTimes(1);
    expect(rejected.status).toBe(PostAppealStatus.REJECTED);
    expect(rejected.adminEvidence).toBe(
      'Nội dung chứa liên kết quảng cáo trái phép ở đoạn 2.',
    );
    expect(createModerationNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberId,
        type: NotificationType.POST_APPEAL_REJECTED,
        targetPath: `/post/${postId}`,
      }),
    );

    // Rejecting non-pending appeal fails
    appealFindOne.mockResolvedValueOnce({
      ...appealFixture,
      status: PostAppealStatus.REJECTED,
    });
    await expect(
      service.rejectAppeal(adminUser, appealId, {
        evidence: 'Thử gửi lại lần hai không hợp lệ',
      }),
    ).rejects.toThrow(BadRequestException);

    // Restore from appeal (even after REJECTED evidence was sent, preserving evidence)
    appealFindOne
      .mockResolvedValueOnce({
        ...appealFixture,
        status: PostAppealStatus.REJECTED,
        adminEvidence: 'Minh chứng cũ',
      })
      .mockResolvedValueOnce({
        ...appealFixture,
        status: PostAppealStatus.RESTORED,
        adminEvidence: 'Minh chứng cũ',
        resolvedAt: new Date('2026-11-28T04:00:00.000Z'),
      });
    appealFind.mockResolvedValueOnce([
      {
        ...appealFixture,
        status: PostAppealStatus.RESTORED,
        adminEvidence: 'Minh chứng cũ',
      },
    ]);
    findOnePost.mockResolvedValueOnce({ ...hiddenPost });
    savePost.mockImplementation((entity: Post) => Promise.resolve(entity));

    const restored = await service.restoreAppeal(adminUser, appealId);
    expect(appealUpdate).toHaveBeenCalledTimes(2);
    expect(restored.status).toBe(PostAppealStatus.RESTORED);
    expect(createModerationNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberId,
        type: NotificationType.POST_RESTORED,
        targetPath: `/post/${postId}`,
      }),
    );
  });

  it('flagPostViolation flags post, sends POST_VIOLATION_FLAGGED realtime notice, and unflagPostViolation clears it', async () => {
    const { service, findOnePost, savePost, createModerationNotice } =
      setupService();
    const memberPost = createFixture(memberId);
    findOnePost.mockResolvedValue(memberPost);
    savePost.mockImplementation((entity: Post) => Promise.resolve(entity));

    const flagged = await service.flagPostViolation(adminUser, postId, {
      reason: 'Bài viết chứa thông tin sai lệch',
    });

    expect(savePost).toHaveBeenCalledTimes(1);
    expect(flagged.violationFlag).toMatchObject({
      reason: 'Bài viết chứa thông tin sai lệch',
    });
    expect(createModerationNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberId,
        actorId: adminUser.id,
        type: NotificationType.POST_VIOLATION_FLAGGED,
        targetPath: `/post/${postId}`,
      }),
    );

    const unflagged = await service.unflagPostViolation(adminUser, postId);
    expect(unflagged.violationFlag).toBeNull();
  });

  it('embeds sharedPost preview for shared posts in findAllPaginated and findOneDetail, and marks deleted originals unavailable', async () => {
    const { service, findPosts, findOnePost, createPostQb } = setupService();
    const originalPostId = '12121212-1212-4121-8121-121212121212';
    const missingOriginalId = '34343434-3434-4343-8343-343434343434';

    const originalPost: Post = {
      ...createFixture(memberId),
      id: originalPostId,
      content: 'Nội dung bài viết gốc được chia sẻ',
      visibility: PostVisibility.FRIENDS,
      moderationStatus: PostModerationStatus.HIDDEN,
      media: [
        {
          id: 'm1',
          url: 'https://cdn.lyora.vn/orig.jpg',
          type: 'IMAGE',
        },
      ],
    };

    const sharedRepost: Post = {
      ...createFixture(adminUser.id),
      id: postId,
      content: '',
      media: [],
      sharedPostId: originalPostId,
    };

    const orphanedRepost: Post = {
      ...createFixture(memberId),
      id: '56565656-5656-4565-8565-565656565656',
      content: '',
      media: [],
      sharedPostId: missingOriginalId,
    };

    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest
        .fn()
        .mockResolvedValue([[sharedRepost, orphanedRepost], 2]),
    };
    createPostQb.mockReturnValue(qbMock);
    findPosts.mockResolvedValue([originalPost]);

    const listRes = await service.findAllPaginated({ page: 1, limit: 10 });
    expect(listRes.items[0]?.sharedPostId).toBe(originalPostId);
    expect(listRes.items[0]?.sharedPost).toMatchObject({
      id: originalPostId,
      isUnavailable: false,
      content: 'Nội dung bài viết gốc được chia sẻ',
      visibility: PostVisibility.FRIENDS,
      moderationStatus: PostModerationStatus.HIDDEN,
      media: [
        {
          id: 'm1',
          url: 'https://cdn.lyora.vn/orig.jpg',
          type: 'IMAGE',
        },
      ],
    });
    expect(listRes.items[1]?.sharedPostId).toBe(missingOriginalId);
    expect(listRes.items[1]?.sharedPost).toEqual({
      id: missingOriginalId,
      isUnavailable: true,
    });

    findOnePost.mockResolvedValueOnce(sharedRepost);
    const detailRes = await service.findOneDetail(postId);
    expect(detailRes.sharedPostId).toBe(originalPostId);
    expect(detailRes.sharedPost?.isUnavailable).toBe(false);
    expect(detailRes.sharedPost?.content).toBe(
      'Nội dung bài viết gốc được chia sẻ',
    );
  });

  it('approves CREATE moderation review by immediately publishing post, updating status, and notifying author', async () => {
    const {
      service,
      txManager,
      reviewFindOne,
      findUsers,
      createModerationNotice,
      feedInvalidate,
    } = setupService();

    const reviewId = 'e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e1e1';
    const createdPostId = 'f2f2f2f2-f2f2-4f2f-8f2f-f2f2f2f2f2f2';
    const pendingReview: PostModerationReview = {
      id: reviewId,
      actionType: PostModerationReviewActionType.CREATE,
      targetPostId: null,
      publishedPostId: null,
      authorId: memberId,
      author: {
        id: memberId,
        fullName: 'Lê Minh Thư',
        email: 'minhthu@lyora.vn',
        avatarUrl: null,
        role: UserRole.CLIENT,
      } as User,
      content: 'Bài viết hợp lệ bị AI đánh nhầm',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: null,
      authorNote: 'Nhờ Admin kiểm tra',
      aiSeverity: PostAiModerationSeverity.MEDIUM,
      aiCategories: [PostAiViolationCategory.OTHER],
      aiSummary: 'Nghi ngờ nhầm lẫn',
      aiExplanation: 'Cần Admin xác nhận.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
      status: PostModerationReviewStatus.PENDING,
      reviewedById: null,
      reviewedBy: null,
      reviewedAt: null,
      adminNote: null,
      createdAt: new Date('2026-12-08T01:00:00.000Z'),
      updatedAt: new Date('2026-12-08T01:00:00.000Z'),
    };

    const lockedQb = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({ ...pendingReview }),
    };
    const reviewTxRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(lockedQb),
      save: jest.fn((entity: PostModerationReview) => Promise.resolve(entity)),
    };
    const postTxRepo = {
      create: jest.fn((data: Partial<Post>) => data),
      save: jest.fn((data: Partial<Post>) =>
        Promise.resolve({ ...data, id: createdPostId }),
      ),
    };
    const shareTxRepo = {
      create: jest.fn(),
      save: jest.fn(),
      count: jest.fn(),
    };

    (txManager as unknown as { getRepository: jest.Mock }).getRepository =
      jest.fn((entity: unknown) => {
        if (entity === PostModerationReview) return reviewTxRepo;
        if (entity === Post) return postTxRepo;
        if (entity === PostShare) return shareTxRepo;
        return {};
      });

    findUsers.mockResolvedValueOnce([]);
    reviewFindOne.mockResolvedValueOnce({
      ...pendingReview,
      status: PostModerationReviewStatus.APPROVED,
      publishedPostId: createdPostId,
      reviewedById: adminUser.id,
      reviewedBy: {
        id: adminUser.id,
        fullName: adminFullName,
        email: adminUser.email,
      } as User,
      reviewedAt: new Date('2026-12-08T01:05:00.000Z'),
      adminNote: 'Đã xác minh hợp lệ',
    });

    const result = await service.approveModerationReview(adminUser, reviewId, {
      adminNote: 'Đã xác minh hợp lệ',
    });

    expect(result.publishedPostId).toBe(createdPostId);
    expect(result.review.status).toBe(PostModerationReviewStatus.APPROVED);
    expect(postTxRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        authorId: memberId,
        content: 'Bài viết hợp lệ bị AI đánh nhầm',
        moderationStatus: PostModerationStatus.ACTIVE,
      }),
    );
    expect(feedInvalidate).toHaveBeenCalledWith(memberId);
    expect(createModerationNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberId,
        actorId: adminUser.id,
        type: NotificationType.POST_AI_REVIEW_APPROVED,
        targetPath: `/post/${createdPostId}`,
      }),
    );
  });

  it('rejects moderation review with reason, prevents duplicate processing, and notifies author', async () => {
    const {
      service,
      txManager,
      reviewFindOne,
      findUsers,
      createModerationNotice,
    } = setupService();

    const reviewId = 'e3e3e3e3-e3e3-4e3e-8e3e-e3e3e3e3e3e3';
    const pendingReview: PostModerationReview = {
      id: reviewId,
      actionType: PostModerationReviewActionType.UPDATE,
      targetPostId: postId,
      publishedPostId: null,
      authorId: memberId,
      author: {
        id: memberId,
        fullName: 'Lê Minh Thư',
        email: 'minhthu@lyora.vn',
        avatarUrl: null,
        role: UserRole.CLIENT,
      } as User,
      content: 'Nội dung vi phạm khi sửa',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: null,
      authorNote: null,
      aiSeverity: PostAiModerationSeverity.HIGH,
      aiCategories: [PostAiViolationCategory.SPAM_COMMERCIAL],
      aiSummary: 'Quảng cáo trái phép',
      aiExplanation: 'Bài viết rao bán thương mại.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
      status: PostModerationReviewStatus.PENDING,
      reviewedById: null,
      reviewedBy: null,
      reviewedAt: null,
      adminNote: null,
      createdAt: new Date('2026-12-08T01:00:00.000Z'),
      updatedAt: new Date('2026-12-08T01:00:00.000Z'),
    };

    const lockedQb = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({ ...pendingReview }),
    };
    const reviewTxRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(lockedQb),
      save: jest.fn((entity: PostModerationReview) => Promise.resolve(entity)),
    };
    (txManager as unknown as { getRepository: jest.Mock }).getRepository =
      jest.fn(() => reviewTxRepo);

    findUsers.mockResolvedValueOnce([]);
    reviewFindOne.mockResolvedValueOnce({
      ...pendingReview,
      status: PostModerationReviewStatus.REJECTED,
      adminNote: 'Nội dung quảng cáo thương mại bị cấm trên Lyora',
      reviewedById: adminUser.id,
      reviewedAt: new Date('2026-12-08T01:10:00.000Z'),
    });

    const rejected = await service.rejectModerationReview(adminUser, reviewId, {
      reason: 'Nội dung quảng cáo thương mại bị cấm trên Lyora',
    });

    expect(rejected.status).toBe(PostModerationReviewStatus.REJECTED);
    expect(createModerationNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberId,
        type: NotificationType.POST_AI_REVIEW_REJECTED,
        targetPath: '/',
      }),
    );

    // Xử lý trùng lần 2 -> BadRequestException
    lockedQb.getOne.mockResolvedValueOnce({
      ...pendingReview,
      status: PostModerationReviewStatus.REJECTED,
    });
    await expect(
      service.approveModerationReview(adminUser, reviewId),
    ).rejects.toThrow(BadRequestException);
  });

  it('syncs hashtags and mentions when approving a pending AI moderation review', async () => {
    const {
      service,
      txManager,
      reviewFindOne,
      findUsers,
      syncPostHashtagsMock,
      syncPostMentionsMock,
    } = setupService();

    const reviewId = 'f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1f1f1';
    const createdPostId = 'f2f2f2f2-f2f2-4f2f-8f2f-f2f2f2f2f2f2';
    const mentionedId = 'f3f3f3f3-f3f3-4f3f-8f3f-f3f3f3f3f3f3';
    const pendingReview: PostModerationReview = {
      id: reviewId,
      actionType: PostModerationReviewActionType.CREATE,
      targetPostId: null,
      publishedPostId: null,
      authorId: memberId,
      author: {
        id: memberId,
        fullName: 'Lê Minh Thư',
        email: 'minhthu@lyora.vn',
        avatarUrl: null,
        role: UserRole.CLIENT,
      } as User,
      content: 'Chia sẻ cùng @Minh Anh về #CôngNghệ',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: null,
      mentions: [
        { userId: mentionedId, displayName: 'Minh Anh', offset: 13, length: 9 },
      ],
      authorNote: null,
      aiSeverity: PostAiModerationSeverity.LOW,
      aiCategories: [PostAiViolationCategory.OTHER],
      aiSummary: 'Đánh giá nhầm',
      aiExplanation: 'Không vi phạm',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
      status: PostModerationReviewStatus.PENDING,
      reviewedById: null,
      reviewedBy: null,
      reviewedAt: null,
      adminNote: null,
      createdAt: new Date('2026-12-08T01:00:00.000Z'),
      updatedAt: new Date('2026-12-08T01:00:00.000Z'),
    };

    const lockedQb = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({ ...pendingReview }),
    };
    const reviewTxRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(lockedQb),
      save: jest.fn((entity: PostModerationReview) => Promise.resolve(entity)),
    };
    const postTxRepo = {
      create: jest.fn((data: Partial<Post>) => data),
      save: jest.fn((data: Partial<Post>) =>
        Promise.resolve({ ...data, id: createdPostId }),
      ),
    };

    (txManager as unknown as { getRepository: jest.Mock }).getRepository =
      jest.fn((entity: unknown) => {
        if (entity === PostModerationReview) return reviewTxRepo;
        if (entity === Post) return postTxRepo;
        return {};
      });

    findUsers.mockResolvedValueOnce([
      {
        id: memberId,
        fullName: 'Lê Minh Thư',
        avatarUrl: null,
      },
    ]);
    reviewFindOne.mockResolvedValueOnce({
      ...pendingReview,
      status: PostModerationReviewStatus.APPROVED,
      publishedPostId: createdPostId,
      reviewedById: adminUser.id,
      reviewedAt: new Date('2026-12-08T01:05:00.000Z'),
    });

    await service.approveModerationReview(adminUser, reviewId);

    expect(syncPostHashtagsMock).toHaveBeenCalledWith(
      txManager,
      createdPostId,
      pendingReview.content,
    );
    expect(syncPostMentionsMock).toHaveBeenCalledWith(
      txManager,
      createdPostId,
      pendingReview.content,
      pendingReview.mentions,
      memberId,
    );
  });

  it('filters admin posts by hashtag using EXISTS subquery without raw join alias mismatch', async () => {
    const { service, createPostQb } = setupService();

    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    createPostQb.mockReturnValue(qbMock);

    await service.findAllPaginated({ page: 1, limit: 10, hashtag: 'ABC' });

    expect(qbMock.innerJoin).not.toHaveBeenCalled();
    expect(qbMock.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('IN (:...hashtagKeywords)'),
      { hashtagKeywords: ['abc'] },
    );
  });

  it('filters admin posts by multiple hashtags with OR semantics and deduplication', async () => {
    const { service, createPostQb } = setupService();

    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    createPostQb.mockReturnValue(qbMock);

    await service.findAllPaginated({
      page: 1,
      limit: 10,
      hashtags: ['#Lyora', 'CongNghe', 'lyora'],
    });

    expect(qbMock.innerJoin).not.toHaveBeenCalled();
    expect(qbMock.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('EXISTS ('),
      { hashtagKeywords: ['lyora', 'congnghe'] },
    );
  });

  it('merges legacy hashtag and hashtags array without duplicates', async () => {
    const { service, createPostQb } = setupService();

    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    createPostQb.mockReturnValue(qbMock);

    await service.findAllPaginated({
      page: 1,
      limit: 10,
      hashtag: '#TinTuc',
      hashtags: ['tintuc', 'CongDong'],
    });

    expect(qbMock.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('IN (:...hashtagKeywords)'),
      { hashtagKeywords: ['tintuc', 'congdong'] },
    );
  });

  it('ignores blank or #-only hashtags when filtering admin posts', async () => {
    const { service, createPostQb } = setupService();

    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    createPostQb.mockReturnValue(qbMock);

    await service.findAllPaginated({
      page: 1,
      limit: 10,
      hashtags: ['  ', '##'],
    });

    expect(qbMock.andWhere).not.toHaveBeenCalledWith(
      expect.stringContaining('post_hashtags'),
      expect.anything(),
    );
  });

  it('transforms and validates AdminPostQueryDto hashtags field', async () => {
    const commaDto = plainToInstance(AdminPostQueryDto, {
      hashtags: ' lyora , congnghe ',
    });
    expect(commaDto.hashtags).toEqual(['lyora', 'congnghe']);
    expect(await validate(commaDto)).toHaveLength(0);

    const arrayDto = plainToInstance(AdminPostQueryDto, {
      hashtags: ['lyora', 'congnghe'],
    });
    expect(arrayDto.hashtags).toEqual(['lyora', 'congnghe']);
    expect(await validate(arrayDto)).toHaveLength(0);

    const emptyDto = plainToInstance(AdminPostQueryDto, {
      hashtags: '',
    });
    expect(emptyDto.hashtags).toBeUndefined();
    expect(await validate(emptyDto)).toHaveLength(0);

    const tooManyDto = plainToInstance(AdminPostQueryDto, {
      hashtags: Array.from({ length: 31 }, (_, i) => `tag${i}`).join(','),
    });
    const tooManyErrors = await validate(tooManyDto);
    expect(tooManyErrors.length).toBeGreaterThan(0);
  });

  it('getTopLikedPosts ranks posts by monthly reactions with breakdown and summary', async () => {
    const { service, findPosts, reactionCreateQb } = setupService();
    const fixture = createFixture();
    const post2 = {
      ...createFixture(),
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      content: 'Bài viết đứng hạng nhì trong tháng',
      reactionsCount: 10,
      commentsCount: 1,
      sharesCount: 0,
    };

    const summaryQbMock = {
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({
        totalMonthlyReactions: '15',
        rankedPostsCount: '2',
      }),
    };

    const rankedQbMock = {
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      offset: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([
        { postId: postId, monthlyReactionCount: '9' },
        { postId: post2.id, monthlyReactionCount: '6' },
      ]),
    };

    const breakdownQbMock = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([
        { postId: postId, type: 'LIKE', cnt: '7' },
        { postId: postId, type: 'LOVE', cnt: '2' },
        { postId: post2.id, type: 'LIKE', cnt: '6' },
      ]),
    };

    reactionCreateQb
      .mockReturnValueOnce(summaryQbMock)
      .mockReturnValueOnce(rankedQbMock)
      .mockReturnValueOnce(breakdownQbMock);

    findPosts.mockResolvedValueOnce([post2, fixture]);

    const dto = plainToInstance(AdminTopLikedPostsQueryDto, {
      month: '2026-12',
      limit: 5,
    });
    expect(await validate(dto)).toHaveLength(0);

    const result = await service.getTopLikedPosts(dto);
    expect(result.month).toBe('2026-12');
    expect(result.summary).toEqual({
      totalMonthlyReactions: 15,
      rankedPostsCount: 2,
    });
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      rank: 1,
      id: postId,
      monthlyReactionCount: 9,
    });
    expect(result.items[0]?.reactionBreakdown.LIKE).toBe(7);
    expect(result.items[0]?.reactionBreakdown.LOVE).toBe(2);
    expect(result.items[1]).toMatchObject({
      rank: 2,
      id: post2.id,
      monthlyReactionCount: 6,
    });
    expect(result.meta.totalItems).toBe(2);
  });
});
