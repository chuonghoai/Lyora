import type { PaginationMeta } from '@/core';
import { moderateHashtagSchema } from '../models/hashtag.schema';
import {
  hashtagRepository,
  type IHashtagRepository,
} from '../repositories/hashtag.repository';
import type {
  AdminHashtagItem,
  AdminHashtagsQueryParams,
  FeatureHashtagPayload,
  HashtagDetail,
  HashtagSummary,
  MentionSuggestionUser,
  ModerateHashtagPayload,
  PaginatedAdminHashtagsResult,
} from '../types/hashtag.types';

export function normalizeClientHashtagParam(raw: string): string {
  return raw.replace(/^#+/, '').trim();
}

export class HashtagService {
  private readonly repository: IHashtagRepository;

  constructor(repository: IHashtagRepository = hashtagRepository) {
    this.repository = repository;
  }

  async getTrending(limit = 7): Promise<HashtagSummary[]> {
    const response = await this.repository.getTrending(limit);
    return response.data ?? [];
  }

  async suggestHashtags(q?: string, limit = 8): Promise<HashtagSummary[]> {
    const clean = q ? normalizeClientHashtagParam(q) : undefined;
    const response = await this.repository.suggestHashtags(clean, limit);
    return response.data ?? [];
  }

  async getDetail(tag: string): Promise<HashtagDetail> {
    const clean = normalizeClientHashtagParam(tag);
    if (!clean) {
      throw new Error('Hashtag không hợp lệ');
    }
    const response = await this.repository.getDetail(clean);
    return response.data;
  }

  async suggestMentions(
    q?: string,
    limit = 8,
  ): Promise<MentionSuggestionUser[]> {
    const response = await this.repository.suggestMentions(q, limit);
    return response.data ?? [];
  }

  async getAdminHashtags(
    params: AdminHashtagsQueryParams = {},
  ): Promise<PaginatedAdminHashtagsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const cleanParams: AdminHashtagsQueryParams = {
      page,
      limit,
      ...(params.search?.trim() ? { search: params.search.trim() } : {}),
      ...(params.status && params.status !== 'ALL'
        ? { status: params.status }
        : {}),
      ...(params.featuredOnly ? { featuredOnly: params.featuredOnly } : {}),
      ...(params.sort ? { sort: params.sort } : {}),
    };

    const response = await this.repository.getAdminHashtags(cleanParams);
    const items = response.data ?? [];
    const fallbackMeta: PaginationMeta = {
      page,
      limit,
      totalItems: items.length,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: page > 1,
    };

    return {
      items,
      meta: response.meta ?? fallbackMeta,
    };
  }

  async moderateAdminHashtag(
    payload: ModerateHashtagPayload,
  ): Promise<AdminHashtagItem> {
    const parsed = moderateHashtagSchema.safeParse({
      status: payload.status,
      reason: payload.reason,
    });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Thông tin kiểm duyệt không hợp lệ',
      );
    }
    const response = await this.repository.moderateAdminHashtag(payload.id, {
      status: parsed.data.status,
      ...(parsed.data.reason ? { reason: parsed.data.reason } : {}),
    });
    return response.data;
  }

  async featureAdminHashtag(
    payload: FeatureHashtagPayload,
  ): Promise<AdminHashtagItem> {
    const response = await this.repository.featureAdminHashtag(
      payload.id,
      payload.isFeatured,
    );
    return response.data;
  }
}

export const hashtagService = new HashtagService();
