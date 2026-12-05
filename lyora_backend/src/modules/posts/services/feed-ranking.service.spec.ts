import { Repository } from 'typeorm';
import { RedisService } from '../../../redis/redis.service';
import { PostComment } from '../entities/post-comment.entity';
import { PostReaction } from '../entities/post-reaction.entity';
import {
  computeFeedScore,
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
    await service.saveSnapshot('u1', 'all', ['p1', 'p2']);
    expect(await service.getSnapshot('u1', 'all')).toEqual(['p1', 'p2']);
    expect(redis.set).toHaveBeenCalledWith(
      'feed:ranked:all:u1',
      expect.any(String),
      600,
    );
    await service.invalidate('u1');
    expect(await service.getSnapshot('u1', 'all')).toBeNull();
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
});
