import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  apiErr,
  apiOk,
  collectPageErrors,
  createMockUser,
  DEFAULT_PAGINATION_META,
  fulfillJson,
  seedAuthStorage,
  setupBaseApiMocks,
  type BaseApiMocksHandle,
  type MockPaginationMeta,
  type SetupBaseApiMocksOptions,
} from './helpers/mock-api';

async function setupClientMocks(
  page: Parameters<typeof setupBaseApiMocks>[0],
  options: SetupBaseApiMocksOptions = {},
): Promise<BaseApiMocksHandle> {
  const user = createMockUser({ role: 'CLIENT', ...options.user });
  const origCustomHandler = options.customHandler;
  return setupBaseApiMocks(page, {
    ...options,
    role: 'CLIENT',
    user,
    customHandler: async (route, req) => {
      if (req.pathname === '/auth/refresh' && req.method === 'POST') {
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
      if (origCustomHandler) {
        return origCustomHandler(route, req);
      }
      return false;
    },
  });
}

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function makeMeta(totalItems: number, limit = 20): MockPaginationMeta {
  return {
    page: 1,
    limit,
    totalItems,
    totalPages: Math.max(1, Math.ceil(totalItems / limit)),
    hasNextPage: totalItems > limit,
    hasPrevPage: false,
  };
}

function makeGroupDetail(overrides: Record<string, unknown> = {}) {
  const creatorId = (overrides.creatorId as string | undefined) ?? 'mock-client-id-001';
  return {
    id: 'grp-default-1',
    name: 'Nhóm Cộng Đồng Lyora',
    description: 'Nhóm thử nghiệm tính năng cộng đồng',
    avatarUrl: null,
    coverUrl: null,
    privacy: 'PUBLIC',
    joinPolicy: 'OPEN',
    requirePostApproval: false,
    membersCount: 3,
    postsCount: 0,
    isLocked: false,
    lockedReason: null,
    isViolationFlagged: false,
    violationReason: null,
    violationFlaggedAt: null,
    avatarViolation: null,
    coverViolation: null,
    creator: {
      id: creatorId,
      fullName: 'Người dùng Lyora',
      avatarUrl: null,
      avatarViolation: null,
    },
    myMembership: {
      id: 'mem-self-1',
      role: 'OWNER',
      status: 'APPROVED',
      joinedAt: '2026-01-01T00:00:00.000Z',
      invitedBy: null,
    },
    pendingRequestsCount: 0,
    pendingPostsCount: 0,
    joinQuestions: [],
    rules: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('[UI-CRASH-019] partial avatar update on PRIVATE group does not inject PUBLIC/OPEN/false defaults', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT' });

  const privateGroup = makeGroupDetail({
    id: 'grp-private-1',
    name: 'Nhóm Riêng Tư Kiểm Duyệt',
    privacy: 'PRIVATE',
    joinPolicy: 'APPROVAL_REQUIRED',
    requirePostApproval: true,
  });

  const mocks = await setupClientMocks(page, {
    role: 'CLIENT',
    customHandler: async (route, req) => {
      if (req.pathname === '/groups/upload-image' && req.method === 'POST') {
        await fulfillJson(
          route,
          200,
          apiOk({
            url: 'https://cdn.lyora.test/new-group-avatar.png',
            publicId: 'grp-avatar-1',
          }),
        );
        return true;
      }
      if (req.pathname === '/groups/grp-private-1') {
        if (req.method === 'PATCH') {
          const payload = (req.body ?? {}) as Record<string, unknown>;
          await fulfillJson(route, 200, apiOk({ ...privateGroup, ...payload }));
          return true;
        }
        await fulfillJson(route, 200, apiOk(privateGroup));
        return true;
      }
      return false;
    },
  });

  await page.goto('/groups/grp-private-1');
  await expect(page.getByRole('heading', { name: 'Nhóm Riêng Tư Kiểm Duyệt' })).toBeVisible();

  await page.getByRole('button', { name: 'Chỉnh sửa ảnh đại diện nhóm' }).click();
  const dialog = page.getByRole('dialog', { name: 'Thay đổi ảnh đại diện nhóm' });
  await expect(dialog).toBeVisible();

  await dialog.locator('input[type="file"]').setInputFiles({
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: ONE_PIXEL_PNG,
  });
  await dialog.getByRole('button', { name: 'Lưu thay đổi' }).click();

  await expect
    .poll(
      () =>
        mocks.getRequests(
          (r) => r.method === 'PATCH' && r.pathname === '/groups/grp-private-1',
        ).length,
    )
    .toBe(1);

  const patchReq = mocks.getRequests(
    (r) => r.method === 'PATCH' && r.pathname === '/groups/grp-private-1',
  )[0];
  const body = (patchReq.body ?? {}) as Record<string, unknown>;

  expect(body.avatarUrl).toBe('https://cdn.lyora.test/new-group-avatar.png');
  expect(body.privacy).not.toBe('PUBLIC');
  expect(body.joinPolicy).not.toBe('OPEN');
  expect(body.requirePostApproval).not.toBe(false);
});

test('[UI-CRASH-020] FriendsController.getSuggestions preserves viewerContext and /friends displays enabled nearby location state', async ({
  page,
}) => {
  const controllerPath = path.resolve(
    process.cwd(),
    '..',
    'lyora_backend',
    'src',
    'modules',
    'friends',
    'friends.controller.ts',
  );
  const controllerSource = fs.readFileSync(controllerPath, 'utf8');
  const getSuggestionsMatch = controllerSource.match(
    /async\s+getSuggestions\s*\([\s\S]*?\n\s*}/,
  );
  expect(
    getSuggestionsMatch,
    'FriendsController.getSuggestions method should exist',
  ).not.toBeNull();
  const getSuggestionsBody = getSuggestionsMatch?.[0] ?? '';
  const wrapsInApiResponseDto = /new\s+ApiResponseDto\s*\(/.test(getSuggestionsBody);

  await seedAuthStorage(page, { role: 'CLIENT' });

  const viewerContext = {
    hasNearbyLocation: true,
    isNearbyDiscoverable: true,
    locationLabel: 'TP. Hồ Chí Minh',
    geoCitySlug: 'ho-chi-minh',
    radiusKm: 10,
    geoUpdatedAt: '2026-06-01T00:00:00.000Z',
  };

  await setupClientMocks(page, {
    role: 'CLIENT',
    customHandler: async (route, req) => {
      if (req.pathname === '/friends/suggestions' && req.method === 'GET') {
        const items = [
          {
            id: 'friend-nearby-1',
            fullName: 'Lê Hoàng Nam',
            avatarUrl: null,
            bio: null,
            location: 'TP. Hồ Chí Minh',
            isOnline: true,
            friendshipStatus: 'NONE',
            mutualFriendsCount: 2,
            distanceKm: 1.5,
          },
        ];
        const meta = makeMeta(1, 12);
        // Simulate TransformResponseInterceptor: strips viewerContext when controller omits ApiResponseDto.
        if (wrapsInApiResponseDto) {
          await fulfillJson(route, 200, apiOk({ items, meta, viewerContext }, meta));
        } else {
          await fulfillJson(route, 200, apiOk(items, meta));
        }
        return true;
      }
      return false;
    },
  });

  await page.goto('/friends?tab=nearby');
  await expect(page.getByText('Đang bật định vị gần đúng (~1 km)')).toBeVisible();
  expect(
    wrapsInApiResponseDto,
    'FriendsController.getSuggestions must wrap FriendSuggestionsPageDto in new ApiResponseDto(...)',
  ).toBe(true);
});

test('[UI-CRASH-035] GroupTransferOwnerModal keeps showing candidates after non-matching search in Members tab', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT' });

  const ownedGroup = makeGroupDetail({
    id: 'grp-transfer-1',
    name: 'Nhóm Chuyển Quyền',
    membersCount: 3,
  });

  const allMembers = [
    {
      id: 'mem-owner',
      userId: 'mock-client-id-001',
      role: 'OWNER',
      status: 'APPROVED',
      joinedAt: '2026-01-01T00:00:00.000Z',
      user: { id: 'mock-client-id-001', fullName: 'Người dùng Lyora', avatarUrl: null },
    },
    {
      id: 'mem-a',
      userId: 'user-member-a',
      role: 'ADMIN',
      status: 'APPROVED',
      joinedAt: '2026-01-02T00:00:00.000Z',
      user: { id: 'user-member-a', fullName: 'Nguyễn Minh Anh', avatarUrl: null },
    },
    {
      id: 'mem-b',
      userId: 'user-member-b',
      role: 'MEMBER',
      status: 'APPROVED',
      joinedAt: '2026-01-03T00:00:00.000Z',
      user: { id: 'user-member-b', fullName: 'Trần Quốc Bảo', avatarUrl: null },
    },
  ];

  await setupClientMocks(page, {
    role: 'CLIENT',
    customHandler: async (route, req) => {
      if (req.pathname === '/groups/grp-transfer-1' && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk(ownedGroup));
        return true;
      }
      if (req.pathname === '/groups/grp-transfer-1/members' && req.method === 'GET') {
        const search = (req.searchParams.search ?? '').trim().toLowerCase();
        const filtered = search
          ? allMembers.filter((m) => m.user.fullName.toLowerCase().includes(search))
          : allMembers;
        await fulfillJson(route, 200, apiOk(filtered, makeMeta(filtered.length)));
        return true;
      }
      return false;
    },
  });

  await page.goto('/groups/grp-transfer-1?tab=members');
  await expect(page.getByText('Nguyễn Minh Anh')).toBeVisible();

  await page.getByPlaceholder('Tìm kiếm thành viên...').fill('zzz');
  await expect(page.getByText('Không tìm thấy thành viên')).toBeVisible();

  await page.getByRole('button', { name: 'Rời nhóm' }).click();
  const dialog = page.getByRole('dialog', { name: 'Chuyển quyền quản trị chính' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Nguyễn Minh Anh')).toBeVisible();
  await expect(dialog.getByText('Trần Quốc Bảo')).toBeVisible();
});

test('[UI-CRASH-036] CreateGroupModal resets form fields after closing and reopening', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT' });
  await setupClientMocks(page, { role: 'CLIENT' });

  await page.goto('/groups');
  await page.getByRole('button', { name: 'Tạo nhóm', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Tạo hội nhóm cộng đồng mới' });
  await expect(dialog).toBeVisible();

  const nameInput = dialog.getByPlaceholder('Ví dụ: Cộng đồng Yêu nhiếp ảnh Việt Nam');
  await nameInput.fill('Nhóm Thử Nghiệm Cũ');
  await expect(nameInput).toHaveValue('Nhóm Thử Nghiệm Cũ');

  await dialog.getByRole('button', { name: 'Đóng hộp thoại' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Tạo nhóm', exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByPlaceholder('Ví dụ: Cộng đồng Yêu nhiếp ảnh Việt Nam'),
  ).toHaveValue('');
});

test('[UI-CRASH-037] CreateSupportRequestModal guards duplicate submit while uploading and revokes blob URLs on close', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT' });
  await page.addInitScript(() => {
    const tracker = { created: [] as string[], revoked: [] as string[] };
    (window as unknown as { __blobTracker: typeof tracker }).__blobTracker = tracker;
    const origCreate = URL.createObjectURL.bind(URL);
    const origRevoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (obj: Blob | MediaSource) => {
      const url = origCreate(obj);
      tracker.created.push(url);
      return url;
    };
    URL.revokeObjectURL = (url: string) => {
      tracker.revoked.push(url);
      origRevoke(url);
    };
  });

  let uploadCalls = 0;
  let releaseUpload!: () => void;
  const uploadGate = new Promise<void>((resolve) => {
    releaseUpload = resolve;
  });

  await setupClientMocks(page, {
    role: 'CLIENT',
    customHandler: async (route, req) => {
      if (req.pathname === '/support/upload' && req.method === 'POST') {
        uploadCalls += 1;
        await uploadGate;
        await fulfillJson(route, 500, apiErr(500, 'Tải tệp lên thất bại'));
        return true;
      }
      return false;
    },
  });

  await page.goto('/support');
  await page.getByRole('button', { name: 'Tạo yêu cầu hỗ trợ' }).first().click();

  const dialog = page.getByRole('dialog', { name: 'Tạo yêu cầu hỗ trợ' });
  await expect(dialog).toBeVisible();

  await dialog.locator('input[name="title"]').fill('Cần hỗ trợ tải ảnh');
  await dialog
    .locator('textarea[name="description"]')
    .fill('Mô tả chi tiết lỗi tải ảnh để kiểm tra chống gửi trùng và thu hồi URL.');
  await dialog.locator('input[type="file"]').setInputFiles({
    name: 'support.png',
    mimeType: 'image/png',
    buffer: ONE_PIXEL_PNG,
  });

  const createdUrls = await page.evaluate(
    () =>
      (window as unknown as { __blobTracker: { created: string[] } }).__blobTracker
        .created,
  );
  expect(createdUrls.length).toBeGreaterThan(0);

  // Trigger submit, wait for upload to start, then dispatch a second form submit while upload is pending.
  await dialog.getByRole('button', { name: 'Gửi yêu cầu hỗ trợ' }).click();
  await expect.poll(() => uploadCalls).toBe(1);

  await dialog.locator('form').evaluate((form) => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(150);

  // Release upload with 500 error so modal stays open and can be closed cleanly.
  releaseUpload();
  await expect(dialog.getByRole('button', { name: 'Hủy' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Hủy' }).click();
  await expect(dialog).toBeHidden();

  const revokedUrls = await page.evaluate(
    () =>
      (window as unknown as { __blobTracker: { revoked: string[] } }).__blobTracker
        .revoked,
  );

  expect(
    uploadCalls,
    'Duplicate submit during pending media upload must be blocked',
  ).toBe(1);
  expect(
    revokedUrls,
    'Object URLs created for pending support media must be revoked when closing the modal',
  ).toContain(createdUrls[0]);
});

test('[UI-CRASH-039] JoinQuestionsFetcherModal and GroupDetailView requests/pending-posts tabs render error state with retry', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT' });

  const questionGroupSummary = makeGroupDetail({
    id: 'grp-q-1',
    name: 'Nhóm Có Câu Hỏi Xét Duyệt',
    joinPolicy: 'QUESTIONS_REQUIRED',
    myMembership: null,
  });

  const adminGroup = makeGroupDetail({
    id: 'grp-admin-1',
    name: 'Nhóm Quản Trị Lỗi',
    pendingRequestsCount: 2,
    pendingPostsCount: 2,
  });

  await setupClientMocks(page, {
    role: 'CLIENT',
    customHandler: async (route, req) => {
      if (req.pathname === '/groups' && req.method === 'GET') {
        if (req.searchParams.scope === 'discover') {
          await fulfillJson(
            route,
            200,
            apiOk([questionGroupSummary], makeMeta(1, 12)),
          );
          return true;
        }
        await fulfillJson(route, 200, apiOk([], DEFAULT_PAGINATION_META));
        return true;
      }
      if (req.pathname === '/groups/grp-q-1' && req.method === 'GET') {
        await fulfillJson(route, 500, apiErr(500, 'Không thể tải câu hỏi xét duyệt'));
        return true;
      }
      if (req.pathname === '/groups/grp-admin-1' && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk(adminGroup));
        return true;
      }
      if (req.pathname === '/groups/grp-admin-1/join-requests' && req.method === 'GET') {
        await fulfillJson(route, 500, apiErr(500, 'Lỗi tải yêu cầu gia nhập'));
        return true;
      }
      if (req.pathname === '/groups/grp-admin-1/pending-posts' && req.method === 'GET') {
        await fulfillJson(route, 500, apiErr(500, 'Lỗi tải bài viết chờ duyệt'));
        return true;
      }
      return false;
    },
  });

  await page.goto('/groups?tab=discover');
  await expect(page.getByText('Nhóm Có Câu Hỏi Xét Duyệt')).toBeVisible();
  await page.getByRole('button', { name: 'Xin gia nhập' }).click();

  const qDialog = page.getByRole('dialog', {
    name: 'Trả lời câu hỏi gia nhập nhóm Nhóm Có Câu Hỏi Xét Duyệt',
  });
  await expect(qDialog).toBeVisible();
  await expect(qDialog.getByRole('button', { name: /Thử lại/i })).toBeVisible();

  await page.goto('/groups/grp-admin-1?tab=requests');
  await expect(page.getByRole('heading', { name: 'Nhóm Quản Trị Lỗi' })).toBeVisible();
  await expect(page.getByText('Không có yêu cầu gia nhập nào')).toBeHidden();
  await expect(page.getByRole('button', { name: /Thử lại/i })).toBeVisible();

  await page.getByRole('button', { name: /Duyệt bài viết/i }).click();
  await expect(page.getByText('Không có bài viết nào đang chờ duyệt')).toBeHidden();
  await expect(page.getByRole('button', { name: /Thử lại/i })).toBeVisible();
});

test('[UI-CRASH-053] /warnings renders cleanly when backend returns action NONE', async ({
  page,
}) => {
  await seedAuthStorage(page, { role: 'CLIENT' });
  const errors = collectPageErrors(page);

  await setupClientMocks(page, {
    role: 'CLIENT',
    customHandler: async (route, req) => {
      if (req.pathname === '/violation-warnings' && req.method === 'GET') {
        await fulfillJson(
          route,
          200,
          apiOk(
            [
              {
                id: 'warn-none-1',
                targetType: 'POST',
                action: 'NONE',
                accountLocked: false,
                reasons: ['OTHER'],
                note: 'Báo cáo đã được xem xét và lưu hồ sơ.',
                isRead: false,
                readAt: null,
                createdAt: '2026-06-01T10:00:00.000Z',
                post: null,
              },
            ],
            makeMeta(1, 10),
          ),
        );
        return true;
      }
      if (req.pathname === '/violation-warnings/unread-count' && req.method === 'GET') {
        await fulfillJson(route, 200, apiOk({ unreadCount: 1 }));
        return true;
      }
      return false;
    },
  });

  await page.goto('/warnings');
  await expect(page.getByRole('heading', { name: 'Cảnh cáo vi phạm' })).toBeVisible();
  await expect(page.getByText('Báo cáo đã được xem xét và lưu hồ sơ.')).toBeVisible();
  expect(errors.pageErrors).toHaveLength(0);
});
