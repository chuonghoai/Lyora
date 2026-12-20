import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_NEARBY_RADIUS_KM,
  friendsKeys,
  FriendsService,
  parseSuggestionModeParam,
  removeFriendSuggestionFromCache,
  updateFriendSuggestionStatus,
  updateNearbyLocationSchema,
  type FriendSuggestionItem,
  type FriendSuggestionsResult,
  type IFriendsRepository,
} from '@/features/friends';
import {
  FriendSuggestionCard,
  NearbyLocationBar,
} from '@/ui/client';

const SAMPLE_SUGGESTION: FriendSuggestionItem = {
  id: 'user-s1',
  fullName: 'Nguyễn Minh Quân',
  avatarUrl: null,
  workplace: 'Kỹ sư phần mềm tại Lyora',
  location: 'Quận 7, TP. Hồ Chí Minh',
  education: 'Đại học Bách Khoa TP.HCM',
  hometown: 'Đà Lạt, Lâm Đồng',
  friendshipStatus: 'NONE',
  mutualFriendsCount: 3,
  isOnline: true,
  distanceKm: 2.4,
  matchScore: 0.84,
  reasons: [
    { type: 'NEARBY_DISTANCE', label: 'Cách bạn ~2 km' },
    {
      type: 'MUTUAL_FRIENDS',
      label: '3 bạn chung',
      detail: 'Gồm Minh Anh và 2 người khác',
    },
  ],
  sharedTopics: ['TECH', 'SPORTS'],
  mutualFriendPreviews: [
    { id: 'f1', fullName: 'Minh Anh', avatarUrl: null },
  ],
};

describe('Friend Suggestions Data Layer & UI', () => {
  it('xác thực schema tọa độ GPS và parse tham số tab chế độ gợi ý chuẩn xác', () => {
    expect(
      updateNearbyLocationSchema.safeParse({
        latitude: 10.78,
        longitude: 106.7,
        enabled: true,
      }).success,
    ).toBe(true);

    expect(
      updateNearbyLocationSchema.safeParse({
        latitude: 120,
        longitude: 106.7,
      }).success,
    ).toBe(false);

    expect(parseSuggestionModeParam('nearby')).toBe('NEARBY');
    expect(parseSuggestionModeParam('COMMON')).toBe('COMMON');
    expect(parseSuggestionModeParam('invalid')).toBe('ALL');
    expect(parseSuggestionModeParam(null)).toBe('ALL');
  });

  it('FriendsService chuẩn hóa phản hồi gợi ý đa tín hiệu và tương thích ngược với mảng cũ', async () => {
    const repo = {
      getSuggestions: vi
        .fn()
        .mockResolvedValueOnce({
          success: true,
          data: {
            items: [SAMPLE_SUGGESTION],
            meta: {
              page: 1,
              limit: 12,
              totalItems: 1,
              totalPages: 1,
              hasNextPage: false,
              hasPrevPage: false,
            },
            viewerContext: {
              hasNearbyLocation: true,
              isNearbyDiscoverable: true,
              locationLabel: 'TP. Hồ Chí Minh',
              geoCitySlug: 'ho-chi-minh',
              radiusKm: 25,
              geoUpdatedAt: '2026-12-19T01:00:00.000Z',
            },
          },
        })
        .mockResolvedValueOnce({
          success: true,
          data: [
            {
              id: 'legacy-1',
              fullName: 'Lê Hoàng Nam',
              avatarUrl: null,
              workplace: null,
              location: 'Hà Nội',
              friendshipStatus: 'NONE',
              mutualFriendsCount: 2,
            },
          ],
        }),
      updateNearbyLocation: vi.fn().mockResolvedValue({
        success: true,
        data: { isNearbyDiscoverable: true, updatedAt: '2026-12-19T01:00:00.000Z' },
      }),
      dismissSuggestion: vi.fn().mockResolvedValue({
        success: true,
        data: { dismissed: true },
      }),
    } as unknown as IFriendsRepository;

    const service = new FriendsService(repo);

    const richResult = await service.getSuggestions({ mode: 'NEARBY', radiusKm: 15 });
    expect(richResult.items).toHaveLength(1);
    expect(richResult.items[0].reasons[0]?.label).toBe('Cách bạn ~2 km');
    expect(richResult.viewerContext.isNearbyDiscoverable).toBe(true);

    const legacyResult = await service.getSuggestions();
    expect(legacyResult.items).toHaveLength(1);
    expect(legacyResult.items[0].id).toBe('legacy-1');
    expect(legacyResult.items[0].reasons).toEqual([]);

    await expect(
      service.updateNearbyLocation({ latitude: 95, longitude: 106 }),
    ).rejects.toThrow();

    await expect(service.dismissSuggestion('user-s1')).resolves.toEqual({
      dismissed: true,
    });
  });

  it('tách biệt query key giữa list (theo page) và infinite để tránh xung đột cache', () => {
    const page1 = friendsKeys.suggestionsList({
      mode: 'ALL',
      radiusKm: 25,
      page: 1,
      limit: 12,
    });
    const page2 = friendsKeys.suggestionsList({
      mode: 'ALL',
      radiusKm: 25,
      page: 2,
      limit: 12,
    });
    const infinite = friendsKeys.suggestionsInfinite({
      mode: 'ALL',
      radiusKm: 25,
      limit: 12,
    });

    expect(page1).not.toEqual(page2);
    expect(page1).not.toEqual(infinite);
    expect(page2).not.toEqual(infinite);
  });

  it('cập nhật lạc quan (optimistic) trạng thái gửi lời mời và gỡ gợi ý trên cả list lẫn InfiniteData cache', () => {
    const queryClient = new QueryClient();
    const listKey = friendsKeys.suggestionsList({
      mode: 'ALL',
      radiusKm: DEFAULT_NEARBY_RADIUS_KM,
      page: 1,
      limit: 12,
    });
    const infiniteKey = friendsKeys.suggestionsInfinite({
      mode: 'ALL',
      radiusKm: DEFAULT_NEARBY_RADIUS_KM,
      limit: 12,
    });

    const initialData: FriendSuggestionsResult = {
      items: [SAMPLE_SUGGESTION],
      meta: {
        page: 1,
        limit: 12,
        totalItems: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
      viewerContext: {
        hasNearbyLocation: false,
        isNearbyDiscoverable: false,
        locationLabel: null,
        geoCitySlug: null,
        radiusKm: 25,
        geoUpdatedAt: null,
      },
    };

    queryClient.setQueryData(listKey, initialData);
    queryClient.setQueryData(infiniteKey, {
      pages: [initialData],
      pageParams: [1],
    });

    updateFriendSuggestionStatus(queryClient, 'user-s1', 'REQUEST_SENT');
    expect(
      queryClient.getQueryData<FriendSuggestionsResult>(listKey)?.items[0]
        ?.friendshipStatus,
    ).toBe('REQUEST_SENT');
    expect(
      queryClient.getQueryData<{ pages: FriendSuggestionsResult[] }>(
        infiniteKey,
      )?.pages[0]?.items[0]?.friendshipStatus,
    ).toBe('REQUEST_SENT');

    removeFriendSuggestionFromCache(queryClient, 'user-s1');
    expect(
      queryClient.getQueryData<FriendSuggestionsResult>(listKey)?.items,
    ).toEqual([]);
    expect(
      queryClient.getQueryData<FriendSuggestionsResult>(listKey)?.meta
        ?.totalItems,
    ).toBe(0);
    expect(
      queryClient.getQueryData<{ pages: FriendSuggestionsResult[] }>(
        infiniteKey,
      )?.pages[0]?.items,
    ).toEqual([]);
    expect(
      queryClient.getQueryData<{ pages: FriendSuggestionsResult[] }>(
        infiniteKey,
      )?.pages[0]?.meta?.totalItems,
    ).toBe(0);
  });

  it('FriendSuggestionCard hiển thị đầy đủ lý do khớp, trạng thái hoạt động và 2 nút Thêm bạn / Gỡ', () => {
    const html = renderToStaticMarkup(
      React.createElement(FriendSuggestionCard, {
        suggestion: SAMPLE_SUGGESTION,
        onOpenProfile: vi.fn(),
        onSendRequest: vi.fn(),
        onRemoveRequest: vi.fn(),
        onAcceptRequest: vi.fn(),
        onDismiss: vi.fn(),
      }),
    );

    expect(html).toContain('Nguyễn Minh Quân');
    expect(html).toContain('Cách bạn ~2 km');
    expect(html).toContain('3 bạn chung');
    expect(html).toContain('Thêm bạn');
    expect(html).toContain('Gỡ');
    expect(html).toContain('Đang hoạt động');
  });

  it('NearbyLocationBar hiển thị đúng trạng thái bật/tắt định vị gần đúng và tùy chọn bán kính', () => {
    const disabledHtml = renderToStaticMarkup(
      React.createElement(NearbyLocationBar, {
        viewerContext: {
          hasNearbyLocation: false,
          isNearbyDiscoverable: false,
          locationLabel: 'TP. Hồ Chí Minh',
          geoCitySlug: 'ho-chi-minh',
          radiusKm: 25,
          geoUpdatedAt: null,
        },
        radiusKm: 25,
        isUpdatingLocation: false,
        isClearingLocation: false,
        locationNotice: null,
        onChangeRadius: vi.fn(),
        onEnableNearbyLocation: vi.fn(),
        onDisableNearbyLocation: vi.fn(),
        onOpenMyProfile: vi.fn(),
      }),
    );

    expect(disabledHtml).toContain('Bật tìm quanh đây');
    expect(disabledHtml).toContain('TP. Hồ Chí Minh');

    const enabledHtml = renderToStaticMarkup(
      React.createElement(NearbyLocationBar, {
        viewerContext: {
          hasNearbyLocation: true,
          isNearbyDiscoverable: true,
          locationLabel: 'TP. Hồ Chí Minh',
          geoCitySlug: 'ho-chi-minh',
          radiusKm: 25,
          geoUpdatedAt: '2026-12-19T01:00:00.000Z',
        },
        radiusKm: 15,
        isUpdatingLocation: false,
        isClearingLocation: false,
        locationNotice: null,
        onChangeRadius: vi.fn(),
        onEnableNearbyLocation: vi.fn(),
        onDisableNearbyLocation: vi.fn(),
        onOpenMyProfile: vi.fn(),
      }),
    );

    expect(enabledHtml).toContain('Đang bật định vị gần đúng (~1 km)');
    expect(enabledHtml).toContain('15 km');
    expect(enabledHtml).toContain('Tắt vị trí');
  });
});
