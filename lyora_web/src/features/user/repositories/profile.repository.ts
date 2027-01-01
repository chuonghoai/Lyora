import {
  apiClient,
  CORE_CONSTANTS,
  type ApiResponse,
  type PaginationMeta,
  type UserProfile,
} from '@/core';
import type {
  FollowStatusResponse,
  ProfileMediaUploadResult,
  PublicUserProfile,
  UpdateExtendedProfilePayload,
} from '../types/user.types';

export interface BackendFriendSummary {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  isOnline: boolean;
}

export type MyActivityType = 'reacted' | 'commented' | 'shared' | 'saved';

export interface MyActivityQueryParams {
  type: MyActivityType;
  page?: number;
  limit?: number;
}

export interface MyActivityPostSummary {
  id: string;
  content: string;
  author: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  };
  visibility: 'PUBLIC' | 'FRIENDS' | 'PRIVATE';
  mediaPreviewUrl?: string | null;
  mediaType?: 'IMAGE' | 'VIDEO' | 'AUDIO' | null;
  reactionsCount?: number;
  commentsCount?: number;
  sharesCount?: number;
  createdAt: string;
}

export interface MyActivityItem {
  id: string;
  type: 'REACTED' | 'COMMENTED' | 'SHARED' | 'SAVED';
  createdAt: string;
  post: MyActivityPostSummary | null;
  reactionType?: string;
  commentId?: string;
  commentContent?: string;
  shareMode?: string;
  sharedPostCopyId?: string | null;
}

export interface MyActivityPage {
  items: MyActivityItem[];
  meta: PaginationMeta;
}

export interface IProfileRepository {
  getMyProfile(): Promise<ApiResponse<PublicUserProfile | UserProfile>>;
  getPublicProfile?(userId: string): Promise<ApiResponse<PublicUserProfile>>;
  updateMyProfile(
    payload: UpdateExtendedProfilePayload,
  ): Promise<ApiResponse<PublicUserProfile | UserProfile>>;
  uploadProfileMedia?(file: File): Promise<ApiResponse<ProfileMediaUploadResult>>;
  getAcceptedFriends(): Promise<ApiResponse<BackendFriendSummary[]>>;
  getMyActivity?(
    params: MyActivityQueryParams,
  ): Promise<ApiResponse<MyActivityItem[] | MyActivityPage>>;
  followUser?(userId: string): Promise<ApiResponse<FollowStatusResponse>>;
  unfollowUser?(userId: string): Promise<ApiResponse<FollowStatusResponse>>;
}

export class ProfileRepository implements IProfileRepository {
  async getMyProfile(): Promise<ApiResponse<PublicUserProfile | UserProfile>> {
    return apiClient.get<
      ApiResponse<PublicUserProfile | UserProfile>,
      ApiResponse<PublicUserProfile | UserProfile>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.USERS}/me/profile`);
  }

  async getPublicProfile(userId: string): Promise<ApiResponse<PublicUserProfile>> {
    return apiClient.get<ApiResponse<PublicUserProfile>, ApiResponse<PublicUserProfile>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.USERS}/${encodeURIComponent(userId)}/profile`,
    );
  }

  async updateMyProfile(
    payload: UpdateExtendedProfilePayload,
  ): Promise<ApiResponse<PublicUserProfile | UserProfile>> {
    return apiClient.patch<
      ApiResponse<PublicUserProfile | UserProfile>,
      ApiResponse<PublicUserProfile | UserProfile>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.USERS}/me/profile`, payload);
  }

  async uploadProfileMedia(file: File): Promise<ApiResponse<ProfileMediaUploadResult>> {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post<
      ApiResponse<ProfileMediaUploadResult>,
      ApiResponse<ProfileMediaUploadResult>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.USERS}/me/media`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  }

  async getAcceptedFriends(): Promise<ApiResponse<BackendFriendSummary[]>> {
    return apiClient.get<ApiResponse<BackendFriendSummary[]>, ApiResponse<BackendFriendSummary[]>>(
      CORE_CONSTANTS.API_ENDPOINTS.FRIENDS,
    );
  }

  async getMyActivity(
    params: MyActivityQueryParams,
  ): Promise<ApiResponse<MyActivityItem[] | MyActivityPage>> {
    return apiClient.get<
      ApiResponse<MyActivityItem[] | MyActivityPage>,
      ApiResponse<MyActivityItem[] | MyActivityPage>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.POSTS}/my-activity`, {
      params: {
        type: params.type,
        page: params.page ?? 1,
        limit: params.limit ?? 15,
      },
    });
  }
  async followUser(userId: string): Promise<ApiResponse<FollowStatusResponse>> {
    return apiClient.post<ApiResponse<FollowStatusResponse>, ApiResponse<FollowStatusResponse>>(
      `/follows/${encodeURIComponent(userId)}`,
    );
  }

  async unfollowUser(userId: string): Promise<ApiResponse<FollowStatusResponse>> {
    return apiClient.delete<ApiResponse<FollowStatusResponse>, ApiResponse<FollowStatusResponse>>(
      `/follows/${encodeURIComponent(userId)}`,
    );
  }
}

export const profileRepository = new ProfileRepository();
