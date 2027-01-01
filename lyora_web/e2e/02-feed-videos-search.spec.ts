import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  apiErr,
  apiOk,
  collectPageErrors,
  DEFAULT_PAGINATION_META,
  fulfillJson,
  seedAuthStorage,
  setupBaseApiMocks,
} from './helpers/mock-api';

const SRC_ROOT = path.resolve(process.cwd(), 'src');

function makeZeroReactions() {
  return {
    LIKE: 0,
    LOVE: 0,
    HAHA: 0,
    WOW: 0,
    SAD: 0,
    ANGRY: 0,
  };
}

async function handleRefreshWithUser(
  route: Parameters<typeof fulfillJson>[0],
  req: { method: string; pathname: string },
  user: Record<string, unknown>,
): Promise<boolean> {
  if (req.method === 'POST' && req.pathname === '/auth/refresh') {
    await fulfillJson(
      route,
      200,
      apiOk({
        accessToken: 'mock-refreshed-access-token',
        refreshToken: 'mock-refreshed-refresh-token',
        user,
      }),
    );
    return true;
  }
  if (
    req.method === 'GET' &&
    (req.pathname === '/system/content-limits' ||
      req.pathname === '/admin/system/content-limits')
  ) {
    await fulfillJson(
      route,
      200,
      apiOk({
        postMaxFiles: 8,
        postMaxFileSizeMb: 25,
        messageMaxFiles: 8,
        messageMaxFileSizeMb: 25,
        profileImageMaxSizeMb: 5,
        groupImageMaxSizeMb: 10,
        postMaxCharacters: 5000,
        commentMaxCharacters: 1000,
        messageMaxCharacters: 5000,
      }),
    );
    return true;
  }
  return false;
}

function makeMockPost(overrides: Record<string, unknown> = {}) {
  return {
    id: 'post-101',
    author: {
      id: 'author-other-001',
      fullName: 'Minh Trần',
      avatarUrl: null,
    },
    content: 'Xin chào cộng đồng Lyora!',
    visibility: 'PUBLIC',
    media: [],
    hashtags: ['lyora'],
    mentions: [],
    reactionCount: 0,
    reactionBreakdown: makeZeroReactions(),
    userReaction: null,
    commentCount: 0,
    comments: [],
    shareCount: 0,
    bookmarkCount: 0,
    isBookmarked: false,
    createdAt: '2026-06-01T10:00:00.000Z',
    ...overrides,
  };
}

function extractValueImportSpecifiers(filePath: string): string[] {
  const source = fs.readFileSync(filePath, 'utf8');
  const specifiers: string[] = [];
  const importRegex = /import\s+(?!type\s)([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
  let match: RegExpExecArray | null;
  while ((match = importRegex.exec(source)) !== null) {
    const clause = match[1].trim();
    const spec = match[2];
    if (clause.startsWith('{') && clause.endsWith('}')) {
      const inner = clause.slice(1, -1).trim();
      const parts = inner
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      const hasValueImport = parts.some((p) => !p.startsWith('type '));
      if (!hasValueImport) continue;
    }
    specifiers.push(spec);
  }
  return specifiers;
}

test.describe('Feed, Videos, Search & Profile Crash Fixes', () => {
  test('[UI-CRASH-005] corrupted lyora_search_history does not crash ClientLayout on focus', async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    await page.addInitScript(() => {
      window.localStorage.setItem('lyora:lyora_search_history', '{bad-json');
    });
    await setupBaseApiMocks(page);

    await page.goto('/');
    const searchInput = page.getByPlaceholder('Tìm kiếm bài viết, mọi người...');
    await expect(searchInput).toBeVisible();
    await searchInput.focus();

    await page.waitForTimeout(300);
    await expect(
      page.getByText('Tìm kiếm gần đây', { exact: true }),
    ).toBeVisible();
    await expect(searchInput).toBeVisible();
    expect(errors.pageErrors.map((e) => e.message)).toEqual([]);
  });

  test('[UI-CRASH-006] corrupted post-composer-draft does not crash HomeView or restore draft', async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    const user = await seedAuthStorage(page, { role: 'CLIENT' });
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'lyora:post-composer-draft',
        JSON.stringify({ content: 12345, visibility: 'INVALID' }),
      );
    });
    await setupBaseApiMocks(page, {
      user,
      customHandler: async (route, req) =>
        handleRefreshWithUser(route, req, user as unknown as Record<string, unknown>),
    });

    await page.goto('/');
    await page.waitForTimeout(300);

    const restoreBtn = page.getByRole('button', { name: 'Khôi phục' });
    if (await restoreBtn.isVisible().catch(() => false)) {
      await restoreBtn.click();
      await page.waitForTimeout(200);
    }

    await expect(
      page.getByRole('region', { name: 'Tạo bài viết mới' }),
    ).toBeVisible();
    expect(errors.pageErrors.map((e) => e.message)).toEqual([]);
  });

  test('[UI-CRASH-016] /videos renders newly fetched paginated comments after clicking Xem thêm bình luận', async ({
    page,
  }) => {
    const user = await seedAuthStorage(page, { role: 'CLIENT' });
    const inlineComment = {
      id: 'cmt-1',
      author: { id: 'u-1', fullName: 'Lan Anh', avatarUrl: null },
      content: 'Bình luận đầu tiên trên video',
      createdAt: '2026-06-01T10:01:00.000Z',
    };
    const paginatedComment = {
      id: 'cmt-2',
      author: { id: 'u-2', fullName: 'Hải Nam', avatarUrl: null },
      content: 'Bình luận tải thêm từ trang 2 UNIQUE-016',
      createdAt: '2026-06-01T10:02:00.000Z',
    };
    const videoPost = makeMockPost({
      id: 'video-post-016',
      media: [
        {
          id: 'vid-1',
          url: 'https://example.com/demo-video.mp4',
          type: 'VIDEO',
          alt: 'Video thử nghiệm',
        },
      ],
      commentCount: 2,
      comments: [inlineComment],
    });

    await setupBaseApiMocks(page, {
      user,
      customHandler: async (route, req) => {
        if (await handleRefreshWithUser(route, req, user as unknown as Record<string, unknown>)) {
          return true;
        }
        if (req.method === 'GET' && req.pathname === '/posts') {
          await fulfillJson(
            route,
            200,
            apiOk([videoPost], {
              ...DEFAULT_PAGINATION_META,
              totalItems: 1,
              totalPages: 1,
              hasNextPage: false,
            }),
          );
          return true;
        }
        if (
          req.method === 'GET' &&
          req.pathname === '/posts/video-post-016/comments'
        ) {
          const pageNum = Number(req.searchParams.page ?? '1');
          if (pageNum === 1) {
            await fulfillJson(
              route,
              200,
              apiOk([inlineComment], {
                page: 1,
                limit: 15,
                totalItems: 2,
                totalPages: 2,
                hasNextPage: true,
                hasPrevPage: false,
              }),
            );
          } else {
            await fulfillJson(
              route,
              200,
              apiOk([paginatedComment], {
                page: 2,
                limit: 15,
                totalItems: 2,
                totalPages: 2,
                hasNextPage: false,
                hasPrevPage: true,
              }),
            );
          }
          return true;
        }
        return false;
      },
    });

    await page.goto('/videos');
    await expect(page.getByText('Bình luận đầu tiên trên video')).toBeVisible();

    const loadMoreBtn = page.getByRole('button', {
      name: 'Xem thêm bình luận',
    });
    await expect(loadMoreBtn).toBeVisible();
    await loadMoreBtn.click();

    await expect(
      page.getByText('Bình luận tải thêm từ trang 2 UNIQUE-016'),
    ).toBeVisible();
  });

  test('[UI-CRASH-017] /search?q=%23lyora&tab=people does not render a blank results area', async ({
    page,
  }) => {
    const hashtagPost = makeMockPost({
      id: 'post-tag-017',
      content: 'Bài viết có hashtag #lyora nổi bật',
      hashtags: ['lyora'],
    });
    await setupBaseApiMocks(page, {
      customHandler: async (route, req) => {
        if (req.method === 'GET' && req.pathname === '/posts') {
          await fulfillJson(
            route,
            200,
            apiOk([hashtagPost], {
              ...DEFAULT_PAGINATION_META,
              totalItems: 1,
            }),
          );
          return true;
        }
        if (req.method === 'GET' && req.pathname.startsWith('/hashtags')) {
          await fulfillJson(
            route,
            200,
            apiOk([{ id: 'tag-1', name: 'lyora', postsCount: 1 }]),
          );
          return true;
        }
        return false;
      },
    });

    await page.goto('/search?q=%23lyora&tab=people');
    await expect(page.getByRole('heading', { name: '#lyora' })).toBeVisible();

    // Results area must NOT be blank: coerced to 'all' (showing hashtag/post sections)
    // and 'Mọi người' / 'Hội nhóm' tabs should be hidden on hashtag search.
    await expect(
      page.getByRole('button', { name: 'Mọi người' }),
    ).toHaveCount(0);
    await expect(
      page.getByText('Bài viết có hashtag #lyora nổi bật'),
    ).toBeVisible();
  });

  test('[UI-CRASH-018] rapid double-Enter in comment box sends only one POST /comments request', async ({
    page,
  }) => {
    const user = await seedAuthStorage(page, { role: 'CLIENT' });
    const post = makeMockPost({ id: 'post-018', content: 'Kiểm tra gửi bình luận' });
    let commentPostCount = 0;

    await setupBaseApiMocks(page, {
      user,
      customHandler: async (route, req) => {
        if (await handleRefreshWithUser(route, req, user as unknown as Record<string, unknown>)) {
          return true;
        }
        if (req.method === 'GET' && req.pathname === '/posts/post-018') {
          await fulfillJson(route, 200, apiOk(post));
          return true;
        }
        if (
          req.method === 'GET' &&
          req.pathname === '/posts/post-018/comments'
        ) {
          await fulfillJson(route, 200, apiOk([], DEFAULT_PAGINATION_META));
          return true;
        }
        if (
          req.method === 'POST' &&
          req.pathname === '/posts/post-018/comments'
        ) {
          commentPostCount += 1;
          await new Promise((r) => setTimeout(r, 400));
          await fulfillJson(
            route,
            201,
            apiOk({
              id: `cmt-018-${commentPostCount}`,
              author: user,
              content: 'Bình luận test',
              createdAt: new Date().toISOString(),
            }),
          );
          return true;
        }
        return false;
      },
    });

    await page.goto('/post/post-018');
    const commentBox = page.locator('#client-post-detail-comment-input');
    await expect(commentBox).toBeVisible();
    await commentBox.fill('Bình luận test');
    await commentBox.press('Enter');
    await commentBox.press('Enter');
    await page.waitForTimeout(700);

    expect(commentPostCount).toBe(1);
  });

  test('[UI-CRASH-025] visiting unknown single-segment path does not fire GET /posts?authorId=nonexistent-single-segment', async ({
    page,
  }) => {
    const api = await setupBaseApiMocks(page, {
      customHandler: async (route, req) => {
        if (
          req.method === 'GET' &&
          req.pathname === '/users/nonexistent-single-segment/profile'
        ) {
          await fulfillJson(route, 404, apiErr(404, 'Không tìm thấy người dùng'));
          return true;
        }
        return false;
      },
    });

    await page.goto('/nonexistent-single-segment');
    await page.waitForTimeout(600);

    const bogusPostCalls = api.getRequests(
      (r) =>
        r.method === 'GET' &&
        r.pathname === '/posts' &&
        r.searchParams.authorId === 'nonexistent-single-segment',
    );
    expect(bogusPostCalls).toHaveLength(0);
  });

  test('[UI-CRASH-027] posts repository and query hooks do not call dead GET /posts/friends endpoint', async () => {
    const repoPath = path.join(
      SRC_ROOT,
      'features',
      'posts',
      'repositories',
      'post.repository.ts',
    );
    const servicePath = path.join(
      SRC_ROOT,
      'features',
      'posts',
      'services',
      'post.service.ts',
    );
    const hookPath = path.join(
      SRC_ROOT,
      'features',
      'posts',
      'hooks',
      'use-posts.query.ts',
    );

    const repoSrc = fs.readFileSync(repoPath, 'utf8');
    const serviceSrc = fs.readFileSync(servicePath, 'utf8');
    const hookSrc = fs.readFileSync(hookPath, 'utf8');

    expect(repoSrc).not.toMatch(/API_ENDPOINTS\.POSTS\}\/friends/);
    expect(repoSrc).not.toMatch(/async getFriends\s*\(/);
    expect(serviceSrc).not.toMatch(/async getFriends\s*\(/);
    expect(hookSrc).not.toMatch(/export function useFriendsQuery\s*\(/);
  });

  test('[UI-CRASH-029] guest opening PostDetailModal for post lacking author.email does not see Bạn badge', async ({
    page,
  }) => {
    const otherPost = makeMockPost({
      id: 'post-029',
      author: {
        id: 'other-user-029',
        fullName: 'Hoàng Việt',
        avatarUrl: null,
        // email intentionally omitted as backend does for guests
      },
      content: 'Bài viết của người khác không có email',
      commentCount: 1,
    });

    await setupBaseApiMocks(page, {
      customHandler: async (route, req) => {
        if (req.method === 'GET' && req.pathname === '/posts') {
          await fulfillJson(
            route,
            200,
            apiOk([otherPost], { ...DEFAULT_PAGINATION_META, totalItems: 1 }),
          );
          return true;
        }
        if (req.method === 'GET' && req.pathname === '/posts/post-029') {
          await fulfillJson(route, 200, apiOk(otherPost));
          return true;
        }
        return false;
      },
    });

    await page.goto('/');
    await expect(
      page.getByText('Bài viết của người khác không có email'),
    ).toBeVisible();

    // Open PostDetailModal by clicking the post relative timestamp link
    await page.getByRole('button', { name: /1 bình luận/i }).click();
    const dialog = page.getByRole('dialog', {
      name: 'Bài viết của Hoàng Việt',
    });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Bạn', { exact: true })).toHaveCount(0);
  });

  test('[UI-CRASH-030] /videos Escape key closes SharePostModal', async ({
    page,
  }) => {
    const user = await seedAuthStorage(page, { role: 'CLIENT' });
    const videoPost = makeMockPost({
      id: 'video-030',
      media: [
        {
          id: 'vid-030',
          url: 'https://example.com/clip-030.mp4',
          type: 'VIDEO',
          alt: 'Video 030',
        },
      ],
      content: 'Video test đóng modal chia sẻ bằng Escape',
    });

    await setupBaseApiMocks(page, {
      user,
      customHandler: async (route, req) => {
        if (await handleRefreshWithUser(route, req, user as unknown as Record<string, unknown>)) {
          return true;
        }
        if (req.method === 'GET' && req.pathname === '/posts') {
          await fulfillJson(
            route,
            200,
            apiOk([videoPost], { ...DEFAULT_PAGINATION_META, totalItems: 1 }),
          );
          return true;
        }
        return false;
      },
    });

    await page.goto('/videos');
    await expect(
      page.getByText('Video test đóng modal chia sẻ bằng Escape'),
    ).toBeVisible();
    await page.waitForTimeout(300);

    await page
      .getByRole('article')
      .getByRole('button', { name: 'Chia sẻ', exact: true })
      .click();
    const shareDialog = page.getByRole('dialog', { name: 'Chia sẻ bài viết' });
    await expect(shareDialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(shareDialog).toBeHidden();
  });

  test('[UI-CRASH-031] PostAudioPlayer handles rejected audio.play() and collapsed seek bar without errors', async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    const user = await seedAuthStorage(page, { role: 'CLIENT' });
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = function () {
        return Promise.reject(
          new DOMException('The media could not be played', 'NotSupportedError'),
        );
      };
    });

    const audioPost = makeMockPost({
      id: 'post-audio-031',
      content: 'Bài viết có file ghi âm',
      media: [
        {
          id: 'audio-031',
          url: 'https://example.com/missing.webm',
          type: 'AUDIO',
          duration: 60,
        },
      ],
    });

    await setupBaseApiMocks(page, {
      user,
      customHandler: async (route, req) => {
        if (await handleRefreshWithUser(route, req, user as unknown as Record<string, unknown>)) {
          return true;
        }
        if (req.method === 'GET' && req.pathname === '/posts') {
          await fulfillJson(
            route,
            200,
            apiOk([audioPost], { ...DEFAULT_PAGINATION_META, totalItems: 1 }),
          );
          return true;
        }
        return false;
      },
    });

    await page.goto('/');
    const playBtn = page.getByRole('button', { name: 'Phát bản ghi âm' });
    await expect(playBtn).toBeVisible();
    await playBtn.click();

    const seekSlider = page.getByRole('slider', {
      name: 'Tiến trình bản ghi âm',
    });
    await seekSlider.evaluate((el) => {
      Object.defineProperty(el, 'getBoundingClientRect', {
        value: () => ({
          left: 0,
          top: 0,
          right: 0,
          bottom: 40,
          width: 0,
          height: 40,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        }),
      });
      el.dispatchEvent(
        new MouseEvent('click', { bubbles: true, clientX: 10, clientY: 10 }),
      );
    });

    await page.waitForTimeout(300);
    expect(errors.unhandledRejections).toEqual([]);
    expect(errors.pageErrors.map((e) => e.message)).toEqual([]);
  });

  test('[UI-CRASH-032] SharePostToFriendsModal does not throw ReferenceError when IntersectionObserver is undefined', async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    const user = await seedAuthStorage(page, { role: 'CLIENT' });
    await page.addInitScript(() => {
      Object.defineProperty(window, 'IntersectionObserver', {
        value: undefined,
        configurable: true,
        writable: true,
      });
    });

    const post = makeMockPost({
      id: 'post-032',
      content: 'Bài viết test chia sẻ bạn bè không có IntersectionObserver',
    });

    await setupBaseApiMocks(page, {
      user,
      customHandler: async (route, req) => {
        if (await handleRefreshWithUser(route, req, user as unknown as Record<string, unknown>)) {
          return true;
        }
        if (req.method === 'GET' && req.pathname === '/posts') {
          await fulfillJson(
            route,
            200,
            apiOk([post], { ...DEFAULT_PAGINATION_META, totalItems: 1 }),
          );
          return true;
        }
        if (
          req.method === 'GET' &&
          (req.pathname === '/friends' || req.pathname === '/friends/paginated')
        ) {
          const items = [
            {
              id: 'friend-032',
              fullName: 'An Nguyễn',
              email: 'an@lyora.test',
              avatarUrl: null,
              isOnline: true,
              mutualFriendsCount: 0,
              friendshipStatus: 'FRIEND',
            },
          ];
          const meta = {
            page: 1,
            limit: 10,
            totalItems: 20,
            totalPages: 2,
            hasNextPage: true,
            hasPrevPage: false,
          };
          if (req.pathname === '/friends/paginated') {
            await fulfillJson(route, 200, apiOk({ items, meta }));
          } else {
            await fulfillJson(route, 200, apiOk(items, meta));
          }
          return true;
        }
        return false;
      },
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Chia sẻ bài viết' }).first().click();
    await page.getByRole('button', { name: 'Chia sẻ bạn bè', exact: true }).click();

    await page.waitForTimeout(400);
    expect(
      errors.pageErrors
        .map((e) => e.message)
        .filter((m) => m.includes('IntersectionObserver')),
    ).toEqual([]);
    await expect(
      page.getByRole('dialog', { name: 'Chia sẻ bài viết với bạn bè' }),
    ).toBeVisible();
  });

  test('[UI-CRASH-033] PostComposer tags a friend once without duplicating mentions under StrictMode', async ({
    page,
  }) => {
    const user = await seedAuthStorage(page, { role: 'CLIENT' });
    let capturedPostPayload: Record<string, unknown> | null = null;

    await setupBaseApiMocks(page, {
      user,
      customHandler: async (route, req) => {
        if (await handleRefreshWithUser(route, req, user as unknown as Record<string, unknown>)) {
          return true;
        }
        if (req.method === 'GET' && req.pathname === '/friends') {
          await fulfillJson(
            route,
            200,
            apiOk([
              {
                id: 'friend-033',
                fullName: 'An Nguyễn',
                email: 'an@lyora.test',
                avatarUrl: null,
                isOnline: true,
              },
            ]),
          );
          return true;
        }
        if (req.method === 'POST' && req.pathname === '/posts') {
          capturedPostPayload = req.body as Record<string, unknown>;
          await fulfillJson(
            route,
            201,
            apiOk(
              makeMockPost({
                id: 'created-033',
                author: user,
                content: String(capturedPostPayload?.content ?? ''),
              }),
            ),
          );
          return true;
        }
        return false;
      },
    });

    await page.goto('/');
    const composerRegion = page.getByRole('region', {
      name: 'Tạo bài viết mới',
    });
    await page.locator('#lyora-post-composer-btn').click();
    await composerRegion.getByRole('button', { name: 'Gắn thẻ' }).click();
    await composerRegion.getByRole('option', { name: /An Nguyễn/ }).click();
    await composerRegion
      .getByRole('button', { name: 'Đăng bài', exact: true })
      .click();

    await expect.poll(() => capturedPostPayload).not.toBeNull();
    const mentions = Array.isArray(capturedPostPayload?.mentions)
      ? capturedPostPayload.mentions
      : [];
    expect(mentions).toHaveLength(1);
  });

  test('[UI-CRASH-034] ClientPostDetailView does not recreate IntersectionObserver on each comment keystroke', async ({
    page,
  }) => {
    const user = await seedAuthStorage(page, { role: 'CLIENT' });
    await page.addInitScript(() => {
      const win = window as unknown as {
        __ioCreatedCount?: number;
        IntersectionObserver: typeof IntersectionObserver;
      };
      win.__ioCreatedCount = 0;
      const NativeIO = window.IntersectionObserver;
      window.IntersectionObserver = class InstrumentedIO extends NativeIO {
        constructor(
          callback: IntersectionObserverCallback,
          options?: IntersectionObserverInit,
        ) {
          super(callback, options);
          win.__ioCreatedCount = (win.__ioCreatedCount ?? 0) + 1;
        }
      };
    });

    const post = makeMockPost({
      id: 'post-034',
      content: 'Bài viết có nhiều bình luận',
      commentCount: 30,
    });

    await setupBaseApiMocks(page, {
      user,
      customHandler: async (route, req) => {
        if (await handleRefreshWithUser(route, req, user as unknown as Record<string, unknown>)) {
          return true;
        }
        if (req.method === 'GET' && req.pathname === '/posts/post-034') {
          await fulfillJson(route, 200, apiOk(post));
          return true;
        }
        if (
          req.method === 'GET' &&
          req.pathname === '/posts/post-034/comments'
        ) {
          await fulfillJson(
            route,
            200,
            apiOk(
              [
                {
                  id: 'c-034-1',
                  author: { id: 'u-1', fullName: 'Linh', avatarUrl: null },
                  content: 'Bình luận mẫu',
                  createdAt: '2026-06-01T10:00:00.000Z',
                },
              ],
              {
                page: 1,
                limit: 15,
                totalItems: 30,
                totalPages: 2,
                hasNextPage: true,
                hasPrevPage: false,
              },
            ),
          );
          return true;
        }
        return false;
      },
    });

    await page.goto('/post/post-034');
    const commentInput = page.locator('#client-post-detail-comment-input');
    await expect(commentInput).toBeVisible();
    await page.waitForTimeout(300);

    const beforeCount = await page.evaluate(
      () =>
        (window as unknown as { __ioCreatedCount?: number }).__ioCreatedCount ??
        0,
    );
    await commentInput.click();
    await commentInput.type('hello', { delay: 40 });
    await page.waitForTimeout(200);

    const afterCount = await page.evaluate(
      () =>
        (window as unknown as { __ioCreatedCount?: number }).__ioCreatedCount ??
        0,
    );
    expect(afterCount - beforeCount).toBeLessThanOrEqual(1);
  });

  test('[UI-CRASH-054] copy link does not show false success toast when navigator.clipboard is unavailable', async ({
    page,
  }) => {
    const user = await seedAuthStorage(page, { role: 'CLIENT' });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: undefined,
        configurable: true,
      });
    });

    const post = makeMockPost({
      id: 'post-054',
      content: 'Bài viết test sao chép liên kết',
    });

    await setupBaseApiMocks(page, {
      user,
      customHandler: async (route, req) => {
        if (await handleRefreshWithUser(route, req, user as unknown as Record<string, unknown>)) {
          return true;
        }
        if (req.method === 'GET' && req.pathname === '/posts/post-054') {
          await fulfillJson(route, 200, apiOk(post));
          return true;
        }
        if (
          req.method === 'GET' &&
          req.pathname === '/posts/post-054/comments'
        ) {
          await fulfillJson(route, 200, apiOk([], DEFAULT_PAGINATION_META));
          return true;
        }
        return false;
      },
    });

    await page.goto('/post/post-054');
    await page.waitForTimeout(200);
    await page
      .getByRole('button', { name: 'Sao chép liên kết', exact: true })
      .first()
      .click();
    const seenFalseToast = await page
      .getByText(/Đã sao chép liên kết/)
      .waitFor({ state: 'visible', timeout: 1500 })
      .then(() => true)
      .catch(() => false);
    expect(seenFalseToast).toBe(false);
  });

  test('[UI-CRASH-055] Escape does not close ProfileEditModal while save request is pending', async ({
    page,
  }) => {
    const user = await seedAuthStorage(page, { role: 'CLIENT' });
    let releaseSave!: () => void;
    const saveGate = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });
    let saveStarted = false;

    await setupBaseApiMocks(page, {
      user,
      customHandler: async (route, req) => {
        if (await handleRefreshWithUser(route, req, user as unknown as Record<string, unknown>)) {
          return true;
        }
        if (
          req.method === 'GET' &&
          (req.pathname === `/users/${user.id}/profile` ||
            req.pathname === '/users/me/profile')
        ) {
          await fulfillJson(
            route,
            200,
            apiOk({
              ...user,
              friendshipStatus: 'SELF',
              friendsCount: 0,
              postsCount: 0,
              mutualFriendsCount: 0,
              friendsPreview: [],
            }),
          );
          return true;
        }
        if (
          (req.method === 'PATCH' || req.method === 'PUT') &&
          req.pathname.startsWith('/users/')
        ) {
          saveStarted = true;
          await saveGate;
          await fulfillJson(route, 200, apiOk(user));
          return true;
        }
        return false;
      },
    });

    await page.goto(`/${user.id}`);
    await page.getByRole('button', { name: /Chỉnh sửa hồ sơ/i }).click();
    const editDialog = page.getByRole('dialog', {
      name: 'Chỉnh sửa hồ sơ cá nhân',
    });
    await expect(editDialog).toBeVisible();

    await editDialog.getByRole('button', { name: /Lưu thay đổi/i }).click();
    await expect.poll(() => saveStarted).toBe(true);

    await page.keyboard.press('Escape');
    await expect(editDialog).toBeVisible();

    releaseSave();
  });

  test('[UI-CRASH-062] no bidirectional value-import cycle between PostCard.tsx and SharedPostEmbedCard.tsx', async () => {
    const postCardPath = path.join(SRC_ROOT, 'ui', 'client', 'home', 'PostCard.tsx');
    const embedCardPath = path.join(
      SRC_ROOT,
      'ui',
      'client',
      'home',
      'SharedPostEmbedCard.tsx',
    );

    const postCardImports = extractValueImportSpecifiers(postCardPath);
    const embedCardImports = extractValueImportSpecifiers(embedCardPath);

    const postCardImportsEmbed = postCardImports.some((s) =>
      s.includes('SharedPostEmbedCard'),
    );
    const embedImportsPostCard = embedCardImports.some(
      (s) => s === './PostCard' || s.endsWith('/PostCard'),
    );

    expect(postCardImportsEmbed && embedImportsPostCard).toBe(false);
  });
});
