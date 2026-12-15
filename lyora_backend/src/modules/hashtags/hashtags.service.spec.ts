import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import {
  REDIS_KEYS,
  REDIS_TTL,
} from '../../common/constants/redis-keys.constant';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RedisService } from '../../redis/redis.service';
import { Friendship } from '../friends/entities/friendship.entity';
import { Post } from '../posts/entities/post.entity';
import { User } from '../users/entities/user.entity';
import { CommentMention } from './entities/comment-mention.entity';
import { Hashtag } from './entities/hashtag.entity';
import { PostHashtag } from './entities/post-hashtag.entity';
import { PostMention } from './entities/post-mention.entity';
import { HashtagStatus } from './enums/hashtag-status.enum';
import { HashtagsService } from './hashtags.service';

describe('HashtagsService', () => {
  let service: HashtagsService;
  let hashtagRepo: jest.Mocked<Partial<Repository<Hashtag>>>;
  let postHashtagRepo: jest.Mocked<Partial<Repository<PostHashtag>>>;
  let postMentionRepo: jest.Mocked<Partial<Repository<PostMention>>>;
  let commentMentionRepo: jest.Mocked<Partial<Repository<CommentMention>>>;
  let postRepo: jest.Mocked<Partial<Repository<Post>>>;
  let userRepo: jest.Mocked<Partial<Repository<User>>>;
  let friendshipRepo: jest.Mocked<Partial<Repository<Friendship>>>;
  let redisService: jest.Mocked<Pick<RedisService, 'get' | 'set' | 'del'>>;

  const adminUser: AuthenticatedUser = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    email: 'admin@lyora.vn',
    role: UserRole.ADMIN,
  };

  const validHashtagId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  beforeEach(() => {
    hashtagRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      save: jest.fn((entity: Hashtag) => Promise.resolve(entity)),
      createQueryBuilder: jest.fn(),
    };
    postHashtagRepo = {
      delete: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(),
    };
    postMentionRepo = {
      find: jest.fn().mockResolvedValue([]),
      delete: jest.fn().mockResolvedValue(undefined),
      create: jest.fn((data: Partial<PostMention>) => data as PostMention),
      save: jest.fn((rows: PostMention[]) => Promise.resolve(rows)),
      createQueryBuilder: jest.fn(),
    };
    commentMentionRepo = {
      create: jest.fn(
        (data: Partial<CommentMention>) => data as CommentMention,
      ),
      save: jest.fn((rows: CommentMention[]) => Promise.resolve(rows)),
      createQueryBuilder: jest.fn(),
    };
    postRepo = {};
    userRepo = {
      find: jest.fn().mockResolvedValue([]),
    };
    friendshipRepo = {
      createQueryBuilder: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      }),
    };
    redisService = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
    };

    service = new HashtagsService(
      hashtagRepo as Repository<Hashtag>,
      postHashtagRepo as Repository<PostHashtag>,
      postMentionRepo as Repository<PostMention>,
      commentMentionRepo as Repository<CommentMention>,
      postRepo as Repository<Post>,
      userRepo as Repository<User>,
      friendshipRepo as Repository<Friendship>,
      redisService as unknown as RedisService,
    );
  });

  it('assertNoBlockedHashtags ném BadRequestException khi bài viết chứa hashtag bị cấm', async () => {
    (hashtagRepo.find as jest.Mock).mockResolvedValueOnce([
      {
        id: validHashtagId,
        name: 'CamSuDung',
        normalizedName: 'camsudung',
        status: HashtagStatus.BLOCKED,
      },
    ]);

    await expect(
      service.assertNoBlockedHashtags('Nội dung chứa #camsudung bị cấm'),
    ).rejects.toThrow(BadRequestException);
  });

  it('syncPostHashtags tạo mới hashtag còn thiếu, đồng bộ bảng nối và xóa cache xu hướng', async () => {
    const insertExecute = jest.fn().mockResolvedValue(undefined);
    const hashtagQb = {
      insert: jest.fn().mockReturnThis(),
      into: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      orIgnore: jest.fn().mockReturnThis(),
      execute: insertExecute,
    };
    (hashtagRepo.createQueryBuilder as jest.Mock).mockReturnValue(hashtagQb);

    (hashtagRepo.find as jest.Mock)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: validHashtagId,
          name: 'CôngNghệ',
          normalizedName: 'côngnghệ',
          slug: 'congnghe',
          status: HashtagStatus.ACTIVE,
        },
      ]);

    const joinQb = {
      insert: jest.fn().mockReturnThis(),
      into: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      orIgnore: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue(undefined),
    };
    (postHashtagRepo.createQueryBuilder as jest.Mock).mockReturnValue(joinQb);

    const names = await service.syncPostHashtags(
      null,
      'post-1',
      'Chia sẻ về #CôngNghệ mới',
    );

    expect(postHashtagRepo.delete).toHaveBeenCalledWith({ postId: 'post-1' });
    expect(names).toEqual(['CôngNghệ']);
    expect(insertExecute).toHaveBeenCalled();
    expect(joinQb.execute).toHaveBeenCalled();
    expect(redisService.del).toHaveBeenCalledWith(
      REDIS_KEYS.trendingHashtags(7),
    );
  });

  it('syncPostMentions lọc user không hoạt động/bị chặn và trả về newlyAddedUserIds chính xác', async () => {
    (postMentionRepo.find as jest.Mock).mockResolvedValueOnce([
      { mentionedUserId: 'u-old' },
    ]);
    (userRepo.find as jest.Mock).mockResolvedValueOnce([
      { id: 'u-old' },
      { id: 'u-new' },
    ]);

    const res = await service.syncPostMentions(
      null,
      'post-1',
      'Cảm ơn @Cũ và @Mới rất nhiều',
      [
        { userId: 'u-old', displayName: 'Cũ', offset: 7, length: 3 },
        { userId: 'u-new', displayName: 'Mới', offset: 14, length: 4 },
      ],
      'actor-1',
    );

    expect(res.allUserIds).toEqual(['u-old', 'u-new']);
    expect(res.newlyAddedUserIds).toEqual(['u-new']);
    expect(postMentionRepo.save).toHaveBeenCalled();
  });

  it('getTrendingHashtags ưu tiên trả cache Redis khi hit và query DB + lưu cache khi miss', async () => {
    const cachedItems = [
      {
        id: validHashtagId,
        name: 'Lyora',
        normalizedName: 'lyora',
        slug: 'lyora',
        status: HashtagStatus.ACTIVE,
        isFeatured: true,
        postsCount: 12,
        recentPostsCount: 5,
      },
    ];
    redisService.get.mockResolvedValueOnce(JSON.stringify(cachedItems));

    const hitResult = await service.getTrendingHashtags(7);
    expect(hitResult).toEqual(cachedItems);
    expect(hashtagRepo.createQueryBuilder).not.toHaveBeenCalled();

    redisService.get.mockResolvedValueOnce(null);
    const trendingQb = {
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      setParameter: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      having: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([
        {
          id: validHashtagId,
          name: 'CôngNghệ',
          normalizedName: 'côngnghệ',
          slug: 'congnghe',
          status: HashtagStatus.ACTIVE,
          isFeatured: true,
          postsCount: '8',
          recentPostsCount: '4',
        },
      ]),
    };
    (hashtagRepo.createQueryBuilder as jest.Mock).mockReturnValue(trendingQb);

    const missResult = await service.getTrendingHashtags(7);
    expect(missResult).toHaveLength(1);
    expect(missResult[0].postsCount).toBe(8);
    expect(redisService.set).toHaveBeenCalledWith(
      REDIS_KEYS.trendingHashtags(7),
      JSON.stringify(missResult),
      REDIS_TTL.TRENDING_HASHTAGS_SECONDS,
    );
  });

  it('moderateHashtag yêu cầu lý do khi cấm và tự bỏ ghim nếu không còn ACTIVE', async () => {
    const existingTag = {
      id: validHashtagId,
      name: 'SpamTag',
      normalizedName: 'spamtag',
      slug: 'spamtag',
      status: HashtagStatus.ACTIVE,
      isFeatured: true,
      moderationReason: null,
      moderatedById: null,
      moderatedAt: null,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      updatedAt: new Date('2026-12-01T00:00:00.000Z'),
    } as Hashtag;

    (hashtagRepo.findOne as jest.Mock).mockResolvedValue(existingTag);

    await expect(
      service.moderateHashtag(adminUser, validHashtagId, {
        status: HashtagStatus.BLOCKED,
        reason: '   ',
      }),
    ).rejects.toThrow(BadRequestException);

    const adminDetailQb = {
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      setParameters: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({
        id: validHashtagId,
        name: 'SpamTag',
        normalizedName: 'spamtag',
        slug: 'spamtag',
        status: HashtagStatus.BLOCKED,
        isFeatured: false,
        moderationReason: 'Chứa từ khóa lừa đảo',
        moderatedAt: new Date('2026-12-10T00:00:00.000Z'),
        moderatedById: adminUser.id,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-10T00:00:00.000Z'),
        totalPostsCount: '2',
        publicPostsCount: '1',
        recent7dPostsCount: '2',
      }),
    };
    (hashtagRepo.createQueryBuilder as jest.Mock).mockReturnValue(
      adminDetailQb,
    );

    const moderated = await service.moderateHashtag(adminUser, validHashtagId, {
      status: HashtagStatus.BLOCKED,
      reason: 'Chứa từ khóa lừa đảo',
    });

    expect(existingTag.isFeatured).toBe(false);
    expect(moderated.status).toBe(HashtagStatus.BLOCKED);
    expect(redisService.del).toHaveBeenCalled();
  });

  it('toggleFeatureHashtag từ chối ghim hashtag không ở trạng thái ACTIVE', async () => {
    (hashtagRepo.findOne as jest.Mock).mockResolvedValueOnce({
      id: validHashtagId,
      status: HashtagStatus.MUTED,
      isFeatured: false,
    });

    await expect(
      service.toggleFeatureHashtag(adminUser, validHashtagId, {
        isFeatured: true,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.toggleFeatureHashtag(adminUser, 'invalid-id', {
        isFeatured: true,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('moderateHashtag giữ lại moderationReason khi ACTIVE có ghi chú và xóa khi ACTIVE để trống ghi chú', async () => {
    const existingTag = {
      id: validHashtagId,
      name: 'LyoraTag',
      normalizedName: 'lyoratag',
      slug: 'lyoratag',
      status: HashtagStatus.ACTIVE,
      isFeatured: false,
      moderationReason: null,
      moderatedById: null,
      moderatedAt: null,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      updatedAt: new Date('2026-12-01T00:00:00.000Z'),
    } as Hashtag;

    (hashtagRepo.findOne as jest.Mock).mockResolvedValue(existingTag);

    const adminDetailQb = {
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      setParameters: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({
        id: validHashtagId,
        name: 'LyoraTag',
        normalizedName: 'lyoratag',
        slug: 'lyoratag',
        status: HashtagStatus.ACTIVE,
        isFeatured: false,
        moderationReason: 'Theo dõi nội bộ định kỳ',
        moderatedAt: new Date('2026-12-10T00:00:00.000Z'),
        moderatedById: adminUser.id,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-10T00:00:00.000Z'),
        totalPostsCount: '5',
        publicPostsCount: '4',
        recent7dPostsCount: '2',
      }),
    };
    (hashtagRepo.createQueryBuilder as jest.Mock).mockReturnValue(
      adminDetailQb,
    );

    const updatedWithNote = await service.moderateHashtag(
      adminUser,
      validHashtagId,
      {
        status: HashtagStatus.ACTIVE,
        reason: '  Theo dõi nội bộ định kỳ  ',
      },
    );

    expect(existingTag.moderationReason).toBe('Theo dõi nội bộ định kỳ');
    expect(existingTag.moderatedById).toBe(adminUser.id);
    expect(existingTag.moderatedAt).toBeInstanceOf(Date);
    expect(updatedWithNote.moderationReason).toBe('Theo dõi nội bộ định kỳ');

    await service.moderateHashtag(adminUser, validHashtagId, {
      status: HashtagStatus.ACTIVE,
      reason: '   ',
    });

    expect(existingTag.moderationReason).toBeNull();
    expect(existingTag.moderatedById).toBeNull();
    expect(existingTag.moderatedAt).toBeNull();
  });
});
