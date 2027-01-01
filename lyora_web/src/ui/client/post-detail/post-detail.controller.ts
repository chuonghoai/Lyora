import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore } from '@/core';
import { useAcceptedFriendsQuery } from '@/features/friends';
import type { TextMentionInput } from '@/features/hashtags';
import {
  createCommentSchema,
  parseAiModerationBlockError,
  useBookmarkPostMutation,
  useCommentReactionsQuery,
  useCreateCommentMutation,
  useCreatePostAppealMutation,
  useDebouncedPostReaction,
  useDeleteCommentMutation,
  useDeletePostMutation,
  useInfinitePostCommentsQuery,
  usePostDetailQuery,
  usePostReactionsQuery,
  usePostSharesQuery,
  useReactCommentMutation,
  useSharePostMutation,
  useUploadPostMediaMutation,
  type Post,
  type PostComment,
  type PostMediaItem,
  type PostMediaType,
  type PostVisibility,
  type ReactionType,
} from '@/features/posts';
import {
  getClientGroupDetailPath,
  getClientPostDetailPath,
  getClientProfilePath,
  ROUTES,
} from '@/routes/paths';
import type {
  FriendContactItem,
  MediaLightboxState,
  ReactionsPopoverState,
  ReplyingCommentTarget,
} from '../home/post-feed.controller';
import type { ReactionsModalTarget } from '../home/PostReactionsModal';

export function useClientPostDetailController() {
  const { postId } = useParams<{ postId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);
  const isAuthenticated = Boolean(currentUser);

  const requireAuthForAction = useCallback(
    (message = 'Vui lòng đăng nhập để tương tác với bài viết.'): boolean => {
      if (currentUser) return true;
      toast.info(message);
      navigate(ROUTES.AUTH.LOGIN, { state: { from: location } });
      return false;
    },
    [currentUser, location, navigate],
  );

  const normalizedPostId = postId?.trim() || null;
  const [isAppealsExpanded, setIsAppealsExpanded] = useState(true);

  const postQuery = usePostDetailQuery(normalizedPostId, {
    refetchOnWindowFocus: true,
    refetchInterval: (query) => (query.state.error ? false : 10_000),
  });
  const postDataForComments = postQuery.data;
  const isCommentsBlockedByGroupStatus = Boolean(
    postDataForComments &&
      (postDataForComments.groupApprovalStatus === 'PENDING' ||
        postDataForComments.groupApprovalStatus === 'REJECTED'),
  );
  const commentsQuery = useInfinitePostCommentsQuery(
    !postDataForComments || isCommentsBlockedByGroupStatus ? null : normalizedPostId,
    10,
  );
  const friendsQuery = useAcceptedFriendsQuery({ enabled: isAuthenticated });

  const deleteCommentMutation = useDeleteCommentMutation();
  const deletePostMutation = useDeletePostMutation();
  const reactCommentMutation = useReactCommentMutation();
  const debouncedReaction = useDebouncedPostReaction();
  const bookmarkPostMutation = useBookmarkPostMutation();
  const sharePostMutation = useSharePostMutation();
  const createCommentMutation = useCreateCommentMutation();
  const uploadMediaMutation = useUploadPostMediaMutation();
  const createAppealMutation = useCreatePostAppealMutation();

  const [commentDraft, setCommentDraft] = useState('');
  const [commentMentions, setCommentMentions] = useState<TextMentionInput[]>([]);
  const [commentMedia, setCommentMedia] = useState<PostMediaItem | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [replyingComment, setReplyingComment] =
    useState<ReplyingCommentTarget | null>(null);
  const commentPendingFileRef = useRef<File | null>(null);
  const isSubmittingCommentRef = useRef(false);
  const createdBlobUrlsRef = useRef<Set<string>>(new Set());

  const [lightbox, setLightbox] = useState<MediaLightboxState | null>(null);
  const [reactionsPopover, setReactionsPopover] =
    useState<ReactionsPopoverState | null>(null);
  const [appealTargetPost, setAppealTargetPost] = useState<Post | null>(null);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [shareTargetPost, setShareTargetPost] = useState<Post | null>(null);
  const [sharesModalState, setSharesModalState] = useState<{
    page: number;
  } | null>(null);

  const postReactionsQuery = usePostReactionsQuery(
    reactionsPopover && !reactionsPopover.commentId
      ? reactionsPopover.postId
      : null,
    {
      page: reactionsPopover?.page ?? 1,
      limit: 8,
      reactionType: reactionsPopover?.reactionType,
    },
  );
  const commentReactionsQuery = useCommentReactionsQuery(
    reactionsPopover?.commentId ? reactionsPopover.postId : null,
    reactionsPopover?.commentId ?? null,
    {
      page: reactionsPopover?.page ?? 1,
      limit: 8,
      reactionType: reactionsPopover?.reactionType,
    },
  );
  const activeReactionsQuery = reactionsPopover?.commentId
    ? commentReactionsQuery
    : postReactionsQuery;
  const postSharesQuery = usePostSharesQuery(
    sharesModalState && normalizedPostId ? normalizedPostId : null,
    {
      page: sharesModalState?.page ?? 1,
      limit: 10,
    },
  );

  useEffect(() => {
    const urls = createdBlobUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (appealTargetPost) {
        if (!createAppealMutation.isPending) setAppealTargetPost(null);
      } else if (shareTargetPost) {
        if (!sharePostMutation.isPending) setShareTargetPost(null);
      } else if (sharesModalState) {
        setSharesModalState(null);
      } else if (lightbox) {
        setLightbox(null);
      } else if (editingPost) {
        // PostEditModal handles Escape with its own busy/save guard
        return;
      } else if (reactionsPopover) {
        setReactionsPopover(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    appealTargetPost,
    createAppealMutation.isPending,
    shareTargetPost,
    sharePostMutation.isPending,
    sharesModalState,
    editingPost,
    lightbox,
    reactionsPopover,
  ]);

  const post = postQuery.data ?? null;
  const isPostNotFound = Boolean(
    !normalizedPostId ||
      (postQuery.isError &&
        isApiError(postQuery.error) &&
        (postQuery.error.statusCode === 404 || postQuery.error.statusCode === 403)),
  );

  const prevModerationStatusRef = useRef(post?.moderationStatus);

  useEffect(() => {
    const previousStatus = prevModerationStatusRef.current;
    const nextStatus = post?.moderationStatus;
    if (previousStatus === 'HIDDEN' && nextStatus === 'ACTIVE') {
      setAppealTargetPost(null);
      toast.info('Bài viết đã được Quản trị viên khôi phục hiển thị.');
    }
    prevModerationStatusRef.current = nextStatus;
  }, [post?.moderationStatus]);

  useEffect(() => {
    setReplyingComment(null);
  }, [normalizedPostId]);

  useEffect(() => {
    if (isPostNotFound) {
      setAppealTargetPost(null);
      setReactionsPopover(null);
      setLightbox(null);
      setReplyingComment(null);
    }
  }, [isPostNotFound]);

  const friends = useMemo<FriendContactItem[]>(
    () =>
      (friendsQuery.data ?? []).map((friend) => ({
        id: friend.id,
        fullName: friend.fullName,
        avatarUrl: friend.avatarUrl,
        isOnline: Boolean(friend.isOnline),
      })),
    [friendsQuery.data],
  );

  const comments = useMemo(
    () => commentsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [commentsQuery.data],
  );
  const totalRootComments = commentsQuery.data?.pages[0]?.meta.totalItems ?? 0;

  const reactionsModalTarget = useMemo<ReactionsModalTarget | null>(() => {
    if (!reactionsPopover || !post) return null;
    if (reactionsPopover.commentId) {
      const comment = comments.find((c) => c.id === reactionsPopover.commentId);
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
      reactionCount: post.reactionCount,
      reactionBreakdown: post.reactionBreakdown,
    };
  }, [reactionsPopover, post, comments]);

  const isOwnPost = Boolean(
    post &&
      currentUser &&
      (post.author.id === currentUser.id ||
        (currentUser.email && post.author.email === currentUser.email)),
  );
  const isGroupPending = post?.groupApprovalStatus === 'PENDING';
  const isGroupRejected = post?.groupApprovalStatus === 'REJECTED';

  const appealsList = useMemo(() => {
    if (!post) return [];
    if (post.appeals && post.appeals.length > 0) return post.appeals;
    return post.appeal ? [post.appeal] : [];
  }, [post]);

  const handleGoBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate(ROUTES.CLIENT.ROOT);
  };

  const handleNavigateToFeed = () => {
    navigate(ROUTES.CLIENT.ROOT);
  };

  const handleNavigateToMyProfile = () => {
    navigate(getClientProfilePath(currentUser?.id, currentUser?.id));
  };

  const handleOpenUserProfile = (targetUserId: string) => {
    setReactionsPopover(null);
    navigate(getClientProfilePath(targetUserId, currentUser?.id));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenGroup = (targetGroupId: string) => {
    setReactionsPopover(null);
    navigate(getClientGroupDetailPath(targetGroupId));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenGroupRejectedPosts = (targetGroupId: string) => {
    setReactionsPopover(null);
    navigate(`${getClientGroupDetailPath(targetGroupId)}?tab=my-profile&section=rejected`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenChatWithFriend = () => {
    if (!requireAuthForAction('Vui lòng đăng nhập để nhắn tin.')) return;
    setReactionsPopover(null);
    navigate(ROUTES.CLIENT.MESSAGES);
  };

  const handleToggleAppealsExpanded = () => {
    setIsAppealsExpanded((prev) => !prev);
  };

  const handleCopyPostLink = async () => {
    if (!post) return;
    const shareUrl = `${window.location.origin}${getClientPostDetailPath(post.id)}`;
    try {
      if (!navigator.clipboard?.writeText) {
        toast.info('Không thể truy cập bộ nhớ tạm trên trình duyệt.');
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Đã sao chép liên kết bài viết.');
    } catch {
      toast.info('Không thể truy cập bộ nhớ tạm trên trình duyệt.');
    }
  };

  const handleReactPost = (reactionType: ReactionType) => {
    if (!requireAuthForAction()) return;
    if (!post) return;
    debouncedReaction.react(post.id, reactionType, post);
  };

  const handleReactComment = async (
    commentId: string,
    reactionType: ReactionType,
  ) => {
    if (!requireAuthForAction()) return;
    if (!post) return;
    try {
      await reactCommentMutation.mutateAsync({
        postId: post.id,
        commentId,
        reactionType,
      });
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể bày tỏ cảm xúc với bình luận lúc này.',
      );
    }
  };

  const handleToggleBookmark = async () => {
    if (!requireAuthForAction()) return;
    if (!post) return;
    try {
      const updated = await bookmarkPostMutation.mutateAsync(post.id);
      toast.success(
        updated.isBookmarked
          ? 'Đã lưu bài viết vào danh sách của bạn.'
          : 'Đã bỏ lưu bài viết.',
      );
    } catch (err) {
      toast.error(
        isApiError(err) ? err.message : 'Không thể lưu bài viết lúc này.',
      );
    }
  };

  const handleSharePost = () => {
    if (!requireAuthForAction()) return;
    if (!post) return;
    setShareTargetPost(post);
  };

  const handleCloseShareModal = () => {
    if (!sharePostMutation.isPending) {
      setShareTargetPost(null);
    }
  };

  const handleShareToFeed = async (payload: {
    content: string;
    visibility: PostVisibility;
  }) => {
    if (!post) return;
    try {
      await sharePostMutation.mutateAsync({
        postId: post.id,
        mode: 'FEED',
        content: payload.content,
        visibility: payload.visibility,
      });
      setShareTargetPost(null);
      toast.success('Đã chia sẻ bài viết lên bảng tin cá nhân!');
    } catch (err) {
      if (parseAiModerationBlockError(err)) {
        throw err;
      }
      toast.error(
        isApiError(err) ? err.message : 'Không thể chia sẻ bài viết lúc này.',
      );
    }
  };

  const handleCopyShareLink = async () => {
    if (!post) return;
    const shareUrl = `${window.location.origin}${getClientPostDetailPath(post.id)}`;
    try {
      if (!navigator.clipboard?.writeText) {
        toast.info('Không thể truy cập bộ nhớ tạm trên trình duyệt.');
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Đã sao chép liên kết bài viết!');
    } catch {
      toast.info('Không thể truy cập bộ nhớ tạm trên trình duyệt.');
    }
  };

  const handleOpenSharesModal = () => {
    if (!post) return;
    setSharesModalState({ page: 1 });
  };

  const handleCloseSharesModal = () => {
    setSharesModalState(null);
  };

  const handleChangeSharesPage = (page: number) => {
    setSharesModalState({ page });
  };

  const handleRetryShares = () => {
    void postSharesQuery.refetch();
  };

  const handleOpenPostDetailPage = (targetPostId: string) => {
    setSharesModalState(null);
    setShareTargetPost(null);
    navigate(getClientPostDetailPath(targetPostId));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCommentDraftChange = (
    value: string,
    nextMentions?: TextMentionInput[],
  ) => {
    setCommentDraft(value);
    if (nextMentions !== undefined) {
      setCommentMentions(nextMentions);
    }
    if (commentError) setCommentError(null);
  };

  const handlePickCommentMedia = (
    expectedType: PostMediaType,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if ((expectedType === 'IMAGE' && !isImage) || (expectedType === 'VIDEO' && !isVideo)) {
      toast.warning(
        expectedType === 'IMAGE'
          ? 'Vui lòng chọn tệp hình ảnh hợp lệ.'
          : 'Vui lòng chọn tệp video ngắn hợp lệ.',
      );
      e.target.value = '';
      return;
    }

    if (commentMedia?.url.startsWith('blob:')) {
      URL.revokeObjectURL(commentMedia.url);
      createdBlobUrlsRef.current.delete(commentMedia.url);
    }
    const url = URL.createObjectURL(file);
    createdBlobUrlsRef.current.add(url);
    commentPendingFileRef.current = file;
    setCommentMedia({
      id: `cmt-detail-media-${Date.now()}`,
      url,
      type: expectedType,
      alt: file.name,
    });
    if (commentError) setCommentError(null);
    e.target.value = '';
  };

  const handleRemoveCommentMedia = () => {
    if (commentMedia?.url.startsWith('blob:')) {
      URL.revokeObjectURL(commentMedia.url);
      createdBlobUrlsRef.current.delete(commentMedia.url);
    }
    commentPendingFileRef.current = null;
    setCommentMedia(null);
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAuthForAction()) return;
    if (!post) return;
    if (
      isSubmittingCommentRef.current ||
      createCommentMutation.isPending ||
      uploadMediaMutation.isPending
    ) {
      return;
    }
    const parsed = createCommentSchema.safeParse({
      content: commentDraft,
      media: commentMedia,
    });
    if (!parsed.success) {
      setCommentError(
        parsed.error.issues[0]?.message ??
          'Vui lòng nhập nội dung hoặc đính kèm ảnh/video',
      );
      return;
    }

    isSubmittingCommentRef.current = true;
    try {
      let uploadedMedia = parsed.data.media ?? null;
      const pendingFile = commentPendingFileRef.current;
      if (uploadedMedia && pendingFile) {
        const uploaded = await uploadMediaMutation.mutateAsync([pendingFile]);
        uploadedMedia = uploaded[0] ?? null;
      }

      await createCommentMutation.mutateAsync({
        postId: post.id,
        content: parsed.data.content,
        media: uploadedMedia,
        parentId: replyingComment?.rootCommentId ?? null,
        mentions: commentMentions,
      });

      if (commentMedia?.url.startsWith('blob:')) {
        URL.revokeObjectURL(commentMedia.url);
        createdBlobUrlsRef.current.delete(commentMedia.url);
      }
      commentPendingFileRef.current = null;
      setCommentDraft('');
      setCommentMentions([]);
      setCommentMedia(null);
      setReplyingComment(null);
      setCommentError(null);
    } catch (err) {
      toast.error(
        isApiError(err) ? err.message : 'Không thể gửi bình luận lúc này.',
      );
    } finally {
      isSubmittingCommentRef.current = false;
    }
  };

  const handleFocusCommentInput = () => {
    if (!requireAuthForAction()) return;
    const el = document.getElementById('client-post-detail-comment-input');
    el?.focus();
  };

  const handleStartReplyComment = (comment: PostComment) => {
    if (!requireAuthForAction()) return;
    setReplyingComment({
      commentId: comment.id,
      rootCommentId: comment.parentId ?? comment.id,
      authorName: comment.author.fullName,
    });
    window.setTimeout(() => {
      document.getElementById('client-post-detail-comment-input')?.focus();
    }, 0);
  };

  const handleCancelReplyComment = () => {
    setReplyingComment(null);
  };

  const {
    hasNextPage: hasNextCommentsPage,
    isFetchingNextPage: isFetchingNextCommentsPage,
    fetchNextPage: fetchNextCommentsPage,
  } = commentsQuery;

  const handleLoadMoreComments = useCallback(() => {
    if (hasNextCommentsPage && !isFetchingNextCommentsPage) {
      void fetchNextCommentsPage();
    }
  }, [hasNextCommentsPage, isFetchingNextCommentsPage, fetchNextCommentsPage]);

  const handleOpenAppealModal = () => {
    if (!post) return;
    setAppealTargetPost(post);
  };

  const handleCloseAppealModal = () => {
    if (createAppealMutation.isPending) return;
    setAppealTargetPost(null);
  };

  const handleSubmitPostAppeal = async (payload: {
    reasonCategory: string;
    reasonDetail: string;
  }) => {
    if (!appealTargetPost) return;
    try {
      await createAppealMutation.mutateAsync({
        postId: appealTargetPost.id,
        reasonCategory: payload.reasonCategory,
        reasonDetail: payload.reasonDetail,
      });
      setAppealTargetPost(null);
      setIsAppealsExpanded(true);
      toast.success('Đã gửi khiếu nại bài viết tới Ban Quản Trị để xem xét.');
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể gửi khiếu nại bài viết lúc này.',
      );
    }
  };

  const handleOpenReactionsModal = () => {
    if (!post) return;
    setReactionsPopover({ postId: post.id, page: 1, reactionType: undefined });
  };

  const handleOpenCommentReactionsModal = (commentId: string) => {
    if (!post) return;
    setReactionsPopover({
      postId: post.id,
      commentId,
      page: 1,
      reactionType: undefined,
    });
  };

  const handleCloseReactionsModal = () => {
    setReactionsPopover(null);
  };

  const handleChangeReactionsFilter = (reactionType?: ReactionType) => {
    setReactionsPopover((prev) =>
      prev ? { ...prev, page: 1, reactionType } : null,
    );
  };

  const handleChangeReactionsPage = (page: number) => {
    setReactionsPopover((prev) => (prev ? { ...prev, page } : null));
  };

  const handleRetryReactions = () => {
    void activeReactionsQuery.refetch();
  };

  const handleOpenEditPost = () => {
    if (!requireAuthForAction()) return;
    if (!post) return;
    setEditingPost(post);
  };

  const handleCloseEditPost = () => {
    setEditingPost(null);
  };

  const handleOpenDeleteConfirm = () => {
    if (!requireAuthForAction()) return;
    if (!post || !isOwnPost) return;
    setIsDeleteConfirmOpen(true);
  };

  const handleCloseDeleteConfirm = () => {
    if (!deletePostMutation.isPending) {
      setIsDeleteConfirmOpen(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!post) return;
    if (!currentUser) {
      toast.info('Vui lòng đăng nhập để xóa bình luận.');
      navigate(ROUTES.AUTH.LOGIN, { state: { from: location } });
      return;
    }
    try {
      await deleteCommentMutation.mutateAsync({ postId: post.id, commentId });
      toast.success('Đã xóa bình luận.');
    } catch (err) {
      toast.error(
        isApiError(err) ? err.message : 'Không thể xóa bình luận lúc này.',
      );
    }
  };

  const handleConfirmDeletePost = async () => {
    if (!post || !isOwnPost || deletePostMutation.isPending) return;
    try {
      await deletePostMutation.mutateAsync(post.id);
      setIsDeleteConfirmOpen(false);
      toast.success('Đã xóa bài viết vĩnh viễn.');
      navigate(ROUTES.CLIENT.ROOT, { replace: true });
    } catch (err) {
      toast.error(
        isApiError(err) ? err.message : 'Không thể xóa bài viết lúc này.',
      );
    }
  };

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

  return {
    postId: normalizedPostId,
    currentUser,
    isAuthenticated,
    profileUser: currentUser,
    post,
    isOwnPost,
    isGroupPending,
    isGroupRejected,
    appealsList,
    isAppealsExpanded,
    isLoading: postQuery.isLoading,
    isError: postQuery.isError && !isPostNotFound,
    isPostNotFound,
    comments,
    totalRootComments,
    isCommentsLoading: commentsQuery.isLoading,
    isCommentsError: commentsQuery.isError,
    hasNextCommentsPage: Boolean(commentsQuery.hasNextPage),
    isFetchingNextComments: commentsQuery.isFetchingNextPage,
    isFetchNextCommentsError: commentsQuery.isFetchNextPageError,
    commentDraft,
    commentMentions,
    commentMedia,
    commentError,
    replyingComment,
    isSubmittingComment:
      createCommentMutation.isPending || uploadMediaMutation.isPending,
    friends,
    reactionsPopover,
    reactionsModalPost: post,
    reactionsModalTarget,
    reactionsData: activeReactionsQuery.data ?? null,
    isReactionsLoading:
      activeReactionsQuery.isLoading || activeReactionsQuery.isFetching,
    isReactionsError: activeReactionsQuery.isError,
    lightbox,
    editingPost,
    isDeleteConfirmOpen,
    isDeletingComment: deleteCommentMutation.isPending,
    isDeletingPost: deletePostMutation.isPending,
    shareTargetPost,
    isSharingPost: sharePostMutation.isPending,
    isSharesModalOpen: Boolean(sharesModalState),
    sharesData: postSharesQuery.data,
    isSharesLoading: postSharesQuery.isLoading || postSharesQuery.isFetching,
    isSharesError: postSharesQuery.isError,
    appealTargetPost,
    isSubmittingAppeal: createAppealMutation.isPending,
    handleGoBack,
    handleNavigateToFeed,
    handleNavigateToMyProfile,
    handleOpenUserProfile,
    handleOpenGroup,
    handleOpenGroupRejectedPosts,
    handleOpenChatWithFriend,
    handleRetryPost: () => void postQuery.refetch(),
    handleRetryComments: () => void commentsQuery.refetch(),
    handleLoadMoreComments,
    handleToggleAppealsExpanded,
    handleCopyPostLink,
    handleReactPost,
    handleReactComment,
    handleToggleBookmark,
    handleSharePost,
    handleCloseShareModal,
    handleShareToFeed,
    handleCopyShareLink,
    handleOpenSharesModal,
    handleCloseSharesModal,
    handleChangeSharesPage,
    handleRetryShares,
    handleOpenPostDetailPage,
    handleCommentDraftChange,
    handlePickCommentMedia,
    handleRemoveCommentMedia,
    handleSubmitComment,
    handleFocusCommentInput,
    handleStartReplyComment,
    handleCancelReplyComment,
    handleOpenAppealModal,
    handleCloseAppealModal,
    handleSubmitPostAppeal,
    handleOpenReactionsModal,
    handleOpenCommentReactionsModal,
    handleCloseReactionsModal,
    handleChangeReactionsFilter,
    handleChangeReactionsPage,
    handleRetryReactions,
    handleOpenEditPost,
    handleCloseEditPost,
    handleOpenDeleteConfirm,
    handleCloseDeleteConfirm,
    handleDeleteComment,
    handleConfirmDeletePost,
    handleOpenLightbox,
    handleCloseLightbox,
    handlePrevLightbox,
    handleNextLightbox,
  };
}

export type ClientPostDetailController = ReturnType<
  typeof useClientPostDetailController
>;
