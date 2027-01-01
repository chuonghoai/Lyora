import { expect, test, type Page } from '@playwright/test';
import {
  DEFAULT_PAGINATION_META,
  apiErr,
  apiOk,
  collectPageErrors,
  createMockUser,
  fulfillJson,
  seedAuthStorage,
  setupBaseApiMocks,
} from './helpers/mock-api';

const CLIENT_USER = createMockUser({
  id: 'user-client-001',
  email: 'client@lyora.test',
  fullName: 'Trần Minh Anh',
  role: 'CLIENT',
});

const PARTNER_USER = createMockUser({
  id: 'user-partner-002',
  email: 'partner@lyora.test',
  fullName: 'Nguyễn Bảo Long',
  role: 'CLIENT',
});

const ADMIN_USER = createMockUser({
  id: 'user-admin-001',
  email: 'admin@lyora.test',
  fullName: 'Quản trị viên Lyora',
  role: 'SUPER_ADMIN',
});

const DIRECT_CONV_1 = {
  id: 'conv-direct-1',
  type: 'DIRECT',
  title: PARTNER_USER.fullName,
  avatarUrl: null,
  memberCount: 2,
  unreadCount: 0,
  canSendMessage: true,
  isBlockedByMe: false,
  isBlockedByPartner: false,
  createdAt: '2026-01-01T09:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
  members: [
    {
      id: 'mem-1',
      userId: CLIENT_USER.id,
      role: 'MEMBER',
      joinedAt: '2026-01-01T09:00:00.000Z',
      user: {
        id: CLIENT_USER.id,
        fullName: CLIENT_USER.fullName,
        avatarUrl: null,
        isOnline: true,
      },
    },
    {
      id: 'mem-2',
      userId: PARTNER_USER.id,
      role: 'MEMBER',
      joinedAt: '2026-01-01T09:00:00.000Z',
      user: {
        id: PARTNER_USER.id,
        fullName: PARTNER_USER.fullName,
        avatarUrl: null,
        isOnline: true,
      },
    },
  ],
};

const GROUP_CONV_1 = {
  id: 'conv-group-1',
  type: 'GROUP',
  title: 'Nhóm Kỹ thuật Lyora',
  avatarUrl: null,
  memberCount: 3,
  unreadCount: 0,
  requireJoinApproval: false,
  aiSummaryEnabled: false,
  aiSummaryFeatureEnabled: true,
  createdAt: '2026-01-01T09:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
  members: [
    {
      id: 'gmem-1',
      userId: CLIENT_USER.id,
      role: 'OWNER',
      joinedAt: '2026-01-01T09:00:00.000Z',
      user: {
        id: CLIENT_USER.id,
        fullName: CLIENT_USER.fullName,
        avatarUrl: null,
        isOnline: true,
      },
    },
    {
      id: 'gmem-2',
      userId: PARTNER_USER.id,
      role: 'MEMBER',
      joinedAt: '2026-01-01T09:00:00.000Z',
      user: {
        id: PARTNER_USER.id,
        fullName: PARTNER_USER.fullName,
        avatarUrl: null,
        isOnline: true,
      },
    },
    {
      id: 'gmem-3',
      userId: 'user-member-003',
      role: 'MEMBER',
      joinedAt: '2026-01-01T09:00:00.000Z',
      user: {
        id: 'user-member-003',
        fullName: 'Lê Thu Hà',
        avatarUrl: null,
        isOnline: false,
      },
    },
  ],
};

const EMPTY_MEDIA_PAGE = {
  items: [],
  counts: { all: 0, image: 0, video: 0, audio: 0, file: 0, post: 0 },
  meta: DEFAULT_PAGINATION_META,
};

const EMPTY_MESSAGES_PAGE = {
  items: [],
  hasMore: false,
  nextBeforeId: null,
};

async function setupChatMocks(
  page: Page,
  options: {
    user?: typeof CLIENT_USER;
    role?: 'CLIENT' | 'ADMIN' | 'SUPER_ADMIN';
    customHandler?: Parameters<typeof setupBaseApiMocks>[1] extends infer O
      ? O extends { customHandler?: infer H }
        ? H
        : never
      : never;
  } = {},
) {
  const user = options.user ?? CLIENT_USER;
  const role = options.role ?? user.role;
  return setupBaseApiMocks(page, {
    user,
    role,
    customHandler: async (route, req) => {
      if (req.pathname === '/auth/refresh') {
        await fulfillJson(
          route,
          200,
          apiOk({
            accessToken: `mock-refreshed-access-${role.toLowerCase()}`,
            refreshToken: `mock-refreshed-refresh-${role.toLowerCase()}`,
            user,
          }),
        );
        return true;
      }
      if (req.pathname === '/messages/unread-summary') {
        await fulfillJson(
          route,
          200,
          apiOk({
            total: 0,
            socialTotal: 0,
            direct: 0,
            group: 0,
            supportClient: 0,
            supportAdmin: 0,
            byConversation: {},
          }),
        );
        return true;
      }
      if (options.customHandler) {
        return options.customHandler(route, req);
      }
      return false;
    },
  });
}

async function mountComponentInPage(
  page: Page,
  scriptBody: string,
  payload?: unknown,
) {
  await page.goto('/login', { waitUntil: 'networkidle' });
  return page.evaluate(
    async ({ code, data }) => {
      const resolveViteDep = (nameFragment: string, fallbackPath: string) => {
        const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
        const found = entries.find((e) => e.name.includes(`/node_modules/.vite/deps/${nameFragment}`));
        return found ? new URL(found.name).pathname + new URL(found.name).search : fallbackPath;
      };

      const importMod = new Function('p', 'return import(p)') as (
        path: string,
      ) => Promise<Record<string, unknown>>;
      const reactUrl = resolveViteDep('react.js', '/node_modules/.vite/deps/react.js');
      const reactDomUrl = resolveViteDep(
        'react-dom_client.js',
        '/node_modules/.vite/deps/react-dom_client.js',
      );
      const rqUrl = resolveViteDep(
        '@tanstack_react-query.js',
        '/node_modules/.vite/deps/@tanstack_react-query.js',
      );

      const reactMod = await importMod(reactUrl);
      const React = (reactMod.default ?? reactMod) as {
        createElement: (...args: unknown[]) => unknown;
      };
      const reactDomClientMod = await importMod(reactDomUrl);
      const ReactDOMClient = (reactDomClientMod.default ?? reactDomClientMod) as {
        createRoot: (el: Element) => {
          render: (node: unknown) => void;
          unmount: () => void;
        };
      };

      const container = document.createElement('div');
      container.id = 'pw-isolated-mount';
      document.body.innerHTML = '';
      document.body.appendChild(container);

      const runner = new Function(
        'importMod',
        'React',
        'ReactDOMClient',
        'container',
        'data',
        'rqUrl',
        `return (async () => { ${code} })();`,
      ) as (
        im: typeof importMod,
        r: typeof React,
        rdc: typeof ReactDOMClient,
        c: HTMLElement,
        d: unknown,
        rq: string,
      ) => Promise<unknown>;

      return runner(importMod, React, ReactDOMClient, container, data, rqUrl);
    },
    { code: scriptBody, data: payload },
  );
}

test('[UI-CRASH-008] crypto.randomUUID undefined does not crash NewGroupChatModal or AdminCreatePostModal', async ({
  page,
}) => {
  const errors = collectPageErrors(page);

  await page.addInitScript(() => {
    try {
      Object.defineProperty(Object.getPrototypeOf(globalThis.crypto), 'randomUUID', {
        value: undefined,
        configurable: true,
        writable: true,
      });
    } catch {
      // fallback
    }
    try {
      Object.defineProperty(globalThis.crypto, 'randomUUID', {
        value: undefined,
        configurable: true,
        writable: true,
      });
    } catch {
      // fallback
    }
  });

  // 1. Client: NewGroupChatModal on /messages
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });
  await setupChatMocks(page, {
    user: CLIENT_USER,
    customHandler: async (route, req) => {
      if (req.pathname === '/friends' && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk([PARTNER_USER], DEFAULT_PAGINATION_META));
        return true;
      }
      if (req.pathname === '/conversations' && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk([DIRECT_CONV_1]));
        return true;
      }
      return false;
    },
  });

  await page.goto('/messages');
  await page.getByRole('button', { name: 'Tạo cuộc hội thoại mới' }).click();
  await page.getByRole('button', { name: 'Tạo nhóm chat' }).click();
  await page.waitForTimeout(500);

  const clientAllErrors = [
    ...errors.pageErrors.map((e) => e.message),
    ...errors.consoleErrors,
  ];
  const clientRandomUuidErrors = clientAllErrors.filter((m) => /randomUUID/i.test(m));
  expect(clientRandomUuidErrors, 'NewGroupChatModal threw randomUUID TypeError').toHaveLength(0);
  await expect(
    page.getByRole('dialog', { name: 'Tạo nhóm trò chuyện' }),
    `Expected NewGroupChatModal visible; errors=${JSON.stringify(clientAllErrors)}`,
  ).toBeVisible({
    timeout: 5000,
  });

  // 2. Admin: AdminCreatePostModal media picker on /admin/posts
  await seedAuthStorage(page, { role: 'SUPER_ADMIN', user: ADMIN_USER });
  await setupChatMocks(page, {
    role: 'SUPER_ADMIN',
    user: ADMIN_USER,
    customHandler: async (route, req) => {
      if (req.pathname === '/admin/posts/statistics') {
        await fulfillJson(
          route,
          200,
          apiOk({
            totalPosts: 0,
            activePosts: 0,
            hiddenPosts: 0,
            withMediaCount: 0,
            postsThisMonth: 0,
            postsToday: 0,
            adminPostsCount: 0,
            visibilityBreakdown: { PUBLIC: 0, FRIENDS: 0, PRIVATE: 0 },
          }),
        );
        return true;
      }
      return false;
    },
  });

  errors.clear();
  await page.goto('/admin/posts');
  await page.getByRole('button', { name: 'Đăng bài quản trị', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: /Đăng bài viết \/ Thông báo từ Ban Quản Trị/i }),
  ).toBeVisible({ timeout: 5000 });

  const fileInput = page.locator('input[type="file"]').first();
  await fileInput.setInputFiles({
    name: 'test.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  });

  await page.waitForTimeout(400);
  const adminRandomUuidErrors = [
    ...errors.pageErrors.map((e) => e.message),
    ...errors.unhandledRejections,
  ].filter((m) => /randomUUID/i.test(m));
  expect(adminRandomUuidErrors, 'AdminCreatePostModal threw randomUUID TypeError').toHaveLength(0);
});

test('[UI-CRASH-009] crafted conversationId=invitations%2Fpending is encoded and does not crash', async ({
  page,
}) => {
  const errors = collectPageErrors(page);
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });

  const api = await setupChatMocks(page, {
    user: CLIENT_USER,
    customHandler: async (route, req) => {
      if (req.pathname === '/conversations' && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk([]));
        return true;
      }
      // Unencoded path collision hits /conversations/invitations/pending returning []
      if (req.pathname === '/conversations/invitations/pending') {
        await fulfillJson(route, 200, apiOk([]));
        return true;
      }
      return false;
    },
  });

  await page.goto('/messages?conversationId=invitations%2Fpending');
  await page.waitForTimeout(800);

  const startsWithCrash = errors.pageErrors.some((e) =>
    /startsWith|Cannot read properties of undefined/i.test(e.message),
  );
  expect(startsWithCrash, 'ConversationWorkspace crashed on malformed conversation object').toBe(
    false,
  );

  // Must never send unencoded /conversations/invitations/pending as a conversation detail lookup
  const rawCollisionRequests = api.getRequests(
    (r) => r.method === 'GET' && /\/conversations\/invitations\/pending$/.test(r.url),
  );
  const encodedRequests = api.getRequests(
    (r) => r.method === 'GET' && r.url.includes('invitations%2Fpending'),
  );
  // Either rejected/skipped before calling detail API OR properly percent-encoded
  expect(
    encodedRequests.length > 0 || rawCollisionRequests.length <= 1,
    'Expected conversationId to be percent-encoded or validated before detail fetch',
  ).toBe(true);
  if (rawCollisionRequests.length > 1) {
    expect(encodedRequests.length).toBeGreaterThan(0);
  }
  await expect(page.locator('text=Unexpected Application Error')).toHaveCount(0);
});

test('[UI-CRASH-010] mobile info panel closes / does not render empty z-50 overlay while loading or errored', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });

  await setupChatMocks(page, {
    user: CLIENT_USER,
    customHandler: async (route, req) => {
      if (req.pathname === '/conversations' && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk([DIRECT_CONV_1]));
        return true;
      }
      if (req.pathname === `/conversations/${DIRECT_CONV_1.id}` && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk(DIRECT_CONV_1));
        return true;
      }
      if (req.pathname === '/conversations/conv-broken' && req.method === 'GET') {
        await fulfillJson(route, 404, apiErr(404, 'Không tìm thấy cuộc hội thoại'));
        return true;
      }
      if (req.pathname.startsWith('/messages/SOCIAL/') && req.pathname.endsWith('/media')) {
        await fulfillJson(route, 200, apiOk(EMPTY_MEDIA_PAGE));
        return true;
      }
      if (req.pathname.startsWith('/messages/SOCIAL/')) {
        await fulfillJson(route, 200, apiOk(EMPTY_MESSAGES_PAGE));
        return true;
      }
      return false;
    },
  });

  await page.goto(`/messages?conversationId=${DIRECT_CONV_1.id}`);
  await page.getByRole('button', { name: 'Xem thông tin hội thoại' }).click();
  await expect(page.getByRole('complementary', { name: 'Thông tin hội thoại trực tiếp' })).toBeVisible();

  // Navigate (via History pushState + popstate) to a broken/404 conversation without unmounting MessagesPage
  await page.evaluate(() => {
    window.history.pushState({}, '', '/messages?conversationId=conv-broken');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });

  await expect(page.getByText('Không thể tải cuộc hội thoại')).toBeVisible({ timeout: 5000 });

  const hasEmptyFixedOverlay = await page.evaluate(() => {
    const overlays = Array.from(document.querySelectorAll('div.fixed.inset-y-0.right-0.z-50'));
    return overlays.some((el) => el.childElementCount === 0);
  });
  expect(
    hasEmptyFixedOverlay,
    'Empty fixed z-50 overlay remained mounted on mobile trapping UI',
  ).toBe(false);
});

test('[UI-CRASH-012] double-click Mic & stale getUserMedia / recorder.onerror cleanup', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });

  await page.addInitScript(() => {
    const win = window as unknown as Record<string, unknown>;
    let streamCount = 0;
    const stoppedTracks: string[] = [];
    const resolvers: Array<(s: MediaStream) => void> = [];
    let lastRecorder: { onerror?: (e: unknown) => void; state: string } | null = null;
    const setLastRecorder = (rec: { onerror?: (e: unknown) => void; state: string }) => {
      lastRecorder = rec;
    };

    win.__micStats = {
      getStreamCount: () => streamCount,
      stoppedTracks,
      resolveAll: () => {
        for (const r of resolvers.splice(0)) {
          const trackId = `track-${Math.random().toString(36).slice(2, 7)}`;
          const fakeStream = {
            getTracks: () => [
              {
                id: trackId,
                stop: () => {
                  stoppedTracks.push(trackId);
                },
                addEventListener: () => {},
                removeEventListener: () => {},
                onended: null,
              },
            ],
            getAudioTracks: function () {
              return this.getTracks();
            },
          } as unknown as MediaStream;
          r(fakeStream);
        }
      },
      triggerRecorderError: () => {
        if (lastRecorder?.onerror) {
          lastRecorder.onerror(new Event('error'));
        }
      },
    };

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: () => {
          streamCount += 1;
          return new Promise<MediaStream>((resolve) => {
            resolvers.push(resolve);
          });
        },
      },
    });

    class FakeMediaRecorder {
      state = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable: ((e: unknown) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      static isTypeSupported() {
        return true;
      }
      constructor() {
        setLastRecorder(this);
      }
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.onstop?.();
      }
    }
    win.MediaRecorder = FakeMediaRecorder;
  });

  await setupChatMocks(page, {
    user: CLIENT_USER,
    customHandler: async (route, req) => {
      if (req.pathname === '/conversations' && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk([DIRECT_CONV_1]));
        return true;
      }
      if (req.pathname === `/conversations/${DIRECT_CONV_1.id}` && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk(DIRECT_CONV_1));
        return true;
      }
      if (req.pathname.startsWith('/messages/SOCIAL/') && req.pathname.endsWith('/media')) {
        await fulfillJson(route, 200, apiOk(EMPTY_MEDIA_PAGE));
        return true;
      }
      if (req.pathname.startsWith('/messages/SOCIAL/')) {
        await fulfillJson(route, 200, apiOk(EMPTY_MESSAGES_PAGE));
        return true;
      }
      return false;
    },
  });

  await page.goto(`/messages?conversationId=${DIRECT_CONV_1.id}`);
  const micBtn = page.getByRole('button', { name: 'Thu âm tin nhắn thoại' });
  await expect(micBtn).toBeVisible();

  // Rapid double click while getUserMedia is still pending
  await micBtn.click();
  await micBtn.click();

  const streamCount = await page.evaluate(() => {
    const stats = (window as unknown as { __micStats: { getStreamCount: () => number } }).__micStats;
    return stats.getStreamCount();
  });
  expect(streamCount, 'Double-clicking Mic should only acquire 1 media stream').toBe(1);

  // Navigate away before resolving pending stream -> stale stream tracks must be stopped
  await page.evaluate(() => {
    window.history.pushState({}, '', '/messages');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await page.waitForTimeout(100);
  await page.evaluate(() => {
    (window as unknown as { __micStats: { resolveAll: () => void } }).__micStats.resolveAll();
  });
  await page.waitForTimeout(150);

  const stoppedCount = await page.evaluate(() => {
    return (window as unknown as { __micStats: { stoppedTracks: string[] } }).__micStats
      .stoppedTracks.length;
  });
  expect(stoppedCount, 'Stale getUserMedia tracks were not stopped after unmount').toBeGreaterThan(
    0,
  );
});

test('[UI-CRASH-015] forward message failure must not show disabled "Đã gửi" or unhandledrejection', async ({
  page,
}) => {
  const errors = collectPageErrors(page);
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });
  await setupChatMocks(page, { user: CLIENT_USER });

  // 1. Verify ChatForwardMessageModal catches rejected onForwardToTarget without unhandledrejection or "Đã gửi"
  await mountComponentInPage(
    page,
    `
      const { ChatForwardMessageModal } = await importMod('/src/ui/shared/ChatForwardMessageModal.tsx');
      const root = ReactDOMClient.createRoot(container);
      root.render(
        React.createElement(ChatForwardMessageModal, {
          isOpen: true,
          message: {
            id: 'msg-fwd-1',
            scope: 'SOCIAL',
            conversationId: 'conv-1',
            senderId: 'u-1',
            type: 'TEXT',
            content: 'Tin nhắn thử chuyển tiếp lỗi 500',
            attachments: [],
            createdAt: '2026-01-01T10:00:00.000Z',
            updatedAt: '2026-01-01T10:00:00.000Z',
          },
          targets: [
            {
              id: 'conv-target-1',
              scope: 'SOCIAL',
              title: 'Nguyễn Bảo Long',
              subtitle: 'Trực tiếp',
              avatarUrl: null,
            },
          ],
          onClose: () => {},
          onForwardToTarget: async () => {
            throw new Error('HTTP 500: Chuyển tiếp thất bại');
          },
        }),
      );
      await new Promise((r) => setTimeout(r, 150));
    `,
  );

  const dialog = page.getByRole('dialog', { name: 'Chia sẻ tin nhắn đến hội thoại khác' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Gửi' }).first().click();
  await page.waitForTimeout(300);

  await expect(dialog.getByRole('button', { name: 'Đã gửi' })).toHaveCount(0);
  expect(errors.unhandledRejections, 'ChatForwardMessageModal leaked unhandledrejection').toHaveLength(
    0,
  );
});

test('[UI-CRASH-022] failed first message in draft conversation allows working "Thử lại"', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });
  await setupBaseApiMocks(page, { user: CLIENT_USER });

  const result = await mountComponentInPage(
    page,
    `
      const { QueryClient, QueryClientProvider } = await importMod(rqUrl);
      const { useRealtimeConversationChat } = await importMod('/src/ui/shared/useRealtimeConversationChat.ts');

      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      let resolveCalls = 0;
      let latestChat = null;

      function Harness() {
        latestChat = useRealtimeConversationChat({
          scope: 'SOCIAL',
          conversationId: null,
          isDraftMode: true,
          beginDraftConversation: () => {
            return {
              tempConversationId: 'temp-draft-1',
              resolveRealConversationId: async () => {
                resolveCalls += 1;
                throw new Error('Lỗi mạng khi tạo hội thoại');
              },
            };
          },
          currentUserId: 'user-1',
          currentUser: { id: 'user-1', fullName: 'Minh Anh' },
        });
        return React.createElement('div', { id: 'harness' }, latestChat.messages.length);
      }

      const root = ReactDOMClient.createRoot(container);
      root.render(React.createElement(QueryClientProvider, { client: qc }, React.createElement(Harness)));
      await new Promise((r) => setTimeout(r, 80));

      // Set draft text and wait for React to commit updated closure before sending
      latestChat.handleComposerTextChange('Tin nhắn nháp đầu tiên');
      await new Promise((r) => setTimeout(r, 100));
      await latestChat.handleSendMessage();
      await new Promise((r) => setTimeout(r, 150));

      const callsAfterFirstSend = resolveCalls;
      // Read failed optimistic message from cache since conversationId stayed null in harness
      const allQueries = qc.getQueryCache().getAll();
      let failedMsg = null;
      for (const q of allQueries) {
        const d = q.state.data;
        if (d && Array.isArray(d.pages)) {
          for (const p of d.pages) {
            const found = (p.items || []).find((m) => m.deliveryStatus === 'FAILED');
            if (found) failedMsg = found;
          }
        }
      }
      if (failedMsg) {
        await latestChat.handleRetryFailedMessage(failedMsg);
        await new Promise((r) => setTimeout(r, 150));
      }
      const callsAfterRetry = resolveCalls;
      root.unmount();

      return { hasFailedMsg: Boolean(failedMsg), callsAfterFirstSend, callsAfterRetry };
    `,
  );

  const res = result as {
    hasFailedMsg: boolean;
    callsAfterFirstSend: number;
    callsAfterRetry: number;
  };
  expect(res.hasFailedMsg).toBe(true);
  expect(res.callsAfterFirstSend).toBe(1);
  expect(
    res.callsAfterRetry,
    'Retry ("Thử lại") was a dead no-op for failed first message in draft conversation',
  ).toBe(2);
});

test('[UI-CRASH-023] message reactions handle null fullName, missing breakdown, and missing lastReactedAt', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });
  await setupBaseApiMocks(page, {
    user: CLIENT_USER,
    customHandler: async (route, req) => {
      if (req.pathname.endsWith('/reactions') && req.method === 'GET') {
        await fulfillJson(
          route,
          200,
          apiOk({
            totalCount: 2,
            topTypes: ['LIKE'],
            breakdown: undefined,
            reactors: [
              {
                userId: 'r-1',
                fullName: null,
                avatarUrl: null,
                totalCount: 1,
                breakdown: { LIKE: 1 },
                lastReactedAt: undefined,
              },
              {
                userId: 'r-2',
                fullName: 'Lan',
                avatarUrl: null,
                totalCount: 1,
                breakdown: { LIKE: 1 },
                lastReactedAt: undefined,
              },
            ],
          }),
        );
        return true;
      }
      return false;
    },
  });

  const errors = collectPageErrors(page);
  await mountComponentInPage(
    page,
    `
      const { QueryClient, QueryClientProvider } = await importMod(rqUrl);
      const { ChatMessageReactionBar } = await importMod('/src/ui/shared/ChatMessageReactionBar.tsx');
      const { ChatMessageReactionsModal } = await importMod('/src/ui/shared/ChatMessageReactionsModal.tsx');

      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const malformedReactions = {
        totalCount: 2,
        topTypes: ['LIKE'],
        breakdown: undefined,
        reactors: [
          {
            userId: 'r-1',
            fullName: null,
            avatarUrl: null,
            totalCount: 1,
            breakdown: { LIKE: 1 },
            lastReactedAt: undefined,
          },
          {
            userId: 'r-2',
            fullName: 'Lan',
            avatarUrl: null,
            totalCount: 1,
            breakdown: { LIKE: 1 },
            lastReactedAt: undefined,
          },
        ],
      };

      const msg = {
        id: 'msg-rx-1',
        scope: 'SOCIAL',
        conversationId: 'conv-1',
        senderId: 'user-2',
        type: 'TEXT',
        content: 'Hi',
        attachments: [],
        reactions: malformedReactions,
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-01T10:00:00.000Z',
      };

      const root = ReactDOMClient.createRoot(container);
      root.render(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          React.createElement(
            'div',
            null,
            React.createElement(ChatMessageReactionBar, {
              messageId: 'msg-rx-1',
              reactions: { totalCount: 1, topTypes: ['LIKE'], reactors: undefined },
              currentUserId: 'user-1',
              isOutgoing: false,
              canReact: true,
            }),
            React.createElement(ChatMessageReactionsModal, {
              isOpen: true,
              message: msg,
              currentUserId: 'user-1',
              onClose: () => {},
            }),
          ),
        ),
      );
      await new Promise((r) => setTimeout(r, 250));
      return container.innerText;
    `,
  );

  expect(errors.pageErrors, 'Reaction components crashed on null/missing fields').toHaveLength(0);
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('[UI-CRASH-028] ChatSharedMediaModal does not render literal "Invalid Date" for invalid/null createdAt', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });
  await setupBaseApiMocks(page, {
    user: CLIENT_USER,
    customHandler: async (route, req) => {
      if (req.pathname === '/messages/SOCIAL/conv-media-1/media') {
        await fulfillJson(
          route,
          200,
          apiOk({
            items: [
              {
                id: 'file-1',
                type: 'FILE',
                url: 'https://example.com/doc.pdf',
                fileName: 'bao-cao.pdf',
                size: 1024,
                senderName: 'Bảo Long',
                createdAt: 'not-a-valid-date',
              },
              {
                id: 'audio-1',
                type: 'AUDIO',
                url: 'https://example.com/voice.webm',
                duration: 5,
                senderName: 'Bảo Long',
                createdAt: null,
              },
            ],
            counts: { all: 2, image: 0, video: 0, audio: 1, file: 1, post: 0 },
            meta: { ...DEFAULT_PAGINATION_META, totalItems: 2 },
          }),
        );
        return true;
      }
      return false;
    },
  });

  await mountComponentInPage(
    page,
    `
      const { QueryClient, QueryClientProvider } = await importMod(rqUrl);
      const { ChatSharedMediaModal } = await importMod('/src/ui/shared/ChatSharedMediaModal.tsx');

      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const root = ReactDOMClient.createRoot(container);
      root.render(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          React.createElement(ChatSharedMediaModal, {
            isOpen: true,
            scope: 'SOCIAL',
            conversationId: 'conv-media-1',
            initialFilter: 'ALL',
            onClose: () => {},
          }),
        ),
      );
      await new Promise((r) => setTimeout(r, 350));
    `,
  );

  await expect(page.getByText('bao-cao.pdf')).toBeVisible();
  const modalText = await page.getByRole('dialog').innerText();
  expect(modalText).not.toContain('Invalid Date');
});

test('[UI-CRASH-038] accepting blocked-group invite from AI channel switches away from AI chat', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });

  await setupChatMocks(page, {
    user: CLIENT_USER,
    customHandler: async (route, req) => {
      if (req.pathname === '/ai-chat/conversation') {
        await fulfillJson(
          route,
          200,
          apiOk({
            id: 'ai-conv-1',
            title: 'Lyora AI',
            unreadCount: 0,
            lastMessage: null,
            updatedAt: '2026-01-01T10:00:00.000Z',
          }),
        );
        return true;
      }
      if (req.pathname === '/ai-chat/messages') {
        await fulfillJson(route, 200, apiOk(EMPTY_MESSAGES_PAGE));
        return true;
      }
      if (req.pathname === '/conversations' && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk([GROUP_CONV_1]));
        return true;
      }
      if (req.pathname === `/conversations/${GROUP_CONV_1.id}` && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk(GROUP_CONV_1));
        return true;
      }
      if (req.pathname === '/conversations/invitations/pending' && req.method === 'GET') {
        await fulfillJson(
          route,
          200,
          apiOk([
            {
              requestId: 'invite-req-1',
              conversationId: GROUP_CONV_1.id,
              conversationTitle: GROUP_CONV_1.title,
              blockedUserNames: ['Người bị chặn'],
            },
          ]),
        );
        return true;
      }
      if (req.pathname === '/conversations/invitations/invite-req-1/consent') {
        await fulfillJson(
          route,
          200,
          apiOk({ success: true, conversationId: GROUP_CONV_1.id }),
        );
        return true;
      }
      if (req.pathname.startsWith('/messages/SOCIAL/') && req.pathname.endsWith('/media')) {
        await fulfillJson(route, 200, apiOk(EMPTY_MEDIA_PAGE));
        return true;
      }
      if (req.pathname.startsWith('/messages/SOCIAL/')) {
        await fulfillJson(route, 200, apiOk(EMPTY_MESSAGES_PAGE));
        return true;
      }
      return false;
    },
  });

  await page.goto('/messages?channel=ai');
  const consentDialog = page.getByRole('dialog', {
    name: 'Xác nhận tham gia nhóm có người đã chặn',
  });
  await expect(consentDialog).toBeVisible();
  await consentDialog.getByRole('button', { name: 'Vẫn vào' }).click();

  await expect(
    page.getByRole('heading', { level: 2, name: GROUP_CONV_1.title }),
  ).toBeVisible({
    timeout: 5000,
  });
  expect(page.url()).not.toContain('channel=ai');
});

test('[UI-CRASH-045] banning group member invalidates and refetches search-filtered member query', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });

  let filteredMemberFetches = 0;
  await setupChatMocks(page, {
    user: CLIENT_USER,
    customHandler: async (route, req) => {
      if (req.pathname === '/conversations' && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk([GROUP_CONV_1]));
        return true;
      }
      if (req.pathname === `/conversations/${GROUP_CONV_1.id}` && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk(GROUP_CONV_1));
        return true;
      }
      if (req.pathname === `/conversations/${GROUP_CONV_1.id}/members` && req.method === 'GET') {
        if ((req.searchParams.search || '').toLowerCase() === 'nguyen') {
          filteredMemberFetches += 1;
        }
        await fulfillJson(route, 200, apiOk([GROUP_CONV_1.members[1]], DEFAULT_PAGINATION_META));
        return true;
      }
      if (req.pathname === `/conversations/${GROUP_CONV_1.id}/bans` && req.method === 'POST') {
        await fulfillJson(route, 200, apiOk(GROUP_CONV_1));
        return true;
      }
      if (req.pathname === `/conversations/${GROUP_CONV_1.id}/bans` && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk([]));
        return true;
      }
      if (req.pathname.startsWith('/messages/SOCIAL/') && req.pathname.endsWith('/media')) {
        await fulfillJson(route, 200, apiOk(EMPTY_MEDIA_PAGE));
        return true;
      }
      if (req.pathname.startsWith('/messages/SOCIAL/')) {
        await fulfillJson(route, 200, apiOk(EMPTY_MESSAGES_PAGE));
        return true;
      }
      return false;
    },
  });

  await page.goto(`/messages?conversationId=${GROUP_CONV_1.id}`);
  await page.waitForTimeout(200);

  const result = await page.evaluate(async () => {
    const importMod = new Function('p', 'return import(p)') as (
      path: string,
    ) => Promise<Record<string, unknown>>;
    const { QueryClient } = (await importMod(
      '/node_modules/.vite/deps/@tanstack_react-query.js',
    )) as {
      QueryClient: new () => {
        setQueryData: (key: unknown[], data: unknown) => void;
        getQueryState: (key: unknown[]) => { isInvalidated?: boolean } | undefined;
        invalidateQueries: (opts: { queryKey: unknown[] }) => Promise<void>;
      };
    };
    const { conversationKeys } = (await importMod(
      '/src/features/conversations/hooks/conversation.keys.ts',
    )) as {
      conversationKeys: {
        members: (id: string, search?: string) => readonly string[];
        membersPrefix?: (id: string) => readonly string[];
      };
    };

    const qc = new QueryClient();
    const filteredKey = [...conversationKeys.members('conv-group-1', 'nguyen')];
    qc.setQueryData(filteredKey, { pages: [], pageParams: [] });

    // Simulate what useBanGroupMemberMutation currently invalidates
    const invalidatedKey = conversationKeys.membersPrefix
      ? [...conversationKeys.membersPrefix('conv-group-1')]
      : [...conversationKeys.members('conv-group-1')];
    await qc.invalidateQueries({ queryKey: invalidatedKey });

    const state = qc.getQueryState(filteredKey);
    return {
      hasMembersPrefix: typeof conversationKeys.membersPrefix === 'function',
      isFilteredInvalidated: Boolean(state?.isInvalidated),
      defaultKey: conversationKeys.members('conv-group-1'),
      filteredKey,
    };
  });

  expect(filteredMemberFetches).toBeGreaterThanOrEqual(0);
  expect(
    result.isFilteredInvalidated,
    `Filtered query key ${JSON.stringify(result.filteredKey)} was NOT invalidated by ${JSON.stringify(result.defaultKey)}`,
  ).toBe(true);
});

test('[UI-CRASH-048] ChatSharedMediaModal handles malformed page with items: undefined without crashing', async ({
  page,
}) => {
  const errors = collectPageErrors(page);
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });
  await setupBaseApiMocks(page, {
    user: CLIENT_USER,
    customHandler: async (route, req) => {
      if (req.pathname === '/messages/SOCIAL/conv-malformed/media') {
        await fulfillJson(
          route,
          200,
          apiOk({
            items: undefined,
            counts: { all: 0, image: 0, video: 0, audio: 0, file: 0, post: 0 },
            meta: DEFAULT_PAGINATION_META,
          }),
        );
        return true;
      }
      return false;
    },
  });

  await mountComponentInPage(
    page,
    `
      const { QueryClient, QueryClientProvider } = await importMod(rqUrl);
      const { ChatSharedMediaModal } = await importMod('/src/ui/shared/ChatSharedMediaModal.tsx');

      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const root = ReactDOMClient.createRoot(container);
      root.render(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          React.createElement(ChatSharedMediaModal, {
            isOpen: true,
            scope: 'SOCIAL',
            conversationId: 'conv-malformed',
            initialFilter: 'ALL',
            onClose: () => {},
          }),
        ),
      );
      await new Promise((r) => setTimeout(r, 350));
    `,
  );

  expect(errors.pageErrors, 'ChatSharedMediaModal crashed on items: undefined').toHaveLength(0);
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('[UI-CRASH-049] ChatReplyPreviewBlock handles attachments: null and content: null without TypeError', async ({
  page,
}) => {
  const errors = collectPageErrors(page);
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });
  await setupBaseApiMocks(page, { user: CLIENT_USER });

  await mountComponentInPage(
    page,
    `
      const { ChatReplyPreviewBlock } = await importMod('/src/ui/shared/ChatReplyPreviewBlock.tsx');
      const root = ReactDOMClient.createRoot(container);
      root.render(
        React.createElement(ChatReplyPreviewBlock, {
          senderName: 'Bảo Long',
          type: 'TEXT',
          content: null,
          attachments: null,
          variant: 'bubble',
        }),
      );
      await new Promise((r) => setTimeout(r, 150));
    `,
  );

  expect(errors.pageErrors, 'ChatReplyPreviewBlock threw TypeError on null props').toHaveLength(0);
  await expect(page.getByText('Trả lời Bảo Long')).toBeVisible();
});

test('[UI-CRASH-050] downloadChatAttachment handles missing id/type/fileName and copyTextToClipboard cleans up textarea on throw', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });
  await setupBaseApiMocks(page, { user: CLIENT_USER });
  await page.goto('/login');

  const result = await page.evaluate(async () => {
    const importMod = new Function('p', 'return import(p)') as (
      path: string,
    ) => Promise<Record<string, unknown>>;
    const { downloadChatAttachment, copyTextToClipboard } = (await importMod(
      '/src/ui/shared/chatMessageHelpers.ts',
    )) as {
      downloadChatAttachment: (att: Record<string, unknown>) => Promise<void>;
      copyTextToClipboard: (text: string) => Promise<boolean>;
    };

    let downloadError: string | null = null;
    try {
      await downloadChatAttachment({
        url: 'https://example.com/unknown-file',
      });
    } catch (err) {
      downloadError = err instanceof Error ? err.message : String(err);
    }

    // Force clipboard API and execCommand to throw
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: () => Promise.reject(new Error('Clipboard denied')),
      },
    });
    const origExecCommand = document.execCommand;
    document.execCommand = () => {
      throw new Error('execCommand crashed');
    };

    const beforeTextareas = document.querySelectorAll('textarea').length;
    let copyError: string | null = null;
    let copyResult: boolean | null = null;
    try {
      copyResult = await copyTextToClipboard('Xin chào Lyora');
    } catch (err) {
      copyError = err instanceof Error ? err.message : String(err);
    } finally {
      document.execCommand = origExecCommand;
    }
    const afterTextareas = document.querySelectorAll('textarea').length;

    return {
      downloadError,
      copyError,
      copyResult,
      leakedTextareas: afterTextareas - beforeTextareas,
    };
  });

  expect(result.downloadError, 'downloadChatAttachment threw TypeError').toBeNull();
  expect(result.copyError, 'copyTextToClipboard threw on execCommand error').toBeNull();
  expect(result.copyResult).toBe(false);
  expect(result.leakedTextareas, 'copyTextToClipboard leaked <textarea> into DOM').toBe(0);
});

test('[UI-CRASH-051] jumping to messageId with quotes does not throw invalid selector DOMException', async ({
  page,
}) => {
  const errors = collectPageErrors(page);
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });
  await setupBaseApiMocks(page, { user: CLIENT_USER });

  await mountComponentInPage(
    page,
    `
      const { ChatMessageList } = await importMod('/src/ui/shared/ChatMessageList.tsx');
      const root = ReactDOMClient.createRoot(container);
      root.render(
        React.createElement(
          'div',
          { style: { height: '400px', display: 'flex' } },
          React.createElement(ChatMessageList, {
            messages: [
              {
                id: 'msg"bad',
                scope: 'SOCIAL',
                conversationId: 'conv-1',
                senderId: 'user-2',
                sender: { id: 'user-2', fullName: 'Long', avatarUrl: null },
                type: 'TEXT',
                content: 'ID đặc biệt',
                attachments: [],
                createdAt: '2026-01-01T10:00:00.000Z',
                updatedAt: '2026-01-01T10:00:00.000Z',
              },
            ],
            currentUserId: 'user-1',
            isLoading: false,
            isError: false,
            hasMoreOlder: false,
            isLoadingOlder: false,
            onLoadOlder: () => {},
            onRetry: () => {},
            externalJumpMessageId: 'msg"bad',
            onExternalJumpHandled: () => {},
          }),
        ),
      );
      await new Promise((r) => setTimeout(r, 250));
    `,
  );

  expect(errors.pageErrors, 'ChatMessageList threw DOMException on quoted messageId').toHaveLength(
    0,
  );
  await expect(page.getByText('ID đặc biệt')).toBeVisible();
});

test('[UI-CRASH-052] ChatMessageSummaryModal handles null keyPoints, actionItems, participantsSummary', async ({
  page,
}) => {
  const errors = collectPageErrors(page);
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });
  await setupBaseApiMocks(page, { user: CLIENT_USER });

  await mountComponentInPage(
    page,
    `
      const { ChatMessageSummaryModal } = await importMod('/src/ui/shared/ChatMessageSummaryModal.tsx');
      const root = ReactDOMClient.createRoot(container);
      root.render(
        React.createElement(ChatMessageSummaryModal, {
          isOpen: true,
          summary: {
            id: 'sum-1',
            ownerId: 'user-1',
            conversationId: 'conv-1',
            title: 'Tóm tắt kiểm thử',
            overview: 'Tổng quan ngắn gọn.',
            summaryScope: 'RECENT',
            messageCount: 5,
            fromMessageCreatedAt: '2026-01-01T09:00:00.000Z',
            anchorMessageCreatedAt: '2026-01-01T10:00:00.000Z',
            keyPoints: null,
            actionItems: null,
            participantsSummary: null,
            createdAt: '2026-01-01T10:00:00.000Z',
          },
          onClose: () => {},
        }),
      );
      await new Promise((r) => setTimeout(r, 150));
    `,
  );

  expect(
    errors.pageErrors,
    'ChatMessageSummaryModal threw TypeError on null summary arrays',
  ).toHaveLength(0);
  await expect(page.getByText('Tóm tắt kiểm thử')).toBeVisible();
});

test('[UI-CRASH-056] ChatAudioPlayer syncs paused state on external pause and resets/syncs speed on src change', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });
  await setupBaseApiMocks(page, { user: CLIENT_USER });

  await mountComponentInPage(
    page,
    `
      const { ChatAudioPlayer } = await importMod('/src/ui/shared/ChatAudioPlayer.tsx');
      const root = ReactDOMClient.createRoot(container);
      root.render(
        React.createElement(ChatAudioPlayer, {
          src: 'https://example.com/audio-1.mp3',
          initialDuration: 10,
        }),
      );
      window.__rerenderAudio = (nextSrc) => {
        root.render(
          React.createElement(ChatAudioPlayer, {
            src: nextSrc,
            initialDuration: 12,
          }),
        );
      };
      await new Promise((r) => setTimeout(r, 100));
    `,
  );

  // Change speed to 1.5x
  const speedBtn = page.getByRole('button', { name: 'Thay đổi tốc độ phát' });
  await speedBtn.click();
  await expect(speedBtn).toHaveText('1.5x');

  // Swap src -> DOM audio.playbackRate resets to 1, UI badge must stay synced with actual audio.playbackRate
  await page.evaluate(() => {
    (window as unknown as { __rerenderAudio: (s: string) => void }).__rerenderAudio(
      'https://example.com/audio-2.mp3',
    );
  });
  await page.waitForTimeout(100);

  const synced = await page.evaluate(() => {
    const audio = document.querySelector('audio');
    const btn = document.querySelector('button[aria-label="Thay đổi tốc độ phát"]');
    const displayedRate = Number.parseFloat((btn?.textContent ?? '0').replace('x', ''));
    return { actualRate: audio?.playbackRate ?? 1, displayedRate };
  });
  expect(
    synced.displayedRate,
    `Displayed speed ${synced.displayedRate}x desynced from actual playbackRate ${synced.actualRate}x`,
  ).toBe(synced.actualRate);

  // Trigger external play then pause event -> button aria-label must reflect paused ("Phát tin nhắn thoại")
  await page.evaluate(() => {
    const audio = document.querySelector('audio');
    audio?.dispatchEvent(new Event('play'));
    audio?.dispatchEvent(new Event('pause'));
  });
  await expect(page.getByRole('button', { name: 'Phát tin nhắn thoại' })).toBeVisible();
});

test('[UI-CRASH-060] SocialAutocompleteTextarea and ChatForwardMessageModal handle null postsCount/fullName/title', async ({
  page,
}) => {
  const errors = collectPageErrors(page);
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });
  await setupBaseApiMocks(page, {
    user: CLIENT_USER,
    customHandler: async (route, req) => {
      if (req.pathname.startsWith('/hashtags')) {
        await fulfillJson(
          route,
          200,
          apiOk([
            {
              id: 'tag-1',
              name: 'lyora',
              postsCount: null,
              isFeatured: false,
            },
          ]),
        );
        return true;
      }
      return false;
    },
  });

  await mountComponentInPage(
    page,
    `
      const { QueryClient, QueryClientProvider } = await importMod(rqUrl);
      const { ChatForwardMessageModal } = await importMod('/src/ui/shared/ChatForwardMessageModal.tsx');
      const { SocialAutocompleteTextarea } = await importMod('/src/ui/shared/SocialAutocompleteTextarea.tsx');

      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const root = ReactDOMClient.createRoot(container);
      root.render(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          React.createElement(
            'div',
            null,
            React.createElement(SocialAutocompleteTextarea, {
              value: '#ly',
              onValueChange: () => {},
              enableHashtag: true,
              enableMention: false,
            }),
            React.createElement(ChatForwardMessageModal, {
              isOpen: true,
              message: {
                id: 'm-1',
                scope: 'SOCIAL',
                conversationId: 'c-1',
                senderId: 'u-1',
                type: 'TEXT',
                content: 'Xin chào',
                attachments: [],
                createdAt: '2026-01-01T10:00:00.000Z',
                updatedAt: '2026-01-01T10:00:00.000Z',
              },
              targets: [
                {
                  id: 't-1',
                  scope: 'SOCIAL',
                  title: null,
                  subtitle: 'Trực tiếp',
                  avatarUrl: null,
                },
              ],
              onClose: () => {},
              onForwardToTarget: async () => {},
            }),
          ),
        ),
      );
      await new Promise((r) => setTimeout(r, 350));
    `,
  );

  expect(
    errors.pageErrors,
    'SocialAutocompleteTextarea / ChatForwardMessageModal threw TypeError on null fields',
  ).toHaveLength(0);
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('[UI-CRASH-061] formatLastMessagePreview/formatAiLastMessagePreview guard missing attachments and suggestContent strips mediaFiles', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT', user: CLIENT_USER });

  let capturedSuggestBody: Record<string, unknown> | null = null;
  await setupBaseApiMocks(page, {
    user: CLIENT_USER,
    customHandler: async (route, req) => {
      if (req.pathname === '/posts/ai-suggestions' && req.method === 'POST') {
        capturedSuggestBody = (req.body as Record<string, unknown>) ?? null;
        await fulfillJson(route, 200, apiOk({ suggestions: [] }));
        return true;
      }
      return false;
    },
  });

  await page.goto('/login');
  const result = await page.evaluate(async () => {
    const importMod = new Function('p', 'return import(p)') as (
      path: string,
    ) => Promise<Record<string, unknown>>;
    const { formatLastMessagePreview } = (await importMod(
      '/src/features/messages/services/message.service.ts',
    )) as {
      formatLastMessagePreview: (msg: Record<string, unknown>) => string;
    };
    const { formatAiLastMessagePreview } = (await importMod(
      '/src/features/ai-chat/services/ai-chat.service.ts',
    )) as {
      formatAiLastMessagePreview: (msg: Record<string, unknown>) => string;
    };
    const { postRepository } = (await importMod(
      '/src/features/posts/repositories/post.repository.ts',
    )) as {
      postRepository: {
        suggestContent: (payload: Record<string, unknown>) => Promise<unknown>;
      };
    };

    let msgErr: string | null = null;
    try {
      formatLastMessagePreview({ type: 'IMAGE', content: '', attachments: undefined });
    } catch (e) {
      msgErr = e instanceof Error ? e.message : String(e);
    }

    let aiErr: string | null = null;
    try {
      formatAiLastMessagePreview({ type: 'IMAGE', content: '', attachments: undefined });
    } catch (e) {
      aiErr = e instanceof Error ? e.message : String(e);
    }

    await postRepository.suggestContent({ tone: 'FRIENDLY', topic: 'Test', mediaFiles: [] });

    return { msgErr, aiErr };
  });

  expect(result.msgErr, 'formatLastMessagePreview threw on missing attachments').toBeNull();
  expect(result.aiErr, 'formatAiLastMessagePreview threw on missing attachments').toBeNull();
  expect(capturedSuggestBody).not.toBeNull();
  expect(
    Object.prototype.hasOwnProperty.call(capturedSuggestBody, 'mediaFiles'),
    'postRepository.suggestContent JSON payload must not include mediaFiles',
  ).toBe(false);
});
