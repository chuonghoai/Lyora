import { QueryClient, type InfiniteData } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyOptimisticReactionToPost,
  createDebouncedPostReactionCoordinator,
  DEFAULT_REACTION_DEBOUNCE_MS,
  postKeys,
  type PaginatedPostsResult,
  type Post,
} from '@/features/posts';

function makePost(overrides: Partial<Post> = {}): Post {
  return {
    id: 'post-1',
    author: {
      id: 'user-2',
      fullName: 'Trịnh Đại Nghĩa',
      avatarUrl: null,
    },
    content: 'Video test reaction',
    visibility: 'PUBLIC',
    media: [],
    reactionCount: 0,
    reactionBreakdown: {
      LIKE: 0,
      LOVE: 0,
      HAHA: 0,
      WOW: 0,
      SAD: 0,
      ANGRY: 0,
    },
    userReaction: null,
    commentCount: 0,
    comments: [],
    shareCount: 0,
    bookmarkCount: 0,
    isBookmarked: false,
    createdAt: '2026-11-29T08:00:00.000Z',
    ...overrides,
  };
}

function seedFeedPost(queryClient: QueryClient, post: Post) {
  const infiniteData: InfiniteData<PaginatedPostsResult> = {
    pages: [
      {
        items: [post],
        meta: {
          page: 1,
          limit: 6,
          totalItems: 1,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      },
    ],
    pageParams: [1],
  };
  queryClient.setQueryData(postKeys.list({ filter: 'all', mediaType: 'VIDEO', limit: 6 }), infiniteData);
  queryClient.setQueryData(postKeys.detail(post.id), post);
}

function readCachedDetail(queryClient: QueryClient, postId: string): Post {
  return queryClient.getQueryData<Post>(postKeys.detail(postId))!;
}

describe('Debounced Post Reaction (Optimistic UI + 500ms delay + Rollback)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('cập nhật UI ngay lập tức tại 0ms và chỉ gửi 1 request API sau 500ms khi bấm liên tục', async () => {
    const queryClient = new QueryClient();
    const initialPost = makePost();
    seedFeedPost(queryClient, initialPost);

    const reactPost = vi.fn().mockResolvedValue(
      makePost({
        userReaction: 'HAHA',
        reactionCount: 1,
        reactionBreakdown: { LIKE: 0, LOVE: 0, HAHA: 1, WOW: 0, SAD: 0, ANGRY: 0 },
      }),
    );
    const notifyError = vi.fn();

    const coordinator = createDebouncedPostReactionCoordinator(
      queryClient,
      DEFAULT_REACTION_DEBOUNCE_MS,
      { reactPost, notifyError },
    );

    // Click 1: LIKE -> UI đổi ngay lập tức (0ms), chưa gọi backend
    coordinator.react('post-1', 'LIKE');
    expect(readCachedDetail(queryClient, 'post-1').userReaction).toBe('LIKE');
    expect(readCachedDetail(queryClient, 'post-1').reactionCount).toBe(1);
    expect(reactPost).not.toHaveBeenCalled();

    // 200ms sau bấm tiếp LOVE rồi 200ms sau bấm HAHA
    vi.advanceTimersByTime(200);
    coordinator.react('post-1', 'LOVE');
    expect(readCachedDetail(queryClient, 'post-1').userReaction).toBe('LOVE');
    expect(readCachedDetail(queryClient, 'post-1').reactionCount).toBe(1);
    expect(reactPost).not.toHaveBeenCalled();

    vi.advanceTimersByTime(200);
    coordinator.react('post-1', 'HAHA');
    expect(readCachedDetail(queryClient, 'post-1').userReaction).toBe('HAHA');
    expect(readCachedDetail(queryClient, 'post-1').reactionCount).toBe(1);
    expect(reactPost).not.toHaveBeenCalled();

    // Trước mốc 500ms cuối vẫn chưa gọi API
    vi.advanceTimersByTime(499);
    expect(reactPost).not.toHaveBeenCalled();

    // Đủ 500ms từ cú click cuối -> gọi đúng 1 request với trạng thái cuối HAHA
    await vi.advanceTimersByTimeAsync(1);
    expect(reactPost).toHaveBeenCalledTimes(1);
    expect(reactPost).toHaveBeenCalledWith('post-1', 'HAHA', 'set');
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('không gọi API nếu bấm LIKE rồi bỏ LIKE trở về trạng thái ban đầu trong 500ms', async () => {
    const queryClient = new QueryClient();
    seedFeedPost(queryClient, makePost());

    const reactPost = vi.fn();
    const notifyError = vi.fn();
    const coordinator = createDebouncedPostReactionCoordinator(
      queryClient,
      DEFAULT_REACTION_DEBOUNCE_MS,
      { reactPost, notifyError },
    );

    coordinator.react('post-1', 'LIKE');
    expect(readCachedDetail(queryClient, 'post-1').userReaction).toBe('LIKE');

    vi.advanceTimersByTime(150);
    coordinator.react('post-1', 'LIKE');
    expect(readCachedDetail(queryClient, 'post-1').userReaction).toBeNull();
    expect(readCachedDetail(queryClient, 'post-1').reactionCount).toBe(0);

    await vi.advanceTimersByTimeAsync(600);
    expect(reactPost).not.toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('hiện toast lỗi và thu hồi (rollback) UI về trạng thái gốc nếu lưu backend thất bại', async () => {
    const queryClient = new QueryClient();
    const initialPost = makePost({
      userReaction: 'LIKE',
      reactionCount: 4,
      reactionBreakdown: { LIKE: 3, LOVE: 1, HAHA: 0, WOW: 0, SAD: 0, ANGRY: 0 },
    });
    seedFeedPost(queryClient, initialPost);

    const reactPost = vi.fn().mockRejectedValue(new Error('Mất kết nối máy chủ'));
    const notifyError = vi.fn();

    const coordinator = createDebouncedPostReactionCoordinator(
      queryClient,
      DEFAULT_REACTION_DEBOUNCE_MS,
      { reactPost, notifyError },
    );

    // Đổi sang LOVE trên UI ngay lập tức
    coordinator.react('post-1', 'LOVE');
    const optimistic = readCachedDetail(queryClient, 'post-1');
    expect(optimistic.userReaction).toBe('LOVE');
    expect(optimistic.reactionCount).toBe(4);
    expect(optimistic.reactionBreakdown.LIKE).toBe(2);
    expect(optimistic.reactionBreakdown.LOVE).toBe(2);

    // Sau 500ms API thất bại -> toast lỗi + UI thu hồi đúng snapshot ban đầu
    await vi.advanceTimersByTimeAsync(500);
    expect(reactPost).toHaveBeenCalledWith('post-1', 'LOVE', 'set');
    expect(notifyError).toHaveBeenCalledWith('Mất kết nối máy chủ');

    const rolledBack = readCachedDetail(queryClient, 'post-1');
    expect(rolledBack.userReaction).toBe('LIKE');
    expect(rolledBack.reactionCount).toBe(4);
    expect(rolledBack.reactionBreakdown).toEqual({
      LIKE: 3,
      LOVE: 1,
      HAHA: 0,
      WOW: 0,
      SAD: 0,
      ANGRY: 0,
    });
  });

  it('applyOptimisticReactionToPost tính đúng toggle, đổi loại và không âm reactionCount', () => {
    const empty = makePost();
    const added = applyOptimisticReactionToPost(empty, 'WOW');
    expect(added.desiredReaction).toBe('WOW');
    expect(added.nextPost.reactionCount).toBe(1);
    expect(added.nextPost.reactionBreakdown.WOW).toBe(1);

    const toggledOff = applyOptimisticReactionToPost(added.nextPost, 'WOW');
    expect(toggledOff.desiredReaction).toBeNull();
    expect(toggledOff.nextPost.reactionCount).toBe(0);
    expect(toggledOff.nextPost.reactionBreakdown.WOW).toBe(0);
  });
});
