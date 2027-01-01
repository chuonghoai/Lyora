import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore, type UserProfile } from '@/core';
import type { MyActivityType } from '../repositories/profile.repository';
import { profileService } from '../services/profile.service';
import type { PublicUserProfile, UpdateExtendedProfilePayload } from '../types/user.types';
import { userKeys } from './user.keys';

export function useProfilePageQuery(userId?: string, options?: { enabled?: boolean }) {
  const normalizedId = userId?.trim() || 'me';
  return useQuery({
    queryKey: userKeys.profilePage(normalizedId),
    queryFn: () => profileService.getProfileById(normalizedId),
    enabled: options?.enabled ?? true,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

export function useProfileFriendsDirectoryQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: userKeys.friendsDirectory(),
    queryFn: () => profileService.getFriendsDirectory(),
    enabled: options?.enabled ?? true,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

export function useProfileActivityQuery(userId?: string, options?: { enabled?: boolean }) {
  const normalizedId = userId?.trim() || 'me';
  return useQuery({
    queryKey: userKeys.profileActivity(normalizedId),
    queryFn: () => profileService.getProfileActivity(normalizedId),
    enabled: options?.enabled ?? true,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

export function useProfileMyActivityQuery(
  type: MyActivityType,
  options?: { enabled?: boolean; limit?: number },
) {
  const limit = options?.limit ?? 15;
  return useInfiniteQuery({
    queryKey: [...userKeys.profileActivity('me'), 'my-activity', type, limit] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      profileService.getMyActivity({
        type,
        page: pageParam,
        limit,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasNextPage ? lastPage.meta.page + 1 : undefined,
    enabled: options?.enabled ?? true,
    staleTime: 60 * 1000,
    retry: false,
  });
}

export function useUploadProfileImageMutation() {
  return useMutation({
    mutationFn: (file: File) => profileService.uploadProfileImage(file),
  });
}

export function useUpdateExtendedProfileMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateExtendedProfilePayload) => profileService.updateMyProfile(payload),
    onSuccess: (updatedProfile: PublicUserProfile) => {
      const currentAuthUser = useAuthStore.getState().user;
      if (currentAuthUser) {
        const syncedAuthUser: UserProfile = {
          ...currentAuthUser,
          fullName: updatedProfile.fullName,
          phoneNumber: updatedProfile.phoneNumber ?? null,
          bio: updatedProfile.bio ?? null,
          location: updatedProfile.location ?? null,
          hometown: updatedProfile.hometown ?? null,
          workplace: updatedProfile.workplace ?? null,
          education: updatedProfile.education ?? null,
          website: updatedProfile.website ?? null,
          avatarUrl: updatedProfile.avatarUrl ?? null,
          coverUrl: updatedProfile.coverUrl ?? null,
        };
        useAuthStore.getState().updateUser(syncedAuthUser);
        queryClient.setQueryData(userKeys.profile(), syncedAuthUser);
      }

      queryClient.setQueryData(userKeys.profilePage('me'), updatedProfile);
      queryClient.setQueryData(userKeys.profilePage(updatedProfile.id), updatedProfile);
      void queryClient.invalidateQueries({ queryKey: userKeys.friendsDirectory() });
    },
  });
}

function invalidateFriendshipRelatedQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  updatedProfile: PublicUserProfile,
) {
  queryClient.setQueryData(userKeys.profilePage(updatedProfile.id), updatedProfile);
  void queryClient.invalidateQueries({ queryKey: userKeys.profilePage('me') });
  void queryClient.invalidateQueries({ queryKey: userKeys.friendsDirectory() });
  void queryClient.invalidateQueries({ queryKey: [...userKeys.all, 'profile-page'] });
}

export function useSendFriendRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => profileService.sendFriendRequest(userId),
    onSuccess: (updated) => invalidateFriendshipRelatedQueries(queryClient, updated),
  });
}

export function useCancelFriendRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => profileService.cancelFriendRequest(userId),
    onSuccess: (updated) => invalidateFriendshipRelatedQueries(queryClient, updated),
  });
}

export function useAcceptFriendRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => profileService.acceptFriendRequest(userId),
    onSuccess: (updated) => invalidateFriendshipRelatedQueries(queryClient, updated),
  });
}

export function useRejectFriendRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => profileService.rejectFriendRequest(userId),
    onSuccess: (updated) => invalidateFriendshipRelatedQueries(queryClient, updated),
  });
}

export function useUnfriendMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => profileService.unfriend(userId),
    onSuccess: (updated) => invalidateFriendshipRelatedQueries(queryClient, updated),
  });
}

export function useFollowUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => profileService.followUser(userId),
    onSuccess: (status, userId) => {
      queryClient.setQueryData<PublicUserProfile>(userKeys.profilePage(userId), (prev) =>
        prev
          ? {
              ...prev,
              isFollowing: status.isFollowing,
              followersCount: status.followersCount,
              followingCount: status.followingCount,
            }
          : prev,
      );
      void queryClient.invalidateQueries({ queryKey: userKeys.profilePage('me') });
      void queryClient.invalidateQueries({ queryKey: userKeys.profilePage(userId) });
    },
  });
}

export function useUnfollowUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => profileService.unfollowUser(userId),
    onSuccess: (status, userId) => {
      queryClient.setQueryData<PublicUserProfile>(userKeys.profilePage(userId), (prev) =>
        prev
          ? {
              ...prev,
              isFollowing: status.isFollowing,
              followersCount: status.followersCount,
              followingCount: status.followingCount,
            }
          : prev,
      );
      void queryClient.invalidateQueries({ queryKey: userKeys.profilePage('me') });
      void queryClient.invalidateQueries({ queryKey: userKeys.profilePage(userId) });
    },
  });
}
