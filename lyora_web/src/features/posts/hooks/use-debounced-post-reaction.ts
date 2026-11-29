import { useEffect, useMemo } from 'react';
import {
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { isApiError, toast } from '@/core';
import { postService } from '../services/post.service';
import type {
  PaginatedPostsResult,
  Post,
  ReactionBreakdown,
  ReactionType,
  ReactionUpdateMode,
} from '../types/post.types';
import { postKeys } from './post.keys';
import {
  patchPostInCachedPages,
  updatePostInCachedPages,
} from './use-posts.query';

export const DEFAULT_REACTION_DEBOUNCE_MS = 500;

export interface ReactionSnapshot {
  userReaction: ReactionType | null;
  reactionCount: number;
  reactionBreakdown: ReactionBreakdown;
}

interface PendingReactionEntry {
  baseline: ReactionSnapshot;
  desiredReaction: ReactionType | null;
  timerId: ReturnType<typeof setTimeout> | null;
  seq: number;
}

export interface DebouncedReactionDeps {
  reactPost: (
    postId: string,
    reactionType: ReactionType | null,
    mode?: ReactionUpdateMode,
  ) => Promise<Post>;
  notifyError: (message: string) => void;
}

function captureReactionSnapshot(post: Post): ReactionSnapshot {
  return {
    userReaction: post.userReaction,
    reactionCount: post.reactionCount,
    reactionBreakdown: { ...post.reactionBreakdown },
  };
}

export function applyOptimisticReactionToPost(
  post: Post,
  clickedReaction: ReactionType,
): { nextPost: Post; desiredReaction: ReactionType | null } {
  const previousReaction = post.userReaction;
  const desiredReaction: ReactionType | null =
    previousReaction === clickedReaction ? null : clickedReaction;

  const nextBreakdown: ReactionBreakdown = { ...post.reactionBreakdown };
  if (previousReaction) {
    nextBreakdown[previousReaction] = Math.max(
      0,
      (nextBreakdown[previousReaction] ?? 0) - 1,
    );
  }
  if (desiredReaction) {
    nextBreakdown[desiredReaction] = (nextBreakdown[desiredReaction] ?? 0) + 1;
  }

  const nextCount = Math.max(
    0,
    post.reactionCount - (previousReaction ? 1 : 0) + (desiredReaction ? 1 : 0),
  );

  return {
    desiredReaction,
    nextPost: {
      ...post,
      userReaction: desiredReaction,
      reactionCount: nextCount,
      reactionBreakdown: nextBreakdown,
    },
  };
}

function findCachedPostById(
  queryClient: QueryClient,
  postId: string,
): Post | undefined {
  const detailPost = queryClient.getQueryData<Post>(postKeys.detail(postId));
  if (detailPost) {
    return detailPost;
  }

  const listQueries = queryClient.getQueriesData<
    InfiniteData<PaginatedPostsResult>
  >({ queryKey: postKeys.lists() });

  for (const [, data] of listQueries) {
    if (!data) continue;
    for (const page of data.pages) {
      const matched = page.items.find((item) => item.id === postId);
      if (matched) return matched;
    }
  }

  return undefined;
}

function restoreReactionSnapshot(
  queryClient: QueryClient,
  postId: string,
  snapshot: ReactionSnapshot,
) {
  patchPostInCachedPages(queryClient, postId, (post) => ({
    ...post,
    userReaction: snapshot.userReaction,
    reactionCount: snapshot.reactionCount,
    reactionBreakdown: { ...snapshot.reactionBreakdown },
  }));
}

export function createDebouncedPostReactionCoordinator(
  queryClient: QueryClient,
  delayMs: number = DEFAULT_REACTION_DEBOUNCE_MS,
  deps: DebouncedReactionDeps = {
    reactPost: (postId, reactionType, mode) =>
      postService.reactPost(postId, reactionType, mode),
    notifyError: (message) => toast.error(message),
  },
) {
  const pendingMap = new Map<string, PendingReactionEntry>();

  const commitReaction = async (
    postId: string,
    desiredReaction: ReactionType | null,
    capturedSeq: number,
  ) => {
    try {
      const updatedPost = await deps.reactPost(postId, desiredReaction, 'set');
      const currentEntry = pendingMap.get(postId);
      if (!currentEntry || currentEntry.seq !== capturedSeq) {
        if (currentEntry) {
          currentEntry.baseline = captureReactionSnapshot(updatedPost);
        }
        return;
      }

      pendingMap.delete(postId);
      updatePostInCachedPages(queryClient, updatedPost);
      void queryClient.invalidateQueries({
        queryKey: [...postKeys.all, 'reactions', postId],
      });
    } catch (err) {
      const currentEntry = pendingMap.get(postId);
      if (currentEntry && currentEntry.seq === capturedSeq) {
        restoreReactionSnapshot(queryClient, postId, currentEntry.baseline);
        pendingMap.delete(postId);
      }
      const message = isApiError(err)
        ? err.message
        : err instanceof Error && err.message
          ? err.message
          : 'Không thể bày tỏ cảm xúc lúc này.';
      deps.notifyError(message);
    }
  };

  const react = (
    postId: string,
    clickedReaction: ReactionType,
    fallbackPost?: Post,
  ) => {
    const cachedPost = findCachedPostById(queryClient, postId) ?? fallbackPost;
    if (!cachedPost) {
      void deps.reactPost(postId, clickedReaction, 'toggle').catch((err) => {
        const message = isApiError(err)
          ? err.message
          : err instanceof Error && err.message
            ? err.message
            : 'Không thể bày tỏ cảm xúc lúc này.';
        deps.notifyError(message);
      });
      return;
    }

    const existing = pendingMap.get(postId);
    const baseline =
      existing?.baseline ?? captureReactionSnapshot(cachedPost);

    const { nextPost, desiredReaction } = applyOptimisticReactionToPost(
      cachedPost,
      clickedReaction,
    );

    // UI render ngay lập tức (0ms)
    patchPostInCachedPages(queryClient, postId, (post) => ({
      ...post,
      userReaction: nextPost.userReaction,
      reactionCount: nextPost.reactionCount,
      reactionBreakdown: { ...nextPost.reactionBreakdown },
    }));

    if (existing?.timerId) {
      clearTimeout(existing.timerId);
    }

    const nextSeq = (existing?.seq ?? 0) + 1;
    const timerId = setTimeout(() => {
      const latest = pendingMap.get(postId);
      if (!latest || latest.seq !== nextSeq) return;
      latest.timerId = null;

      if (latest.desiredReaction === latest.baseline.userReaction) {
        pendingMap.delete(postId);
        return;
      }

      void commitReaction(postId, latest.desiredReaction, nextSeq);
    }, delayMs);

    pendingMap.set(postId, {
      baseline,
      desiredReaction,
      timerId,
      seq: nextSeq,
    });
  };

  const flushAndDispose = () => {
    for (const [postId, entry] of pendingMap.entries()) {
      if (entry.timerId) {
        clearTimeout(entry.timerId);
        entry.timerId = null;
        if (entry.desiredReaction !== entry.baseline.userReaction) {
          void deps
            .reactPost(postId, entry.desiredReaction, 'set')
            .catch(() => undefined);
        }
      }
    }
    pendingMap.clear();
  };

  return { react, flushAndDispose };
}

export function useDebouncedPostReaction(
  delayMs: number = DEFAULT_REACTION_DEBOUNCE_MS,
) {
  const queryClient = useQueryClient();

  const coordinator = useMemo(
    () => createDebouncedPostReactionCoordinator(queryClient, delayMs),
    [queryClient, delayMs],
  );

  useEffect(() => {
    return () => {
      coordinator.flushAndDispose();
    };
  }, [coordinator]);

  return { react: coordinator.react };
}
