import { Repository } from 'typeorm';
import { RedisService } from '../../../redis/redis.service';
import { GroupPostApprovalStatus } from '../../groups/enums/group.enums';
import { PostComment } from '../entities/post-comment.entity';
import { PostFeedback } from '../entities/post-feedback.entity';
import { PostReaction } from '../entities/post-reaction.entity';
import {
  buildInterestProfile,
  computeFeedScore,
  computeInterestMatch,
  diversifyByAuthor,
  FeedCandidate,
  FeedRankingService,
  FeedViewerSignals,
  rankFeedCandidates,
} from './feed-ranking.service';

const NOW = new Date('2026-12-05T12:00:00Z').getTime();
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000);

const VIEWER = 'viewer';

function candidate(
  id: string,
  overrides: Partial<FeedCandidate> = {},
): FeedCandidate {
  return {
    id,
    authorId: `author-${id}`,
    createdAt: hoursAgo(5),
    reactionsCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    ...overrides,
  };
}

function viewer(overrides: Partial<FeedViewerSignals> = {}): FeedViewerSignals {
  return {
    viewerId: VIEWER,
    friendIds: new Set(),
    authorInteractions: new Map(),
    interactedPostIds: new Set(),
    ...overrides,
  };
}

describe('computeFeedScore', () => {
  it('bài mới hơn có điểm cao hơn khi các yếu tố khác như nhau', () => {
    const fresh = computeFeedScore(
      candidate('a', { createdAt: hoursAgo(1) }),
      viewer(),
      NOW,
    );
    const old = computeFeedScore(
      candidate('b', { createdAt: hoursAgo(48) }),
      viewer(),
      NOW,
    );
    expect(fresh).toBeGreaterThan(old);
  });

  it('nhiều tương tác hơn thì điểm cao hơn, bình luận/chia sẻ nặng hơn cảm xúc', () => {
    const v = viewer();
    const none = computeFeedScore(candidate('a'), v, NOW);
    const reactions = computeFeedScore(
      candidate('b', { reactionsCount: 3 }),
      v,
      NOW,
    );
    const comments = computeFeedScore(
      candidate('c', { commentsCount: 3 }),
      v,
      NOW,
    );
    expect(reactions).toBeGreaterThan(none);
    expect(comments).toBeGreaterThan(reactions);
  });

  it('bài của bạn bè và tác giả hay tương tác được ưu tiên', () => {
    const post = candidate('a', { authorId: 'friend' });
    const stranger = computeFeedScore(post, viewer(), NOW);
    const friend = computeFeedScore(
      post,
      viewer({ friendIds: new Set(['friend']) }),
      NOW,
    );
    const closeFriend = computeFeedScore(
      post,
      viewer({
        friendIds: new Set(['friend']),
        authorInteractions: new Map([['friend', 10]]),
      }),
      NOW,
    );
    expect(friend).toBeGreaterThan(stranger);
    expect(closeFriend).toBeGreaterThan(friend);
  });

  it('giảm điểm bài người xem đã tương tác', () => {
    const post = candidate('a');
    const fresh = computeFeedScore(post, viewer(), NOW);
    const seen = computeFeedScore(
      post,
      viewer({ interactedPostIds: new Set(['a']) }),
      NOW,
    );
    expect(seen).toBeLessThan(fresh);
  });

  it('bài vừa đăng của chính mình được ghim lên đầu', () => {
    const own = computeFeedScore(
      candidate('own', { authorId: VIEWER, createdAt: hoursAgo(0.2) }),
      viewer(),
      NOW,
    );
    const viral = computeFeedScore(
      candidate('viral', { reactionsCount: 10_000, createdAt: hoursAgo(0.1) }),
      viewer({ friendIds: new Set(['author-viral']) }),
      NOW,
    );
    expect(own).toBeGreaterThan(viral);
  });
});

describe('sở thích theo chủ đề và phản hồi', () => {
  it('buildInterestProfile cộng theo hành động, phai theo ngày và chuẩn hóa về [-1, 1]', () => {
    const profile = buildInterestProfile(
      [
        { topics: ['GAMING'], weight: 3, at: new Date(NOW) },
        { topics: ['GAMING', 'MUSIC'], weight: 1, at: new Date(NOW) },
        { topics: ['MUSIC'], weight: 1, at: hoursAgo(24 * 60) },
        { topics: ['NEWS'], weight: -3, at: new Date(NOW) },
        { topics: null, weight: 2, at: new Date(NOW) },
      ],
      NOW,
    );
    expect(profile.get('GAMING')).toBe(1);
    expect(profile.get('NEWS')).toBe(-0.75);
    // MUSIC: 1 (hôm nay) + 1 * 0.97^60 (2 tháng trước) ≈ 1.16 / 4
    expect(profile.get('MUSIC')).toBeCloseTo((1 + Math.pow(0.97, 60)) / 4, 5);
  });

  it('computeInterestMatch = 0 khi bài chưa có chủ đề, bị chặn trong [-1, 1]', () => {
    const interests = new Map([
      ['GAMING', 1],
      ['TECH', 0.8],
      ['NEWS', -1],
    ]);
    expect(computeInterestMatch([], interests)).toBe(0);
    expect(computeInterestMatch(['GAMING', 'TECH'], interests)).toBe(1);
    expect(computeInterestMatch(['NEWS'], interests)).toBe(-1);
  });

  it('bài hợp sở thích được đẩy lên, bài chủ đề từng ẩn bị đẩy xuống', () => {
    const v = viewer({
      interests: new Map([
        ['GAMING', 1],
        ['NEWS', -1],
      ]),
    });
    const neutral = computeFeedScore(candidate('a'), v, NOW);
    const liked = computeFeedScore(
      candidate('b', { topics: ['GAMING'] }),
      v,
      NOW,
    );
    const disliked = computeFeedScore(
      candidate('c', { topics: ['NEWS'] }),
      v,
      NOW,
    );
    expect(liked).toBeGreaterThan(neutral);
    expect(disliked).toBeLessThan(neutral);
    expect(disliked).toBeGreaterThan(0);
  });

  it('giảm điểm bài đã thấy và tác giả từng bị ẩn bài; cộng điểm khi được gắn thẻ', () => {
    const post = candidate('a', { authorId: 'x' });
    const base = computeFeedScore(post, viewer(), NOW);
    expect(
      computeFeedScore(post, viewer({ seenPostIds: new Set(['a']) }), NOW),
    ).toBeLessThan(base);
    expect(
      computeFeedScore(
        post,
        viewer({ hiddenAuthorCounts: new Map([['x', 2]]) }),
        NOW,
      ),
    ).toBeLessThan(base);
    expect(
      computeFeedScore({ ...post, taggedUserIds: [VIEWER] }, viewer(), NOW),
    ).toBeGreaterThan(base);
  });
});

describe('diversifyByAuthor', () => {
  it('không để quá 2 bài liên tiếp cùng tác giả khi còn bài khác', () => {
    const items = [
      { id: '1', authorId: 'x' },
      { id: '2', authorId: 'x' },
      { id: '3', authorId: 'x' },
      { id: '4', authorId: 'y' },
      { id: '5', authorId: 'x' },
    ];
    expect(diversifyByAuthor(items).map((i) => i.id)).toEqual([
      '1',
      '2',
      '4',
      '3',
      '5',
    ]);
  });

  it('giữ nguyên tất cả bài khi chỉ có một tác giả', () => {
    const items = ['1', '2', '3', '4'].map((id) => ({ id, authorId: 'x' }));
    expect(diversifyByAuthor(items).map((i) => i.id)).toEqual([
      '1',
      '2',
      '3',
      '4',
    ]);
  });
});

describe('rankFeedCandidates', () => {
  it('xếp bài của bạn bè có tương tác lên trên bài cũ của người lạ', () => {
    const ids = rankFeedCandidates(
      [
        candidate('stranger-old', { createdAt: hoursAgo(72) }),
        candidate('friend-new', {
          authorId: 'friend',
          createdAt: hoursAgo(3),
          commentsCount: 2,
        }),
        candidate('stranger-new', { createdAt: hoursAgo(3) }),
      ],
      viewer({ friendIds: new Set(['friend']) }),
      NOW,
    );
    expect(ids).toEqual(['friend-new', 'stranger-new', 'stranger-old']);
  });
});

describe('FeedRankingService', () => {
  function buildQb(rows: Array<{ postId: string; authorId: string }>) {
    return {
      innerJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue(rows),
    };
  }

  it('lưu, đọc và xóa snapshot qua RedisService', async () => {
    const store = new Map<string, string>();
    const redis = {
      get: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
      set: jest.fn((key: string, value: string) => {
        store.set(key, value);
        return Promise.resolve();
      }),
      del: jest.fn((key: string) => {
        store.delete(key);
        return Promise.resolve();
      }),
    };
    const service = new FeedRankingService(
      {} as Repository<PostReaction>,
      {} as Repository<PostComment>,
      redis as unknown as RedisService,
    );

    expect(await service.getSnapshot('u1', 'all')).toBeNull();
    await service.saveSnapshot('u1', 'all', {
      ids: ['p1', 'p2'],
      builtAt: Date.now(),
    });
    expect((await service.getSnapshot('u1', 'all'))?.ids).toEqual(['p1', 'p2']);
    expect(redis.set).toHaveBeenCalledWith(
      'feed:ranked:all:u1',
      expect.any(String),
      600,
    );
    await service.invalidate('u1');
    expect(await service.getSnapshot('u1', 'all')).toBeNull();
  });

  it('ghi nhận bài đã xem, bỏ trùng và giữ thứ tự mới nhất ở cuối', async () => {
    const store = new Map<string, string>();
    const redis = {
      get: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
      set: jest.fn((key: string, value: string) => {
        store.set(key, value);
        return Promise.resolve();
      }),
      del: jest.fn(),
    };
    const service = new FeedRankingService(
      {} as Repository<PostReaction>,
      {} as Repository<PostComment>,
      redis as unknown as RedisService,
    );

    await service.markSeen('u1', ['a', 'b']);
    await service.markSeen('u1', ['b', 'c']);
    expect(await service.getSeenPostIds('u1')).toEqual(['a', 'b', 'c']);
  });

  it('ẩn bài lưu phản hồi một lần và xóa snapshot; hiện lại thì xóa phản hồi', async () => {
    const feedbackRepo = {
      findOne: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({}),
      create: jest.fn((v: unknown) => v),
      save: jest.fn(),
      delete: jest.fn(),
    };
    const redis = { get: jest.fn(), set: jest.fn(), del: jest.fn() };
    const service = new FeedRankingService(
      {} as Repository<PostReaction>,
      {} as Repository<PostComment>,
      redis as unknown as RedisService,
      undefined,
      feedbackRepo as unknown as Repository<PostFeedback>,
    );

    await service.hidePost('u1', 'p1');
    await service.hidePost('u1', 'p1');
    expect(feedbackRepo.save).toHaveBeenCalledTimes(1);
    expect(redis.del).toHaveBeenCalledWith('feed:ranked:all:u1');

    await service.unhidePost('u1', 'p1');
    expect(feedbackRepo.delete).toHaveBeenCalledWith({
      userId: 'u1',
      postId: 'p1',
      type: 'HIDE',
    });
  });

  it('dùng lịch sử tương tác để tính affinity khi xếp hạng', async () => {
    const reactionRepo = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValue(buildQb([{ postId: 'old', authorId: 'fav' }])),
    };
    const commentRepo = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValue(buildQb([{ postId: 'old2', authorId: 'fav' }])),
    };
    const service = new FeedRankingService(
      reactionRepo as unknown as Repository<PostReaction>,
      commentRepo as unknown as Repository<PostComment>,
    );

    const now = new Date();
    const ids = await service.rank(
      'me',
      [],
      [
        candidate('other', { createdAt: now }),
        candidate('from-fav', { authorId: 'fav', createdAt: now }),
      ],
    );
    expect(ids[0]).toBe('from-fav');
  });

  it('loại bỏ hoàn toàn bài viết nhóm đang chờ duyệt hoặc bị từ chối khỏi danh sách đề xuất', () => {
    const ids = rankFeedCandidates(
      [
        candidate('approved-group', {
          groupId: 'g1',
          groupApprovalStatus: GroupPostApprovalStatus.APPROVED,
        }),
        candidate('rejected-group', {
          groupId: 'g1',
          groupApprovalStatus: GroupPostApprovalStatus.REJECTED,
        }),
        candidate('pending-group', {
          groupId: 'g1',
          groupApprovalStatus: GroupPostApprovalStatus.PENDING,
        }),
        candidate('normal-post'),
      ],
      viewer(),
      NOW,
    );

    expect(ids).toContain('approved-group');
    expect(ids).toContain('normal-post');
    expect(ids).not.toContain('rejected-group');
    expect(ids).not.toContain('pending-group');
  });
});
