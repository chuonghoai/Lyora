import { blockRepository, type IBlockRepository } from '../repositories/block.repository';
import type {
  BlockActionResult,
  BlockedUsersQueryParams,
  BlockStatus,
  PaginatedBlockedUsers,
  UnblockActionResult,
} from '../types/block.types';

export interface IBlockService {
  getBlockedUsers(params?: BlockedUsersQueryParams): Promise<PaginatedBlockedUsers>;
  getBlockStatus(userId: string): Promise<BlockStatus>;
  blockUser(userId: string): Promise<BlockActionResult>;
  unblockUser(userId: string): Promise<UnblockActionResult>;
}

export class BlockService implements IBlockService {
  private readonly repository: IBlockRepository;

  constructor(repository: IBlockRepository = blockRepository) {
    this.repository = repository;
  }

  async getBlockedUsers(
    params: BlockedUsersQueryParams = {},
  ): Promise<PaginatedBlockedUsers> {
    const response = await this.repository.getBlockedUsers(params);
    return (
      response.data ?? {
        items: [],
        meta: {
          page: params.page ?? 1,
          limit: params.limit ?? 20,
          totalItems: 0,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      }
    );
  }

  async getBlockStatus(userId: string): Promise<BlockStatus> {
    const response = await this.repository.getBlockStatus(userId);
    return response.data;
  }

  async blockUser(userId: string): Promise<BlockActionResult> {
    const response = await this.repository.blockUser(userId);
    return response.data;
  }

  async unblockUser(userId: string): Promise<UnblockActionResult> {
    const response = await this.repository.unblockUser(userId);
    return response.data;
  }
}

export const blockService = new BlockService();
