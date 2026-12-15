import { apiClient, CORE_CONSTANTS, type ApiResponse } from '@/core';
import type {
  AdminHashtagItem,
  AdminHashtagsQueryParams,
  HashtagDetail,
  HashtagStatus,
  HashtagSummary,
  MentionSuggestionUser,
} from '../types/hashtag.types';

export interface IHashtagRepository {
  getTrending(limit?: number): Promise<ApiResponse<HashtagSummary[]>>;
  suggestHashtags(q?: string, limit?: number): Promise<ApiResponse<HashtagSummary[]>>;
  getDetail(tag: string): Promise<ApiResponse<HashtagDetail>>;
  suggestMentions(
    q?: string,
    limit?: number,
  ): Promise<ApiResponse<MentionSuggestionUser[]>>;
  getAdminHashtags(
    params: AdminHashtagsQueryParams,
  ): Promise<ApiResponse<AdminHashtagItem[]>>;
  moderateAdminHashtag(
    id: string,
    payload: { status: HashtagStatus; reason?: string },
  ): Promise<ApiResponse<AdminHashtagItem>>;
  featureAdminHashtag(
    id: string,
    isFeatured: boolean,
  ): Promise<ApiResponse<AdminHashtagItem>>;
}

export class HashtagRepository implements IHashtagRepository {
  async getTrending(limit = 7): Promise<ApiResponse<HashtagSummary[]>> {
    return apiClient.get<
      ApiResponse<HashtagSummary[]>,
      ApiResponse<HashtagSummary[]>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.HASHTAGS}/trending`, {
      params: { limit },
    });
  }

  async suggestHashtags(
    q?: string,
    limit = 8,
  ): Promise<ApiResponse<HashtagSummary[]>> {
    return apiClient.get<
      ApiResponse<HashtagSummary[]>,
      ApiResponse<HashtagSummary[]>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.HASHTAGS}/suggest`, {
      params: {
        ...(q?.trim() ? { q: q.trim() } : {}),
        limit,
      },
    });
  }

  async getDetail(tag: string): Promise<ApiResponse<HashtagDetail>> {
    return apiClient.get<ApiResponse<HashtagDetail>, ApiResponse<HashtagDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.HASHTAGS}/${encodeURIComponent(tag)}`,
    );
  }

  async suggestMentions(
    q?: string,
    limit = 8,
  ): Promise<ApiResponse<MentionSuggestionUser[]>> {
    return apiClient.get<
      ApiResponse<MentionSuggestionUser[]>,
      ApiResponse<MentionSuggestionUser[]>
    >(CORE_CONSTANTS.API_ENDPOINTS.FRIENDS_MENTION_SUGGESTIONS, {
      params: {
        ...(q?.trim() ? { q: q.trim() } : {}),
        limit,
      },
    });
  }

  async getAdminHashtags(
    params: AdminHashtagsQueryParams,
  ): Promise<ApiResponse<AdminHashtagItem[]>> {
    return apiClient.get<
      ApiResponse<AdminHashtagItem[]>,
      ApiResponse<AdminHashtagItem[]>
    >(CORE_CONSTANTS.API_ENDPOINTS.ADMIN_HASHTAGS, { params });
  }

  async moderateAdminHashtag(
    id: string,
    payload: { status: HashtagStatus; reason?: string },
  ): Promise<ApiResponse<AdminHashtagItem>> {
    return apiClient.patch<
      ApiResponse<AdminHashtagItem>,
      ApiResponse<AdminHashtagItem>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_HASHTAGS}/${encodeURIComponent(id)}/moderate`,
      payload,
    );
  }

  async featureAdminHashtag(
    id: string,
    isFeatured: boolean,
  ): Promise<ApiResponse<AdminHashtagItem>> {
    return apiClient.patch<
      ApiResponse<AdminHashtagItem>,
      ApiResponse<AdminHashtagItem>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_HASHTAGS}/${encodeURIComponent(id)}/feature`,
      { isFeatured },
    );
  }
}

export const hashtagRepository = new HashtagRepository();
