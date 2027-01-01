import { apiClient, CORE_CONSTANTS, type ApiResponse } from '@/core';
import type {
  BlockActionResult,
  BlockedUsersQueryParams,
  BlockStatus,
  PaginatedBlockedUsers,
  UnblockActionResult,
} from '../types/block.types';

export interface IBlockRepository {
  getBlockedUsers(
    params?: BlockedUsersQueryParams,
  ): Promise<ApiResponse<PaginatedBlockedUsers>>;
  getBlockStatus(userId: string): Promise<ApiResponse<BlockStatus>>;
  blockUser(userId: string): Promise<ApiResponse<BlockActionResult>>;
  unblockUser(userId: string): Promise<ApiResponse<UnblockActionResult>>;
}

export const MAX_BLOCKED_USERS_LIMIT = 100;

export class BlockRepository implements IBlockRepository {
  async getBlockedUsers(
    params: BlockedUsersQueryParams = {},
  ): Promise<ApiResponse<PaginatedBlockedUsers>> {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(MAX_BLOCKED_USERS_LIMIT, Math.max(1, params.limit ?? 20));
    return apiClient.get<
      ApiResponse<PaginatedBlockedUsers>,
      ApiResponse<PaginatedBlockedUsers>
    >(CORE_CONSTANTS.API_ENDPOINTS.BLOCKS, {
      params: {
        page,
        limit,
        ...(params.search?.trim() ? { search: params.search.trim() } : {}),
      },
    });
  }

  async getBlockStatus(userId: string): Promise<ApiResponse<BlockStatus>> {
    return apiClient.get<ApiResponse<BlockStatus>, ApiResponse<BlockStatus>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.BLOCKS}/status/${encodeURIComponent(userId)}`,
    );
  }

  async blockUser(userId: string): Promise<ApiResponse<BlockActionResult>> {
    return apiClient.post<
      ApiResponse<BlockActionResult>,
      ApiResponse<BlockActionResult>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.BLOCKS}/${encodeURIComponent(userId)}`);
  }

  async unblockUser(userId: string): Promise<ApiResponse<UnblockActionResult>> {
    return apiClient.delete<
      ApiResponse<UnblockActionResult>,
      ApiResponse<UnblockActionResult>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.BLOCKS}/${encodeURIComponent(userId)}`);
  }
}

export const blockRepository = new BlockRepository();
