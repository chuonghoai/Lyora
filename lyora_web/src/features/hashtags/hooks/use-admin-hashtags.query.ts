import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { postKeys } from '../../posts/hooks/post.keys';
import { hashtagService } from '../services/hashtag.service';
import type {
  AdminHashtagItem,
  AdminHashtagsQueryParams,
  FeatureHashtagPayload,
  ModerateHashtagPayload,
} from '../types/hashtag.types';
import { hashtagKeys } from './hashtag.keys';

export function useAdminHashtagsQuery(
  params: AdminHashtagsQueryParams = {},
  options?: { enabled?: boolean },
) {
  const normalized: AdminHashtagsQueryParams = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
    search: params.search?.trim() || undefined,
    status: params.status && params.status !== 'ALL' ? params.status : undefined,
    featuredOnly: params.featuredOnly,
    sort: params.sort ?? 'posts_desc',
  };

  return useQuery({
    queryKey: hashtagKeys.adminList(normalized),
    queryFn: () => hashtagService.getAdminHashtags(normalized),
    placeholderData: keepPreviousData,
    enabled: options?.enabled ?? true,
    staleTime: 30 * 1000,
  });
}

export function useModerateAdminHashtagMutation() {
  const queryClient = useQueryClient();

  return useMutation<AdminHashtagItem, unknown, ModerateHashtagPayload>({
    mutationFn: (payload: ModerateHashtagPayload) =>
      hashtagService.moderateAdminHashtag(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: hashtagKeys.all });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: postKeys.adminLists() });
    },
  });
}

export function useFeatureAdminHashtagMutation() {
  const queryClient = useQueryClient();

  return useMutation<AdminHashtagItem, unknown, FeatureHashtagPayload>({
    mutationFn: (payload: FeatureHashtagPayload) =>
      hashtagService.featureAdminHashtag(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: hashtagKeys.all });
    },
  });
}
