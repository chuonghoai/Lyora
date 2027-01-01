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

const NOW = '2026-10-01T09:00:00.000Z';

const MOCK_CONTENT_LIMITS = {
  postMaxFiles: 10,
  postMaxFileSizeMb: 20,
  messageMaxFiles: 10,
  messageMaxFileSizeMb: 20,
  profileImageMaxSizeMb: 10,
  groupImageMaxSizeMb: 10,
  postMaxCharacters: 5000,
  commentMaxCharacters: 2000,
  messageMaxCharacters: 2000,
};

const MOCK_ADMIN_AUTHOR = {
  id: 'user-author-1',
  fullName: 'Nguyễn Văn An',
  email: 'an@lyora.test',
  avatarUrl: null,
  role: 'CLIENT' as const,
};

const MOCK_AI_INFRA = {
  provider: 'gemini',
  isApiKeyConfigured: true,
  primaryModel: 'gemini-2.5-flash',
  fallbackModel: 'gemini-2.0-flash',
  requestTimeoutMs: 15000,
  chatStreamTimeoutMs: 30000,
};

const MOCK_AI_OVERVIEW = {
  range: '7d',
  generatedAt: NOW,
  infrastructure: MOCK_AI_INFRA,
  activeFeaturesCount: 5,
  totalFeaturesCount: 5,
  feedRankingEnabled: true,
  topFinding: 'Hệ thống AI hoạt động ổn định trong 7 ngày qua.',
  kpis: {
    totalCalls: 120,
    previousPeriodCalls: 100,
    callsChangePct: 20,
    successCalls: 118,
    errorCalls: 2,
    fallbackCalls: 1,
    successRatePct: 98.3,
    fallbackRatePct: 0.8,
    avgLatencyMs: 420,
    p95LatencyMs: 850,
    previousAvgLatencyMs: 450,
    totalTokens: 12500,
    activeAiUsers: 24,
  },
  queues: {
    pendingAiReviewsCount: 1,
    pendingTaggingPostsCount: 2,
    failedTaggingPostsCount: 0,
  },
  featureStatuses: [
    {
      feature: 'AI_CHAT',
      enabled: true,
      callsInRange: 60,
      successRatePct: 98,
      avgLatencyMs: 400,
    },
    {
      feature: 'POST_MODERATION',
      enabled: true,
      callsInRange: 60,
      successRatePct: 99,
      avgLatencyMs: 440,
    },
  ],
};

function makeAnalyticsPayload(featureKey = 'AI_CHAT') {
  return {
    range: '7d',
    featureFilter: 'ALL',
    generatedAt: NOW,
    dailySeries: [
      {
        date: '2026-10-01',
        totalCalls: 10,
        successCalls: 10,
        errorCalls: 0,
        fallbackCalls: 0,
        avgLatencyMs: 300,
        byFeature: {
          AI_CHAT: 5,
          POST_MODERATION: 5,
          POST_SUGGESTION: 0,
          POST_TAGGING: 0,
          MESSAGE_SUMMARY: 0,
        },
      },
    ],
    featureBreakdown: [
      {
        feature: featureKey,
        totalCalls: 10,
        successCalls: 10,
        errorCalls: 0,
        fallbackCalls: 0,
        successRatePct: 100,
        avgLatencyMs: 300,
        uniqueUsers: 4,
        sharePct: 100,
      },
    ],
    chatAnalytics: {
      totalConversations: 2,
      userMessagesCount: 5,
      assistantMessagesCount: 5,
      byRole: [{ role: 'CLIENT', count: 5, sharePct: 100 }],
      byMessageType: [{ type: 'TEXT', count: 5, sharePct: 100 }],
      byStatus: [{ status: 'COMPLETED', count: 5, sharePct: 100 }],
      avgLatencyMs: 300,
    },
    suggestionAnalytics: {
      totalCalls: 0,
      successCalls: 0,
      quotaBlockedCalls: 0,
      withMediaCount: 0,
      withMediaPct: null,
      byTone: [],
    },
    taggingAnalytics: {
      totalActivePosts: 5,
      statusCounts: { DONE: 3, PENDING: 2, SKIPPED: 0, FAILED: 0 },
      coveragePct: 60,
      topTopics: [],
      hiddenFeedbackCount: 0,
      batchRunsCount: 1,
      avgBatchLatencyMs: 500,
    },
  };
}

function makeReportStatistics() {
  return {
    pendingPostCases: 1,
    pendingUserCases: 1,
    pendingAccountAppeals: 1,
    pendingReports: 2,
    resolvedLast7Days: 3,
  };
}

function makePostStats() {
  return {
    totalPosts: 10,
    activePosts: 8,
    hiddenPosts: 2,
    pendingAppealsCount: 1,
    pendingAiReviewsCount: 1,
    postsToday: 1,
    postsThisMonth: 5,
    withMediaCount: 3,
    adminPostsCount: 2,
    visibilityBreakdown: {
      PUBLIC: 6,
      FRIENDS: 3,
      PRIVATE: 1,
    },
  };
}

function makeSupportConversation(id: string) {
  const clientUser = {
    id: 'client-1',
    fullName: 'Nguyễn Văn An',
    email: 'an@lyora.test',
    avatarUrl: null,
    role: 'CLIENT',
    isOnline: true,
  };
  const adminUser = {
    id: 'mock-admin-id-001',
    fullName: 'Quản trị viên Lyora',
    email: 'admin@lyora.test',
    avatarUrl: null,
    role: 'ADMIN',
    isOnline: true,
  };
  return {
    id,
    type: 'SUPPORT',
    subject: 'Hỗ trợ người dùng An',
    avatarUrl: null,
    status: 'OPEN',
    clientId: 'client-1',
    relatedEntityType: null,
    relatedEntityId: null,
    createdBy: 'client-1',
    primaryAdminId: 'mock-admin-id-001',
    closedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    client: clientUser,
    primaryAdmin: adminUser,
    members: [
      {
        id: 'part-1',
        userId: 'client-1',
        role: 'CLIENT',
        joinedAt: NOW,
        leftAt: null,
        isActive: true,
        user: clientUser,
      },
      {
        id: 'part-2',
        userId: 'mock-admin-id-001',
        role: 'ADMIN',
        joinedAt: NOW,
        leftAt: null,
        isActive: true,
        user: adminUser,
      },
    ],
    requestId: null,
    activeRequestCount: 1,
    totalRequestCount: 1,
    canSendMessage: true,
    isLocked: false,
    lockReason: null,
    lastMessage: null,
    histories: [],
    request: null,
    requests: [],
    mediaItems: [],
  };
}

test.describe('Admin Portal Regression & Crash Audit', () => {
  test('[UI-CRASH-013] restore confirmation modal stays visible and clickable above Top Layer appeal history dialog', async ({
    page,
  }) => {
    await seedAuthStorage(page, { role: 'ADMIN' });
    let restoreCalls = 0;

    await setupBaseApiMocks(page, {
      role: 'ADMIN',
      customHandler: async (route, req) => {
        if (req.pathname === '/system/content-limits' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(MOCK_CONTENT_LIMITS));
          return true;
        }
        if (req.pathname === '/admin/posts/statistics' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(makePostStats()));
          return true;
        }
        if (req.pathname === '/admin/posts/appeals' && req.method === 'GET') {
          await fulfillJson(
            route,
            200,
            apiOk(
              [
                {
                  id: 'appeal-round-2',
                  postId: 'post-appeal-1',
                  post: {
                    id: 'post-appeal-1',
                    content: 'Bài viết cần xem xét khiếu nại',
                    visibility: 'PUBLIC',
                    media: [],
                    moderationStatus: 'HIDDEN',
                    moderationReason: 'Nội dung cần kiểm duyệt lại',
                    moderatedAt: NOW,
                    createdAt: NOW,
                  },
                  appellant: MOCK_ADMIN_AUTHOR,
                  reasonCategory: 'Nhầm lẫn kiểm duyệt',
                  reasonDetail: 'Tôi không vi phạm quy định cộng đồng.',
                  status: 'PENDING',
                  adminEvidence: null,
                  resolvedAt: null,
                  resolvedBy: null,
                  totalAppealsCount: 2,
                  hasEvidence: true,
                  recentAppeals: [
                    {
                      id: 'appeal-round-2',
                      reasonCategory: 'Nhầm lẫn kiểm duyệt',
                      reasonDetail: 'Tôi không vi phạm quy định cộng đồng.',
                      status: 'PENDING',
                      adminEvidence: null,
                      resolvedAt: null,
                      createdAt: NOW,
                    },
                  ],
                  createdAt: NOW,
                  updatedAt: NOW,
                },
              ],
              { ...DEFAULT_PAGINATION_META, totalItems: 1 },
            ),
          );
          return true;
        }
        if (req.pathname === '/admin/posts/post-appeal-1/appeals' && req.method === 'GET') {
          await fulfillJson(
            route,
            200,
            apiOk(
              [
                {
                  id: 'appeal-round-2',
                  postId: 'post-appeal-1',
                  roundNumber: 2,
                  appellant: MOCK_ADMIN_AUTHOR,
                  reasonCategory: 'Nhầm lẫn kiểm duyệt',
                  reasonDetail: 'Mong quản trị viên kiểm tra lại lần 2.',
                  status: 'PENDING',
                  adminEvidence: null,
                  resolvedAt: null,
                  resolvedBy: null,
                  createdAt: NOW,
                  updatedAt: NOW,
                },
                {
                  id: 'appeal-round-1',
                  postId: 'post-appeal-1',
                  roundNumber: 1,
                  appellant: MOCK_ADMIN_AUTHOR,
                  reasonCategory: 'Giải trình',
                  reasonDetail: 'Khiếu nại lần 1.',
                  status: 'REJECTED',
                  adminEvidence: 'Minh chứng vòng 1.',
                  resolvedAt: NOW,
                  resolvedBy: { id: 'mock-admin-id-001', fullName: 'Quản trị viên Lyora', email: 'admin@lyora.test' },
                  createdAt: NOW,
                  updatedAt: NOW,
                },
              ],
              { ...DEFAULT_PAGINATION_META, totalItems: 2 },
            ),
          );
          return true;
        }
        if (req.pathname === '/admin/posts/appeals/appeal-round-2/restore' && req.method === 'PATCH') {
          restoreCalls += 1;
          await fulfillJson(route, 200, apiOk({ id: 'appeal-round-2', postId: 'post-appeal-1', status: 'RESTORED' }));
          return true;
        }
        return false;
      },
    });

    await page.goto('/admin/posts?tab=appeals');
    await page.getByRole('button', { name: 'Xem lịch sử khiếu nại (2)' }).click();

    const historyDialog = page.locator('dialog[open]');
    await expect(historyDialog).toBeVisible();

    await historyDialog.getByRole('button', { name: 'Khôi phục bài viết' }).click();

    const confirmBtn = page.getByRole('button', { name: 'Xác nhận khôi phục' });
    await expect(confirmBtn).toBeVisible();

    // Ensure confirm button is actually topmost at its center (not inert behind Top Layer <dialog>).
    const isTopmost = await confirmBtn.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return Boolean(hit && (hit === el || el.contains(hit)));
    });
    expect(isTopmost).toBe(true);

    await confirmBtn.click({ timeout: 3000 });
    await expect.poll(() => restoreCalls).toBe(1);
  });

  test('[UI-CRASH-014] mark all admin notifications read handles 500 without unhandledrejection and shows error feedback', async ({
    page,
  }) => {
    const adminUser = await seedAuthStorage(page, { role: 'ADMIN' });
    const errors = collectPageErrors(page);

    await setupBaseApiMocks(page, {
      role: 'ADMIN',
      user: adminUser,
      customHandler: async (route, req) => {
        if (req.pathname === '/auth/refresh' && req.method === 'POST') {
          await fulfillJson(
            route,
            200,
            apiOk({
              accessToken: 'mock-access-token-admin-refreshed',
              refreshToken: 'mock-refresh-token-admin-refreshed',
              user: adminUser,
            }),
          );
          return true;
        }
        if (req.pathname === '/system/content-limits' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(MOCK_CONTENT_LIMITS));
          return true;
        }
        if (req.pathname === '/admin/reports/statistics' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(makeReportStatistics()));
          return true;
        }
        if (req.pathname === '/admin/reports' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk([], { ...DEFAULT_PAGINATION_META, totalItems: 0 }));
          return true;
        }
        if (req.pathname === '/notifications' && req.method === 'GET') {
          await fulfillJson(
            route,
            200,
            apiOk([
              {
                id: 'notif-1',
                type: 'SYSTEM_ANNOUNCEMENT',
                title: 'Thông báo kiểm thử',
                message: 'Nội dung chưa đọc để kiểm thử lỗi đánh dấu đã đọc.',
                isRead: false,
                createdAt: NOW,
                actor: null,
                metadata: {},
              },
            ]),
          );
          return true;
        }
        if (req.pathname === '/notifications/read-all' && req.method === 'PATCH') {
          await fulfillJson(route, 500, apiErr(500, 'Không thể đánh dấu tất cả thông báo đã đọc'));
          return true;
        }
        return false;
      },
    });

    await page.goto('/admin/reports');
    await page.waitForLoadState('networkidle');

    const bellBtn = page.getByRole('button', { name: 'Thông báo quản trị' });
    await expect(bellBtn).toBeVisible();
    await bellBtn.click();

    const popover = page.getByRole('region', { name: 'Danh sách thông báo quản trị' });
    await expect(popover).toBeVisible();

    const markAllBtn = popover.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' });
    await expect(markAllBtn).toBeVisible();

    const readAllResp = page.waitForResponse(
      (res) => res.url().includes('/notifications/read-all') && res.request().method() === 'PATCH',
    );
    await markAllBtn.dispatchEvent('click');
    await readAllResp;

    await page.waitForTimeout(500);

    expect(errors.unhandledRejections).toEqual([]);
    const errorFeedback = page.getByText(/Không thể đánh dấu|không thể đánh dấu|thất bại/i).first();
    await expect(errorFeedback).toBeVisible();
  });

  test('[UI-CRASH-021] ai-reviews deep link forwards reviewId query parameter to API request', async ({
    page,
  }) => {
    await seedAuthStorage(page, { role: 'ADMIN' });
    const mocks = await setupBaseApiMocks(page, {
      role: 'ADMIN',
      customHandler: async (route, req) => {
        if (req.pathname === '/system/content-limits' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(MOCK_CONTENT_LIMITS));
          return true;
        }
        if (req.pathname === '/admin/posts/statistics' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(makePostStats()));
          return true;
        }
        if (req.pathname === '/admin/posts/moderation-reviews' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk([], { ...DEFAULT_PAGINATION_META, totalItems: 0 }));
          return true;
        }
        return false;
      },
    });

    await page.goto('/admin/posts?tab=ai-reviews&reviewId=rev-123');

    await expect
      .poll(() => mocks.getRequests('/admin/posts/moderation-reviews').length)
      .toBeGreaterThan(0);

    const req = mocks.getRequests('/admin/posts/moderation-reviews')[0];
    expect(req.searchParams.reviewId).toBe('rev-123');
  });

  test('[UI-CRASH-040] admin AI settings shows error state and retry when /admin/ai/settings fails while overview succeeds', async ({
    page,
  }) => {
    await seedAuthStorage(page, { role: 'ADMIN' });

    await setupBaseApiMocks(page, {
      role: 'ADMIN',
      customHandler: async (route, req) => {
        if (req.pathname === '/admin/ai/overview' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(MOCK_AI_OVERVIEW));
          return true;
        }
        if (req.pathname === '/admin/ai/settings' && req.method === 'GET') {
          await fulfillJson(route, 500, apiErr(500, 'Không thể tải cấu hình AI'));
          return true;
        }
        return false;
      },
    });

    await page.goto('/admin/ai');

    const errorHeading = page.getByText(/Không thể tải.*cấu hình|Không thể tải.*cài đặt/i).first();
    await expect(errorHeading).toBeVisible();
    await expect(page.getByRole('button', { name: /Thử lại/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Lưu cấu hình' })).toHaveCount(0);
  });

  test('[UI-CRASH-041] admin messages mark-read does not loop repeatedly on stale unread-summary race or 500', async ({
    page,
  }) => {
    await seedAuthStorage(page, { role: 'ADMIN' });
    const errors = collectPageErrors(page);
    let markReadCalls = 0;

    await setupBaseApiMocks(page, {
      role: 'ADMIN',
      customHandler: async (route, req) => {
        if (req.pathname === '/admin/support/conversations' && req.method === 'GET') {
          await fulfillJson(
            route,
            200,
            apiOk([makeSupportConversation('conv-1')], {
              ...DEFAULT_PAGINATION_META,
              totalItems: 1,
            }),
          );
          return true;
        }
        if (req.pathname === '/admin/support/conversations/conv-1' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(makeSupportConversation('conv-1')));
          return true;
        }
        if (req.pathname === '/messages/SUPPORT/conv-1' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk({ items: [], hasMore: false, nextCursor: null }));
          return true;
        }
        if (req.pathname === '/messages/unread-summary' && req.method === 'GET') {
          await fulfillJson(
            route,
            200,
            apiOk({
              total: 2,
              socialTotal: 0,
              direct: 0,
              group: 0,
              supportClient: 2,
              supportAdmin: 0,
              byConversation: { 'SUPPORT:conv-1': 2 },
            }),
          );
          return true;
        }
        if (req.pathname === '/messages/SUPPORT/conv-1/read' && req.method === 'POST') {
          markReadCalls += 1;
          // Simulate unread-summary lag/race where backend still reports unread=2 after mark-read.
          // Without a per-(conversationId, unreadCount) guard, useEffect keeps firing mark-read.
          await fulfillJson(route, 200, apiOk({ scope: 'SUPPORT', conversationId: 'conv-1', readAt: NOW }));
          return true;
        }
        return false;
      },
    });

    await page.goto('/admin/messages?conversationId=conv-1');

    await expect.poll(() => markReadCalls, { timeout: 5000 }).toBeGreaterThan(0);
    await page.waitForTimeout(2000);
    await expect(page.getByText('Unexpected Application Error!')).toHaveCount(0);
    expect(errors.pageErrors, `Unexpected page errors: ${errors.pageErrors.map((e) => e.message).join('; ')}`).toEqual([]);
    expect(markReadCalls, `Expected <= 2 mark-read calls, got ${markReadCalls}`).toBeLessThanOrEqual(2);
  });

  test('[UI-CRASH-042] ai-reviews lightbox only includes visual media when post contains AUDIO and IMAGE', async ({
    page,
  }) => {
    await seedAuthStorage(page, { role: 'ADMIN' });
    const audioUrl = 'https://example.com/sample-clip.mp3';
    const imageUrl = 'https://example.com/sample-photo.png';

    await setupBaseApiMocks(page, {
      role: 'ADMIN',
      customHandler: async (route, req) => {
        if (req.pathname === '/system/content-limits' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(MOCK_CONTENT_LIMITS));
          return true;
        }
        if (req.pathname === '/admin/posts/statistics' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(makePostStats()));
          return true;
        }
        if (req.pathname === '/admin/posts/moderation-reviews' && req.method === 'GET') {
          await fulfillJson(
            route,
            200,
            apiOk(
              [
                {
                  id: 'rev-media-1',
                  actionType: 'CREATE',
                  targetPostId: null,
                  targetPostPreview: null,
                  publishedPostId: null,
                  author: MOCK_ADMIN_AUTHOR,
                  content: 'Bài viết có âm thanh và ảnh',
                  visibility: 'PUBLIC',
                  media: [
                    {
                      id: 'media-audio-1',
                      type: 'AUDIO',
                      url: audioUrl,
                      fileName: 'sample-clip.mp3',
                    },
                    {
                      id: 'media-image-1',
                      type: 'IMAGE',
                      url: imageUrl,
                      alt: 'Ảnh kiểm thử lightbox',
                      fileName: 'sample-photo.png',
                    },
                  ],
                  taggedUserIds: [],
                  taggedUsers: [],
                  authorNote: null,
                  aiSeverity: 'MEDIUM',
                  aiCategories: ['OTHER'],
                  aiSummary: 'Cần admin xem xét',
                  aiExplanation: 'Nội dung kiểm thử',
                  aiModel: 'gemini-2.5-flash',
                  isTechnicalFallback: false,
                  status: 'PENDING',
                  reviewedBy: null,
                  reviewedAt: null,
                  adminNote: null,
                  createdAt: NOW,
                  updatedAt: NOW,
                },
              ],
              { ...DEFAULT_PAGINATION_META, totalItems: 1 },
            ),
          );
          return true;
        }
        return false;
      },
    });

    await page.goto('/admin/posts?tab=ai-reviews');
    const thumbButton = page.locator('button', { has: page.locator('img[alt="Ảnh kiểm thử lightbox"]') });
    await expect(thumbButton).toBeVisible();
    await thumbButton.click();

    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();

    // Only 1 visual media item exists; no pagination counter ("2 / 2") or prev/next controls should render.
    await expect(dialog.getByText(/\d+\s*\/\s*\d+/)).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Phương tiện trước' })).toHaveCount(0);

    // Ensure no audio URL is ever rendered inside an <img> tag.
    const audioImgs = await dialog.locator(`img[src*="sample-clip.mp3"]`).count();
    expect(audioImgs).toBe(0);
  });

  test('[UI-CRASH-043] switching reports tab resets reason filter and syncs select to ALL', async ({
    page,
  }) => {
    await seedAuthStorage(page, { role: 'ADMIN' });
    const mocks = await setupBaseApiMocks(page, {
      role: 'ADMIN',
      customHandler: async (route, req) => {
        if (req.pathname === '/admin/reports/statistics' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(makeReportStatistics()));
          return true;
        }
        if (req.pathname === '/admin/reports' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk([], { ...DEFAULT_PAGINATION_META, totalItems: 0 }));
          return true;
        }
        return false;
      },
    });

    await page.goto('/admin/reports');
    const reasonSelect = page.getByLabel('Lọc theo lý do');
    await reasonSelect.selectOption('MISINFORMATION');

    await expect
      .poll(() =>
        mocks.getRequests(
          (r) =>
            r.pathname === '/admin/reports' &&
            r.searchParams.targetType === 'POST' &&
            r.searchParams.reason === 'MISINFORMATION',
        ).length,
      )
      .toBeGreaterThan(0);

    mocks.clearRequests();
    await page.getByRole('tab', { name: /Báo cáo tài khoản/i }).click();

    await expect
      .poll(() =>
        mocks.getRequests(
          (r) => r.pathname === '/admin/reports' && r.searchParams.targetType === 'USER',
        ).length,
      )
      .toBeGreaterThan(0);

    const userReq = mocks.getRequests(
      (r) => r.pathname === '/admin/reports' && r.searchParams.targetType === 'USER',
    )[0];
    expect(userReq.searchParams.reason).toBeUndefined();
    await expect(reasonSelect).toHaveValue('ALL');
  });

  test('[UI-CRASH-044] mobile viewport with self draftAdminId does not deadlock on empty detail pane', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedAuthStorage(page, {
      role: 'ADMIN',
      user: { id: 'mock-admin-id-001' },
    });

    await setupBaseApiMocks(page, {
      role: 'ADMIN',
      user: { id: 'mock-admin-id-001' },
    });

    await page.goto('/admin/messages?tab=admin&draftAdminId=mock-admin-id-001');
    await page.waitForLoadState('networkidle');

    await expect
      .poll(async () => {
        const sidebarVisible = await page
          .getByRole('region', { name: 'Danh sách hội thoại quản trị' })
          .or(page.getByLabel('Tìm kiếm hội thoại'))
          .first()
          .isVisible()
          .catch(() => false);

        const backButtonVisible = await page
          .getByRole('button', { name: /Quay lại danh sách hội thoại/i })
          .isVisible()
          .catch(() => false);

        return sidebarVisible || backButtonVisible;
      })
      .toBe(true);
  });

  test('[UI-CRASH-059] unknown backend enum keys render graceful fallbacks on analytics, reports, and system health', async ({
    page,
  }) => {
    await seedAuthStorage(page, { role: 'ADMIN' });
    const errors = collectPageErrors(page);

    await setupBaseApiMocks(page, {
      role: 'ADMIN',
      customHandler: async (route, req) => {
        if (req.pathname === '/admin/ai/overview' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(MOCK_AI_OVERVIEW));
          return true;
        }
        if (req.pathname === '/admin/ai/analytics' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(makeAnalyticsPayload('FUTURE_AI_FEATURE')));
          return true;
        }
        if (req.pathname === '/admin/reports/statistics' && req.method === 'GET') {
          await fulfillJson(route, 200, apiOk(makeReportStatistics()));
          return true;
        }
        if (req.pathname === '/admin/reports' && req.method === 'GET') {
          await fulfillJson(
            route,
            200,
            apiOk(
              [
                {
                  key: 'POST:post-1',
                  targetType: 'POST',
                  targetId: 'post-1',
                  status: 'FUTURE_REPORT_STATUS',
                  reportCount: 1,
                  uniqueReporterCount: 1,
                  reasons: [{ reason: 'FUTURE_REASON', count: 1 }],
                  latestReportAt: NOW,
                  firstReportAt: NOW,
                  owner: MOCK_ADMIN_AUTHOR,
                  targetPost: {
                    id: 'post-1',
                    content: 'Bài viết kiểm thử enum lạ',
                    media: [],
                    visibility: 'PUBLIC',
                    moderationStatus: 'ACTIVE',
                    moderationReason: null,
                    isDeleted: false,
                    isSharedPost: false,
                    createdAt: NOW,
                  },
                  targetUser: null,
                  resolution: null,
                },
              ],
              { ...DEFAULT_PAGINATION_META, totalItems: 1 },
            ),
          );
          return true;
        }
        if (req.pathname === '/admin/account-appeals' && req.method === 'GET') {
          await fulfillJson(
            route,
            200,
            apiOk(
              [
                {
                  id: 'acc-appeal-1',
                  user: {
                    id: 'user-locked-1',
                    fullName: 'Người Dùng Khóa',
                    email: 'locked@lyora.test',
                    avatarUrl: null,
                  },
                  reason: 'Xin mở khóa tài khoản',
                  status: 'FUTURE_APPEAL_STATUS',
                  violationCount: 1,
                  adminNote: null,
                  resolvedAt: null,
                  resolvedBy: null,
                  createdAt: NOW,
                  updatedAt: NOW,
                },
              ],
              { ...DEFAULT_PAGINATION_META, totalItems: 1 },
            ),
          );
          return true;
        }
        if (req.pathname === '/admin/system/health' && req.method === 'GET') {
          await fulfillJson(
            route,
            200,
            apiOk({
              checkedAt: NOW,
              overallStatus: 'FUTURE_OVERALL',
              uptimeSeconds: 3600,
              memoryUsedMb: 256,
              services: [
                {
                  service: 'FUTURE_SERVICE',
                  status: 'FUTURE_STATUS',
                  connectMs: 12,
                  latencyMs: 35,
                  minLatencyMs: 30,
                  maxLatencyMs: 40,
                  sampleCount: 3,
                  slowThresholdMs: 200,
                  speed: 'FUTURE_SPEED',
                  message: 'Dịch vụ đang hoạt động bình thường',
                },
              ],
            }),
          );
          return true;
        }
        return false;
      },
    });

    await page.goto('/admin/analytics');
    await expect(page.getByRole('heading', { name: /Báo cáo & Phân tích AI/i })).toBeVisible();
    expect(errors.pageErrors).toEqual([]);

    await page.goto('/admin/reports');
    await expect(page.getByRole('heading', { name: /Báo cáo & Kiểm duyệt/i })).toBeVisible();
    expect(errors.pageErrors).toEqual([]);

    await page.goto('/admin/reports?tab=account-appeals');
    await expect(page.getByRole('heading', { name: /Báo cáo & Kiểm duyệt/i })).toBeVisible();
    expect(errors.pageErrors).toEqual([]);

    await page.goto('/admin/settings?tab=health');
    await expect(page.getByRole('heading', { name: /Cài đặt hệ thống/i })).toBeVisible();
    await expect(page.getByText(/FUTURE_SERVICE/)).toBeVisible();
    expect(errors.pageErrors).toEqual([]);
  });
});
