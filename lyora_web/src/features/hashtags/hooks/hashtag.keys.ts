import type { AdminHashtagsQueryParams } from '../types/hashtag.types';

export const hashtagKeys = {
  all: ['hashtags'] as const,
  trending: (limit = 7) => [...hashtagKeys.all, 'trending', limit] as const,
  suggest: (q = '', limit = 8) =>
    [...hashtagKeys.all, 'suggest', q.trim().toLowerCase(), limit] as const,
  detail: (tag: string) =>
    [...hashtagKeys.all, 'detail', tag.trim().toLowerCase()] as const,
  mentions: (q = '', limit = 8) =>
    [...hashtagKeys.all, 'mentions', q.trim().toLowerCase(), limit] as const,
  adminAll: () => [...hashtagKeys.all, 'admin'] as const,
  adminList: (params: AdminHashtagsQueryParams = {}) =>
    [...hashtagKeys.adminAll(), 'list', params] as const,
};
