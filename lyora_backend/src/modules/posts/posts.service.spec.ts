import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  NotImplementedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Brackets, DataSource, EntityManager, Repository } from 'typeorm';
import { UserRole } from '../../common/enums/role.enum';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { Friendship } from '../friends/entities/friendship.entity';
import { FriendshipStatus } from '../friends/enums/friendship-status.enum';
import { NotificationType } from '../notifications/entities/notification.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { User } from '../users/entities/user.entity';
import { PostAppeal } from './entities/post-appeal.entity';
import { PostCommentReaction } from './entities/post-comment-reaction.entity';
import { PostComment } from './entities/post-comment.entity';
import { PostModerationReview } from './entities/post-moderation-review.entity';
import { PostReaction } from './entities/post-reaction.entity';
import { PostShare } from './entities/post-share.entity';
import { Post } from './entities/post.entity';
import {
  PostAiModerationSeverity,
  PostAiViolationCategory,
  PostAppealStatus,
  PostMediaType,
  PostModerationReviewActionType,
  PostModerationReviewStatus,
  PostModerationStatus,
  PostReactionType,
  PostShareMode,
  PostVisibility,
} from './enums/post.enums';
import { PostAiModerationService } from './services/post-ai-moderation.service';
import {
  GroupPostApprovalStatus,
  GroupPrivacy,
} from '../groups/enums/group.enums';
import { Group } from '../groups/entities/group.entity';
import { CommentMention } from '../hashtags/entities/comment-mention.entity';
import { PostHashtag } from '../hashtags/entities/post-hashtag.entity';
import { PostMention } from '../hashtags/entities/post-mention.entity';
import { HashtagsService } from '../hashtags/hashtags.service';
import { PostFeedback } from './entities/post-feedback.entity';
import {
  hardDeletePostInTransaction,
  PostsService,
  resolveSharedPostPreview,
} from './posts.service';

describe('PostsService (Real DB Data & Empty State)', () => {
  let service: PostsService;
  let postRepo: jest.Mocked<Partial<Repository<Post>>>;
  let reactionRepo: jest.Mocked<Partial<Repository<PostReaction>>>;
  let commentRepo: jest.Mocked<Partial<Repository<PostComment>>>;
  let postShareRepo: jest.Mocked<Partial<Repository<PostShare>>>;
  let userRepo: jest.Mocked<Partial<Repository<User>>>;
  let friendshipRepo: jest.Mocked<Partial<Repository<Friendship>>>;

  const currentUser: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'client@lyora.vn',
    role: UserRole.CLIENT,
  };

  beforeEach(() => {
    postRepo = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    reactionRepo = {
      find: jest.fn().mockResolvedValue([]),
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    commentRepo = {
      find: jest.fn().mockResolvedValue([]),
    };
    postShareRepo = {
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    userRepo = {
      find: jest.fn().mockResolvedValue([]),
    };
    friendshipRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
    };

    service = new PostsService(
      postRepo as Repository<Post>,
      reactionRepo as Repository<PostReaction>,
      commentRepo as Repository<PostComment>,
      userRepo as Repository<User>,
      friendshipRepo as Repository<Friendship>,
      postShareRepo as Repository<PostShare>,
    );
  });

  it('trả về danh sách rỗng hợp lệ khi DB chưa có bài viết', async () => {
    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    (postRepo.createQueryBuilder as jest.Mock).mockReturnValue(qbMock);

    const result = await service.findAllPaginated(currentUser, {
      page: 1,
      limit: 5,
    });

    expect(result.items).toEqual([]);
    expect(result.meta.totalItems).toBe(0);
    expect(reactionRepo.find).not.toHaveBeenCalled();
    expect(commentRepo.find).not.toHaveBeenCalled();
  });

  it('tổng hợp reactionBreakdown, userReaction và comments thật từ DB thay vì stub 0', async () => {
    const postId = '22222222-2222-4222-8222-222222222222';
    const otherAuthorId = '33333333-3333-4333-8333-333333333333';

    const fakePost = {
      id: postId,
      authorId: otherAuthorId,
      author: {
        id: otherAuthorId,
        fullName: 'Nguyễn Minh Anh',
        email: 'minhanh@lyora.vn',
        avatarUrl: null,
      },
      content: 'Bài viết có tương tác thật',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: null,
      reactionsCount: 2,
      commentsCount: 1,
      sharesCount: 0,
      createdAt: new Date('2026-11-20T08:00:00.000Z'),
      updatedAt: new Date('2026-11-20T08:00:00.000Z'),
    } as unknown as Post;

    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[fakePost], 1]),
    };
    (postRepo.createQueryBuilder as jest.Mock).mockReturnValue(qbMock);

    (reactionRepo.find as jest.Mock).mockResolvedValue([
      {
        postId,
        userId: currentUser.id,
        type: PostReactionType.LOVE,
      },
      {
        postId,
        userId: otherAuthorId,
        type: PostReactionType.LIKE,
      },
    ]);

    (commentRepo.find as jest.Mock).mockResolvedValue([
      {
        id: 'cmt-1',
        postId,
        authorId: currentUser.id,
        author: {
          id: currentUser.id,
          fullName: 'Hà Trường Giang',
          avatarUrl: null,
        },
        content: 'Bình luận thật từ DB',
        media: null,
        createdAt: new Date('2026-11-20T08:05:00.000Z'),
      },
    ]);

    const result = await service.findAllPaginated(currentUser, {
      page: 1,
      limit: 5,
    });

    expect(result.items).toHaveLength(1);
    const item = result.items[0];
    expect(item.reactionCount).toBe(2);
    expect(item.reactionBreakdown.LOVE).toBe(1);
    expect(item.reactionBreakdown.LIKE).toBe(1);
    expect(item.userReaction).toBe(PostReactionType.LOVE);
    expect(item.commentCount).toBe(1);
    expect(item.comments).toHaveLength(1);
    expect(item.comments[0]?.content).toBe('Bình luận thật từ DB');
    // Bảo vệ quyền riêng tư: không lộ email tác giả khác
    expect(item.author.email).toBeUndefined();
  });

  it('ném NotImplementedException khi gọi filter=saved chưa hỗ trợ', async () => {
    await expect(
      service.findAllPaginated(currentUser, {
        page: 1,
        limit: 5,
        filter: 'saved',
      }),
    ).rejects.toThrow(NotImplementedException);
  });

  it('cho phép bạn bè ACCEPTED xem bài viết FRIENDS và chặn người lạ', async () => {
    const postId = '44444444-4444-4444-8444-444444444444';
    const friendAuthorId = '55555555-5555-4555-8555-555555555555';
    const friendsPost = {
      id: postId,
      authorId: friendAuthorId,
      author: {
        id: friendAuthorId,
        fullName: 'Bạn Bè',
        email: 'friend@lyora.vn',
        avatarUrl: null,
      },
      content: 'Chỉ bạn bè thấy',
      visibility: PostVisibility.FRIENDS,
      media: [],
      taggedUserIds: null,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-20T08:00:00.000Z'),
      updatedAt: new Date('2026-11-20T08:00:00.000Z'),
    } as unknown as Post;

    (postRepo.findOne as jest.Mock).mockResolvedValue(friendsPost);
    (friendshipRepo.findOne as jest.Mock).mockResolvedValueOnce(null);

    await expect(service.findOne(currentUser, postId)).rejects.toThrow(
      NotFoundException,
    );

    (friendshipRepo.findOne as jest.Mock).mockResolvedValueOnce({
      id: 'fs-1',
      status: FriendshipStatus.ACCEPTED,
    });

    const visible = await service.findOne(currentUser, postId);
    expect(visible.id).toBe(postId);
  });

  it('cho phép ADMIN lọc bài viết của bất kỳ authorId nào mà không bị giới hạn visibility', async () => {
    const adminUser: AuthenticatedUser = {
      id: '99999999-9999-4999-8999-999999999999',
      email: 'admin@lyora.vn',
      role: UserRole.ADMIN,
    };
    const targetAuthorId = '77777777-7777-4777-8777-777777777777';

    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    (postRepo.createQueryBuilder as jest.Mock).mockReturnValue(qbMock);

    await service.findAllPaginated(adminUser, {
      page: 1,
      limit: 10,
      authorId: targetAuthorId,
    });

    expect(qbMock.where).toHaveBeenCalledWith('post.authorId = :authorId', {
      authorId: targetAuthorId,
    });
  });

  it('trả về danh sách reactions, shares phân trang và parentId bình luận cho ADMIN xem bài viết PRIVATE', async () => {
    const adminUser: AuthenticatedUser = {
      id: '99999999-9999-4999-8999-999999999999',
      email: 'admin@lyora.vn',
      role: UserRole.ADMIN,
    };
    const postId = '88888888-8888-4888-8888-888888888888';
    const privatePost = {
      id: postId,
      authorId: '77777777-7777-4777-8777-777777777777',
      visibility: PostVisibility.PRIVATE,
    } as Post;

    (postRepo.findOne as jest.Mock).mockResolvedValue(privatePost);
    (reactionRepo.findAndCount as jest.Mock).mockResolvedValue([
      [
        {
          id: 'react-1',
          postId,
          userId: 'user-a',
          type: PostReactionType.LOVE,
          createdAt: new Date('2026-11-28T09:00:00.000Z'),
          user: {
            id: 'user-a',
            fullName: 'Lê Thu Hà',
            email: 'thuha@lyora.vn',
            avatarUrl: null,
          },
        },
      ],
      1,
    ]);
    (postShareRepo.findAndCount as jest.Mock).mockResolvedValue([
      [
        {
          id: 'share-1',
          postId,
          userId: 'user-b',
          createdAt: new Date('2026-11-28T09:30:00.000Z'),
          user: {
            id: 'user-b',
            fullName: 'Phạm Hoàng Nam',
            email: 'nam@lyora.vn',
            avatarUrl: null,
          },
        },
      ],
      1,
    ]);

    const reactionsRes = await service.getPostReactions(adminUser, postId, {
      page: 1,
      limit: 10,
      reactionType: PostReactionType.LOVE,
    });
    expect(reactionsRes.items).toHaveLength(1);
    expect(reactionsRes.items[0]?.user.email).toBe('thuha@lyora.vn');
    expect(reactionsRes.items[0]?.reactionType).toBe(PostReactionType.LOVE);
    expect(reactionsRes.meta.totalItems).toBe(1);

    const sharesRes = await service.getPostShares(adminUser, postId, {
      page: 1,
      limit: 10,
    });
    expect(sharesRes.items).toHaveLength(1);
    expect(sharesRes.items[0]?.user.fullName).toBe('Phạm Hoàng Nam');
    expect(sharesRes.items[0]?.user.email).toBe('nam@lyora.vn');
    expect(sharesRes.meta.totalItems).toBe(1);
  });

  it('chặn người lạ xem bài viết đang bị HIDDEN nhưng cho phép chính tác giả và ADMIN xem', async () => {
    const hiddenPostId = '66666666-6666-4666-8666-666666666666';
    const ownerId = '77777777-7777-4777-8777-777777777777';
    const hiddenPost = {
      id: hiddenPostId,
      authorId: ownerId,
      author: {
        id: ownerId,
        fullName: 'Chủ Bài Viết',
        email: 'owner@lyora.vn',
        avatarUrl: null,
      },
      content: 'Bài viết đã bị quản trị ẩn',
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.HIDDEN,
      media: [],
      taggedUserIds: null,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-20T08:00:00.000Z'),
      updatedAt: new Date('2026-11-20T08:00:00.000Z'),
    } as unknown as Post;

    (postRepo.findOne as jest.Mock).mockResolvedValue(hiddenPost);

    await expect(service.findOne(currentUser, hiddenPostId)).rejects.toThrow(
      NotFoundException,
    );

    const ownerUser: AuthenticatedUser = {
      id: ownerId,
      email: 'owner@lyora.vn',
      role: UserRole.CLIENT,
    };
    const ownerRes = await service.findOne(ownerUser, hiddenPostId);
    expect(ownerRes.id).toBe(hiddenPostId);

    const adminUser: AuthenticatedUser = {
      id: '88888888-8888-4888-8888-888888888888',
      email: 'admin@lyora.vn',
      role: UserRole.ADMIN,
    };
    const adminRes = await service.findOne(adminUser, hiddenPostId);
    expect(adminRes.id).toBe(hiddenPostId);
  });

  it('tài khoản ADMIN khi đăng bài luôn mặc định phạm vi PUBLIC', async () => {
    const adminUser: AuthenticatedUser = {
      id: '88888888-8888-4888-8888-888888888888',
      email: 'admin@lyora.vn',
      role: UserRole.ADMIN,
    };
    const postId = '99999999-9999-4999-8999-999999999999';
    const createdEntity = {
      id: postId,
      authorId: adminUser.id,
      author: {
        id: adminUser.id,
        fullName: 'Ban Quản Trị',
        email: adminUser.email,
        avatarUrl: null,
      },
      content: 'Thông báo bảo trì hệ thống',
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.ACTIVE,
      media: [],
      taggedUserIds: null,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-28T03:30:00.000Z'),
      updatedAt: new Date('2026-11-28T03:30:00.000Z'),
    } as unknown as Post;

    const createSpy = jest.fn(
      (payload?: Partial<Post>) => (payload ?? {}) as Post,
    );
    const saveSpy = jest.fn().mockResolvedValue(createdEntity);
    postRepo.create = createSpy as unknown as NonNullable<
      typeof postRepo.create
    >;
    postRepo.save = saveSpy;
    (postRepo.findOne as jest.Mock).mockResolvedValue(createdEntity);

    const res = await service.create(adminUser, {
      content: 'Thông báo bảo trì hệ thống',
      visibility: PostVisibility.FRIENDS,
    });

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        visibility: PostVisibility.PUBLIC,
      }),
    );
    expect(res.visibility).toBe(PostVisibility.PUBLIC);
  });

  it('findAllPaginated lọc moderation theo bản ghi (ACTIVE hoặc chính chủ) trên feed/hồ sơ và bỏ qua khi ADMIN xem hồ sơ', async () => {
    const createQb = () => ({
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn<unknown, unknown[]>().mockReturnThis(),
      andWhere: jest.fn<unknown, unknown[]>().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    });

    const inspectBracket = (bracket: Brackets) => {
      const subQb = {
        where: jest.fn().mockReturnThis(),
        orWhere: jest.fn().mockReturnThis(),
      };
      bracket.whereFactory(subQb as never);
      return subQb;
    };

    // 1. Client A xem Trang chủ (không có authorId): vẫn thấy bài ACTIVE hoặc bài HIDDEN của chính mình
    const homeQb = createQb();
    (postRepo.createQueryBuilder as jest.Mock).mockReturnValueOnce(homeQb);
    await service.findAllPaginated(currentUser, { page: 1, limit: 10 });

    const homeBrackets = homeQb.andWhere.mock.calls
      .map((call: unknown[]) => call[0])
      .filter((arg): arg is Brackets => arg instanceof Brackets);
    expect(homeBrackets).toHaveLength(1);
    const homeModSubQb = inspectBracket(homeBrackets[0]);
    expect(homeModSubQb.where).toHaveBeenCalledWith(
      'post.moderationStatus = :activeModerationStatus',
      { activeModerationStatus: PostModerationStatus.ACTIVE },
    );
    expect(homeModSubQb.orWhere).toHaveBeenCalledWith(
      'post.authorId = :moderationOwnerId',
      { moderationOwnerId: currentUser.id },
    );

    // 2. Client B xem hồ sơ của Client A: lọc đúng authorId = A + visibility scope + moderation (ACTIVE hoặc B)
    const authorAId = '77777777-7777-4777-8777-777777777777';
    const profileOtherQb = createQb();
    (postRepo.createQueryBuilder as jest.Mock).mockReturnValueOnce(
      profileOtherQb,
    );
    await service.findAllPaginated(currentUser, {
      page: 1,
      limit: 10,
      filter: 'all',
      authorId: authorAId,
    });

    const visibilityBracket = profileOtherQb.where.mock.calls[0]?.[0];
    expect(visibilityBracket).toBeInstanceOf(Brackets);
    const visibilitySubQb = inspectBracket(visibilityBracket as Brackets);
    expect(visibilitySubQb.where).toHaveBeenCalledWith(
      'post.visibility = :publicVisibility',
      { publicVisibility: PostVisibility.PUBLIC },
    );

    const otherModBrackets = profileOtherQb.andWhere.mock.calls
      .map((call: unknown[]) => call[0])
      .filter((arg): arg is Brackets => arg instanceof Brackets);
    expect(otherModBrackets).toHaveLength(1);
    const otherModSubQb = inspectBracket(otherModBrackets[0]);
    expect(otherModSubQb.where).toHaveBeenCalledWith(
      'post.moderationStatus = :activeModerationStatus',
      { activeModerationStatus: PostModerationStatus.ACTIVE },
    );
    expect(otherModSubQb.orWhere).toHaveBeenCalledWith(
      'post.authorId = :moderationOwnerId',
      { moderationOwnerId: currentUser.id },
    );
    expect(profileOtherQb.andWhere).toHaveBeenCalledWith(
      'post.authorId = :authorId',
      { authorId: authorAId },
    );

    // 3. Admin xem hồ sơ người dùng: bỏ qua lọc moderation để xem toàn bộ bài viết
    const adminQb = createQb();
    (postRepo.createQueryBuilder as jest.Mock).mockReturnValueOnce(adminQb);
    await service.findAllPaginated(
      {
        id: '99999999-9999-4999-8999-999999999999',
        email: 'admin@lyora.vn',
        role: UserRole.ADMIN,
      },
      { page: 1, limit: 10, authorId: authorAId },
    );
    const adminBrackets = adminQb.andWhere.mock.calls
      .map((call: unknown[]) => call[0])
      .filter((arg): arg is Brackets => arg instanceof Brackets);
    expect(adminBrackets).toHaveLength(0);
  });

  it('getPostComments phân trang theo bình luận gốc kèm phản hồi con và ném 404 nếu bài viết không tồn tại', async () => {
    const missingId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    (postRepo.findOne as jest.Mock).mockResolvedValueOnce(null);
    await expect(
      service.getPostComments(currentUser, missingId, { page: 1, limit: 10 }),
    ).rejects.toThrow(NotFoundException);

    const targetPostId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    (postRepo.findOne as jest.Mock).mockResolvedValueOnce({
      id: targetPostId,
      authorId: currentUser.id,
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.ACTIVE,
    });

    const rootId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const replyId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    commentRepo.findAndCount = jest.fn().mockResolvedValue([
      [
        {
          id: rootId,
          postId: targetPostId,
          parentId: null,
          authorId: currentUser.id,
          author: { id: currentUser.id, fullName: 'Minh Anh', avatarUrl: null },
          content: 'Bình luận gốc',
          media: null,
          createdAt: new Date('2026-11-28T10:00:00.000Z'),
        },
      ],
      1,
    ]);
    commentRepo.find = jest.fn().mockResolvedValue([
      {
        id: replyId,
        postId: targetPostId,
        parentId: rootId,
        authorId: currentUser.id,
        author: { id: currentUser.id, fullName: 'Minh Anh', avatarUrl: null },
        content: 'Phản hồi con',
        media: null,
        createdAt: new Date('2026-11-28T10:05:00.000Z'),
      },
    ]);

    const res = await service.getPostComments(currentUser, targetPostId, {
      page: 1,
      limit: 10,
    });
    expect(res.meta.totalItems).toBe(1);
    expect(res.items.map((i) => i.id)).toEqual([rootId, replyId]);
  });

  it('createAppeal lưu khiếu nại cho bài viết bị ẩn của tác giả và gửi thông báo cho tất cả ADMIN hoạt động', async () => {
    const appealRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((payload: Partial<PostAppeal>) => ({
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        createdAt: new Date('2026-11-28T11:00:00.000Z'),
        resolvedAt: null,
        adminEvidence: null,
        ...payload,
      })),
      save: jest.fn((entity: PostAppeal) => Promise.resolve(entity)),
    };
    const createModerationNotice = jest.fn().mockResolvedValue({});
    const notificationsMock = {
      createModerationNotice,
    } as unknown as NotificationsService;

    const serviceWithAppeals = new PostsService(
      postRepo as Repository<Post>,
      reactionRepo as Repository<PostReaction>,
      commentRepo as Repository<PostComment>,
      userRepo as Repository<User>,
      friendshipRepo as Repository<Friendship>,
      postShareRepo as Repository<PostShare>,
      appealRepo as unknown as Repository<PostAppeal>,
      notificationsMock,
    );

    const hiddenPostId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
    (postRepo.findOne as jest.Mock).mockResolvedValue({
      id: hiddenPostId,
      authorId: currentUser.id,
      author: {
        id: currentUser.id,
        fullName: 'Minh Anh',
        email: currentUser.email,
      },
      content: 'Bài viết cần xem xét lại',
      moderationStatus: PostModerationStatus.HIDDEN,
    });
    (userRepo.find as jest.Mock).mockResolvedValue([
      { id: '99999999-9999-4999-8999-999999999999' },
    ]);

    const created = await serviceWithAppeals.createAppeal(
      currentUser,
      hiddenPostId,
      {
        reasonCategory: 'Khác',
        reasonDetail: 'Bài viết chỉ chia sẻ kinh nghiệm cá nhân lành mạnh',
      },
    );

    expect(created.status).toBe(PostAppealStatus.PENDING);
    expect(createModerationNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: '99999999-9999-4999-8999-999999999999',
        type: NotificationType.POST_APPEAL_SUBMITTED,
        targetPath: '/admin/posts?tab=appeals',
      }),
    );

    (postRepo.findOne as jest.Mock).mockResolvedValueOnce({
      id: hiddenPostId,
      authorId: '77777777-7777-4777-8777-777777777777',
      moderationStatus: PostModerationStatus.HIDDEN,
    });
    await expect(
      serviceWithAppeals.createAppeal(currentUser, hiddenPostId, {
        reasonCategory: 'Khác',
        reasonDetail: 'Không phải tác giả',
      }),
    ).rejects.toThrow(ForbiddenException);

    (postRepo.findOne as jest.Mock).mockResolvedValueOnce({
      id: hiddenPostId,
      authorId: currentUser.id,
      moderationStatus: PostModerationStatus.ACTIVE,
    });
    await expect(
      serviceWithAppeals.createAppeal(currentUser, hiddenPostId, {
        reasonCategory: 'Khác',
        reasonDetail: 'Bài đang hiển thị bình thường',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('toResponses trả về toàn bộ lịch sử appeals sắp xếp mới nhất trước cho tác giả/ADMIN và ẩn với người lạ', async () => {
    const ownerId = currentUser.id;
    const postId = '12121212-1212-4121-8121-121212121212';
    const hiddenPost = {
      id: postId,
      authorId: ownerId,
      author: {
        id: ownerId,
        fullName: 'Chủ Bài Viết',
        email: 'owner@lyora.vn',
        avatarUrl: null,
      },
      content: 'Bài viết có nhiều vòng khiếu nại',
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.HIDDEN,
      moderationReason: 'Nội dung nhạy cảm',
      moderatedAt: new Date('2026-11-28T09:00:00.000Z'),
      media: [],
      taggedUserIds: null,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-28T08:00:00.000Z'),
      updatedAt: new Date('2026-11-28T09:00:00.000Z'),
    } as unknown as Post;

    const appealNew = {
      id: 'ap-new',
      postId,
      status: PostAppealStatus.PENDING,
      reasonCategory: 'Khiếu nại lần 2',
      reasonDetail: 'Đã chỉnh sửa ngữ cảnh bài viết',
      adminEvidence: null,
      createdAt: new Date('2026-11-28T11:00:00.000Z'),
      resolvedAt: null,
      resolvedBy: null,
    };
    const appealOld = {
      id: 'ap-old',
      postId,
      status: PostAppealStatus.REJECTED,
      reasonCategory: 'Khiếu nại lần 1',
      reasonDetail: 'Tôi nghĩ bài viết không vi phạm',
      adminEvidence: 'Minh chứng vòng 1 từ Quản trị viên',
      createdAt: new Date('2026-11-28T10:00:00.000Z'),
      resolvedAt: new Date('2026-11-28T10:30:00.000Z'),
      resolvedBy: { id: 'admin-1', fullName: 'Quản Trị Viên' },
    };

    const appealRepo = {
      find: jest.fn().mockResolvedValue([appealNew, appealOld]),
    };

    const serviceWithAppeals = new PostsService(
      postRepo as Repository<Post>,
      reactionRepo as Repository<PostReaction>,
      commentRepo as Repository<PostComment>,
      userRepo as Repository<User>,
      friendshipRepo as Repository<Friendship>,
      postShareRepo as Repository<PostShare>,
      appealRepo as unknown as Repository<PostAppeal>,
    );

    (postRepo.findOne as jest.Mock).mockResolvedValue(hiddenPost);
    const ownerRes = await serviceWithAppeals.findOne(currentUser, postId);
    expect(ownerRes.appeal?.id).toBe('ap-new');
    expect(ownerRes.appeals?.map((a) => a.id)).toEqual(['ap-new', 'ap-old']);
    expect(ownerRes.appeals?.[1]?.adminEvidence).toBe(
      'Minh chứng vòng 1 từ Quản trị viên',
    );
  });

  it('update cho phép chính chủ cập nhật đầy đủ nội dung, phạm vi, media, taggedUsers và giữ nguyên moderationStatus', async () => {
    const postId = '34343434-3434-4343-8343-343434343434';
    const taggedFriendId = '56565656-5656-4565-8565-565656565656';

    const existingPost = {
      id: postId,
      authorId: currentUser.id,
      author: {
        id: currentUser.id,
        fullName: 'Hà Trường Giang',
        email: currentUser.email,
        avatarUrl: null,
      },
      content: 'Nội dung cũ',
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.HIDDEN,
      moderationReason: 'Chờ kiểm tra',
      media: [
        {
          id: 'old-img-1',
          type: PostMediaType.IMAGE,
          url: 'https://res.cloudinary.com/demo/image/upload/v1/old.jpg',
        },
      ],
      taggedUserIds: null,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-28T08:00:00.000Z'),
      updatedAt: new Date('2026-11-28T08:00:00.000Z'),
    } as unknown as Post;

    const updatedPostEntity = {
      ...existingPost,
      content: 'Nội dung đã chỉnh sửa cùng @Trần Thị Bình',
      visibility: PostVisibility.FRIENDS,
      media: [
        ...existingPost.media,
        {
          id: 'new-audio-1',
          type: PostMediaType.AUDIO,
          url: 'https://res.cloudinary.com/demo/video/upload/v1/voice.webm',
          duration: 12,
        },
      ],
      taggedUserIds: [taggedFriendId],
      updatedAt: new Date('2026-11-28T09:15:00.000Z'),
    } as unknown as Post;

    postRepo.save = jest.fn().mockResolvedValue(updatedPostEntity);
    (postRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(existingPost)
      .mockResolvedValueOnce(updatedPostEntity);
    (userRepo.find as jest.Mock)
      .mockResolvedValueOnce([{ id: taggedFriendId }])
      .mockResolvedValueOnce([
        { id: taggedFriendId, fullName: 'Trần Thị Bình' },
      ]);

    const res = await service.update(currentUser, postId, {
      content: '  Nội dung đã chỉnh sửa cùng @Trần Thị Bình  ',
      visibility: PostVisibility.FRIENDS,
      media: updatedPostEntity.media,
      taggedUserIds: [taggedFriendId],
    });

    expect(postRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'Nội dung đã chỉnh sửa cùng @Trần Thị Bình',
        visibility: PostVisibility.FRIENDS,
        moderationStatus: PostModerationStatus.HIDDEN,
        taggedUserIds: [taggedFriendId],
      }),
    );
    expect(res.content).toBe('Nội dung đã chỉnh sửa cùng @Trần Thị Bình');
    expect(res.visibility).toBe(PostVisibility.FRIENDS);
    expect(res.moderationStatus).toBe(PostModerationStatus.HIDDEN);
    expect(res.media).toHaveLength(2);
    expect(res.taggedUsers).toEqual([
      { id: taggedFriendId, fullName: 'Trần Thị Bình' },
    ]);
  });

  it('update chặn người khác sửa bài (403) và từ chối bài rỗng hoặc có nhiều hơn 1 bản ghi âm (400)', async () => {
    const postId = '78787878-7878-4787-8787-787878787878';

    (postRepo.findOne as jest.Mock).mockResolvedValueOnce({
      id: postId,
      authorId: '99999999-9999-4999-8999-999999999999',
      content: 'Bài viết của người khác',
      visibility: PostVisibility.PUBLIC,
      media: [],
    });
    await expect(
      service.update(currentUser, postId, { content: 'Sửa trộm' }),
    ).rejects.toThrow(ForbiddenException);

    (postRepo.findOne as jest.Mock).mockResolvedValueOnce({
      id: postId,
      authorId: currentUser.id,
      content: 'Nội dung cũ',
      visibility: PostVisibility.PUBLIC,
      media: [],
    });
    await expect(
      service.update(currentUser, postId, { content: '   ', media: [] }),
    ).rejects.toThrow(BadRequestException);

    (postRepo.findOne as jest.Mock).mockResolvedValueOnce({
      id: postId,
      authorId: currentUser.id,
      content: 'Có 2 bản ghi âm',
      visibility: PostVisibility.PUBLIC,
      media: [],
    });
    await expect(
      service.update(currentUser, postId, {
        content: 'Bài âm thanh',
        media: [
          {
            id: 'a1',
            type: PostMediaType.AUDIO,
            url: 'https://res.cloudinary.com/demo/video/upload/v1/a1.webm',
          },
          {
            id: 'a2',
            type: PostMediaType.AUDIO,
            url: 'https://res.cloudinary.com/demo/video/upload/v1/a2.webm',
          },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('findAllPaginated exposes post violationFlag and author avatarViolation for viewers', async () => {
    const postId = '88888888-8888-4888-8888-888888888888';
    const otherAuthorId = '99999999-9999-4999-8999-999999999999';
    const flaggedAt = new Date('2026-11-28T09:00:00.000Z');
    const avatarFlaggedAt = new Date('2026-11-28T08:30:00.000Z');

    const flaggedPost = {
      id: postId,
      authorId: otherAuthorId,
      author: {
        id: otherAuthorId,
        fullName: 'Thành viên vi phạm',
        email: 'vipham@lyora.vn',
        avatarUrl: 'https://cdn.lyora.vn/bad-avatar.jpg',
        avatarViolationReason: 'Ảnh đại diện phản cảm',
        avatarViolationFlaggedAt: avatarFlaggedAt,
        avatarViolationEvidenceUrl: 'https://cdn.lyora.vn/bad-avatar.jpg',
      },
      content: 'Nội dung bị gắn cờ vi phạm',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: null,
      moderationStatus: PostModerationStatus.ACTIVE,
      isViolationFlagged: true,
      violationReason: 'Thông tin sai sự thật',
      violationFlaggedAt: flaggedAt,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-28T08:00:00.000Z'),
      updatedAt: new Date('2026-11-28T09:00:00.000Z'),
    } as unknown as Post;

    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[flaggedPost], 1]),
    };
    (postRepo.createQueryBuilder as jest.Mock).mockReturnValue(qbMock);

    const res = await service.findAllPaginated(currentUser, {
      page: 1,
      limit: 5,
    });

    expect(res.items[0]?.violationFlag).toEqual({
      reason: 'Thông tin sai sự thật',
      flaggedAt: flaggedAt.toISOString(),
    });
    expect(res.items[0]?.author.avatarViolation).toEqual({
      reason: 'Ảnh đại diện phản cảm',
      flaggedAt: avatarFlaggedAt.toISOString(),
      evidenceUrl: 'https://cdn.lyora.vn/bad-avatar.jpg',
    });
  });

  it('lọc bài viết có chứa VIDEO qua toán tử JSONB khi truyền mediaType=VIDEO', async () => {
    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    (postRepo.createQueryBuilder as jest.Mock).mockReturnValue(qbMock);

    await service.findAllPaginated(currentUser, {
      page: 1,
      limit: 8,
      mediaType: PostMediaType.VIDEO,
    });

    expect(qbMock.andWhere).toHaveBeenCalledWith(
      'post.media @> CAST(:mediaFilter AS jsonb)',
      {
        mediaFilter: JSON.stringify([{ type: PostMediaType.VIDEO }]),
      },
    );
  });

  it('tạo mới, đổi loại và bỏ cảm xúc (toggle) qua reactToPost', async () => {
    const postId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const postEntity = {
      id: postId,
      authorId: currentUser.id,
      author: {
        id: currentUser.id,
        fullName: 'Người Dùng',
        email: currentUser.email,
        avatarUrl: null,
      },
      content: 'Video du lịch',
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.ACTIVE,
      media: [
        {
          id: 'vid-1',
          type: PostMediaType.VIDEO,
          url: 'https://res.cloudinary.com/demo/video/upload/v1/clip.mp4',
        },
      ],
      taggedUserIds: null,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-28T10:00:00.000Z'),
      updatedAt: new Date('2026-11-28T10:00:00.000Z'),
    } as unknown as Post;

    postRepo.update = jest.fn().mockResolvedValue({ affected: 1 });
    (postRepo.findOne as jest.Mock).mockResolvedValue(postEntity);
    reactionRepo.create = jest.fn(
      (p: Partial<PostReaction>) => p as PostReaction,
    ) as unknown as Repository<PostReaction>['create'];
    reactionRepo.save = jest.fn().mockResolvedValue({
      id: 'react-1',
      postId,
      userId: currentUser.id,
      type: PostReactionType.LOVE,
    });
    reactionRepo.delete = jest.fn().mockResolvedValue({ affected: 1 });
    reactionRepo.count = jest.fn().mockResolvedValue(1);

    // 1. Tạo mới LOVE
    reactionRepo.findOne = jest.fn().mockResolvedValueOnce(null);
    (reactionRepo.find as jest.Mock).mockResolvedValueOnce([
      { postId, userId: currentUser.id, type: PostReactionType.LOVE },
    ]);
    const resCreate = await service.reactToPost(currentUser, postId, {
      reactionType: PostReactionType.LOVE,
    });
    expect(reactionRepo.save).toHaveBeenCalledTimes(1);
    expect(resCreate.userReaction).toBe(PostReactionType.LOVE);
    expect(resCreate.reactionCount).toBe(1);

    // 2. Toggle bỏ LOVE khi bấm lại cùng loại
    reactionRepo.findOne = jest.fn().mockResolvedValueOnce({
      id: 'react-1',
      postId,
      userId: currentUser.id,
      type: PostReactionType.LOVE,
    });
    reactionRepo.count = jest.fn().mockResolvedValueOnce(0);
    (reactionRepo.find as jest.Mock).mockResolvedValueOnce([]);
    const resToggle = await service.reactToPost(currentUser, postId, {
      reactionType: PostReactionType.LOVE,
    });
    expect(reactionRepo.delete).toHaveBeenCalledWith('react-1');
    expect(resToggle.userReaction).toBeNull();
    expect(resToggle.reactionCount).toBe(0);
  });

  it('thêm bình luận mới hợp lệ và từ chối bình luận rỗng', async () => {
    const postId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const postEntity = {
      id: postId,
      authorId: currentUser.id,
      author: {
        id: currentUser.id,
        fullName: 'Người Dùng',
        email: currentUser.email,
        avatarUrl: null,
      },
      content: 'Video mới',
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.ACTIVE,
      media: [],
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-28T10:00:00.000Z'),
      updatedAt: new Date('2026-11-28T10:00:00.000Z'),
    } as unknown as Post;

    await expect(
      service.addComment(currentUser, postId, { content: '   ' }),
    ).rejects.toThrow(BadRequestException);

    (postRepo.findOne as jest.Mock).mockResolvedValue(postEntity);
    postRepo.update = jest.fn().mockResolvedValue({ affected: 1 });
    commentRepo.create = jest.fn(
      (p: Partial<PostComment>) => p as PostComment,
    ) as unknown as Repository<PostComment>['create'];
    commentRepo.save = jest.fn().mockResolvedValue({
      id: 'cmt-new',
      postId,
      authorId: currentUser.id,
      parentId: null,
      content: 'Video quá đẹp!',
      media: null,
      createdAt: new Date('2026-11-28T10:05:00.000Z'),
    });
    commentRepo.count = jest.fn().mockResolvedValue(1);
    userRepo.findOne = jest.fn().mockResolvedValue({
      id: currentUser.id,
      fullName: 'Trịnh Đại Nghĩa',
      avatarUrl: null,
    });

    const created = await service.addComment(currentUser, postId, {
      content: '  Video quá đẹp!  ',
    });

    expect(created.id).toBe('cmt-new');
    expect(created.content).toBe('Video quá đẹp!');
    expect(created.author.fullName).toBe('Trịnh Đại Nghĩa');
    expect(postRepo.update).toHaveBeenCalledWith(postId, { commentsCount: 1 });
  });

  it('ghi nhận chia sẻ bài viết và cập nhật sharesCount', async () => {
    const postId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const postEntity = {
      id: postId,
      authorId: currentUser.id,
      author: {
        id: currentUser.id,
        fullName: 'Người Dùng',
        email: currentUser.email,
        avatarUrl: null,
      },
      content: 'Video chia sẻ',
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.ACTIVE,
      media: [],
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 1,
      createdAt: new Date('2026-11-28T10:00:00.000Z'),
      updatedAt: new Date('2026-11-28T10:00:00.000Z'),
    } as unknown as Post;

    (postRepo.findOne as jest.Mock).mockResolvedValue(postEntity);
    postRepo.update = jest.fn().mockResolvedValue({ affected: 1 });
    postShareRepo.create = jest.fn(
      (p: Partial<PostShare>) => p as PostShare,
    ) as unknown as Repository<PostShare>['create'];
    postShareRepo.save = jest.fn().mockResolvedValue({ id: 'share-new' });
    postShareRepo.count = jest.fn().mockResolvedValue(1);

    const shared = await service.sharePost(currentUser, postId);
    expect(postShareRepo.save).toHaveBeenCalledTimes(1);
    expect(postRepo.update).toHaveBeenCalledWith(postId, { sharesCount: 1 });
    expect(shared.shareCount).toBe(1);
  });

  it('lọc bài viết theo danh sách bạn bè khi filter=friends và trả rỗng nếu chưa có bạn', async () => {
    (friendshipRepo.find as jest.Mock).mockResolvedValueOnce([]);
    const emptyResult = await service.findAllPaginated(currentUser, {
      page: 1,
      limit: 6,
      filter: 'friends',
    });
    expect(emptyResult.items).toEqual([]);
    expect(emptyResult.meta.totalItems).toBe(0);
    expect(postRepo.createQueryBuilder).not.toHaveBeenCalled();

    const friendId = '99999999-9999-4999-8999-999999999999';
    (friendshipRepo.find as jest.Mock).mockResolvedValueOnce([
      {
        userId: currentUser.id,
        friendId,
        status: FriendshipStatus.ACCEPTED,
      },
    ]);
    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    (postRepo.createQueryBuilder as jest.Mock).mockReturnValue(qbMock);

    await service.findAllPaginated(currentUser, {
      page: 1,
      limit: 6,
      filter: 'friends',
      mediaType: PostMediaType.VIDEO,
    });

    expect(qbMock.where).toHaveBeenCalledWith(
      'post.authorId IN (:...friendIds)',
      { friendIds: [friendId] },
    );
    expect(qbMock.andWhere).toHaveBeenCalledWith(
      'post.visibility IN (:...friendVisibilities)',
      {
        friendVisibilities: [PostVisibility.PUBLIC, PostVisibility.FRIENDS],
      },
    );
  });

  it('reactToPost gửi thông báo POST_REACTED khi tạo cảm xúc mới và bỏ qua khi tự thích hoặc toggle gỡ', async () => {
    const postId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const authorId = '77777777-7777-4777-8777-777777777777';
    const postEntity = {
      id: postId,
      authorId,
      author: {
        id: authorId,
        fullName: 'Tác Giả',
        email: 'author@lyora.vn',
        avatarUrl: null,
      },
      content: 'Chiều cuối tuần nhẹ nhàng',
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.ACTIVE,
      media: [],
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-28T10:00:00.000Z'),
      updatedAt: new Date('2026-11-28T10:00:00.000Z'),
    } as unknown as Post;

    const createPostInteractionNotice = jest.fn().mockResolvedValue({});
    const notificationsMock = {
      createPostInteractionNotice,
      createModerationNotice: jest.fn().mockResolvedValue({}),
    } as unknown as NotificationsService;

    const serviceWithNotices = new PostsService(
      postRepo as Repository<Post>,
      reactionRepo as Repository<PostReaction>,
      commentRepo as Repository<PostComment>,
      userRepo as Repository<User>,
      friendshipRepo as Repository<Friendship>,
      postShareRepo as Repository<PostShare>,
      undefined,
      notificationsMock,
    );

    (postRepo.findOne as jest.Mock).mockResolvedValue(postEntity);
    postRepo.update = jest.fn().mockResolvedValue({ affected: 1 });
    reactionRepo.create = jest.fn(
      (p: Partial<PostReaction>) => p as PostReaction,
    ) as unknown as Repository<PostReaction>['create'];
    reactionRepo.save = jest.fn().mockResolvedValue({ id: 'react-new' });
    reactionRepo.delete = jest.fn().mockResolvedValue({ affected: 1 });
    reactionRepo.count = jest.fn().mockResolvedValue(1);
    userRepo.findOne = jest.fn().mockResolvedValue({
      id: currentUser.id,
      fullName: 'Trần Minh Tâm',
    });

    // 1. Tạo cảm xúc mới -> gửi thông báo cho tác giả
    reactionRepo.findOne = jest.fn().mockResolvedValueOnce(null);
    (reactionRepo.find as jest.Mock).mockResolvedValueOnce([
      { postId, userId: currentUser.id, type: PostReactionType.LOVE },
    ]);
    await serviceWithNotices.reactToPost(currentUser, postId, {
      reactionType: PostReactionType.LOVE,
    });
    expect(createPostInteractionNotice).toHaveBeenCalledTimes(1);
    expect(createPostInteractionNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: authorId,
        actorId: currentUser.id,
        type: NotificationType.POST_REACTED,
        targetPath: `/post/${postId}`,
      }),
    );

    // 2. Toggle gỡ cảm xúc -> không gửi thông báo mới
    reactionRepo.findOne = jest.fn().mockResolvedValueOnce({
      id: 'react-new',
      postId,
      userId: currentUser.id,
      type: PostReactionType.LOVE,
    });
    reactionRepo.count = jest.fn().mockResolvedValueOnce(0);
    (reactionRepo.find as jest.Mock).mockResolvedValueOnce([]);
    await serviceWithNotices.reactToPost(currentUser, postId, {
      reactionType: PostReactionType.LOVE,
    });
    expect(createPostInteractionNotice).toHaveBeenCalledTimes(1);

    // 3. Tự bày tỏ cảm xúc vào bài viết của chính mình -> không tự gửi thông báo
    const ownPost = { ...postEntity, authorId: currentUser.id };
    (postRepo.findOne as jest.Mock).mockResolvedValue(ownPost);
    reactionRepo.findOne = jest.fn().mockResolvedValueOnce(null);
    await serviceWithNotices.reactToPost(currentUser, postId, {
      reactionType: PostReactionType.LIKE,
    });
    expect(createPostInteractionNotice).toHaveBeenCalledTimes(1);
  });

  it('hỗ trợ mode=set, phục hồi race condition 23505 và gửi thông báo realtime khi react bài viết người khác', async () => {
    const createPostInteractionNoticeMock = jest.fn().mockResolvedValue({});
    const notificationsMock = {
      createPostInteractionNotice: createPostInteractionNoticeMock,
      createModerationNotice: jest.fn().mockResolvedValue({}),
    } as unknown as NotificationsService;

    const serviceWithNotice = new PostsService(
      postRepo as Repository<Post>,
      reactionRepo as Repository<PostReaction>,
      commentRepo as Repository<PostComment>,
      userRepo as Repository<User>,
      friendshipRepo as Repository<Friendship>,
      postShareRepo as Repository<PostShare>,
      undefined,
      notificationsMock,
    );

    const otherAuthorId = '88888888-8888-4888-8888-888888888888';
    const postId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const postEntity = {
      id: postId,
      authorId: otherAuthorId,
      author: {
        id: otherAuthorId,
        fullName: 'Tác Giả Khác',
        email: 'author@lyora.vn',
        avatarUrl: null,
      },
      content: 'Video mới nhất',
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.ACTIVE,
      media: [
        {
          id: 'vid-9',
          type: PostMediaType.VIDEO,
          url: 'https://res.cloudinary.com/demo/video/upload/v1/demo.mp4',
        },
      ],
      reactionsCount: 1,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-29T08:00:00.000Z'),
      updatedAt: new Date('2026-11-29T08:00:00.000Z'),
    } as unknown as Post;

    (postRepo.findOne as jest.Mock).mockResolvedValue(postEntity);
    postRepo.update = jest.fn().mockResolvedValue({ affected: 1 });
    userRepo.findOne = jest.fn().mockResolvedValue({
      id: currentUser.id,
      fullName: 'Người Tương Tác',
    });
    reactionRepo.create = jest.fn(
      (p: Partial<PostReaction>) => p as PostReaction,
    ) as unknown as Repository<PostReaction>['create'];
    reactionRepo.update = jest.fn().mockResolvedValue({ affected: 1 });
    reactionRepo.delete = jest.fn().mockResolvedValue({ affected: 1 });
    reactionRepo.count = jest.fn().mockResolvedValue(1);

    // 1. Race condition 23505 khi save -> fallback update không ném 500
    reactionRepo.findOne = jest.fn().mockResolvedValueOnce(null);
    reactionRepo.save = jest
      .fn()
      .mockRejectedValueOnce({ driverError: { code: '23505' } });
    (reactionRepo.find as jest.Mock).mockResolvedValueOnce([
      { postId, userId: currentUser.id, type: PostReactionType.HAHA },
    ]);

    const raceRes = await serviceWithNotice.reactToPost(currentUser, postId, {
      reactionType: PostReactionType.HAHA,
      mode: 'set',
    });
    expect(reactionRepo.update).toHaveBeenCalledWith(
      { postId, userId: currentUser.id },
      { type: PostReactionType.HAHA },
    );
    expect(raceRes.userReaction).toBe(PostReactionType.HAHA);

    // 2. Tạo mới với mode='set' -> gửi POST_REACTED notification
    reactionRepo.findOne = jest.fn().mockResolvedValueOnce(null);
    reactionRepo.save = jest.fn().mockResolvedValueOnce({
      id: 'react-new',
      postId,
      userId: currentUser.id,
      type: PostReactionType.LOVE,
    });
    (reactionRepo.find as jest.Mock).mockResolvedValueOnce([
      { postId, userId: currentUser.id, type: PostReactionType.LOVE },
    ]);
    await serviceWithNotice.reactToPost(currentUser, postId, {
      reactionType: PostReactionType.LOVE,
      mode: 'set',
    });
    expect(createPostInteractionNoticeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: otherAuthorId,
        actorId: currentUser.id,
        type: NotificationType.POST_REACTED,
        targetPath: `/videos?post=${postId}`,
      }),
    );

    // 3. Xóa cảm xúc với reactionType=null & mode='set' -> không gửi notification thêm
    const callsBeforeClear = createPostInteractionNoticeMock.mock.calls.length;
    reactionRepo.findOne = jest.fn().mockResolvedValueOnce({
      id: 'react-new',
      postId,
      userId: currentUser.id,
      type: PostReactionType.LOVE,
    });
    reactionRepo.count = jest.fn().mockResolvedValueOnce(0);
    (reactionRepo.find as jest.Mock).mockResolvedValueOnce([]);
    const cleared = await serviceWithNotice.reactToPost(currentUser, postId, {
      reactionType: null,
      mode: 'set',
    });
    expect(reactionRepo.delete).toHaveBeenCalledWith('react-new');
    expect(cleared.userReaction).toBeNull();
    expect(createPostInteractionNoticeMock.mock.calls.length).toBe(
      callsBeforeClear,
    );
  });

  it('addComment từ chối AUDIO, trả về avatarViolation và gửi thông báo POST_COMMENTED', async () => {
    const createPostInteractionNoticeMock = jest.fn().mockResolvedValue({});
    const notificationsMock = {
      createPostInteractionNotice: createPostInteractionNoticeMock,
      createModerationNotice: jest.fn().mockResolvedValue({}),
    } as unknown as NotificationsService;

    const serviceWithNotice = new PostsService(
      postRepo as Repository<Post>,
      reactionRepo as Repository<PostReaction>,
      commentRepo as Repository<PostComment>,
      userRepo as Repository<User>,
      friendshipRepo as Repository<Friendship>,
      postShareRepo as Repository<PostShare>,
      undefined,
      notificationsMock,
    );

    const otherAuthorId = '77777777-7777-4777-8777-777777777777';
    const postId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const postEntity = {
      id: postId,
      authorId: otherAuthorId,
      author: {
        id: otherAuthorId,
        fullName: 'Tác Giả',
        email: 'author@lyora.vn',
        avatarUrl: null,
      },
      content: 'Bài đăng ảnh',
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.ACTIVE,
      media: [],
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-29T08:00:00.000Z'),
      updatedAt: new Date('2026-11-29T08:00:00.000Z'),
    } as unknown as Post;

    // 1. Từ chối AUDIO trong bình luận
    await expect(
      serviceWithNotice.addComment(currentUser, postId, {
        content: 'Gửi audio',
        media: {
          id: 'aud-1',
          type: PostMediaType.AUDIO,
          url: 'https://res.cloudinary.com/demo/video/upload/a.webm',
        },
      }),
    ).rejects.toThrow(BadRequestException);

    // 2. Thành công trả về avatarViolation và gửi thông báo POST_COMMENTED
    (postRepo.findOne as jest.Mock).mockResolvedValue(postEntity);
    postRepo.update = jest.fn().mockResolvedValue({ affected: 1 });
    commentRepo.findOne = jest.fn().mockResolvedValueOnce({
      id: 'root-cmt',
      postId,
      authorId: otherAuthorId,
      parentId: null,
    });
    commentRepo.create = jest.fn(
      (p: Partial<PostComment>) => p as PostComment,
    ) as unknown as Repository<PostComment>['create'];
    commentRepo.save = jest.fn().mockResolvedValue({
      id: 'reply-ok',
      postId,
      authorId: currentUser.id,
      parentId: 'root-cmt',
      content: 'Bình luận hợp lệ',
      media: null,
      createdAt: new Date('2026-11-29T09:00:00.000Z'),
    });
    commentRepo.count = jest.fn().mockResolvedValue(1);
    const flaggedAt = new Date('2026-11-28T07:00:00.000Z');
    userRepo.findOne = jest.fn().mockResolvedValue({
      id: currentUser.id,
      fullName: 'Người Bình Luận',
      avatarUrl: 'https://cdn.lyora.vn/avatar.jpg',
      avatarViolationReason: 'Ảnh vi phạm',
      avatarViolationFlaggedAt: flaggedAt,
      avatarViolationEvidenceUrl: 'https://cdn.lyora.vn/avatar.jpg',
    });

    const created = await serviceWithNotice.addComment(currentUser, postId, {
      content: 'Bình luận hợp lệ',
      parentId: 'root-cmt',
    });

    expect(created.author.avatarViolation).toEqual({
      reason: 'Ảnh vi phạm',
      flaggedAt: flaggedAt.toISOString(),
      evidenceUrl: 'https://cdn.lyora.vn/avatar.jpg',
    });
    expect(createPostInteractionNoticeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: otherAuthorId,
        actorId: currentUser.id,
        type: NotificationType.COMMENT_REPLIED,
        targetPath: `/post/${postId}`,
      }),
    );
  });

  it('addComment chuẩn hóa reply lồng cấp 2 về bình luận gốc và gửi thông báo không trùng lặp', async () => {
    const postId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const postAuthorId = '77777777-7777-4777-8777-777777777777';
    const rootAuthorId = '88888888-8888-4888-8888-888888888888';
    const rootCommentId = '11111111-2222-4333-8444-555555555555';
    const childReplyId = '22222222-3333-4444-8555-666666666666';

    const postEntity = {
      id: postId,
      authorId: postAuthorId,
      author: {
        id: postAuthorId,
        fullName: 'Chủ Bài Viết',
        email: 'postauthor@lyora.vn',
        avatarUrl: null,
      },
      content: 'Ảnh hoàng hôn',
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.ACTIVE,
      media: [],
      reactionsCount: 0,
      commentsCount: 2,
      sharesCount: 0,
      createdAt: new Date('2026-11-28T10:00:00.000Z'),
      updatedAt: new Date('2026-11-28T10:00:00.000Z'),
    } as unknown as Post;

    const createPostInteractionNotice = jest.fn().mockResolvedValue({});
    const notificationsMock = {
      createPostInteractionNotice,
    } as unknown as NotificationsService;

    const serviceWithNotices = new PostsService(
      postRepo as Repository<Post>,
      reactionRepo as Repository<PostReaction>,
      commentRepo as Repository<PostComment>,
      userRepo as Repository<User>,
      friendshipRepo as Repository<Friendship>,
      postShareRepo as Repository<PostShare>,
      undefined,
      notificationsMock,
    );

    (postRepo.findOne as jest.Mock).mockResolvedValue(postEntity);
    postRepo.update = jest.fn().mockResolvedValue({ affected: 1 });
    commentRepo.findOne = jest.fn().mockResolvedValueOnce({
      id: childReplyId,
      postId,
      authorId: rootAuthorId,
      parentId: rootCommentId,
    });
    commentRepo.create = jest.fn(
      (p: Partial<PostComment>) => p as PostComment,
    ) as unknown as Repository<PostComment>['create'];
    commentRepo.save = jest.fn((entity: PostComment) =>
      Promise.resolve({
        ...entity,
        id: 'cmt-reply-new',
        createdAt: new Date('2026-11-28T10:15:00.000Z'),
      }),
    ) as unknown as Repository<PostComment>['save'];
    commentRepo.count = jest.fn().mockResolvedValue(3);
    userRepo.findOne = jest.fn().mockResolvedValue({
      id: currentUser.id,
      fullName: 'Người Trả Lời',
      avatarUrl: null,
    });

    const createdReply = await serviceWithNotices.addComment(
      currentUser,
      postId,
      {
        content: 'Cảm ơn bạn đã chia sẻ!',
        parentId: childReplyId,
      },
    );

    expect(createdReply.parentId).toBe(rootCommentId);
    expect(createPostInteractionNotice).toHaveBeenCalledTimes(2);
    expect(createPostInteractionNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: rootAuthorId,
        type: NotificationType.COMMENT_REPLIED,
      }),
    );
    expect(createPostInteractionNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: postAuthorId,
        type: NotificationType.POST_COMMENTED,
      }),
    );

    // Khi tác giả bình luận gốc chính là tác giả bài viết -> chỉ gửi 1 thông báo COMMENT_REPLIED
    createPostInteractionNotice.mockClear();
    commentRepo.findOne = jest.fn().mockResolvedValueOnce({
      id: rootCommentId,
      postId,
      authorId: postAuthorId,
      parentId: null,
    });

    await serviceWithNotices.addComment(currentUser, postId, {
      content: 'Phản hồi chính chủ bài viết',
      parentId: rootCommentId,
    });

    expect(createPostInteractionNotice).toHaveBeenCalledTimes(1);
    expect(createPostInteractionNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: postAuthorId,
        type: NotificationType.COMMENT_REPLIED,
      }),
    );
  });

  it('reactToComment tạo, đổi, toggle cảm xúc bình luận và gửi thông báo COMMENT_REACTED cho tác giả', async () => {
    const postId = '11111111-2222-4333-8444-555555555555';
    const commentId = '22222222-3333-4444-8555-666666666666';
    const commentAuthorId = '99999999-8888-4777-8666-555555555555';

    const postEntity = {
      id: postId,
      authorId: commentAuthorId,
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.ACTIVE,
    } as Post;
    const commentEntity = {
      id: commentId,
      postId,
      parentId: null,
      authorId: commentAuthorId,
      author: {
        id: commentAuthorId,
        fullName: 'Tác Giả Bình Luận',
        avatarUrl: null,
      },
      content: 'Bình luận rất hữu ích!',
      media: null,
      reactionsCount: 0,
      createdAt: new Date('2026-11-28T12:00:00.000Z'),
    } as unknown as PostComment;

    const qbMock = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn(),
    };
    const commentReactionRepo = {
      findOne: jest.fn(),
      create: jest.fn(
        (p: Partial<PostCommentReaction>) => p as PostCommentReaction,
      ),
      save: jest.fn().mockResolvedValue({ id: 'cr-1' }),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      count: jest.fn(),
      find: jest.fn(),
      findAndCount: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(qbMock),
    };
    const createPostInteractionNotice = jest.fn().mockResolvedValue({});
    const notificationsMock = {
      createPostInteractionNotice,
    } as unknown as NotificationsService;

    const serviceWithCommentReactions = new PostsService(
      postRepo as Repository<Post>,
      reactionRepo as Repository<PostReaction>,
      commentRepo as Repository<PostComment>,
      userRepo as Repository<User>,
      friendshipRepo as Repository<Friendship>,
      postShareRepo as Repository<PostShare>,
      undefined,
      notificationsMock,
      undefined,
      commentReactionRepo as unknown as Repository<PostCommentReaction>,
    );

    (postRepo.findOne as jest.Mock).mockResolvedValue(postEntity);
    commentRepo.findOne = jest.fn().mockResolvedValue(commentEntity);
    commentRepo.update = jest.fn().mockResolvedValue({ affected: 1 });
    userRepo.findOne = jest.fn().mockResolvedValue({
      id: currentUser.id,
      fullName: 'Người Thích Bình Luận',
    });

    // 1. Tạo mới LOVE -> gửi thông báo COMMENT_REACTED
    commentReactionRepo.findOne.mockResolvedValueOnce(null);
    commentReactionRepo.count.mockResolvedValueOnce(1);
    qbMock.getRawMany.mockResolvedValueOnce([
      { commentId, type: PostReactionType.LOVE, count: '1' },
    ]);
    commentReactionRepo.find.mockResolvedValueOnce([
      { commentId, type: PostReactionType.LOVE },
    ]);

    const createdRes = await serviceWithCommentReactions.reactToComment(
      currentUser,
      postId,
      commentId,
      { reactionType: PostReactionType.LOVE },
    );
    expect(createdRes.reactionCount).toBe(1);
    expect(createdRes.reactionBreakdown.LOVE).toBe(1);
    expect(createdRes.userReaction).toBe(PostReactionType.LOVE);
    expect(commentRepo.update).toHaveBeenCalledWith(commentId, {
      reactionsCount: 1,
    });
    expect(createPostInteractionNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: commentAuthorId,
        actorId: currentUser.id,
        type: NotificationType.COMMENT_REACTED,
        targetPath: `/post/${postId}`,
      }),
    );

    // 2. Toggle gỡ bỏ khi bấm lại cùng loại -> không gửi thông báo mới
    commentReactionRepo.findOne.mockResolvedValueOnce({
      id: 'cr-1',
      commentId,
      userId: currentUser.id,
      type: PostReactionType.LOVE,
    });
    commentReactionRepo.count.mockResolvedValueOnce(0);
    qbMock.getRawMany.mockResolvedValueOnce([]);
    commentReactionRepo.find.mockResolvedValueOnce([]);

    const toggledRes = await serviceWithCommentReactions.reactToComment(
      currentUser,
      postId,
      commentId,
      { reactionType: PostReactionType.LOVE },
    );
    expect(commentReactionRepo.delete).toHaveBeenCalledWith('cr-1');
    expect(toggledRes.reactionCount).toBe(0);
    expect(toggledRes.userReaction).toBeNull();
    expect(createPostInteractionNotice).toHaveBeenCalledTimes(1);

    // 3. Bài viết bị ẩn -> ném BadRequestException
    (postRepo.findOne as jest.Mock).mockResolvedValueOnce({
      ...postEntity,
      authorId: currentUser.id,
      moderationStatus: PostModerationStatus.HIDDEN,
    });
    await expect(
      serviceWithCommentReactions.reactToComment(
        currentUser,
        postId,
        commentId,
        { reactionType: PostReactionType.LIKE },
      ),
    ).rejects.toThrow(BadRequestException);

    // 4. getCommentReactions phân trang & bảo vệ email
    (postRepo.findOne as jest.Mock).mockResolvedValueOnce(postEntity);
    commentReactionRepo.findAndCount.mockResolvedValueOnce([
      [
        {
          id: 'cr-1',
          commentId,
          userId: commentAuthorId,
          type: PostReactionType.HAHA,
          createdAt: new Date('2026-11-28T12:05:00.000Z'),
          user: {
            id: commentAuthorId,
            fullName: 'Tác Giả Bình Luận',
            email: 'secret@lyora.vn',
            avatarUrl: null,
          },
        },
      ],
      1,
    ]);
    const listRes = await serviceWithCommentReactions.getCommentReactions(
      currentUser,
      postId,
      commentId,
      { page: 1, limit: 10 },
    );
    expect(listRes.items).toHaveLength(1);
    expect(listRes.items[0]?.reactionType).toBe(PostReactionType.HAHA);
    expect(listRes.items[0]?.user.email).toBeUndefined();
    expect(listRes.meta.totalItems).toBe(1);
  });

  it('sharePost hỗ trợ chế độ LINK, chế độ FEED (tạo bài đăng chia sẻ lại + thông báo POST_SHARED) và chặn bài PRIVATE', async () => {
    const postId = 'aaaa1111-1111-4111-8111-111111111111';
    const repostId = 'bbbb2222-2222-4222-8222-222222222222';
    const authorId = 'cccc3333-3333-4333-8333-333333333333';

    const originalPost = {
      id: postId,
      authorId,
      author: {
        id: authorId,
        fullName: 'Tác Giả Bài Gốc',
        email: 'author@lyora.vn',
        avatarUrl: null,
      },
      content: 'Chia sẻ kiến thức TypeORM',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: null,
      sharedPostId: null,
      moderationStatus: PostModerationStatus.ACTIVE,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-29T08:00:00.000Z'),
      updatedAt: new Date('2026-11-29T08:00:00.000Z'),
    } as unknown as Post;

    const createPostInteractionNotice = jest.fn().mockResolvedValue(undefined);
    const notificationsMock = {
      createPostInteractionNotice,
    } as unknown as NotificationsService;

    const shareRepoMock = {
      create: jest.fn((data: unknown) => data),
      save: jest.fn().mockResolvedValue({ id: 'share-1' }),
      count: jest.fn().mockResolvedValue(1),
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
    };

    const createdRepost = {
      id: repostId,
      authorId: currentUser.id,
      content: 'Rất đáng đọc!',
      visibility: PostVisibility.FRIENDS,
      media: [],
      sharedPostId: postId,
      createdAt: new Date('2026-11-29T09:00:00.000Z'),
      updatedAt: new Date('2026-11-29T09:00:00.000Z'),
    } as unknown as Post;

    postRepo.create = jest.fn(
      (data: unknown) => data as Post,
    ) as unknown as Repository<Post>['create'];
    postRepo.save = jest.fn().mockResolvedValue(createdRepost);
    postRepo.update = jest.fn().mockResolvedValue({ affected: 1 });
    postRepo.find = jest.fn().mockResolvedValue([originalPost]);
    userRepo.findOne = jest.fn().mockResolvedValue({
      id: currentUser.id,
      fullName: 'Người Chia Sẻ',
    });

    const serviceWithShare = new PostsService(
      postRepo as Repository<Post>,
      reactionRepo as Repository<PostReaction>,
      commentRepo as Repository<PostComment>,
      userRepo as Repository<User>,
      friendshipRepo as Repository<Friendship>,
      shareRepoMock as unknown as Repository<PostShare>,
      undefined,
      notificationsMock,
    );

    // 1. FEED mode trên bài PUBLIC
    (postRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(originalPost)
      .mockResolvedValueOnce({ ...originalPost, sharesCount: 1 });

    const feedRes = await serviceWithShare.sharePost(currentUser, postId, {
      mode: PostShareMode.FEED,
      content: '  Rất đáng đọc!  ',
      visibility: PostVisibility.FRIENDS,
    });

    expect(postRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        authorId: currentUser.id,
        content: 'Rất đáng đọc!',
        visibility: PostVisibility.FRIENDS,
        sharedPostId: postId,
      }),
    );
    expect(shareRepoMock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        postId,
        userId: currentUser.id,
        shareMode: PostShareMode.FEED,
        sharedPostCopyId: repostId,
      }),
    );
    expect(feedRes.shareCount).toBe(1);
    expect(createPostInteractionNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: authorId,
        actorId: currentUser.id,
        type: NotificationType.POST_SHARED,
        targetPath: `/post/${repostId}`,
      }),
    );

    // 2. LINK mode không tạo bài viết mới và không gửi thông báo
    shareRepoMock.count.mockResolvedValueOnce(2);
    (postRepo.findOne as jest.Mock)
      .mockResolvedValueOnce({ ...originalPost, sharesCount: 1 })
      .mockResolvedValueOnce({ ...originalPost, sharesCount: 2 });

    const linkRes = await serviceWithShare.sharePost(currentUser, postId, {
      mode: PostShareMode.LINK,
    });
    expect(linkRes.shareCount).toBe(2);
    expect(createPostInteractionNotice).toHaveBeenCalledTimes(1);

    // 3. Chặn chia sẻ bài PRIVATE lên bảng tin
    (postRepo.findOne as jest.Mock).mockResolvedValueOnce({
      ...originalPost,
      authorId: currentUser.id,
      visibility: PostVisibility.PRIVATE,
    });
    await expect(
      serviceWithShare.sharePost(currentUser, postId, {
        mode: PostShareMode.FEED,
      }),
    ).rejects.toThrow(BadRequestException);

    // 4. Trả về bài đăng chia sẻ kèm sharedPost được nhúng
    (postRepo.findOne as jest.Mock).mockResolvedValueOnce({
      ...createdRepost,
      author: {
        id: currentUser.id,
        fullName: 'Người Chia Sẻ',
        avatarUrl: null,
      },
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
    });
    const detailRepost = await serviceWithShare.findOne(currentUser, repostId);
    expect(detailRepost.sharedPostId).toBe(postId);
    expect(detailRepost.sharedPost).toMatchObject({
      id: postId,
      isUnavailable: false,
      content: 'Chia sẻ kiến thức TypeORM',
    });
  });

  it('update cho phép cập nhật quyền riêng tư của bài chia sẻ (repost) ngay cả khi để trống nội dung và media', async () => {
    const repostId = 'dddd4444-4444-4444-8444-444444444444';
    const originalPostId = 'eeee5555-5555-4555-8555-555555555555';

    const existingRepost = {
      id: repostId,
      authorId: currentUser.id,
      author: {
        id: currentUser.id,
        fullName: 'Người Dùng',
        avatarUrl: null,
      },
      content: '',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: null,
      sharedPostId: originalPostId,
      moderationStatus: PostModerationStatus.ACTIVE,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-11-29T10:00:00.000Z'),
      updatedAt: new Date('2026-11-29T10:00:00.000Z'),
    } as unknown as Post;

    const savedRepost: Post = {
      ...existingRepost,
      visibility: PostVisibility.FRIENDS,
      updatedAt: new Date('2026-11-29T10:05:00.000Z'),
    };

    postRepo.save = jest.fn().mockResolvedValue(savedRepost);
    postRepo.find = jest.fn().mockResolvedValue([]);
    (postRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(existingRepost)
      .mockResolvedValueOnce(savedRepost);

    const updated = await service.update(currentUser, repostId, {
      content: '   ',
      visibility: PostVisibility.FRIENDS,
      media: [],
    });

    expect(postRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: repostId,
        content: '',
        visibility: PostVisibility.FRIENDS,
        sharedPostId: originalPostId,
      }),
    );
    expect(updated.visibility).toBe(PostVisibility.FRIENDS);
    expect(updated.sharedPostId).toBe(originalPostId);
  });
});

describe('PostsService bảng tin đề xuất (sort=recommended)', () => {
  const viewer: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'client@lyora.vn',
    role: UserRole.CLIENT,
  };
  const authorId = '33333333-3333-4333-8333-333333333333';

  const makePost = (id: string) =>
    ({
      id,
      authorId,
      author: { id: authorId, fullName: 'Tác giả', email: 'a@lyora.vn' },
      content: `Bài ${id}`,
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: null,
      moderationStatus: PostModerationStatus.ACTIVE,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date('2026-12-01T08:00:00.000Z'),
      updatedAt: new Date('2026-12-01T08:00:00.000Z'),
    }) as unknown as Post;

  function buildQb(getManyResult: Post[]) {
    return {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(getManyResult),
      getCount: jest.fn().mockResolvedValue(0),
      getManyAndCount: jest
        .fn()
        .mockResolvedValue([getManyResult, getManyResult.length]),
    };
  }

  function buildService(
    postRepo: Partial<Repository<Post>>,
    feedRanking: Record<string, unknown>,
  ) {
    return new PostsService(
      postRepo as Repository<Post>,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<PostReaction>,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<PostComment>,
      { find: jest.fn().mockResolvedValue([]) } as unknown as Repository<User>,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<Friendship>,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      feedRanking as never,
    );
  }

  it('dựng snapshot khi chưa có, trả trang theo đúng thứ tự xếp hạng', async () => {
    const p1 = makePost('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    const p2 = makePost('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    const p3 = makePost('cccccccc-cccc-4ccc-8ccc-cccccccccccc');

    const candidatesQb = buildQb([p1, p2, p3]);
    // Trang 1 (limit 2): DB trả về theo thứ tự bất kỳ, service phải sắp lại theo snapshot.
    const pageQb = buildQb([p1, p3]);
    const postRepo = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValueOnce(candidatesQb)
        .mockReturnValueOnce(buildQb([]))
        .mockReturnValueOnce(pageQb),
    };
    const feedRanking = {
      getSnapshot: jest.fn().mockResolvedValue(null),
      saveSnapshot: jest.fn().mockResolvedValue(undefined),
      rank: jest.fn().mockResolvedValue([p3.id, p1.id, p2.id]),
      invalidate: jest.fn(),
      markSeen: jest.fn(),
      isEnabled: true,
    };
    const service = buildService(postRepo, feedRanking);

    const res = await service.findAllPaginated(viewer, {
      page: 1,
      limit: 2,
      sort: 'recommended',
    });

    expect(feedRanking.rank).toHaveBeenCalledWith(viewer.id, [], [p1, p2, p3]);
    expect(feedRanking.saveSnapshot).toHaveBeenCalledWith(
      viewer.id,
      'all',
      expect.objectContaining({ ids: [p3.id, p1.id, p2.id], olderCount: 0 }),
    );
    expect(res.items.map((item) => item.id)).toEqual([p3.id, p1.id]);
    expect(res.meta.totalItems).toBe(3);
    expect(res.meta.hasNextPage).toBe(true);
  });

  it('dùng snapshot có sẵn cho trang sau và bỏ bài không còn được phép xem', async () => {
    const p1 = makePost('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    const p2 = makePost('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    const removedId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const pageQb = buildQb([p2]);
    const postRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(pageQb),
    };
    const feedRanking = {
      getSnapshot: jest.fn().mockResolvedValue({
        ids: [p1.id, removedId, p2.id],
        builtAt: Date.now() - 5 * 60 * 1000,
      }),
      saveSnapshot: jest.fn(),
      rank: jest.fn(),
      invalidate: jest.fn(),
      markSeen: jest.fn(),
      isEnabled: true,
    };
    const service = buildService(postRepo, feedRanking);

    const res = await service.findAllPaginated(viewer, {
      page: 2,
      limit: 2,
      sort: 'recommended',
    });

    expect(feedRanking.rank).not.toHaveBeenCalled();
    expect(pageQb.andWhere).toHaveBeenCalledWith(
      'post.id IN (:...feedPageIds)',
      { feedPageIds: [p2.id] },
    );
    expect(res.items.map((item) => item.id)).toEqual([p2.id]);
    expect(res.meta.hasNextPage).toBe(false);
    expect(feedRanking.markSeen).toHaveBeenCalledWith(viewer.id, [p2.id]);
  });

  it('trang 1 dựng lại snapshot nếu snapshot đã cũ hơn 1 phút (tải lại trang)', async () => {
    const p1 = makePost('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    const postRepo = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValueOnce(buildQb([p1]))
        .mockReturnValueOnce(buildQb([]))
        .mockReturnValueOnce(buildQb([p1])),
    };
    const feedRanking = {
      getSnapshot: jest.fn().mockResolvedValue({
        ids: ['old-id'],
        builtAt: Date.now() - 2 * 60 * 1000,
      }),
      saveSnapshot: jest.fn(),
      rank: jest.fn().mockResolvedValue([p1.id]),
      invalidate: jest.fn(),
      markSeen: jest.fn(),
      isEnabled: true,
    };
    const service = buildService(postRepo, feedRanking);

    const res = await service.findAllPaginated(viewer, {
      page: 1,
      limit: 5,
      sort: 'recommended',
    });

    expect(feedRanking.rank).toHaveBeenCalled();
    expect(res.items.map((item) => item.id)).toEqual([p1.id]);
  });

  it('hết bài xếp hạng thì nối tiếp bài cũ hơn theo thứ tự mới nhất', async () => {
    const ranked = makePost('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    const older1 = makePost('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
    const rankedQb = buildQb([ranked]);
    const olderQb = buildQb([older1]);
    const postRepo = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValueOnce(rankedQb)
        .mockReturnValueOnce(olderQb),
    };
    const olderThan = Date.now() - 30 * 24 * 3_600_000;
    const feedRanking = {
      getSnapshot: jest.fn().mockResolvedValue({
        ids: [ranked.id],
        builtAt: Date.now(),
        olderThan,
        olderCount: 5,
      }),
      markSeen: jest.fn(),
      isEnabled: true,
    };
    const service = buildService(postRepo, feedRanking);

    const res = await service.findAllPaginated(viewer, {
      page: 1,
      limit: 2,
      sort: 'recommended',
    });

    expect(res.items.map((item) => item.id)).toEqual([ranked.id, older1.id]);
    expect(olderQb.andWhere).toHaveBeenCalledWith(
      'post.createdAt < :feedOlderThan',
      { feedOlderThan: new Date(olderThan) },
    );
    expect(olderQb.skip).toHaveBeenCalledWith(0);
    expect(olderQb.take).toHaveBeenCalledWith(1);
    expect(res.meta.totalItems).toBe(6);
    expect(res.meta.hasNextPage).toBe(true);
  });

  it('tắt FEED_RANKING_ENABLED thì về thứ tự mới nhất', async () => {
    const qb = buildQb([]);
    const postRepo = { createQueryBuilder: jest.fn().mockReturnValue(qb) };
    const feedRanking = { getSnapshot: jest.fn(), isEnabled: false };
    const service = buildService(postRepo, feedRanking);

    await service.findAllPaginated(viewer, {
      page: 1,
      limit: 5,
      sort: 'recommended',
    });

    expect(feedRanking.getSnapshot).not.toHaveBeenCalled();
    expect(qb.getManyAndCount).toHaveBeenCalled();
  });

  it('giữ thứ tự mới nhất khi có bộ lọc khác (tìm kiếm, hồ sơ, loại media)', async () => {
    const qb = buildQb([]);
    const postRepo = { createQueryBuilder: jest.fn().mockReturnValue(qb) };
    const feedRanking = {
      getSnapshot: jest.fn(),
      saveSnapshot: jest.fn(),
      rank: jest.fn(),
      invalidate: jest.fn(),
      isEnabled: true,
    };
    const service = buildService(postRepo, feedRanking);

    await service.findAllPaginated(viewer, {
      page: 1,
      limit: 5,
      sort: 'recommended',
      search: 'xin chào',
    });
    await service.findAllPaginated(viewer, {
      page: 1,
      limit: 5,
      sort: 'recommended',
      authorId,
    });
    await service.findAllPaginated(viewer, {
      page: 1,
      limit: 5,
      sort: 'recommended',
      mediaType: PostMediaType.VIDEO,
    });

    expect(feedRanking.getSnapshot).not.toHaveBeenCalled();
    expect(qb.orderBy).toHaveBeenCalledWith('post.createdAt', 'DESC');
    expect(qb.getManyAndCount).toHaveBeenCalledTimes(3);
  });
});

describe('PostsService — AI Pre-Publication Moderation & Admin Escalation', () => {
  const clientUser: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'client@lyora.vn',
    role: UserRole.CLIENT,
  };
  const adminUser: AuthenticatedUser = {
    id: '99999999-9999-4999-8999-999999999999',
    email: 'admin@lyora.vn',
    role: UserRole.ADMIN,
  };

  function setupModerationService() {
    const postRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      create: jest.fn((data: Partial<Post>) => data as Post),
      save: jest.fn((data: Partial<Post>) =>
        Promise.resolve({
          ...data,
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          author: {
            id: clientUser.id,
            fullName: 'Người Dùng',
            avatarUrl: null,
          },
          reactionsCount: 0,
          commentsCount: 0,
          sharesCount: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      ),
    } as unknown as jest.Mocked<Partial<Repository<Post>>>;

    const userRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue({
        id: clientUser.id,
        fullName: 'Nguyễn Văn A',
      }),
    } as unknown as jest.Mocked<Partial<Repository<User>>>;

    const createModerationNotice = jest.fn().mockResolvedValue(undefined);
    const createPostInteractionNotice = jest.fn().mockResolvedValue(undefined);
    const notificationsService = {
      createModerationNotice,
      createPostInteractionNotice,
    } as unknown as NotificationsService;

    const reviewRepo = {
      create: jest.fn((data: Partial<PostModerationReview>) => ({
        ...data,
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        createdAt: new Date('2026-12-08T02:00:00.000Z'),
      })),
      save: jest.fn((entity: PostModerationReview) => Promise.resolve(entity)),
    } as unknown as jest.Mocked<Partial<Repository<PostModerationReview>>>;

    const evaluateSubmission = jest.fn();
    const saveBlockedSubmissionSnapshot = jest.fn().mockResolvedValue({
      reviewToken: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      expiresInSeconds: 1800,
    });
    const consumeBlockedSubmissionSnapshot = jest.fn();

    const postAiModerationService = {
      evaluateSubmission,
      saveBlockedSubmissionSnapshot,
      consumeBlockedSubmissionSnapshot,
    } as unknown as PostAiModerationService;

    const service = new PostsService(
      postRepo as Repository<Post>,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<PostReaction>,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<PostComment>,
      userRepo as Repository<User>,
      {
        find: jest.fn().mockResolvedValue([]),
        findOne: jest.fn().mockResolvedValue(null),
      } as unknown as Repository<Friendship>,
      {
        create: jest.fn((d: unknown) => d),
        save: jest.fn(),
        count: jest.fn().mockResolvedValue(1),
      } as unknown as Repository<PostShare>,
      undefined,
      notificationsService,
      undefined,
      undefined,
      undefined,
      reviewRepo as Repository<PostModerationReview>,
      postAiModerationService,
    );

    return {
      service,
      postRepo,
      userRepo,
      notificationsService,
      createModerationNotice,
      reviewRepo,
      evaluateSubmission,
      saveBlockedSubmissionSnapshot,
      consumeBlockedSubmissionSnapshot,
    };
  }

  it('chặn tạo bài viết ngay khi AI báo vi phạm và trả về 422 POST_AI_MODERATION_BLOCKED kèm reviewToken', async () => {
    const {
      service,
      postRepo,
      evaluateSubmission,
      saveBlockedSubmissionSnapshot,
    } = setupModerationService();

    evaluateSubmission.mockResolvedValueOnce({
      allowed: false,
      severity: PostAiModerationSeverity.HIGH,
      categories: [PostAiViolationCategory.HARASSMENT],
      summary: 'Ngôn từ xúc phạm cá nhân',
      explanation: 'Bài viết chứa câu chữ công kích.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
    });

    await expect(
      service.create(clientUser, {
        content: 'Nội dung công kích',
        visibility: PostVisibility.PUBLIC,
        media: [],
      }),
    ).rejects.toMatchObject({
      constructor: UnprocessableEntityException,
      response: {
        code: 'POST_AI_MODERATION_BLOCKED',
        details: {
          reviewToken: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          actionType: PostModerationReviewActionType.CREATE,
          severity: PostAiModerationSeverity.HIGH,
        },
      },
    });

    expect(postRepo.save).not.toHaveBeenCalled();
    expect(saveBlockedSubmissionSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        authorId: clientUser.id,
        actionType: PostModerationReviewActionType.CREATE,
      }),
    );
  });

  it('tự động ghi nhận báo cáo vào tab Chờ duyệt AI và thông báo Admin khi CLIENT bị AI chặn do vi phạm, và không tạo trùng khi gửi authorNote', async () => {
    const {
      service,
      userRepo,
      reviewRepo,
      createModerationNotice,
      evaluateSubmission,
      saveBlockedSubmissionSnapshot,
      consumeBlockedSubmissionSnapshot,
    } = setupModerationService();

    const findOneReview = jest.fn();
    (reviewRepo as unknown as { findOne: jest.Mock }).findOne = findOneReview;
    (userRepo.find as jest.Mock).mockResolvedValueOnce([{ id: adminUser.id }]);

    evaluateSubmission.mockResolvedValueOnce({
      allowed: false,
      severity: PostAiModerationSeverity.HIGH,
      categories: [PostAiViolationCategory.HARASSMENT],
      summary: 'Ngôn từ công kích',
      explanation: 'Nội dung chứa từ ngữ xúc phạm.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
    });

    await expect(
      service.create(clientUser, {
        content: 'Bài viết vi phạm bị chặn tự động',
        visibility: PostVisibility.PUBLIC,
        media: [],
      }),
    ).rejects.toMatchObject({
      constructor: UnprocessableEntityException,
      response: {
        code: 'POST_AI_MODERATION_BLOCKED',
        details: {
          reviewId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          reviewToken: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        },
      },
    });

    expect(reviewRepo.save).toHaveBeenCalledTimes(1);
    expect(createModerationNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: adminUser.id,
        type: NotificationType.POST_AI_REVIEW_SUBMITTED,
        targetPath: '/admin/posts?tab=ai-reviews',
      }),
    );
    expect(saveBlockedSubmissionSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        reviewId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      }),
    );

    const existingReview = {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      authorId: clientUser.id,
      status: PostModerationReviewStatus.PENDING,
      actionType: PostModerationReviewActionType.CREATE,
      authorNote: null,
      createdAt: new Date('2026-12-08T02:00:00.000Z'),
    } as unknown as PostModerationReview;

    findOneReview.mockResolvedValueOnce(existingReview);
    consumeBlockedSubmissionSnapshot.mockResolvedValueOnce({
      reviewId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      authorId: clientUser.id,
      actionType: PostModerationReviewActionType.CREATE,
      targetPostId: null,
      content: 'Bài viết vi phạm bị chặn tự động',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: null,
      aiSeverity: PostAiModerationSeverity.HIGH,
      aiCategories: [PostAiViolationCategory.HARASSMENT],
      aiSummary: 'Ngôn từ công kích',
      aiExplanation: 'Nội dung chứa từ ngữ xúc phạm.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
    });

    const submitted = await service.submitModerationReview(clientUser, {
      reviewToken: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      authorNote: 'Đây là trích dẫn phục vụ phân tích',
    });

    expect(submitted.id).toBe('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    expect(existingReview.authorNote).toBe(
      'Đây là trích dẫn phục vụ phân tích',
    );
    expect(reviewRepo.create).toHaveBeenCalledTimes(1);
    expect(reviewRepo.save).toHaveBeenCalledTimes(2);
    expect(createModerationNotice).toHaveBeenCalledTimes(1);
  });

  it('không tự động tạo báo cáo kiểm duyệt khi AI gặp lỗi kỹ thuật fallback', async () => {
    const { service, reviewRepo, createModerationNotice, evaluateSubmission } =
      setupModerationService();

    evaluateSubmission.mockResolvedValueOnce({
      allowed: false,
      severity: PostAiModerationSeverity.MEDIUM,
      categories: [PostAiViolationCategory.AI_UNAVAILABLE],
      summary: 'Hệ thống kiểm duyệt AI đang tạm bận',
      explanation: 'AI tạm gián đoạn.',
      aiModel: null,
      isTechnicalFallback: true,
    });

    await expect(
      service.create(clientUser, {
        content: 'Bài viết bình thường khi AI tạm bận',
        visibility: PostVisibility.PUBLIC,
        media: [],
      }),
    ).rejects.toMatchObject({
      constructor: UnprocessableEntityException,
      response: {
        code: 'POST_AI_MODERATION_BLOCKED',
        details: {
          isTechnicalFallback: true,
        },
      },
    });

    expect(reviewRepo.save).not.toHaveBeenCalled();
    expect(createModerationNotice).not.toHaveBeenCalled();
  });

  it('vẫn kiểm duyệt AI và chặn ADMIN khi bài viết có dấu hiệu vi phạm, chỉ cho đăng khi AI duyệt hợp lệ', async () => {
    const {
      service,
      postRepo,
      evaluateSubmission,
      saveBlockedSubmissionSnapshot,
    } = setupModerationService();

    // 1. ADMIN đăng bài vi phạm -> bị AI chặn ngay
    evaluateSubmission.mockResolvedValueOnce({
      allowed: false,
      severity: PostAiModerationSeverity.HIGH,
      categories: [PostAiViolationCategory.HARASSMENT],
      summary: 'Nội dung công kích từ tài khoản quản trị',
      explanation:
        'Bài viết chứa ngôn từ xúc phạm, vi phạm tiêu chuẩn cộng đồng.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
    });

    await expect(
      service.create(adminUser, {
        content: 'Nội dung vi phạm từ admin',
        visibility: PostVisibility.PUBLIC,
        media: [],
      }),
    ).rejects.toMatchObject({
      constructor: UnprocessableEntityException,
      response: {
        code: 'POST_AI_MODERATION_BLOCKED',
        details: {
          reviewToken: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          actionType: PostModerationReviewActionType.CREATE,
        },
      },
    });
    expect(postRepo.save).not.toHaveBeenCalled();
    expect(saveBlockedSubmissionSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        authorId: adminUser.id,
        actionType: PostModerationReviewActionType.CREATE,
      }),
    );

    // 2. ADMIN đăng bài hợp lệ -> AI duyệt cho phép đăng bình thường
    evaluateSubmission.mockResolvedValueOnce({
      allowed: true,
      severity: PostAiModerationSeverity.LOW,
      categories: [],
      summary: 'Nội dung hợp lệ',
      explanation: 'Thông báo bảo trì bình thường.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
    });

    const created = await service.create(adminUser, {
      content: 'Thông báo bảo trì hệ thống định kỳ',
      visibility: PostVisibility.PUBLIC,
      media: [],
    });

    expect(evaluateSubmission).toHaveBeenCalledTimes(2);
    expect(postRepo.save).toHaveBeenCalledTimes(1);
    expect(created.content).toBe('Thông báo bảo trì hệ thống định kỳ');
  });

  it('kiểm duyệt UPDATE khi chỉnh sửa bài viết cũ bằng cách thêm/đổi media vi phạm dù giữ nguyên chữ sạch', async () => {
    const { service, postRepo, evaluateSubmission } = setupModerationService();
    const existingPostId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const existingPost = {
      id: existingPostId,
      authorId: clientUser.id,
      author: { id: clientUser.id, fullName: 'Client', avatarUrl: null },
      content: 'Bài viết sạch trước đây',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: [],
      moderationStatus: PostModerationStatus.ACTIVE,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as unknown as Post;

    (postRepo.findOne as jest.Mock).mockResolvedValueOnce(existingPost);
    evaluateSubmission.mockResolvedValueOnce({
      allowed: false,
      severity: PostAiModerationSeverity.HIGH,
      categories: [PostAiViolationCategory.ADULT_CONTENT],
      summary: 'Hình ảnh đính kèm mới vi phạm quy chuẩn',
      explanation: 'Ảnh đính kèm thay đổi có nội dung nhạy cảm.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
    });

    await expect(
      service.update(clientUser, existingPostId, {
        content: 'Bài viết sạch trước đây',
        visibility: PostVisibility.PUBLIC,
        media: [
          {
            id: 'img-bad-1',
            type: PostMediaType.IMAGE,
            url: 'https://res.cloudinary.com/demo/image/upload/bad.jpg',
          },
        ],
      }),
    ).rejects.toMatchObject({
      constructor: UnprocessableEntityException,
      response: {
        code: 'POST_AI_MODERATION_BLOCKED',
        details: {
          actionType: PostModerationReviewActionType.UPDATE,
          targetPostId: existingPostId,
        },
      },
    });
    expect(postRepo.save).not.toHaveBeenCalled();
  });

  it('kiểm duyệt UPDATE khi chỉnh sửa bài chia sẻ lại (repost) cũ từ caption rỗng sang nội dung vi phạm', async () => {
    const { service, postRepo, evaluateSubmission } = setupModerationService();
    const repostId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
    const originalPostId = '12121212-1212-4121-8121-121212121212';
    const existingRepost = {
      id: repostId,
      authorId: clientUser.id,
      author: { id: clientUser.id, fullName: 'Client', avatarUrl: null },
      content: '',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: [],
      sharedPostId: originalPostId,
      moderationStatus: PostModerationStatus.ACTIVE,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as unknown as Post;

    (postRepo.findOne as jest.Mock).mockResolvedValueOnce(existingRepost);
    evaluateSubmission.mockResolvedValueOnce({
      allowed: false,
      severity: PostAiModerationSeverity.MEDIUM,
      categories: [PostAiViolationCategory.SCAM_MISINFO],
      summary: 'Chỉnh sửa bài chia sẻ chèn link lừa đảo',
      explanation: 'Caption cập nhật có dấu hiệu lừa đảo.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
    });

    await expect(
      service.update(clientUser, repostId, {
        content: 'Nhận quà trúng thưởng chuyển khoản trước',
        visibility: PostVisibility.PUBLIC,
        media: [],
      }),
    ).rejects.toMatchObject({
      constructor: UnprocessableEntityException,
      response: {
        code: 'POST_AI_MODERATION_BLOCKED',
        details: {
          actionType: PostModerationReviewActionType.UPDATE,
          targetPostId: repostId,
        },
      },
    });
    expect(postRepo.save).not.toHaveBeenCalled();
  });

  it('kiểm duyệt UPDATE khi đổi nội dung hoặc media và bỏ qua AI khi chỉ đổi quyền riêng tư', async () => {
    const { service, postRepo, evaluateSubmission } = setupModerationService();
    const existingPostId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const existingPost = {
      id: existingPostId,
      authorId: clientUser.id,
      author: { id: clientUser.id, fullName: 'Client', avatarUrl: null },
      content: 'Nội dung sạch ban đầu',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: [],
      moderationStatus: PostModerationStatus.ACTIVE,
      reactionsCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as unknown as Post;

    // 1. Chỉ đổi visibility -> bỏ qua AI
    (postRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(existingPost)
      .mockResolvedValueOnce({
        ...existingPost,
        visibility: PostVisibility.FRIENDS,
      });

    await service.update(clientUser, existingPostId, {
      content: 'Nội dung sạch ban đầu',
      visibility: PostVisibility.FRIENDS,
      media: [],
    });
    expect(evaluateSubmission).not.toHaveBeenCalled();

    // 2. Đổi content vi phạm -> chặn 422 với actionType UPDATE
    (postRepo.findOne as jest.Mock).mockResolvedValueOnce({
      ...existingPost,
      content: 'Nội dung sạch ban đầu',
    });
    evaluateSubmission.mockResolvedValueOnce({
      allowed: false,
      severity: PostAiModerationSeverity.MEDIUM,
      categories: [PostAiViolationCategory.SPAM_COMMERCIAL],
      summary: 'Chỉnh sửa chèn quảng cáo',
      explanation: 'Nội dung mới mang tính quảng cáo thương mại.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
    });

    await expect(
      service.update(clientUser, existingPostId, {
        content: 'Bán hàng giá rẻ inbox ngay',
        visibility: PostVisibility.PUBLIC,
        media: [],
      }),
    ).rejects.toMatchObject({
      response: {
        code: 'POST_AI_MODERATION_BLOCKED',
        details: {
          actionType: PostModerationReviewActionType.UPDATE,
          targetPostId: existingPostId,
        },
      },
    });
  });

  it('kiểm duyệt SHARE lên bảng tin khi có cảm nghĩ mới và gửi yêu cầu tới Admin qua submitModerationReview', async () => {
    const {
      service,
      postRepo,
      userRepo,
      reviewRepo,
      createModerationNotice,
      evaluateSubmission,
      consumeBlockedSubmissionSnapshot,
    } = setupModerationService();

    const targetPostId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    (postRepo.findOne as jest.Mock).mockResolvedValueOnce({
      id: targetPostId,
      authorId: '33333333-3333-4333-8333-333333333333',
      author: {
        id: '33333333-3333-4333-8333-333333333333',
        fullName: 'Tác giả gốc',
        avatarUrl: null,
      },
      content: 'Bài viết gốc hợp lệ',
      visibility: PostVisibility.PUBLIC,
      moderationStatus: PostModerationStatus.ACTIVE,
      media: [],
      sharesCount: 0,
    });

    evaluateSubmission.mockResolvedValueOnce({
      allowed: false,
      severity: PostAiModerationSeverity.HIGH,
      categories: [PostAiViolationCategory.HATE_SPEECH],
      summary: 'Caption chia sẻ kích động thù ghét',
      explanation: 'Cảm nghĩ đi kèm chứa ngôn từ thù ghét.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
    });

    await expect(
      service.sharePost(clientUser, targetPostId, {
        mode: PostShareMode.FEED,
        content: 'Caption chia sẻ vi phạm',
        visibility: PostVisibility.PUBLIC,
      }),
    ).rejects.toMatchObject({
      response: {
        code: 'POST_AI_MODERATION_BLOCKED',
        details: {
          actionType: PostModerationReviewActionType.SHARE,
          targetPostId,
        },
      },
    });

    // Gửi bài bị chặn cho Admin
    consumeBlockedSubmissionSnapshot.mockResolvedValueOnce({
      authorId: clientUser.id,
      actionType: PostModerationReviewActionType.SHARE,
      targetPostId,
      content: 'Caption chia sẻ vi phạm',
      visibility: PostVisibility.PUBLIC,
      media: [],
      taggedUserIds: null,
      aiSeverity: PostAiModerationSeverity.HIGH,
      aiCategories: [PostAiViolationCategory.HATE_SPEECH],
      aiSummary: 'Caption chia sẻ kích động thù ghét',
      aiExplanation: 'Cảm nghĩ đi kèm chứa ngôn từ thù ghét.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
    });
    (userRepo.find as jest.Mock).mockResolvedValueOnce([{ id: adminUser.id }]);

    const submitted = await service.submitModerationReview(clientUser, {
      reviewToken: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      authorNote: 'Nhờ Admin kiểm tra lại giúp',
    });

    expect(submitted.status).toBe(PostModerationReviewStatus.PENDING);
    expect(submitted.actionType).toBe(PostModerationReviewActionType.SHARE);
    expect(reviewRepo.save).toHaveBeenCalled();
    expect(createModerationNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: adminUser.id,
        type: NotificationType.POST_AI_REVIEW_SUBMITTED,
        targetPath: '/admin/posts?tab=ai-reviews',
      }),
    );
  });
});

describe('PostsService (Hashtags & Mentions)', () => {
  const clientUser: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'client@lyora.vn',
    role: UserRole.CLIENT,
  };
  const friendUserId = '22222222-2222-4222-8222-222222222222';
  const strangerUserId = '33333333-3333-4333-8333-333333333333';

  it('trả về rỗng ngay khi lọc theo hashtag đang bị cấm', async () => {
    const createQueryBuilderMock = jest.fn();
    const postRepo = {
      findOne: jest.fn(),
      createQueryBuilder: createQueryBuilderMock,
    } as unknown as Repository<Post>;
    const friendshipRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
    } as unknown as Repository<Friendship>;
    const isHashtagBlockedMock = jest.fn().mockResolvedValue(true);
    const hashtagsService = {
      isHashtagBlocked: isHashtagBlockedMock,
    } as unknown as HashtagsService;

    const svc = new PostsService(
      postRepo,
      {} as Repository<PostReaction>,
      {} as Repository<PostComment>,
      {} as Repository<User>,
      friendshipRepo,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      hashtagsService,
    );

    const res = await svc.findAllPaginated(clientUser, {
      page: 1,
      limit: 10,
      hashtag: '#CamSuDung',
    });

    expect(isHashtagBlockedMock).toHaveBeenCalledWith('camsudung');
    expect(res.items).toEqual([]);
    expect(res.meta.totalItems).toBe(0);
    expect(createQueryBuilderMock).not.toHaveBeenCalled();
  });

  it('đồng bộ hashtag, mention khi tạo bài viết và gửi POST_MENTIONED theo đúng visibility', async () => {
    const savedPostId = '44444444-4444-4444-8444-444444444444';
    const postRepo = {
      create: jest.fn((data: Partial<Post>) => data as Post),
      save: jest.fn((data: Partial<Post>) =>
        Promise.resolve({
          ...data,
          id: savedPostId,
          createdAt: new Date('2026-12-12T00:00:00.000Z'),
          updatedAt: new Date('2026-12-12T00:00:00.000Z'),
          reactionsCount: 0,
          commentsCount: 0,
          sharesCount: 0,
          media: [],
        } as Post),
      ),
    } as unknown as Repository<Post>;
    const userRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue({
        id: clientUser.id,
        fullName: 'Lê Minh Anh',
        email: clientUser.email,
        avatarUrl: null,
        role: UserRole.CLIENT,
      }),
    } as unknown as Repository<User>;
    const friendshipRepo = {
      find: jest.fn().mockResolvedValue([
        {
          id: 'fr-1',
          userId: clientUser.id,
          friendId: friendUserId,
          status: FriendshipStatus.ACCEPTED,
        },
      ]),
    } as unknown as Repository<Friendship>;

    const createPostInteractionNotice = jest.fn().mockResolvedValue(undefined);
    const notificationsService = {
      createPostInteractionNotice,
    } as unknown as NotificationsService;

    const assertNoBlockedHashtagsMock = jest.fn().mockResolvedValue(undefined);
    const syncPostHashtagsMock = jest.fn().mockResolvedValue(['CôngNghệ']);
    const syncPostMentionsMock = jest.fn().mockResolvedValue({
      allUserIds: [friendUserId, strangerUserId],
      newlyAddedUserIds: [friendUserId, strangerUserId],
    });
    const loadMentionsByPostIdsMock = jest.fn().mockResolvedValue(
      new Map([
        [
          savedPostId,
          [
            {
              userId: friendUserId,
              displayName: 'Bạn Bè',
              fullName: 'Bạn Bè',
              avatarUrl: null,
              offset: 0,
              length: 7,
            },
          ],
        ],
      ]),
    );
    const hashtagsService = {
      assertNoBlockedHashtags: assertNoBlockedHashtagsMock,
      syncPostHashtags: syncPostHashtagsMock,
      syncPostMentions: syncPostMentionsMock,
      loadMentionsByPostIds: loadMentionsByPostIdsMock,
    } as unknown as HashtagsService;

    const svc = new PostsService(
      postRepo,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<PostReaction>,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<PostComment>,
      userRepo,
      friendshipRepo,
      undefined,
      undefined,
      notificationsService,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      hashtagsService,
    );

    const created = await svc.create(clientUser, {
      content: '@Bạn Bè cùng khám phá #CôngNghệ với @Người Lạ',
      visibility: PostVisibility.FRIENDS,
      mentions: [
        { userId: friendUserId, displayName: 'Bạn Bè', offset: 0, length: 7 },
        {
          userId: strangerUserId,
          displayName: 'Người Lạ',
          offset: 36,
          length: 9,
        },
      ],
    });

    expect(assertNoBlockedHashtagsMock).toHaveBeenCalled();
    expect(syncPostHashtagsMock).toHaveBeenCalledWith(
      null,
      savedPostId,
      '@Bạn Bè cùng khám phá #CôngNghệ với @Người Lạ',
    );
    expect(created.hashtags).toEqual(['CôngNghệ']);
    expect(created.mentions).toHaveLength(1);
    expect(createPostInteractionNotice).toHaveBeenCalledTimes(1);
    expect(createPostInteractionNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: friendUserId,
        type: NotificationType.POST_MENTIONED,
      }),
    );
  });

  it('không gửi trùng thông báo COMMENT_MENTIONED nếu tác giả bài viết đã nhận POST_COMMENTED', async () => {
    const postId = '55555555-5555-4555-8555-555555555555';
    const postAuthorId = '66666666-6666-4666-8666-666666666666';
    const commentId = '77777777-7777-4777-8777-777777777777';

    const postRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: postId,
        authorId: postAuthorId,
        visibility: PostVisibility.PUBLIC,
        moderationStatus: PostModerationStatus.ACTIVE,
      }),
      update: jest.fn().mockResolvedValue(undefined),
    } as unknown as Repository<Post>;

    const commentRepo = {
      create: jest.fn((data: Partial<PostComment>) => data as PostComment),
      save: jest.fn((data: Partial<PostComment>) =>
        Promise.resolve({
          ...data,
          id: commentId,
          createdAt: new Date('2026-12-12T00:00:00.000Z'),
        } as PostComment),
      ),
      count: jest.fn().mockResolvedValue(1),
    } as unknown as Repository<PostComment>;

    const userRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: clientUser.id,
        fullName: 'Minh Thư',
        avatarUrl: null,
      }),
    } as unknown as Repository<User>;

    const createPostInteractionNotice = jest.fn().mockResolvedValue(undefined);
    const notificationsService = {
      createPostInteractionNotice,
    } as unknown as NotificationsService;

    const hashtagsService = {
      syncCommentMentions: jest
        .fn()
        .mockResolvedValue([postAuthorId, friendUserId]),
      loadMentionsByCommentIds: jest.fn().mockResolvedValue(new Map()),
    } as unknown as HashtagsService;

    const svc = new PostsService(
      postRepo,
      {} as Repository<PostReaction>,
      commentRepo,
      userRepo,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<Friendship>,
      undefined,
      undefined,
      notificationsService,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      hashtagsService,
    );

    await svc.addComment(clientUser, postId, {
      content: 'Cảm ơn @Tác Giả và @Bạn Bè',
      mentions: [
        { userId: postAuthorId, displayName: 'Tác Giả', offset: 7, length: 8 },
        { userId: friendUserId, displayName: 'Bạn Bè', offset: 19, length: 7 },
      ],
    });

    const noticeCalls = createPostInteractionNotice.mock.calls as Array<
      [{ recipientId: string; type: NotificationType }]
    >;
    const sentTypes = noticeCalls.map(
      (call) => `${call[0].recipientId}:${call[0].type}`,
    );
    expect(sentTypes).toContain(
      `${postAuthorId}:${NotificationType.POST_COMMENTED}`,
    );
    expect(sentTypes).not.toContain(
      `${postAuthorId}:${NotificationType.COMMENT_MENTIONED}`,
    );
    expect(sentTypes).toContain(
      `${friendUserId}:${NotificationType.COMMENT_MENTIONED}`,
    );
  });

  it('lọc bài viết theo hashtag dùng EXISTS alias chữ thường và sắp xếp popular qua addSelect popularity_score', async () => {
    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };

    const postRepo = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(qbMock),
    } as unknown as Repository<Post>;
    const friendshipRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
    } as unknown as Repository<Friendship>;
    const hashtagsService = {
      isHashtagBlocked: jest.fn().mockResolvedValue(false),
    } as unknown as HashtagsService;

    const svc = new PostsService(
      postRepo,
      {} as Repository<PostReaction>,
      {} as Repository<PostComment>,
      {} as Repository<User>,
      friendshipRepo,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      hashtagsService,
    );

    await svc.findAllPaginated(clientUser, {
      page: 1,
      limit: 5,
      hashtag: 'ABC',
      sort: 'popular',
    });

    expect(qbMock.innerJoin).not.toHaveBeenCalled();
    expect(qbMock.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('EXISTS ('),
      expect.objectContaining({
        hashtagKeyword: 'abc',
        blockedHashtagStatus: 'BLOCKED',
      }),
    );
    expect(qbMock.addSelect).toHaveBeenCalledWith(
      '(post."reactionsCount" + post."commentsCount" * 2 + post."sharesCount" * 3)',
      'popularity_score',
    );
    expect(qbMock.orderBy).toHaveBeenCalledWith('popularity_score', 'DESC');
  });

  it('ẩn toàn bộ bài viết hai chiều khi có quan hệ chặn ở findAllPaginated và chặn truy cập trực tiếp findOne (Admin vẫn xem bình thường)', async () => {
    const blockedAuthorId = '99999999-9999-4999-8999-999999999999';
    const postId = '88888888-8888-4888-8888-888888888888';

    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };

    const postRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(qbMock),
      findOne: jest.fn().mockResolvedValue({
        id: postId,
        authorId: blockedAuthorId,
        visibility: PostVisibility.PUBLIC,
        moderationStatus: PostModerationStatus.ACTIVE,
        content: 'Bài viết của người bị chặn',
        author: { id: blockedAuthorId, fullName: 'Người Bị Chặn' },
        createdAt: new Date('2026-12-16T00:00:00.000Z'),
        updatedAt: new Date('2026-12-16T00:00:00.000Z'),
        reactionsCount: 0,
        commentsCount: 0,
        sharesCount: 0,
      }),
    } as unknown as Repository<Post>;

    const friendshipRepo = {
      find: jest.fn().mockResolvedValue([]),
    } as unknown as Repository<Friendship>;

    const userBlocksService = {
      getAllBlockedRelationUserIds: jest
        .fn()
        .mockResolvedValue([blockedAuthorId]),
      isAnyBlockedBetween: jest.fn().mockResolvedValue(true),
    };

    const svc = new PostsService(
      postRepo,
      {} as Repository<PostReaction>,
      {} as Repository<PostComment>,
      {} as Repository<User>,
      friendshipRepo,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      userBlocksService as never,
    );

    // 1. Feed loại bỏ bài viết của blockedAuthorId
    await svc.findAllPaginated(clientUser, { page: 1, limit: 10 });
    expect(qbMock.andWhere).toHaveBeenCalledWith(
      'post.authorId NOT IN (:...blockedAuthorIds)',
      { blockedAuthorIds: [blockedAuthorId] },
    );

    // 2. Truy vấn theo authorId bị chặn trả rỗng ngay
    const byAuthor = await svc.findAllPaginated(clientUser, {
      page: 1,
      limit: 10,
      authorId: blockedAuthorId,
    });
    expect(byAuthor.items).toEqual([]);
    expect(byAuthor.meta.totalItems).toBe(0);

    // 3. Mở trực tiếp bài viết của người bị chặn -> 404
    await expect(svc.findOne(clientUser, postId)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('hardDeletePostInTransaction xóa vĩnh viễn bài viết và toàn bộ dữ liệu liên quan trong transaction', async () => {
    const postId = '11111111-2222-4333-8444-555555555555';
    const groupId = '66666666-7777-4888-8999-000000000000';
    const commentId = 'aaaaaaaa-1111-4222-8333-bbbbbbbbbbbb';

    const qbExecute = jest.fn().mockResolvedValue(undefined);
    const qbMock = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: qbExecute,
    };
    const deleteFn = jest.fn().mockResolvedValue({ affected: 1 });
    const queryFn = jest.fn().mockImplementation((sql: string) => {
      if (sql.includes('SELECT "id" FROM "post_comments"')) {
        return Promise.resolve([{ id: commentId }]);
      }
      return Promise.resolve([]);
    });

    const manager = {
      createQueryBuilder: jest.fn().mockReturnValue(qbMock),
      delete: deleteFn,
      query: queryFn,
    } as unknown as EntityManager;

    await hardDeletePostInTransaction(manager, {
      id: postId,
      groupId,
      groupApprovalStatus: GroupPostApprovalStatus.APPROVED,
    });

    expect(queryFn).toHaveBeenCalledWith(
      'UPDATE "messages" SET "shared_post_id" = NULL WHERE "shared_post_id" = $1',
      [postId],
    );
    expect(queryFn).toHaveBeenCalledWith(
      'UPDATE "ai_messages" SET "shared_post_id" = NULL WHERE "shared_post_id" = $1',
      [postId],
    );
    expect(deleteFn).toHaveBeenCalledWith(CommentMention, expect.anything());
    expect(deleteFn).toHaveBeenCalledWith(
      PostCommentReaction,
      expect.anything(),
    );
    expect(deleteFn).toHaveBeenCalledWith(PostComment, { postId });
    expect(deleteFn).toHaveBeenCalledWith(PostReaction, { postId });
    expect(deleteFn).toHaveBeenCalledWith(PostShare, { postId });
    expect(deleteFn).toHaveBeenCalledWith(PostHashtag, { postId });
    expect(deleteFn).toHaveBeenCalledWith(PostMention, { postId });
    expect(deleteFn).toHaveBeenCalledWith(PostFeedback, { postId });
    expect(deleteFn).toHaveBeenCalledWith(PostAppeal, { postId });
    expect(deleteFn).toHaveBeenCalledWith(Post, { id: postId });
    // 1 repost + 2 reviews + 1 share copy + 1 group postsCount decrement
    expect(qbExecute).toHaveBeenCalledTimes(5);
  });

  it('remove cho phép SUPER_ADMIN xóa vĩnh viễn và chặn người dùng khác', async () => {
    const postId = '12121212-3434-4565-8787-909090909090';
    const ownerId = '13131313-3434-4565-8787-909090909090';
    const stranger: AuthenticatedUser = {
      id: '14141414-3434-4565-8787-909090909090',
      email: 'stranger@example.com',
      role: UserRole.CLIENT,
      sessionId: 'sess-stranger',
    };
    const superAdmin: AuthenticatedUser = {
      id: '15151515-3434-4565-8787-909090909090',
      email: 'superadmin@example.com',
      role: UserRole.SUPER_ADMIN,
      sessionId: 'sess-sa',
    };

    const deleteFn = jest.fn().mockResolvedValue({ affected: 1 });
    const txManager = {
      createQueryBuilder: jest.fn().mockReturnValue({
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue(undefined),
      }),
      delete: deleteFn,
      query: jest.fn().mockResolvedValue([]),
    };
    const dataSource = {
      transaction: jest.fn((cb: (m: typeof txManager) => unknown) =>
        cb(txManager),
      ),
    } as unknown as DataSource;

    const svc = new PostsService(
      {
        findOne: jest.fn().mockResolvedValue({
          id: postId,
          authorId: ownerId,
          groupId: null,
          groupApprovalStatus: null,
        }),
      } as unknown as Repository<Post>,
      {} as Repository<PostReaction>,
      {} as Repository<PostComment>,
      {} as Repository<User>,
      {} as Repository<Friendship>,
      undefined,
      undefined,
      undefined,
      dataSource,
    );

    await expect(svc.remove(stranger, postId)).rejects.toThrow(
      ForbiddenException,
    );

    await svc.remove(superAdmin, postId);
    expect(deleteFn).toHaveBeenCalledWith(Post, { id: postId });
  });

  it('findOne ở chế độ khách chỉ cho xem bài công khai ACTIVE và ẩn email tác giả', async () => {
    const publicId = '21212121-2121-4121-8121-212121212121';
    const privateId = '22222222-2222-4222-8222-222222222222';
    const hiddenId = '23232323-2323-4323-8323-232323232323';
    const lockedGroupPostId = '24242424-2424-4424-8424-242424242424';
    const groupId = '25252525-2525-4525-8525-252525252525';
    const now = new Date('2026-12-17T00:00:00.000Z');

    const makePost = (overrides: Partial<Post>): Post =>
      ({
        id: publicId,
        authorId: 'author-1',
        author: {
          id: 'author-1',
          fullName: 'Nguyễn An',
          email: 'secret@example.com',
          avatarUrl: null,
        } as User,
        content: 'Xin chào Lyora',
        visibility: PostVisibility.PUBLIC,
        moderationStatus: PostModerationStatus.ACTIVE,
        media: [],
        taggedUserIds: [],
        sharedPostId: null,
        reactionsCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        groupId: null,
        groupApprovalStatus: null,
        createdAt: now,
        updatedAt: now,
        ...overrides,
      }) as Post;

    const findOnePost = jest
      .fn()
      .mockResolvedValueOnce(makePost({ id: publicId }))
      .mockResolvedValueOnce(
        makePost({ id: privateId, visibility: PostVisibility.PRIVATE }),
      )
      .mockResolvedValueOnce(
        makePost({
          id: hiddenId,
          moderationStatus: PostModerationStatus.HIDDEN,
        }),
      )
      .mockResolvedValueOnce(
        makePost({
          id: lockedGroupPostId,
          groupId,
          groupApprovalStatus: GroupPostApprovalStatus.APPROVED,
        }),
      );

    const svc = new PostsService(
      { findOne: findOnePost } as unknown as Repository<Post>,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<PostReaction>,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<PostComment>,
      { find: jest.fn().mockResolvedValue([]) } as unknown as Repository<User>,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<Friendship>,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      {
        findOne: jest.fn().mockResolvedValue({
          id: groupId,
          privacy: GroupPrivacy.PUBLIC,
          isLocked: true,
        }),
      } as unknown as Repository<Group>,
    );

    const publicRes = await svc.findOne(undefined, publicId);
    expect(publicRes.id).toBe(publicId);
    expect(publicRes.author.email).toBeUndefined();
    expect(publicRes.userReaction).toBeNull();
    expect(publicRes.isBookmarked).toBe(false);

    await expect(svc.findOne(undefined, privateId)).rejects.toThrow(
      NotFoundException,
    );
    await expect(svc.findOne(undefined, hiddenId)).rejects.toThrow(
      NotFoundException,
    );
    await expect(svc.findOne(undefined, lockedGroupPostId)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('findAllPaginated ở chế độ khách bỏ qua filter=saved và fallback sort=recommended', async () => {
    const qbMock = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    const svc = new PostsService(
      {
        createQueryBuilder: jest.fn().mockReturnValue(qbMock),
      } as unknown as Repository<Post>,
      {} as Repository<PostReaction>,
      {} as Repository<PostComment>,
      {} as Repository<User>,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<Friendship>,
    );

    const res = await svc.findAllPaginated(undefined, {
      page: 1,
      limit: 10,
      filter: 'saved',
      sort: 'recommended',
    });

    expect(res.items).toEqual([]);
    expect(res.meta.totalItems).toBe(0);
    expect(qbMock.orderBy).toHaveBeenCalledWith('post.createdAt', 'DESC');
  });

  it('getMyActivity trả về đúng cấu trúc cho reacted, commented, shared và saved', async () => {
    const now = new Date('2026-12-17T00:00:00.000Z');
    const samplePost = {
      id: '31313131-3131-4131-8131-313131313131',
      authorId: 'author-1',
      author: { id: 'author-1', fullName: 'Minh Khôi', avatarUrl: null },
      content: 'Bài viết mẫu',
      visibility: PostVisibility.PUBLIC,
      media: [
        { id: 'm1', type: PostMediaType.IMAGE, url: 'https://cdn/img.jpg' },
      ],
      reactionsCount: 4,
      commentsCount: 2,
      sharesCount: 1,
      createdAt: now,
    } as Post;

    const makeQb = <T>(rows: T[]) => ({
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([rows, rows.length]),
    });

    const svc = new PostsService(
      {} as Repository<Post>,
      {
        createQueryBuilder: jest.fn().mockReturnValue(
          makeQb([
            {
              id: 'r1',
              type: PostReactionType.LOVE,
              createdAt: now,
              post: samplePost,
            },
          ]),
        ),
      } as unknown as Repository<PostReaction>,
      {
        createQueryBuilder: jest.fn().mockReturnValue(
          makeQb([
            {
              id: 'c1',
              content: 'Hay quá!',
              createdAt: now,
              post: samplePost,
            },
          ]),
        ),
      } as unknown as Repository<PostComment>,
      {} as Repository<User>,
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<Friendship>,
      {
        createQueryBuilder: jest.fn().mockReturnValue(
          makeQb([
            {
              id: 's1',
              shareMode: PostShareMode.FEED,
              sharedPostCopyId: 'copy-1',
              createdAt: now,
              post: samplePost,
            },
          ]),
        ),
      } as unknown as Repository<PostShare>,
    );

    const reacted = await svc.getMyActivity(clientUser, {
      type: 'reacted',
      page: 1,
      limit: 15,
    });
    expect(reacted.items[0]).toMatchObject({
      id: 'r1',
      type: 'REACTED',
      reactionType: PostReactionType.LOVE,
      post: {
        id: samplePost.id,
        mediaPreviewUrl: 'https://cdn/img.jpg',
        mediaType: PostMediaType.IMAGE,
      },
    });

    const commented = await svc.getMyActivity(clientUser, {
      type: 'commented',
      page: 1,
      limit: 15,
    });
    expect(commented.items[0]).toMatchObject({
      id: 'c1',
      type: 'COMMENTED',
      commentId: 'c1',
      commentContent: 'Hay quá!',
    });

    const shared = await svc.getMyActivity(clientUser, {
      type: 'shared',
      page: 1,
      limit: 15,
    });
    expect(shared.items[0]).toMatchObject({
      id: 's1',
      type: 'SHARED',
      shareMode: PostShareMode.FEED,
      sharedPostCopyId: 'copy-1',
    });

    (
      svc as unknown as { postBookmarkRepository: unknown }
    ).postBookmarkRepository = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValue(
          makeQb([{ id: 'b1', createdAt: now, post: samplePost }]),
        ),
    };
    const saved = await svc.getMyActivity(clientUser, {
      type: 'saved',
      page: 1,
      limit: 15,
    });
    expect(saved.items[0]).toMatchObject({
      id: 'b1',
      type: 'SAVED',
      post: { id: samplePost.id },
    });
  });

  it('resolveSharedPostPreview đánh dấu bài repost không còn bài gốc khi sharedPostId bị null', () => {
    expect(
      resolveSharedPostPreview(
        { sharedPostId: null, content: '', media: [] },
        new Map(),
      ),
    ).toEqual({ id: '', isUnavailable: true });
    expect(
      resolveSharedPostPreview(
        { sharedPostId: null, content: 'Bài thường', media: [] },
        new Map(),
      ),
    ).toBeNull();
  });
});
