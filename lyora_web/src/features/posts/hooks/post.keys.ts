import type {
  AdminPostAppealsQueryParams,
  AdminPostModerationReviewsQueryParams,
  AdminPostsQueryParams,
  AdminTopLikedPostsQueryParams,
  PostReactionsQueryParams,
  PostSharesQueryParams,
  PostsQueryParams,
} from '../types/post.types';

export const postKeys = {
  all: ['posts'] as const,
  lists: () => [...postKeys.all, 'list'] as const,
  list: (filters: Omit<PostsQueryParams, 'page'> = {}) =>
    [...postKeys.lists(), filters] as const,
  friends: () => [...postKeys.all, 'friends'] as const,
  reactionsForPost: (postId: string) =>
    [...postKeys.all, 'reactions', postId] as const,
  reactions: (postId: string, params: PostReactionsQueryParams = {}) =>
    [...postKeys.reactionsForPost(postId), params] as const,
  commentReactionsForComment: (postId: string, commentId: string) =>
    [...postKeys.all, 'comment-reactions', postId, commentId] as const,
  commentReactions: (
    postId: string,
    commentId: string,
    params: PostReactionsQueryParams = {},
  ) =>
    [...postKeys.commentReactionsForComment(postId, commentId), params] as const,
  sharesForPost: (postId: string) =>
    [...postKeys.all, 'shares', postId] as const,
  shares: (postId: string, params: PostSharesQueryParams = {}) =>
    [...postKeys.sharesForPost(postId), params] as const,
  comments: (postId: string) => [...postKeys.all, 'comments', postId] as const,
  details: () => [...postKeys.all, 'detail'] as const,
  detail: (id: string) => [...postKeys.details(), id] as const,
  adminAll: () => [...postKeys.all, 'admin'] as const,
  adminStats: () => [...postKeys.adminAll(), 'statistics'] as const,
  adminTopLikedRoot: () => [...postKeys.adminAll(), 'top-liked'] as const,
  adminTopLiked: (params: AdminTopLikedPostsQueryParams = {}) =>
    [...postKeys.adminTopLikedRoot(), params] as const,
  adminLists: () => [...postKeys.adminAll(), 'list'] as const,
  adminList: (params: AdminPostsQueryParams = {}) =>
    [...postKeys.adminLists(), params] as const,
  adminDetails: () => [...postKeys.adminAll(), 'detail'] as const,
  adminDetail: (id: string) => [...postKeys.adminDetails(), id] as const,
  adminAppeals: () => [...postKeys.adminAll(), 'appeals'] as const,
  adminAppealList: (params: AdminPostAppealsQueryParams = {}) =>
    [...postKeys.adminAppeals(), params] as const,
  adminPostAppealHistory: (postId: string) =>
    [...postKeys.adminAppeals(), 'history', postId] as const,
  adminModerationReviewsRoot: () =>
    [...postKeys.adminAll(), 'moderation-reviews'] as const,
  adminModerationReviews: (params: AdminPostModerationReviewsQueryParams = {}) =>
    [...postKeys.adminModerationReviewsRoot(), params] as const,
};
