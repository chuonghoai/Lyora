import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isApiError, toast, useDebounce } from '@/core';
import {
  conversationKeys,
  useCreateDirectConversationMutation,
  type ConversationSummary,
} from '@/features/conversations';
import {
  useInfiniteAcceptedFriendsQuery,
  type FriendDiscoveryItem,
} from '@/features/friends';
import {
  normalizeSharedPostPath,
  useSendMessageRealtimeMutation,
  type SendMessageRealtimePayload,
} from '@/features/messages';

export function buildSharePostMessagePayload(
  conversationId: string,
  postId: string,
  clientMessageId?: string,
): SendMessageRealtimePayload {
  return {
    scope: 'SOCIAL',
    conversationId,
    type: 'POST',
    sharedPostId: postId,
    sharedPostUrl: normalizeSharedPostPath(postId),
    clientMessageId:
      clientMessageId ??
      `share-post-${postId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  };
}

export interface UseSharePostToFriendsControllerOptions {
  isOpen: boolean;
  postId: string;
}

export function useSharePostToFriendsController({
  isOpen,
  postId,
}: UseSharePostToFriendsControllerOptions) {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim(), 250);

  const [sendingFriendIds, setSendingFriendIds] = useState<
    Record<string, boolean>
  >({});
  const [sentFriendIds, setSentFriendIds] = useState<Record<string, boolean>>(
    {},
  );

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      setSendingFriendIds({});
      setSentFriendIds({});
    }
  }, [isOpen, postId]);

  const friendsQuery = useInfiniteAcceptedFriendsQuery(
    debouncedSearch || undefined,
    {
      enabled: Boolean(isOpen && postId),
      limit: 15,
      excludeBlocked: true,
    },
  );

  const createDirectMutation = useCreateDirectConversationMutation();
  const sendMessageMutation = useSendMessageRealtimeMutation();

  const friends = useMemo<FriendDiscoveryItem[]>(() => {
    const seen = new Set<string>();
    const list: FriendDiscoveryItem[] = [];
    for (const page of friendsQuery.data?.pages ?? []) {
      for (const friend of page.items) {
        if (!friend.id || seen.has(friend.id)) continue;
        seen.add(friend.id);
        list.push(friend);
      }
    }
    return list;
  }, [friendsQuery.data?.pages]);

  const findCachedDirectConversationId = useCallback(
    (targetUserId: string): string | null => {
      const entries = queryClient.getQueriesData<ConversationSummary[]>({
        queryKey: conversationKeys.lists(),
      });
      for (const [, list] of entries) {
        if (!Array.isArray(list)) continue;
        const found = list.find(
          (c) =>
            !c.id.startsWith('temp-') &&
            c.type === 'DIRECT' &&
            c.directParticipant?.id === targetUserId,
        );
        if (found) return found.id;
      }
      return null;
    },
    [queryClient],
  );

  const handleLoadMore = useCallback(() => {
    if (friendsQuery.hasNextPage && !friendsQuery.isFetchingNextPage) {
      void friendsQuery.fetchNextPage();
    }
  }, [friendsQuery]);

  const handleRetry = useCallback(() => {
    void friendsQuery.refetch();
  }, [friendsQuery]);

  const handleSendToFriend = useCallback(
    async (friend: FriendDiscoveryItem) => {
      if (!postId || sendingFriendIds[friend.id] || sentFriendIds[friend.id]) {
        return;
      }

      setSendingFriendIds((prev) => ({ ...prev, [friend.id]: true }));
      try {
        let conversationId = findCachedDirectConversationId(friend.id);
        if (!conversationId) {
          const created = await createDirectMutation.mutateAsync({
            targetUserId: friend.id,
          });
          conversationId = created.id;
        }

        const payload = buildSharePostMessagePayload(conversationId, postId);
        await sendMessageMutation.mutateAsync(payload);

        setSentFriendIds((prev) => ({ ...prev, [friend.id]: true }));
        toast.success(`Đã gửi bài viết tới ${friend.fullName}`);
      } catch (error: unknown) {
        const msg = isApiError(error)
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Không thể gửi bài viết cho bạn bè này.';
        toast.error(msg);
      } finally {
        setSendingFriendIds((prev) => {
          const next = { ...prev };
          delete next[friend.id];
          return next;
        });
      }
    },
    [
      createDirectMutation,
      findCachedDirectConversationId,
      postId,
      sendMessageMutation,
      sendingFriendIds,
      sentFriendIds,
    ],
  );

  return {
    friends,
    searchQuery,
    setSearchQuery,
    sendingFriendIds,
    sentFriendIds,
    isLoading: friendsQuery.isLoading,
    isError: friendsQuery.isError,
    hasNextPage: Boolean(friendsQuery.hasNextPage),
    isFetchingNextPage: friendsQuery.isFetchingNextPage,
    handleLoadMore,
    handleRetry,
    handleSendToFriend,
  };
}

export type SharePostToFriendsController = ReturnType<
  typeof useSharePostToFriendsController
>;
