import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore } from '@/core';
import { useCreateDirectConversationMutation } from '@/features/conversations';
import { useAcceptedFriendsQuery } from '@/features/friends';
import type { TextMentionInput } from '@/features/hashtags';
import {
  createCommentSchema,
  parseAiModerationBlockError,
  useCommentReactionsQuery,
  useCreateCommentMutation,
  useDebouncedPostReaction,
  useInfinitePostCommentsQuery,
  useInfinitePostsQuery,
  usePostDetailQuery,
  usePostReactionsQuery,
  usePostSharesQuery,
  useReactCommentMutation,
  useSharePostMutation,
  useUploadPostMediaMutation,
  type Post,
  type PostComment,
  type PostMediaItem,
  type PostVisibility,
  type ReactionType,
} from '@/features/posts';
import { getClientProfilePath, ROUTES } from '@/routes/paths';
import type {
  FriendContactItem,
  MediaLightboxState,
  ReactionsPopoverState,
  ReplyingCommentTarget,
} from '../home/post-feed.controller';
import type { ReactionsModalTarget } from '../home/PostReactionsModal';
import {
  getActivePipPostId,
  peekPendingPipResume,
  subscribeActivePipPostId,
  subscribeVideoPipReturn,
} from './video-pip-session';

export type VideoScopeFilter = 'ALL' | 'FRIENDS' | 'MINE';

export const DEFAULT_VIDEO_MUTED = false;
export const VIDEO_PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
export type VideoPlaybackRate = (typeof VIDEO_PLAYBACK_RATES)[number];
export const DEFAULT_VIDEO_PLAYBACK_RATE: VideoPlaybackRate = 1;

export type VideoEndedAction = 'next-clip' | 'next-post' | 'stop';

export function resolveVideoEndedAction(params: {
  isActivePost: boolean;
  isAutoPlayEnabled: boolean;
  activeClipIndex: number;
  totalClips: number;
}): VideoEndedAction {
  if (!params.isActivePost || !params.isAutoPlayEnabled) {
    return 'stop';
  }
  if (params.totalClips > 1 && params.activeClipIndex < params.totalClips - 1) {
    return 'next-clip';
  }
  return 'next-post';
}

export const VIDEO_WHEEL_MIN_DELTA = 36;
export const VIDEO_NATIVE_CONTROLS_BOTTOM_ZONE_PX = 84;
export const VIDEO_NATIVE_MENU_RIGHT_ZONE_PX = 240;
export const VIDEO_NATIVE_MENU_BOTTOM_ZONE_PX = 280;

export interface VideoStageWheelCheckInput {
  deltaX: number;
  deltaY: number;
  ctrlKey: boolean;
  metaKey: boolean;
  hasOpenModal: boolean;
  isInsideWheelIgnoreRegion: boolean;
  isInsideScrollableRegion: boolean;
  videoPointerOffset?: {
    distanceFromBottom: number;
    distanceFromRight: number;
  } | null;
}

export function shouldIgnoreVideoStageWheel(input: VideoStageWheelCheckInput): boolean {
  if (input.hasOpenModal || input.ctrlKey || input.metaKey) {
    return true;
  }
  if (input.isInsideWheelIgnoreRegion || input.isInsideScrollableRegion) {
    return true;
  }
  if (Math.abs(input.deltaX) > Math.abs(input.deltaY)) {
    return true;
  }
  if (Math.abs(input.deltaY) < VIDEO_WHEEL_MIN_DELTA) {
    return true;
  }
  if (input.videoPointerOffset) {
    const { distanceFromBottom, distanceFromRight } = input.videoPointerOffset;
    if (distanceFromBottom >= 0 && distanceFromBottom <= VIDEO_NATIVE_CONTROLS_BOTTOM_ZONE_PX) {
      return true;
    }
    if (
      distanceFromBottom >= 0 &&
      distanceFromBottom <= VIDEO_NATIVE_MENU_BOTTOM_ZONE_PX &&
      distanceFromRight >= 0 &&
      distanceFromRight <= VIDEO_NATIVE_MENU_RIGHT_ZONE_PX
    ) {
      return true;
    }
  }
  return false;
}

export function extractPostVideos(post: Post): PostMediaItem[] {
  return (post.media ?? []).filter((item) => item.type === 'VIDEO');
}

export function extractPostAuxiliaryMedia(post: Post): {
  images: PostMediaItem[];
  audios: PostMediaItem[];
} {
  const media = post.media ?? [];
  return {
    images: media.filter((item) => item.type === 'IMAGE'),
    audios: media.filter((item) => item.type === 'AUDIO'),
  };
}

export function getNextClipIndex(
  currentIndex: number,
  totalClips: number,
  direction: 'prev' | 'next',
): number {
  if (totalClips <= 1) return 0;
  const safeCurrent = Math.max(0, Math.min(currentIndex, totalClips - 1));
  if (direction === 'prev') {
    return (safeCurrent - 1 + totalClips) % totalClips;
  }
  return (safeCurrent + 1) % totalClips;
}

export function formatVideoDuration(totalSeconds?: number): string | null {
  if (typeof totalSeconds !== 'number' || !Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return null;
  }
  const rounded = Math.round(totalSeconds);
  const minutes = Math.floor(rounded / 60);
  const seconds = rounded % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function mergeFocusedVideoPost(
  feedPosts: Post[],
  focusedPost: Post | null | undefined,
): Post[] {
  const videoFeed = feedPosts.filter((post) => extractPostVideos(post).length > 0);
  if (!focusedPost || extractPostVideos(focusedPost).length === 0) {
    return videoFeed;
  }
  if (videoFeed.some((post) => post.id === focusedPost.id)) {
    return videoFeed;
  }
  return [focusedPost, ...videoFeed];
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName;
  return (
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    target.isContentEditable
  );
}

export function useVideosController() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);
  const isAuthenticated = Boolean(currentUser);
  const requestedPostId = searchParams.get('post')?.trim() || null;

  const requireAuthForAction = useCallback(
    (message = 'Vui lòng đăng nhập để tương tác với bài viết.'): boolean => {
      if (currentUser) return true;
      toast.info(message);
      navigate(ROUTES.AUTH.LOGIN, { state: { from: location } });
      return false;
    },
    [currentUser, location, navigate],
  );

  const [scopeFilter, setScopeFilter] = useState<VideoScopeFilter>('ALL');
  const [isAutoPlayEnabled, setIsAutoPlayEnabled] = useState(true);
  const [isMuted, setIsMuted] = useState<boolean>(DEFAULT_VIDEO_MUTED);
  const [playbackRate, setPlaybackRate] = useState<VideoPlaybackRate>(DEFAULT_VIDEO_PLAYBACK_RATE);
  const [pipPostId, setPipPostId] = useState<string | null>(() => getActivePipPostId());
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [clipIndexByPost, setClipIndexByPost] = useState<Record<string, number>>(() => {
    const pending = peekPendingPipResume();
    return pending ? { [pending.postId]: pending.clipIndex } : {};
  });

  // Comment & modal states
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentMentionDrafts, setCommentMentionDrafts] = useState<
    Record<string, TextMentionInput[]>
  >({});
  const [commentMediaDrafts, setCommentMediaDrafts] = useState<
    Record<string, PostMediaItem | null>
  >({});
  const [commentErrors, setCommentErrors] = useState<Record<string, string>>({});
  const [replyingComments, setReplyingComments] = useState<
    Record<string, ReplyingCommentTarget | null>
  >({});
  const [mobileCommentsOpenMap, setMobileCommentsOpenMap] = useState<Record<string, boolean>>({});
  const [reactionsPopover, setReactionsPopover] = useState<ReactionsPopoverState | null>(null);
  const [shareTargetPostId, setShareTargetPostId] = useState<string | null>(null);
  const [sharesModalState, setSharesModalState] = useState<{
    postId: string;
    page: number;
  } | null>(null);
  const [lightbox, setLightbox] = useState<MediaLightboxState | null>(null);

  const commentPendingFilesRef = useRef<Map<string, File>>(new Map());
  const isSubmittingCommentRef = useRef(false);
  const createdBlobUrlsRef = useRef<Set<string>>(new Set());
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const wheelLockUntilRef = useRef<number>(0);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartIsolatedRef = useRef<boolean>(false);
  const pendingAdvanceAfterFetchRef = useRef<boolean>(false);

  const queryParams = useMemo(() => {
    if (isAuthenticated && scopeFilter === 'MINE') {
      return { filter: 'mine' as const, visibility: undefined, mediaType: 'VIDEO' as const, limit: 6 };
    }
    if (isAuthenticated && scopeFilter === 'FRIENDS') {
      return { filter: 'friends' as const, visibility: undefined, mediaType: 'VIDEO' as const, limit: 6 };
    }
    return { filter: 'all' as const, visibility: undefined, mediaType: 'VIDEO' as const, limit: 6 };
  }, [isAuthenticated, scopeFilter]);

  const videosQuery = useInfinitePostsQuery(queryParams);
  const focusedPostQuery = usePostDetailQuery(requestedPostId);
  const acceptedFriendsQuery = useAcceptedFriendsQuery({
    enabled: isAuthenticated && Boolean(reactionsPopover),
  });
  const createDirectConversationMutation = useCreateDirectConversationMutation();

  const reactCommentMutation = useReactCommentMutation();
  const debouncedReaction = useDebouncedPostReaction();
  const sharePostMutation = useSharePostMutation();
  const createCommentMutation = useCreateCommentMutation();
  const uploadMediaMutation = useUploadPostMediaMutation();

  const postReactionsQuery = usePostReactionsQuery(
    reactionsPopover && !reactionsPopover.commentId
      ? reactionsPopover.postId
      : null,
    {
      page: reactionsPopover?.page ?? 1,
      limit: 10,
      reactionType: reactionsPopover?.reactionType,
    },
  );
  const commentReactionsQuery = useCommentReactionsQuery(
    reactionsPopover?.commentId ? reactionsPopover.postId : null,
    reactionsPopover?.commentId ?? null,
    {
      page: reactionsPopover?.page ?? 1,
      limit: 10,
      reactionType: reactionsPopover?.reactionType,
    },
  );
  const activeReactionsQuery = reactionsPopover?.commentId
    ? commentReactionsQuery
    : postReactionsQuery;
  const postSharesQuery = usePostSharesQuery(sharesModalState?.postId ?? null, {
    page: sharesModalState?.page ?? 1,
    limit: 10,
  });

  const rawFeedPosts = useMemo(
    () => videosQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [videosQuery.data],
  );

  const posts = useMemo(
    () => mergeFocusedVideoPost(rawFeedPosts, focusedPostQuery.data),
    [rawFeedPosts, focusedPostQuery.data],
  );

  const friends = useMemo<FriendContactItem[]>(
    () =>
      (acceptedFriendsQuery.data ?? []).map((friend) => ({
        id: friend.id,
        fullName: friend.fullName,
        avatarUrl: friend.avatarUrl,
        isOnline: friend.isOnline ?? false,
      })),
    [acceptedFriendsQuery.data],
  );

  const resolvedActivePostId = useMemo(() => {
    if (activePostId && posts.some((post) => post.id === activePostId)) {
      return activePostId;
    }
    if (requestedPostId && posts.some((post) => post.id === requestedPostId)) {
      return requestedPostId;
    }
    return posts[0]?.id ?? null;
  }, [activePostId, posts, requestedPostId]);

  const activePostIndex = useMemo(() => {
    if (!resolvedActivePostId) return 0;
    const found = posts.findIndex((post) => post.id === resolvedActivePostId);
    return found >= 0 ? found : 0;
  }, [posts, resolvedActivePostId]);

  const activePost = useMemo<Post | null>(
    () => posts[activePostIndex] ?? null,
    [posts, activePostIndex],
  );

  const activeCommentsQuery = useInfinitePostCommentsQuery(activePost?.id ?? null, 15);

  const activePostComments = useMemo<PostComment[]>(() => {
    if (!activePost) return [];
    const pages = activeCommentsQuery.data?.pages;
    if (!pages || pages.length === 0) {
      return activePost.comments;
    }
    const seen = new Set<string>();
    const merged: PostComment[] = [];
    for (const page of pages) {
      for (const item of page.items) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
    }
    return merged;
  }, [activePost, activeCommentsQuery.data]);

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = videosQuery;

  const canScrollPrev = activePostIndex > 0;
  const canScrollNext = activePostIndex < posts.length - 1 || Boolean(hasNextPage);

  const totalItems = Math.max(
    videosQuery.data?.pages[0]?.meta.totalItems ?? 0,
    posts.length,
  );

  const reactionsModalPost = useMemo<Post | null>(() => {
    if (!reactionsPopover) return null;
    return posts.find((post) => post.id === reactionsPopover.postId) ?? null;
  }, [reactionsPopover, posts]);

  const shareTargetPost = useMemo<Post | null>(() => {
    if (!shareTargetPostId) return null;
    return posts.find((post) => post.id === shareTargetPostId) ?? null;
  }, [shareTargetPostId, posts]);

  const sharesModalPost = useMemo<Post | null>(() => {
    if (!sharesModalState) return null;
    return posts.find((post) => post.id === sharesModalState.postId) ?? null;
  }, [sharesModalState, posts]);

  const reactionsModalTarget = useMemo<ReactionsModalTarget | null>(() => {
    if (!reactionsPopover || !reactionsModalPost) return null;
    if (reactionsPopover.commentId) {
      const commentSource =
        reactionsModalPost.id === activePost?.id
          ? activePostComments
          : reactionsModalPost.comments;
      const comment = commentSource.find(
        (c) => c.id === reactionsPopover.commentId,
      );
      if (!comment) return null;
      return {
        kind: 'COMMENT',
        reactionCount: comment.reactionCount ?? 0,
        reactionBreakdown: comment.reactionBreakdown ?? {
          LIKE: 0,
          LOVE: 0,
          HAHA: 0,
          WOW: 0,
          SAD: 0,
          ANGRY: 0,
        },
      };
    }
    return {
      kind: 'POST',
      reactionCount: reactionsModalPost.reactionCount,
      reactionBreakdown: reactionsModalPost.reactionBreakdown,
    };
  }, [reactionsPopover, reactionsModalPost, activePost?.id, activePostComments]);

  const isDeepLinkUnavailable = Boolean(
    requestedPostId &&
      !focusedPostQuery.isLoading &&
      (focusedPostQuery.isError ||
        (focusedPostQuery.data && extractPostVideos(focusedPostQuery.data).length === 0)),
  );

  // Prefetch next page when user nears the last 2 video posts
  useEffect(() => {
    if (
      posts.length > 0 &&
      activePostIndex >= posts.length - 2 &&
      hasNextPage &&
      !isFetchingNextPage
    ) {
      void fetchNextPage();
    }
  }, [activePostIndex, posts.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Auto-advance once next page finishes loading if user triggered "next" at the end
  useEffect(() => {
    if (!pendingAdvanceAfterFetchRef.current || isFetchingNextPage) return;
    const nextPost = posts[activePostIndex + 1];
    if (nextPost) {
      pendingAdvanceAfterFetchRef.current = false;
      setActivePostId(nextPost.id);
    } else if (!hasNextPage) {
      pendingAdvanceAfterFetchRef.current = false;
    }
  }, [posts, activePostIndex, isFetchingNextPage, hasNextPage]);

  // Đồng bộ bài đăng đang phát Picture-in-Picture & khôi phục vị trí khi bấm "Quay lại tab"
  useEffect(() => {
    return subscribeActivePipPostId((nextPipPostId) => {
      setPipPostId(nextPipPostId);
    });
  }, []);

  useEffect(() => {
    return subscribeVideoPipReturn((payload) => {
      setActivePostId(payload.postId);
      setClipIndexByPost((prev) => ({
        ...prev,
        [payload.postId]: payload.clipIndex,
      }));
    });
  }, []);

  // Cleanup created blob URLs on unmount
  useEffect(() => {
    const blobUrls = createdBlobUrlsRef.current;
    const pendingFiles = commentPendingFilesRef.current;
    return () => {
      blobUrls.forEach((url) => URL.revokeObjectURL(url));
      blobUrls.clear();
      pendingFiles.clear();
    };
  }, []);

  const handleSelectScopeFilter = (scope: VideoScopeFilter) => {
    setScopeFilter(scope);
    setActivePostId(null);
    if (requestedPostId) {
      setSearchParams(new URLSearchParams(), { replace: true });
    }
  };

  const handleClearDeepLink = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const handleRefreshVideos = async () => {
    const result = await videosQuery.refetch();
    if (result.isError) {
      toast.error('Không thể làm mới danh sách video. Vui lòng thử lại.');
      return;
    }
    toast.info('Đã làm mới danh sách video mới nhất.');
  };

  const handleLoadMoreComments = () => {
    if (activeCommentsQuery.hasNextPage && !activeCommentsQuery.isFetchingNextPage) {
      void activeCommentsQuery.fetchNextPage();
    }
  };

  const handleToggleAutoPlay = () => {
    setIsAutoPlayEnabled((prev) => {
      const next = !prev;
      toast.info(
        next ? 'Đã bật tự phát video tiếp theo.' : 'Đã tắt tự phát video tiếp theo.',
      );
      return next;
    });
  };

  const handleToggleMute = () => {
    setIsMuted((prev) => !prev);
  };

  const handleSyncMuted = useCallback((muted: boolean) => {
    setIsMuted(muted);
  }, []);

  const handleSelectPlaybackRate = useCallback((rate: VideoPlaybackRate) => {
    setPlaybackRate(rate);
  }, []);

  const handleActivatePost = (postId: string) => {
    setActivePostId(postId);
  };

  const handleStepClip = useCallback(
    (postId: string, totalClips: number, direction: 'prev' | 'next') => {
      if (totalClips <= 1) return;
      setActivePostId(postId);
      setClipIndexByPost((prev) => ({
        ...prev,
        [postId]: getNextClipIndex(prev[postId] ?? 0, totalClips, direction),
      }));
    },
    [],
  );

  const handleSelectClip = (postId: string, clipIndex: number) => {
    setActivePostId(postId);
    setClipIndexByPost((prev) => ({
      ...prev,
      [postId]: Math.max(0, clipIndex),
    }));
  };

  const handleScrollToAdjacentPost = useCallback(
    (direction: 'prev' | 'next') => {
      if (posts.length === 0) return;

      if (direction === 'prev') {
        if (activePostIndex <= 0) return;
        const prevPost = posts[activePostIndex - 1];
        if (!prevPost) return;
        pendingAdvanceAfterFetchRef.current = false;
        setActivePostId(prevPost.id);
        return;
      }

      if (activePostIndex < posts.length - 1) {
        const nextPost = posts[activePostIndex + 1];
        if (!nextPost) return;
        pendingAdvanceAfterFetchRef.current = false;
        setActivePostId(nextPost.id);
        return;
      }

      if (hasNextPage && !isFetchingNextPage) {
        pendingAdvanceAfterFetchRef.current = true;
        void fetchNextPage();
      }
    },
    [posts, activePostIndex, hasNextPage, isFetchingNextPage, fetchNextPage],
  );

  const isInsideScrollableIsolatedRegion = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    const isolated = target.closest<HTMLElement>('[data-video-scroll-isolated="true"]');
    if (!isolated) return false;
    return isolated.scrollHeight > isolated.clientHeight + 2;
  };

  const handleStageWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      if (reactionsPopover || lightbox || shareTargetPostId || sharesModalState) return;
      if (isInsideScrollableIsolatedRegion(event.target)) return;
      if (Math.abs(event.deltaY) < 28) return;
      const isInsideWheelIgnoreRegion =
        event.target instanceof HTMLElement &&
        Boolean(event.target.closest('[data-video-wheel-ignore="true"]'));

      let videoPointerOffset: { distanceFromBottom: number; distanceFromRight: number } | null =
        null;
      if (event.target instanceof HTMLVideoElement) {
        const rect = event.target.getBoundingClientRect();
        videoPointerOffset = {
          distanceFromBottom: rect.bottom - event.clientY,
          distanceFromRight: rect.right - event.clientX,
        };
      }

      if (
        shouldIgnoreVideoStageWheel({
          deltaX: event.deltaX,
          deltaY: event.deltaY,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          hasOpenModal: Boolean(reactionsPopover || lightbox),
          isInsideWheelIgnoreRegion,
          isInsideScrollableRegion: isInsideScrollableIsolatedRegion(event.target),
          videoPointerOffset,
        })
      ) {
        return;
      }

      const now = Date.now();
      if (now < wheelLockUntilRef.current) return;

      const direction: 'prev' | 'next' = event.deltaY > 0 ? 'next' : 'prev';
      if (direction === 'prev' && !canScrollPrev) return;
      if (direction === 'next' && !canScrollNext) return;

      wheelLockUntilRef.current = now + 520;
      handleScrollToAdjacentPost(direction);
    },
    [
      reactionsPopover,
      lightbox,
      shareTargetPostId,
      sharesModalState,
      canScrollPrev,
      canScrollNext,
      handleScrollToAdjacentPost,
    ],
  );

  const handleStageTouchStart = useCallback((event: React.TouchEvent<HTMLDivElement>) => {
    touchStartIsolatedRef.current = isInsideScrollableIsolatedRegion(event.target);
    touchStartYRef.current = event.touches[0]?.clientY ?? null;
  }, []);

  const handleStageTouchEnd = useCallback(
    (event: React.TouchEvent<HTMLDivElement>) => {
      const startY = touchStartYRef.current;
      touchStartYRef.current = null;
      if (
        startY === null ||
        touchStartIsolatedRef.current ||
        reactionsPopover ||
        lightbox ||
        shareTargetPostId ||
        sharesModalState
      ) {
        return;
      }
      const endY = event.changedTouches[0]?.clientY;
      if (typeof endY !== 'number') return;
      const deltaY = startY - endY;
      if (Math.abs(deltaY) < 56) return;

      const direction: 'prev' | 'next' = deltaY > 0 ? 'next' : 'prev';
      if (direction === 'prev' && !canScrollPrev) return;
      if (direction === 'next' && !canScrollNext) return;

      handleScrollToAdjacentPost(direction);
    },
    [
      reactionsPopover,
      lightbox,
      shareTargetPostId,
      sharesModalState,
      canScrollPrev,
      canScrollNext,
      handleScrollToAdjacentPost,
    ],
  );

  // Keyboard shortcuts for active multi-video post & lightbox/modal
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (lightbox) {
          setLightbox(null);
          return;
        }
        if (shareTargetPostId) {
          if (!sharePostMutation.isPending) setShareTargetPostId(null);
          return;
        }
        if (sharesModalState) {
          setSharesModalState(null);
          return;
        }
        if (reactionsPopover) {
          setReactionsPopover(null);
          return;
        }
      }

      if (lightbox) {
        if (event.key === 'ArrowLeft') {
          setLightbox((prev) =>
            prev
              ? { ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length }
              : null,
          );
        } else if (event.key === 'ArrowRight') {
          setLightbox((prev) =>
            prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null,
          );
        }
        return;
      }

      if (
        shareTargetPostId ||
        sharesModalState ||
        reactionsPopover ||
        isEditableElement(event.target)
      ) {
        return;
      }

      if (event.key.toLowerCase() === 'm') {
        setIsMuted((prev) => !prev);
        return;
      }

      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        handleScrollToAdjacentPost(event.key === 'ArrowUp' ? 'prev' : 'next');
        return;
      }

      if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && resolvedActivePostId) {
        const activePost = posts.find((post) => post.id === resolvedActivePostId);
        if (!activePost) return;
        const videos = extractPostVideos(activePost);
        if (videos.length > 1) {
          event.preventDefault();
          handleStepClip(
            activePost.id,
            videos.length,
            event.key === 'ArrowLeft' ? 'prev' : 'next',
          );
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    lightbox,
    shareTargetPostId,
    sharesModalState,
    sharePostMutation.isPending,
    reactionsPopover,
    resolvedActivePostId,
    posts,
    handleStepClip,
    handleScrollToAdjacentPost,
  ]);

  // Post interactions
  const handleReactPost = (postId: string, reactionType: ReactionType) => {
    if (!requireAuthForAction()) return;
    const targetPost = posts.find((item) => item.id === postId);
    debouncedReaction.react(postId, reactionType, targetPost);
  };

  const handleReactComment = async (
    postId: string,
    commentId: string,
    reactionType: ReactionType,
  ) => {
    if (!requireAuthForAction()) return;
    try {
      await reactCommentMutation.mutateAsync({ postId, commentId, reactionType });
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : 'Không thể bày tỏ cảm xúc với bình luận lúc này.';
      toast.error(message);
    }
  };

  const handleSharePost = (postId: string) => {
    if (!requireAuthForAction()) return;
    setShareTargetPostId(postId);
  };

  const handleCloseShareModal = () => {
    if (!sharePostMutation.isPending) {
      setShareTargetPostId(null);
    }
  };

  const handleShareToFeed = async (payload: {
    content: string;
    visibility: PostVisibility;
  }) => {
    if (!shareTargetPostId) return;
    try {
      await sharePostMutation.mutateAsync({
        postId: shareTargetPostId,
        mode: 'FEED',
        content: payload.content,
        visibility: payload.visibility,
      });
      setShareTargetPostId(null);
      toast.success('Đã chia sẻ video lên bảng tin cá nhân!');
    } catch (err) {
      if (parseAiModerationBlockError(err)) {
        throw err;
      }
      const message = isApiError(err) ? err.message : 'Không thể chia sẻ video lúc này.';
      toast.error(message);
    }
  };

  const handleCopyShareLink = async () => {
    if (!shareTargetPostId) return;
    const shareUrl = `${window.location.origin}${ROUTES.CLIENT.VIDEOS}?post=${encodeURIComponent(shareTargetPostId)}`;
    try {
      if (!navigator.clipboard?.writeText) {
        toast.info('Không thể truy cập bộ nhớ tạm trên trình duyệt.');
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Đã sao chép liên kết bài đăng video!');
    } catch {
      toast.info('Không thể truy cập bộ nhớ tạm trên trình duyệt.');
    }
  };

  const handleOpenSharesModal = (postId: string) => {
    setSharesModalState({ postId, page: 1 });
  };

  const handleCloseSharesModal = () => {
    setSharesModalState(null);
  };

  const handleChangeSharesPage = (page: number) => {
    setSharesModalState((prev) => (prev ? { ...prev, page } : null));
  };

  const handleRetryShares = () => {
    void postSharesQuery.refetch();
  };

  const handleCopyVideoLink = async (postId: string) => {
    const shareUrl = `${window.location.origin}${ROUTES.CLIENT.VIDEOS}?post=${encodeURIComponent(postId)}`;
    try {
      if (!navigator.clipboard?.writeText) {
        toast.info('Không thể truy cập bộ nhớ tạm trên trình duyệt.');
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Đã sao chép liên kết bài đăng video.');
    } catch {
      toast.info('Không thể truy cập bộ nhớ tạm trên trình duyệt.');
    }
  };

  const handleOpenReactionsModal = (postId: string) => {
    setReactionsPopover({ postId, page: 1, reactionType: undefined });
  };

  const handleOpenCommentReactionsModal = (postId: string, commentId: string) => {
    setReactionsPopover({
      postId,
      commentId,
      page: 1,
      reactionType: undefined,
    });
  };

  const handleCloseReactionsModal = () => {
    setReactionsPopover(null);
  };

  const handleChangeReactionsFilter = (reactionType?: ReactionType) => {
    setReactionsPopover((prev) => (prev ? { ...prev, page: 1, reactionType } : null));
  };

  const handleChangeReactionsPage = (page: number) => {
    setReactionsPopover((prev) => (prev ? { ...prev, page } : null));
  };

  const handleRetryReactions = () => {
    void activeReactionsQuery.refetch();
  };

  // Comment handlers
  const handleCommentDraftChange = (
    postId: string,
    value: string,
    nextMentions?: TextMentionInput[],
  ) => {
    setCommentDrafts((prev) => ({ ...prev, [postId]: value }));
    if (nextMentions !== undefined) {
      setCommentMentionDrafts((prev) => ({ ...prev, [postId]: nextMentions }));
    }
    if (commentErrors[postId]) {
      setCommentErrors((prev) => {
        const next = { ...prev };
        delete next[postId];
        return next;
      });
    }
  };

  const handlePickCommentMedia = (
    postId: string,
    expectedType: 'IMAGE' | 'VIDEO',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if ((expectedType === 'IMAGE' && !isImage) || (expectedType === 'VIDEO' && !isVideo)) {
      toast.warning(
        expectedType === 'IMAGE'
          ? 'Vui lòng chọn tệp hình ảnh hợp lệ.'
          : 'Vui lòng chọn tệp video ngắn hợp lệ.',
      );
      return;
    }

    const previous = commentMediaDrafts[postId];
    if (previous?.url.startsWith('blob:')) {
      URL.revokeObjectURL(previous.url);
    }
    if (previous?.id) {
      commentPendingFilesRef.current.delete(previous.id);
    }

    const id = `video-comment-local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    commentPendingFilesRef.current.set(id, file);
    const url = URL.createObjectURL(file);
    createdBlobUrlsRef.current.add(url);

    setCommentMediaDrafts((prev) => ({
      ...prev,
      [postId]: {
        id,
        url,
        type: expectedType,
        alt: file.name,
        fileName: file.name,
        size: file.size,
      },
    }));
    setCommentErrors((prev) => {
      if (!prev[postId]) return prev;
      const next = { ...prev };
      delete next[postId];
      return next;
    });
  };

  const handleRemoveCommentMedia = (postId: string) => {
    const existing = commentMediaDrafts[postId];
    if (existing?.url.startsWith('blob:')) {
      URL.revokeObjectURL(existing.url);
    }
    if (existing?.id) {
      commentPendingFilesRef.current.delete(existing.id);
    }
    setCommentMediaDrafts((prev) => ({ ...prev, [postId]: null }));
  };

  const handleSubmitComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAuthForAction()) return;
    if (
      isSubmittingCommentRef.current ||
      createCommentMutation.isPending ||
      uploadMediaMutation.isPending
    ) {
      return;
    }
    const draft = commentDrafts[postId] ?? '';
    const mediaDraft = commentMediaDrafts[postId] ?? null;
    const replyTarget = replyingComments[postId] ?? null;

    const validation = createCommentSchema.safeParse({
      content: draft,
      media: mediaDraft,
    });
    if (!validation.success) {
      setCommentErrors((prev) => ({
        ...prev,
        [postId]:
          validation.error.issues[0]?.message ??
          'Vui lòng nhập nội dung hoặc đính kèm ảnh/video',
      }));
      return;
    }

    isSubmittingCommentRef.current = true;
    try {
      let finalMedia = validation.data.media ?? null;
      if (mediaDraft?.id) {
        const pendingFile = commentPendingFilesRef.current.get(mediaDraft.id);
        if (pendingFile) {
          const uploaded = await uploadMediaMutation.mutateAsync([pendingFile]);
          if (!uploaded[0]) {
            throw new Error('Không thể tải tệp đính kèm bình luận.');
          }
          finalMedia = { ...uploaded[0], alt: mediaDraft.alt ?? uploaded[0].alt };
        }
      }

      await createCommentMutation.mutateAsync({
        postId,
        content: validation.data.content,
        media: finalMedia,
        parentId: replyTarget?.rootCommentId ?? null,
        mentions: commentMentionDrafts[postId] ?? [],
      });

      if (mediaDraft?.url.startsWith('blob:')) {
        URL.revokeObjectURL(mediaDraft.url);
      }
      if (mediaDraft?.id) {
        commentPendingFilesRef.current.delete(mediaDraft.id);
      }
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      setCommentMentionDrafts((prev) => ({ ...prev, [postId]: [] }));
      setCommentMediaDrafts((prev) => ({ ...prev, [postId]: null }));
      setReplyingComments((prev) => ({ ...prev, [postId]: null }));
      setMobileCommentsOpenMap((prev) => ({ ...prev, [postId]: true }));
      setCommentErrors((prev) => {
        if (!prev[postId]) return prev;
        const next = { ...prev };
        delete next[postId];
        return next;
      });
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : err instanceof Error && err.message
          ? err.message
          : 'Không thể gửi bình luận lúc này.';
      toast.error(message);
    } finally {
      isSubmittingCommentRef.current = false;
    }
  };

  const handleToggleMobileComments = (postId: string) => {
    setMobileCommentsOpenMap((prev) => ({
      ...prev,
      [postId]: !prev[postId],
    }));
  };

  const handleFocusCommentInput = (postId: string) => {
    if (!requireAuthForAction()) return;
    setMobileCommentsOpenMap((prev) => ({ ...prev, [postId]: true }));
    window.setTimeout(() => {
      const input = document.getElementById(`video-comment-input-${postId}`);
      input?.focus();
    }, 40);
  };

  const handleStartReplyComment = (postId: string, comment: PostComment) => {
    if (!requireAuthForAction()) return;
    setReplyingComments((prev) => ({
      ...prev,
      [postId]: {
        commentId: comment.id,
        rootCommentId: comment.parentId ?? comment.id,
        authorName: comment.author.fullName,
      },
    }));
    setMobileCommentsOpenMap((prev) => ({ ...prev, [postId]: true }));
    window.setTimeout(() => {
      document.getElementById(`video-comment-input-${postId}`)?.focus();
    }, 40);
  };

  const handleCancelReplyComment = (postId: string) => {
    setReplyingComments((prev) => ({ ...prev, [postId]: null }));
  };

  // Lightbox handlers
  const handleOpenLightbox = (items: PostMediaItem[], index: number) => {
    setLightbox({ items, index });
  };

  const handleCloseLightbox = () => {
    setLightbox(null);
  };

  const handlePrevLightbox = () => {
    setLightbox((prev) =>
      prev
        ? { ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length }
        : null,
    );
  };

  const handleNextLightbox = () => {
    setLightbox((prev) =>
      prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null,
    );
  };

  // Navigation handlers
  const handleOpenUserProfile = (targetUserId: string) => {
    setReactionsPopover(null);
    navigate(getClientProfilePath(targetUserId, currentUser?.id));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenChatWithFriend = async (friendId: string) => {
    if (!requireAuthForAction('Vui lòng đăng nhập để nhắn tin.')) return;
    try {
      const conversation = await createDirectConversationMutation.mutateAsync({
        targetUserId: friendId,
      });
      navigate(
        `${ROUTES.CLIENT.MESSAGES}?conversationId=${encodeURIComponent(conversation.id)}`,
      );
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : 'Không thể mở cuộc trò chuyện lúc này.';
      toast.error(message);
    }
  };

  const handleOpenCreateVideoPost = () => {
    if (!requireAuthForAction('Vui lòng đăng nhập để đăng video.')) return;
    navigate(`${ROUTES.CLIENT.ROOT}?compose=1`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return {
    currentUser,
    isAuthenticated,
    profileUser: currentUser,
    posts,
    totalItems,
    friends,
    scopeFilter,
    isAutoPlayEnabled,
    isMuted,
    playbackRate,
    pipPostId,
    activePostId: resolvedActivePostId,
    activePost,
    activePostIndex,
    activePostComments,
    hasMoreComments: Boolean(activeCommentsQuery.hasNextPage),
    isLoadingMoreComments: activeCommentsQuery.isFetchingNextPage,
    canScrollPrev,
    canScrollNext,
    requestedPostId,
    isDeepLinkUnavailable,
    clipIndexByPost,
    isFeedLoading: videosQuery.isLoading,
    isFeedError: videosQuery.isError,
    isFeedRefetching: videosQuery.isRefetching,
    hasNextPage: Boolean(videosQuery.hasNextPage),
    isFetchingNextPage: videosQuery.isFetchingNextPage,
    isSharingPost: sharePostMutation.isPending,
    scrollContainerRef,
    commentDrafts,
    commentMentionDrafts,
    commentMediaDrafts,
    commentErrors,
    replyingComments,
    mobileCommentsOpenMap,
    isSubmittingComment:
      createCommentMutation.isPending || uploadMediaMutation.isPending,
    reactionsPopover,
    reactionsModalPost,
    reactionsModalTarget,
    reactionsData: activeReactionsQuery.data ?? null,
    isReactionsLoading:
      activeReactionsQuery.isLoading || activeReactionsQuery.isFetching,
    isReactionsError: activeReactionsQuery.isError,
    shareTargetPost,
    sharesModalPostId: sharesModalState?.postId ?? null,
    sharesModalPost,
    sharesData: postSharesQuery.data,
    isSharesLoading: postSharesQuery.isLoading || postSharesQuery.isFetching,
    isSharesError: postSharesQuery.isError,
    lightbox,
    handleSelectScopeFilter,
    handleClearDeepLink,
    handleRefreshVideos,
    handleLoadMoreComments,
    handleToggleAutoPlay,
    handleToggleMute,
    handleSyncMuted,
    handleSelectPlaybackRate,
    handleActivatePost,
    handleStepClip,
    handleSelectClip,
    handleScrollToAdjacentPost,
    handleStageWheel,
    handleStageTouchStart,
    handleStageTouchEnd,
    handleReactPost,
    handleReactComment,
    handleSharePost,
    handleCloseShareModal,
    handleShareToFeed,
    handleCopyShareLink,
    handleOpenSharesModal,
    handleCloseSharesModal,
    handleChangeSharesPage,
    handleRetryShares,
    handleCopyVideoLink,
    handleOpenReactionsModal,
    handleOpenCommentReactionsModal,
    handleCloseReactionsModal,
    handleChangeReactionsFilter,
    handleChangeReactionsPage,
    handleRetryReactions,
    handleCommentDraftChange,
    handlePickCommentMedia,
    handleRemoveCommentMedia,
    handleSubmitComment,
    handleToggleMobileComments,
    handleFocusCommentInput,
    handleStartReplyComment,
    handleCancelReplyComment,
    handleOpenLightbox,
    handleCloseLightbox,
    handlePrevLightbox,
    handleNextLightbox,
    handleOpenUserProfile,
    handleOpenChatWithFriend,
    handleOpenCreateVideoPost,
  };
}

export type VideosController = ReturnType<typeof useVideosController>;
