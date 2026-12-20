import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore } from '@/core';
import { useCreateDirectConversationMutation } from '@/features/conversations';
import { useAcceptedFriendsQuery } from '@/features/friends';
import { useHashtagDetailQuery } from '@/features/hashtags';
import { useCreatePostAppealMutation, type Post } from '@/features/posts';
import { getClientProfilePath, ROUTES } from '@/routes/paths';
import {
  usePostFeedController,
  type FriendContactItem,
} from '../home/post-feed.controller';

export type HashtagFeedSortOption = 'latest' | 'popular';

export function useHashtagFeedController() {
  const { tag = '' } = useParams<{ tag: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);
  const isAuthenticated = Boolean(currentUser);
  const [sortMode, setSortMode] = useState<HashtagFeedSortOption>('latest');
  const [appealTargetPost, setAppealTargetPost] = useState<Post | null>(null);

  const decodedTag = useMemo(() => {
    try {
      return decodeURIComponent(tag).replace(/^#+/, '').trim();
    } catch {
      return tag.replace(/^#+/, '').trim();
    }
  }, [tag]);

  const detailQuery = useHashtagDetailQuery(decodedTag);
  const friendsQuery = useAcceptedFriendsQuery({ enabled: isAuthenticated });
  const createDirectConversationMutation = useCreateDirectConversationMutation();
  const createPostAppealMutation = useCreatePostAppealMutation();

  const friends = useMemo<FriendContactItem[]>(() => {
    return (friendsQuery.data ?? []).map((friend) => ({
      id: friend.id,
      fullName: friend.fullName,
      avatarUrl: friend.avatarUrl,
      isOnline: friend.isOnline ?? false,
    }));
  }, [friendsQuery.data]);

  const isBlocked = detailQuery.data?.status === 'BLOCKED';

  const handleOpenUserProfile = (targetUserId: string) => {
    navigate(getClientProfilePath(targetUserId, currentUser?.id));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenChatWithFriend = async (friendId: string) => {
    try {
      const conversation = await createDirectConversationMutation.mutateAsync({
        targetUserId: friendId,
      });
      navigate(
        `${ROUTES.CLIENT.MESSAGES}?conversationId=${encodeURIComponent(conversation.id)}`,
      );
    } catch (err) {
      toast.error(
        isApiError(err) ? err.message : 'Không thể mở cuộc trò chuyện lúc này.',
      );
    }
  };

  const postFeed = usePostFeedController({
    limit: 5,
    filter: 'all',
    hashtag: decodedTag,
    sort: sortMode,
    enabled: Boolean(decodedTag) && !isBlocked,
    friends,
    hasBlockingExternalModal: Boolean(appealTargetPost),
    onOpenUserProfile: handleOpenUserProfile,
    onOpenChatWithFriend: (friendId) => {
      void handleOpenChatWithFriend(friendId);
    },
  });

  const displayName = detailQuery.data?.name || decodedTag;

  const handleSelectSortMode = (nextSort: HashtagFeedSortOption) => {
    setSortMode(nextSort);
  };

  const handleComposeWithHashtag = () => {
    if (!displayName) return;
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để đăng bài viết.');
      navigate(ROUTES.AUTH.LOGIN, { state: { from: location } });
      return;
    }
    navigate(`${ROUTES.CLIENT.ROOT}?composeTag=${encodeURIComponent(displayName)}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToFeed = () => {
    navigate(ROUTES.CLIENT.ROOT);
  };

  const handleRetryDetail = () => {
    void detailQuery.refetch();
  };

  const handleOpenAppealModal = (post: Post) => {
    setAppealTargetPost(post);
  };

  const handleCloseAppealModal = () => {
    if (createPostAppealMutation.isPending) return;
    setAppealTargetPost(null);
  };

  const handleSubmitPostAppeal = async (payload: {
    reasonCategory: string;
    reasonDetail: string;
  }) => {
    if (!appealTargetPost) return;
    try {
      await createPostAppealMutation.mutateAsync({
        postId: appealTargetPost.id,
        reasonCategory: payload.reasonCategory,
        reasonDetail: payload.reasonDetail,
      });
      setAppealTargetPost(null);
      toast.success('Đã gửi khiếu nại bài viết tới Ban Quản Trị để xem xét.');
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể gửi khiếu nại bài viết lúc này.',
      );
    }
  };

  return {
    ...postFeed,
    rawTag: decodedTag,
    displayName,
    detail: detailQuery.data ?? null,
    isDetailLoading: detailQuery.isLoading,
    isDetailError: detailQuery.isError,
    isBlocked,
    sortMode,
    appealTargetPost,
    isSubmittingAppeal: createPostAppealMutation.isPending,
    handleSelectSortMode,
    handleComposeWithHashtag,
    handleBackToFeed,
    handleRetryDetail,
    handleOpenAppealModal,
    handleCloseAppealModal,
    handleSubmitPostAppeal,
  };
}

export type HashtagFeedController = ReturnType<typeof useHashtagFeedController>;
