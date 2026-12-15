import { useQuery } from '@tanstack/react-query';
import {
  hashtagService,
  normalizeClientHashtagParam,
} from '../services/hashtag.service';
import { hashtagKeys } from './hashtag.keys';

export function useTrendingHashtagsQuery(
  limit = 7,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: hashtagKeys.trending(limit),
    queryFn: () => hashtagService.getTrending(limit),
    enabled: options?.enabled ?? true,
    staleTime: 2 * 60 * 1000,
  });
}

export function useHashtagSuggestionsQuery(
  q: string,
  limit = 8,
  options?: { enabled?: boolean },
) {
  const clean = normalizeClientHashtagParam(q);
  return useQuery({
    queryKey: hashtagKeys.suggest(clean, limit),
    queryFn: () => hashtagService.suggestHashtags(clean, limit),
    enabled: options?.enabled ?? true,
    staleTime: 60 * 1000,
  });
}

export function useHashtagDetailQuery(
  tag: string,
  options?: { enabled?: boolean },
) {
  const clean = normalizeClientHashtagParam(tag);
  return useQuery({
    queryKey: hashtagKeys.detail(clean),
    queryFn: () => hashtagService.getDetail(clean),
    enabled: Boolean(clean) && (options?.enabled ?? true),
    staleTime: 60 * 1000,
  });
}

export function useMentionSuggestionsQuery(
  q: string,
  limit = 8,
  options?: { enabled?: boolean },
) {
  const clean = q.trim();
  return useQuery({
    queryKey: hashtagKeys.mentions(clean, limit),
    queryFn: () => hashtagService.suggestMentions(clean, limit),
    enabled: options?.enabled ?? true,
    staleTime: 30 * 1000,
  });
}
