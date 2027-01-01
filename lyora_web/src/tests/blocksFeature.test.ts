import { describe, expect, it, vi } from 'vitest';
import { apiClient, CORE_CONSTANTS } from '@/core';
import {
  blockKeys,
  BlockRepository,
  BlockService,
  MAX_BLOCKED_USERS_LIMIT,
  type BlockActionResult,
  type IBlockRepository,
} from '@/features/blocks';
import { isClientProfilePathname, ROUTES } from '@/routes/paths';
import type { BlockedUsersController } from '@/ui/client/blocked-users/blocked-users.controller';
import type { ClientLayoutController } from '@/ui/client/client-layout.controller';
import type { FriendsController } from '@/ui/client/friends/friends.controller';
import type { MessagesController } from '@/ui/client/messages/messages.controller';
import type { ProfileController } from '@/ui/client/profile/profile.controller';
import type { BlockUserFlowController } from '@/ui/shared/useBlockUserFlowController';

describe('User Blocking Feature, Routing & Controller Contracts', () => {
  it('blockKeys tạo query keys chuẩn xác và ổn định', () => {
    expect(blockKeys.all).toEqual(['blocks']);
    expect(blockKeys.lists()).toEqual(['blocks', 'list']);
    expect(blockKeys.list({ page: 2, limit: 10, search: 'minh' })).toEqual([
      'blocks',
      'list',
      { page: 2, limit: 10, search: 'minh' },
    ]);
    expect(blockKeys.status('user-b')).toEqual(['blocks', 'status', 'user-b']);
  });

  it('ROUTES.CLIENT.BLOCKED_USERS không bị nhận nhầm là profile pathname', () => {
    expect(ROUTES.CLIENT.BLOCKED_USERS).toBe('/blocked-users');
    expect(isClientProfilePathname('/blocked-users')).toBe(false);
    expect(isClientProfilePathname('/user-123')).toBe(true);
  });

  it('BlockService ánh xạ đúng kết quả chặn (kèm isFriend) và bỏ chặn từ repository', async () => {
    const mockBlockResult: BlockActionResult = {
      blockedUserId: 'user-b',
      blockedUser: {
        id: 'user-b',
        fullName: 'Trần Minh B',
        avatarUrl: null,
        workplace: null,
        location: null,
      },
      isBlockedByMe: true,
      isFriend: true,
      blockedAt: '2026-12-16T03:00:00.000Z',
    };

    const mockRepo: IBlockRepository = {
      getBlockedUsers: vi.fn().mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          items: [
            {
              id: 'block-1',
              blockedUserId: 'user-b',
              blockedAt: '2026-12-16T03:00:00.000Z',
              isFriend: true,
              user: {
                id: 'user-b',
                fullName: 'Trần Minh B',
                avatarUrl: null,
                workplace: null,
                location: null,
              },
            },
          ],
          meta: {
            page: 1,
            limit: 20,
            totalItems: 1,
            totalPages: 1,
            hasNextPage: false,
            hasPrevPage: false,
          },
        },
      }),
      getBlockStatus: vi.fn().mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          isBlockedByMe: true,
          isBlockedByTarget: false,
          isAnyBlocked: true,
        },
      }),
      blockUser: vi.fn().mockResolvedValue({
        success: true,
        message: 'Đã chặn người dùng',
        data: mockBlockResult,
      }),
      unblockUser: vi.fn().mockResolvedValue({
        success: true,
        message: 'Đã bỏ chặn người dùng',
        data: { unblockedUserId: 'user-b', isBlockedByMe: false },
      }),
    };

    const service = new BlockService(mockRepo);

    const list = await service.getBlockedUsers({ page: 1, limit: 20 });
    expect(list.items).toHaveLength(1);
    expect(list.items[0].user.id).toBe('user-b');
    expect(list.items[0].isFriend).toBe(true);

    const status = await service.getBlockStatus('user-b');
    expect(status).toEqual({
      isBlockedByMe: true,
      isBlockedByTarget: false,
      isAnyBlocked: true,
    });

    const blockResult = await service.blockUser('user-b');
    expect(blockResult).toEqual(mockBlockResult);
    expect(blockResult.isFriend).toBe(true);

    const unblockResult = await service.unblockUser('user-b');
    expect(unblockResult).toEqual({
      unblockedUserId: 'user-b',
      isBlockedByMe: false,
    });
  });

  it('View-Controller contracts cho luồng chặn người dùng đầy đủ và đồng bộ', () => {
    type HasKey<T, K extends string> = K extends keyof T ? true : false;

    type FlowCheck = HasKey<
      BlockUserFlowController,
      | 'blockTarget'
      | 'unfriendAfterBlockTarget'
      | 'unblockTarget'
      | 'isBlocking'
      | 'isUnblocking'
      | 'isUnfriendingAfterBlock'
      | 'hasOpenModal'
      | 'handleRequestBlockUser'
      | 'handleConfirmBlockUser'
      | 'handleKeepFriendAfterBlock'
      | 'handleConfirmUnfriendAfterBlock'
      | 'handleRequestUnblockUser'
      | 'handleConfirmUnblockUser'
    >;

    type BlockedUsersCheck = HasKey<
      BlockedUsersController,
      | 'searchText'
      | 'items'
      | 'meta'
      | 'isLoading'
      | 'isError'
      | 'blockFlow'
      | 'handleSearchChange'
      | 'handleClearSearch'
      | 'handlePageChange'
      | 'handleRetry'
      | 'handleOpenProfile'
      | 'handleNavigateBack'
    >;

    type ProfileBlockCheck = HasKey<
      ProfileController,
      | 'isBlockedByMe'
      | 'isBlockedByTarget'
      | 'blockFlow'
      | 'isProfileMoreMenuOpen'
      | 'profileMoreMenuRef'
      | 'handleToggleProfileMoreMenu'
      | 'handleRequestBlockProfileUser'
      | 'handleRequestUnblockProfileUser'
    >;

    type MessagesBlockCheck = HasKey<
      MessagesController,
      | 'blockFlow'
      | 'blockedByMeUserIds'
      | 'isActiveChatLocked'
      | 'activeDirectBlockState'
      | 'handleRequestBlockUser'
      | 'handleRequestUnblockUser'
      | 'handleRequestBlockDirectPartner'
      | 'handleRequestUnblockDirectPartner'
    >;

    type FriendsBlockCheck = HasKey<
      FriendsController,
      'blockFlow' | 'handleNavigateBlockedUsers'
    >;

    type LayoutBlockCheck = HasKey<
      ClientLayoutController,
      'isBlockedUsersRoute' | 'handleNavigateBlockedUsers'
    >;

    const allValid: FlowCheck &
      BlockedUsersCheck &
      ProfileBlockCheck &
      MessagesBlockCheck &
      FriendsBlockCheck &
      LayoutBlockCheck = true;

    expect(allValid).toBe(true);
  });

  it('BlockRepository giới hạn limit trong khoảng [1, MAX_BLOCKED_USERS_LIMIT]', async () => {
    expect(MAX_BLOCKED_USERS_LIMIT).toBe(100);
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        items: [],
        meta: {
          page: 1,
          limit: 100,
          totalItems: 0,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      },
    } as never);

    try {
      const repo = new BlockRepository();
      await repo.getBlockedUsers({ page: 0, limit: 150 });
      expect(getSpy).toHaveBeenLastCalledWith(CORE_CONSTANTS.API_ENDPOINTS.BLOCKS, {
        params: { page: 1, limit: 100 },
      });

      await repo.getBlockedUsers({ page: 2, limit: 0 });
      expect(getSpy).toHaveBeenLastCalledWith(CORE_CONSTANTS.API_ENDPOINTS.BLOCKS, {
        params: { page: 2, limit: 1 },
      });
    } finally {
      getSpy.mockRestore();
    }
  });
});
