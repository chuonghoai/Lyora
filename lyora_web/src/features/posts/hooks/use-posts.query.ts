import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type Query,
  type QueryClient,
  type QueryKey,
  type UseMutationOptions,
} from '@tanstack/react-query';
import { hashtagKeys } from '@/features/hashtags/hooks/hashtag.keys';
import { applyOptimisticReaction } from '../models/post.model';
import { postService } from '../services/post.service';
import type {
  CreateCommentPayload,
  CreatePostAppealPayload,
  CreatePostPayload,
  PaginatedPostCommentsResult,
  PaginatedPostsResult,
  Post,
  PostAppealSummary,
  PostComment,
  PostReactionsQueryParams,
  PostSharesQueryParams,
  PostsQueryParams,
  ReactCommentPayload,
  ReactPostPayload,
  ReactionType,
  SharePostPayload,
  SubmitPostModerationReviewPayload,
  UpdatePostPayload,
} from '../types/post.types';
import { postKeys } from './post.keys';

export function useInfinitePostsQuery(
  params: Omit<PostsQueryParams, 'page'> = {},
  options?: { enabled?: boolean },
) {
  const normalizedParams: Omit<PostsQueryParams, 'page'> = {
    limit: params.limit ?? 5,
    search: params.search?.trim() || undefined,
    hashtag: params.hashtag?.trim() || undefined,
    filter: params.filter ?? 'all',
    groupId: params.groupId?.trim() || undefined,
    authorId: params.authorId?.trim() || undefined,
    visibility: params.visibility,
    mediaType: params.mediaType,
    sort: params.sort,
  };

  return useInfiniteQuery({
    queryKey: postKeys.list(normalizedParams),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      postService.getPosts({
        ...normalizedParams,
        page: pageParam,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasNextPage ? lastPage.meta.page + 1 : undefined,
    enabled: options?.enabled ?? true,
    staleTime: 10 * 60 * 1000,
  });
}

export function usePostReactionsQuery(
  postId: string | null,
  params: PostReactionsQueryParams = {},
) {
  const normalized: PostReactionsQueryParams = {
    page: params.page ?? 1,
    limit: params.limit ?? 6,
    reactionType: params.reactionType,
  };

  return useQuery({
    queryKey: postKeys.reactions(postId ?? '', normalized),
    queryFn: () => postService.getPostReactions(postId!, normalized),
    enabled: Boolean(postId),
    staleTime: 30 * 1000,
  });
}

export function useCommentReactionsQuery(
  postId: string | null,
  commentId: string | null,
  params: PostReactionsQueryParams = {},
) {
  const normalized: PostReactionsQueryParams = {
    page: params.page ?? 1,
    limit: params.limit ?? 6,
    reactionType: params.reactionType,
  };

  return useQuery({
    queryKey: postKeys.commentReactions(postId ?? '', commentId ?? '', normalized),
    queryFn: () =>
      postService.getCommentReactions(postId!, commentId!, normalized),
    enabled: Boolean(postId && commentId),
    staleTime: 30 * 1000,
  });
}

export function usePostSharesQuery(
  postId: string | null,
  params: PostSharesQueryParams = {},
) {
  const normalized: PostSharesQueryParams = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
  };

  return useQuery({
    queryKey: postKeys.shares(postId ?? '', normalized),
    queryFn: () => postService.getPostShares(postId!, normalized),
    enabled: Boolean(postId),
    staleTime: 30 * 1000,
  });
}

export interface UsePostDetailQueryOptions {
  refetchInterval?:
    | number
    | false
    | ((query: Query<Post, unknown, Post, ReturnType<typeof postKeys.detail>>) => number | false | undefined);
  refetchOnWindowFocus?: boolean;
}

export function usePostDetailQuery(
  postId: string | null,
  options?: UsePostDetailQueryOptions,
) {
  return useQuery({
    queryKey: postKeys.detail(postId ?? ''),
    queryFn: () => postService.getPostById(postId!),
    enabled: Boolean(postId),
    retry: false,
    staleTime: 30 * 1000,
    ...(options?.refetchInterval !== undefined
      ? { refetchInterval: options.refetchInterval }
      : {}),
    ...(options?.refetchOnWindowFocus !== undefined
      ? { refetchOnWindowFocus: options.refetchOnWindowFocus }
      : {}),
  });
}

export function useInfinitePostCommentsQuery(
  postId: string | null,
  limit = 10,
) {
  return useInfiniteQuery({
    queryKey: postKeys.comments(postId ?? ''),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      postService.getPostComments(postId!, {
        page: pageParam,
        limit,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasNextPage ? lastPage.meta.page + 1 : undefined,
    enabled: Boolean(postId),
    retry: false,
    staleTime: 30 * 1000,
  });
}

export function useCreatePostAppealMutation() {
  const queryClient = useQueryClient();

  return useMutation<PostAppealSummary, unknown, CreatePostAppealPayload>({
    mutationFn: (payload: CreatePostAppealPayload) =>
      postService.createPostAppeal(payload),
    onSuccess: (_appeal, { postId }) => {
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: postKeys.detail(postId) });
      void queryClient.invalidateQueries({ queryKey: postKeys.adminAppeals() });
      void queryClient.invalidateQueries({ queryKey: postKeys.adminStats() });
    },
  });
}

export function useUploadPostMediaMutation() {
  return useMutation({
    mutationFn: (files: File[]) => postService.uploadMedia(files),
  });
}

export type UseCreatePostMutationOptions = Omit<
  UseMutationOptions<Post, unknown, CreatePostPayload>,
  'mutationFn'
>;

export function useCreatePostMutation(options?: UseCreatePostMutationOptions) {
  const queryClient = useQueryClient();

  return useMutation({
    ...options,
    mutationFn: (payload: CreatePostPayload) => postService.createPost(payload),
    onSuccess: (...args) => {
      prependPostToCachedPages(queryClient, args[0]);
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: hashtagKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}

export function prependPostToCachedPages(
  queryClient: QueryClient,
  createdPost: Post,
) {
  queryClient.setQueryData<Post>(postKeys.detail(createdPost.id), createdPost);
  const queries = queryClient.getQueriesData<InfiniteData<PaginatedPostsResult>>({
    queryKey: postKeys.lists(),
  });

  for (const [queryKey, oldData] of queries) {
    if (!oldData || oldData.pages.length === 0) continue;

    const filters = queryKey[2] as Omit<PostsQueryParams, 'page'> | undefined;
    if (filters?.search) continue;
    if (filters?.hashtag) {
      const targetTag = filters.hashtag.replace(/^#+/, '').trim().toLowerCase();
      const postMatchesHashtag = (createdPost.hashtags ?? []).some(
        (tag) => tag.trim().toLowerCase() === targetTag,
      );
      if (!postMatchesHashtag) continue;
    }
    if (filters?.filter === 'saved' || filters?.filter === 'friends') continue;
    if (filters?.authorId && filters.authorId !== createdPost.author.id) continue;
    if (filters?.visibility && filters.visibility !== createdPost.visibility) {
      continue;
    }
    if (
      filters?.mediaType &&
      !(Array.isArray(createdPost.media) ? createdPost.media : []).some(
        (item) => item.type === filters.mediaType,
      )
    ) {
      continue;
    }

    const alreadyPresent = oldData.pages.some((page) =>
      page.items.some((item) => item.id === createdPost.id),
    );
    if (alreadyPresent) continue;

    queryClient.setQueryData<InfiniteData<PaginatedPostsResult>>(queryKey, {
      ...oldData,
      pages: oldData.pages.map((page, index) =>
        index === 0
          ? {
              ...page,
              items: [createdPost, ...page.items],
              meta: page.meta
                ? {
                    ...page.meta,
                    totalItems: page.meta.totalItems + 1,
                  }
                : page.meta,
            }
          : page,
      ),
    });
  }
}

export function useSubmitPostModerationReviewMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: SubmitPostModerationReviewPayload) =>
      postService.submitModerationReview(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: postKeys.adminStats() });
      void queryClient.invalidateQueries({
        queryKey: postKeys.adminModerationReviewsRoot(),
      });
    },
  });
}

export function useUpdatePostMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdatePostPayload) => postService.updatePost(payload),
    onSuccess: (updatedPost) => {
      updatePostInCachedPages(queryClient, updatedPost);
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: hashtagKeys.all });
    },
  });
}

export function patchPostInCachedPages(
  queryClient: QueryClient,
  postId: string,
  updater: (post: Post) => Post,
) {
  queryClient.setQueryData<Post>(postKeys.detail(postId), (oldPost) =>
    oldPost ? updater(oldPost) : oldPost,
  );
  queryClient.setQueriesData<InfiniteData<PaginatedPostsResult>>(
    { queryKey: postKeys.lists() },
    (oldData) => {
      if (!oldData) return oldData;
      return {
        ...oldData,
        pages: oldData.pages.map((page) => ({
          ...page,
          items: page.items.map((item) => (item.id === postId ? updater(item) : item)),
        })),
      };
    },
  );
}

export function updatePostInCachedPages(
  queryClient: ReturnType<typeof useQueryClient>,
  updatedPost: Post,
) {
  patchPostInCachedPages(queryClient, updatedPost.id, () => updatedPost);
  queryClient.setQueryData<Post>(postKeys.detail(updatedPost.id), updatedPost);
}

function patchCommentInCachedPages(
  queryClient: QueryClient,
  postId: string,
  commentId: string,
  updater: (comment: PostComment) => PostComment,
) {
  const mapComment = (comment: PostComment): PostComment =>
    comment.id === commentId ? updater(comment) : comment;

  queryClient.setQueriesData<InfiniteData<PaginatedPostsResult>>(
    { queryKey: postKeys.lists() },
    (oldData) => {
      if (!oldData) return oldData;
      return {
        ...oldData,
        pages: oldData.pages.map((page) => ({
          ...page,
          items: page.items.map((post) =>
            post.id === postId
              ? {
                  ...post,
                  comments: post.comments.map(mapComment),
                }
              : post,
          ),
        })),
      };
    },
  );

  queryClient.setQueryData<Post>(postKeys.detail(postId), (oldPost) =>
    oldPost
      ? {
          ...oldPost,
          comments: oldPost.comments.map(mapComment),
        }
      : oldPost,
  );

  queryClient.setQueryData<InfiniteData<PaginatedPostCommentsResult>>(
    postKeys.comments(postId),
    (oldData) => {
      if (!oldData) return oldData;
      return {
        ...oldData,
        pages: oldData.pages.map((page) => ({
          ...page,
          items: page.items.map(mapComment),
        })),
      };
    },
  );
}

export interface ReactionCacheSnapshot {
  lists: [QueryKey, InfiniteData<PaginatedPostsResult> | undefined][];
  detail: Post | undefined;
  comments?: InfiniteData<PaginatedPostCommentsResult> | undefined;
}

interface ReactionBurstState {
  seq: number;
  inFlight: number;
  hasSucceeded: boolean;
  baselineSnapshot: ReactionCacheSnapshot;
}

const postReactionBursts = new Map<string, ReactionBurstState>();
const postReactionQueues = new Map<string, Promise<unknown>>();
const commentReactionBursts = new Map<string, ReactionBurstState>();
const commentReactionQueues = new Map<string, Promise<unknown>>();

function enqueueSerializedTask<T>(
  queueMap: Map<string, Promise<unknown>>,
  key: string,
  task: () => Promise<T>,
): Promise<T> {
  const previous = queueMap.get(key) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  const cleanup = next.then(
    () => {
      if (queueMap.get(key) === cleanup) {
        queueMap.delete(key);
      }
    },
    () => {
      if (queueMap.get(key) === cleanup) {
        queueMap.delete(key);
      }
    },
  );
  queueMap.set(key, cleanup);
  return next;
}

export function captureReactionCacheSnapshot(
  queryClient: QueryClient,
  postId: string,
  includeComments = false,
): ReactionCacheSnapshot {
  return {
    lists: queryClient.getQueriesData<InfiniteData<PaginatedPostsResult>>({
      queryKey: postKeys.lists(),
    }),
    detail: queryClient.getQueryData<Post>(postKeys.detail(postId)),
    ...(includeComments
      ? {
          comments: queryClient.getQueryData<InfiniteData<PaginatedPostCommentsResult>>(
            postKeys.comments(postId),
          ),
        }
      : {}),
  };
}

export function restoreReactionCacheSnapshot(
  queryClient: QueryClient,
  postId: string,
  snapshot: ReactionCacheSnapshot,
): void {
  for (const [queryKey, data] of snapshot.lists) {
    queryClient.setQueryData(queryKey, data);
  }
  queryClient.setQueryData<Post | undefined>(postKeys.detail(postId), snapshot.detail);
  if ('comments' in snapshot) {
    queryClient.setQueryData<InfiniteData<PaginatedPostCommentsResult> | undefined>(
      postKeys.comments(postId),
      snapshot.comments,
    );
  }
}

export function applyOptimisticPostReactionToCache(
  queryClient: QueryClient,
  postId: string,
  reactionType: ReactionType | null,
): void {
  patchPostInCachedPages(queryClient, postId, (post) => ({
    ...post,
    ...applyOptimisticReaction(post, reactionType),
  }));
}

export function applyOptimisticCommentReactionToCache(
  queryClient: QueryClient,
  postId: string,
  commentId: string,
  reactionType: ReactionType,
): void {
  patchCommentInCachedPages(queryClient, postId, commentId, (comment) => ({
    ...comment,
    ...applyOptimisticReaction(comment, reactionType),
  }));
}

export function useReactPostMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ postId, reactionType }: ReactPostPayload) =>
      enqueueSerializedTask(postReactionQueues, postId, () =>
        postService.reactPost(postId, reactionType),
      ),
    onMutate: ({ postId, reactionType }) => {
      void queryClient.cancelQueries({ queryKey: postKeys.lists() });
      void queryClient.cancelQueries({ queryKey: postKeys.detail(postId) });

      const existingBurst = postReactionBursts.get(postId);
      const nextSeq = (existingBurst?.seq ?? 0) + 1;
      const burst: ReactionBurstState = existingBurst
        ? {
            ...existingBurst,
            seq: nextSeq,
            inFlight: existingBurst.inFlight + 1,
          }
        : {
            seq: nextSeq,
            inFlight: 1,
            hasSucceeded: false,
            baselineSnapshot: captureReactionCacheSnapshot(queryClient, postId, false),
          };
      postReactionBursts.set(postId, burst);

      applyOptimisticPostReactionToCache(queryClient, postId, reactionType);
      return { seq: nextSeq };
    },
    onSuccess: (updatedPost, { postId }, context) => {
      const burst = postReactionBursts.get(postId);
      if (burst) {
        burst.hasSucceeded = true;
      }
      if (!burst || !context || burst.seq === context.seq) {
        updatePostInCachedPages(queryClient, updatedPost);
        void queryClient.invalidateQueries({
          queryKey: postKeys.reactionsForPost(updatedPost.id),
        });
      }
    },
    onError: (_error, { postId }, context) => {
      const burst = postReactionBursts.get(postId);
      if (burst && context && burst.seq === context.seq) {
        restoreReactionCacheSnapshot(queryClient, postId, burst.baselineSnapshot);
        if (burst.hasSucceeded) {
          void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
          void queryClient.invalidateQueries({ queryKey: postKeys.detail(postId) });
        }
      }
    },
    onSettled: (_data, _error, { postId }) => {
      const burst = postReactionBursts.get(postId);
      if (!burst) return;
      burst.inFlight -= 1;
      if (burst.inFlight <= 0) {
        postReactionBursts.delete(postId);
      }
    },
  });
}

function updateCommentInCachedPages(
  queryClient: ReturnType<typeof useQueryClient>,
  postId: string,
  updatedComment: PostComment,
) {
  patchCommentInCachedPages(queryClient, postId, updatedComment.id, () => updatedComment);
}

export function useReactCommentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ postId, commentId, reactionType }: ReactCommentPayload) => {
      const key = `${postId}:${commentId}`;
      return enqueueSerializedTask(commentReactionQueues, key, () =>
        postService.reactComment(postId, commentId, reactionType),
      );
    },
    onMutate: ({ postId, commentId, reactionType }) => {
      void queryClient.cancelQueries({ queryKey: postKeys.lists() });
      void queryClient.cancelQueries({ queryKey: postKeys.detail(postId) });
      void queryClient.cancelQueries({ queryKey: postKeys.comments(postId) });

      const key = `${postId}:${commentId}`;
      const existingBurst = commentReactionBursts.get(key);
      const nextSeq = (existingBurst?.seq ?? 0) + 1;
      const burst: ReactionBurstState = existingBurst
        ? {
            ...existingBurst,
            seq: nextSeq,
            inFlight: existingBurst.inFlight + 1,
          }
        : {
            seq: nextSeq,
            inFlight: 1,
            hasSucceeded: false,
            baselineSnapshot: captureReactionCacheSnapshot(queryClient, postId, true),
          };
      commentReactionBursts.set(key, burst);

      applyOptimisticCommentReactionToCache(queryClient, postId, commentId, reactionType);
      return { seq: nextSeq };
    },
    onSuccess: (updatedComment, { postId, commentId }, context) => {
      const key = `${postId}:${commentId}`;
      const burst = commentReactionBursts.get(key);
      if (burst) {
        burst.hasSucceeded = true;
      }
      if (!burst || !context || burst.seq === context.seq) {
        updateCommentInCachedPages(queryClient, postId, updatedComment);
        void queryClient.invalidateQueries({
          queryKey: postKeys.commentReactionsForComment(postId, commentId),
        });
      }
    },
    onError: (_error, { postId, commentId }, context) => {
      const key = `${postId}:${commentId}`;
      const burst = commentReactionBursts.get(key);
      if (burst && context && burst.seq === context.seq) {
        restoreReactionCacheSnapshot(queryClient, postId, burst.baselineSnapshot);
        if (burst.hasSucceeded) {
          void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
          void queryClient.invalidateQueries({ queryKey: postKeys.detail(postId) });
          void queryClient.invalidateQueries({ queryKey: postKeys.comments(postId) });
        }
      }
    },
    onSettled: (_data, _error, { postId, commentId }) => {
      const key = `${postId}:${commentId}`;
      const burst = commentReactionBursts.get(key);
      if (!burst) return;
      burst.inFlight -= 1;
      if (burst.inFlight <= 0) {
        commentReactionBursts.delete(key);
      }
    },
  });
}

export function useBookmarkPostMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (postId: string) => postService.toggleBookmark(postId),
    onSuccess: (updatedPost) => {
      updatePostInCachedPages(queryClient, updatedPost);
      queryClient.invalidateQueries({ queryKey: postKeys.lists() });
      // Tab "Đã lưu" trong Lịch sử tương tác ở trang cá nhân.
      queryClient.invalidateQueries({ queryKey: ['users', 'profile-activity'] });
    },
  });
}

export function useSharePostMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: string | SharePostPayload) => {
      const payload: SharePostPayload =
        typeof input === 'string'
          ? { postId: input, mode: 'LINK' }
          : input;
      const { postId, ...rest } = payload;
      return postService.sharePost(postId, rest);
    },
    onSuccess: (updatedPost, input) => {
      const mode = typeof input === 'string' ? 'LINK' : input.mode;
      updatePostInCachedPages(queryClient, updatedPost);
      void queryClient.invalidateQueries({
        queryKey: postKeys.sharesForPost(updatedPost.id),
      });
      if (mode === 'FEED') {
        void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
      }
    },
  });
}

export function useHidePostMutation() {
  return useMutation({
    mutationFn: (postId: string) => postService.hidePost(postId),
  });
}

export function useUnhidePostMutation() {
  return useMutation({
    mutationFn: (postId: string) => postService.unhidePost(postId),
  });
}

export function useCreateCommentMutation() {
  const queryClient = useQueryClient();

  return useMutation<PostComment, unknown, CreateCommentPayload>({
    mutationFn: ({
      postId,
      content,
      media,
      parentId,
      mentions,
    }: CreateCommentPayload) =>
      postService.addComment(postId, content, media, parentId, mentions),
    onSuccess: (createdComment, { postId }) => {
      queryClient.setQueriesData<InfiniteData<PaginatedPostsResult>>(
        { queryKey: postKeys.lists() },
        (oldData) => {
          if (!oldData) return oldData;
          return {
            ...oldData,
            pages: oldData.pages.map((page) => ({
              ...page,
              items: page.items.map((post) =>
                post.id === postId
                  ? {
                      ...post,
                      commentCount: post.commentCount + 1,
                      comments: [
                        ...(Array.isArray(post.comments) ? post.comments : []),
                        createdComment,
                      ],
                    }
                  : post,
              ),
            })),
          };
        },
      );
      queryClient.setQueryData<Post>(postKeys.detail(postId), (oldPost) =>
        oldPost
          ? {
              ...oldPost,
              commentCount: oldPost.commentCount + 1,
              comments: [
                ...(Array.isArray(oldPost.comments) ? oldPost.comments : []),
                createdComment,
              ],
            }
          : oldPost,
      );
      queryClient.setQueryData<InfiniteData<PaginatedPostCommentsResult>>(
        postKeys.comments(postId),
        (oldComments) => {
          if (!oldComments || oldComments.pages.length === 0) return oldComments;
          const lastIndex = oldComments.pages.length - 1;
          return {
            ...oldComments,
            pages: oldComments.pages.map((page, index) => {
              if (index !== lastIndex) return page;
              if (page.items.some((item) => item.id === createdComment.id)) {
                return page;
              }
              return {
                ...page,
                items: [...page.items, createdComment],
              };
            }),
          };
        },
      );
      void queryClient.invalidateQueries({ queryKey: postKeys.detail(postId) });
      void queryClient.invalidateQueries({ queryKey: postKeys.comments(postId) });
    },
  });
}

export function useDeleteCommentMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    { deletedCommentId: string; deletedCount: number; commentsCount: number },
    unknown,
    { postId: string; commentId: string }
  >({
    mutationFn: ({ postId, commentId }) =>
      postService.deleteComment(postId, commentId),
    onSuccess: (result, { postId, commentId }) => {
      const filterComments = (comments?: PostComment[]) =>
        (Array.isArray(comments) ? comments : []).filter(
          (item) => item.id !== commentId && item.parentId !== commentId,
        );

      queryClient.setQueriesData<InfiniteData<PaginatedPostsResult>>(
        { queryKey: postKeys.lists() },
        (oldData) => {
          if (!oldData) return oldData;
          return {
            ...oldData,
            pages: oldData.pages.map((page) => ({
              ...page,
              items: page.items.map((post) =>
                post.id === postId
                  ? {
                      ...post,
                      commentCount: result.commentsCount,
                      comments: filterComments(post.comments),
                    }
                  : post,
              ),
            })),
          };
        },
      );
      queryClient.setQueryData<Post>(postKeys.detail(postId), (oldPost) =>
        oldPost
          ? {
              ...oldPost,
              commentCount: result.commentsCount,
              comments: filterComments(oldPost.comments),
            }
          : oldPost,
      );
      queryClient.setQueryData<InfiniteData<PaginatedPostCommentsResult>>(
        postKeys.comments(postId),
        (oldComments) => {
          if (!oldComments) return oldComments;
          return {
            ...oldComments,
            pages: oldComments.pages.map((page) => ({
              ...page,
              items: filterComments(page.items),
            })),
          };
        },
      );
      void queryClient.invalidateQueries({ queryKey: postKeys.detail(postId) });
      void queryClient.invalidateQueries({ queryKey: postKeys.comments(postId) });
    },
  });
}

export function useDeletePostMutation() {
  const queryClient = useQueryClient();

  return useMutation<void, unknown, string>({
    mutationFn: (postId: string) => postService.deletePost(postId),
    onSuccess: (_data, postId) => {
      queryClient.removeQueries({ queryKey: postKeys.detail(postId) });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
}
