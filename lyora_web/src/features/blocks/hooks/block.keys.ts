import type { BlockedUsersQueryParams } from '../types/block.types';

export const blockKeys = {
  all: ['blocks'] as const,
  lists: () => [...blockKeys.all, 'list'] as const,
  list: (params: BlockedUsersQueryParams = {}) =>
    [...blockKeys.lists(), params] as const,
  statuses: () => [...blockKeys.all, 'status'] as const,
  status: (userId: string) => [...blockKeys.statuses(), userId] as const,
};
