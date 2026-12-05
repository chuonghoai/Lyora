import { useMemo } from 'react';
import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { conversationKeys } from '@/features/conversations/hooks/conversation.keys';
import type { ConversationSummary } from '@/features/conversations/types/conversation.types';
import { supportKeys } from '@/features/support/hooks/support.keys';
import type {
  PaginatedSupportResult,
  SupportConversationSummary,
} from '@/features/support/types/support.types';
import {
  messageService,
  toLastMessageSummary,
} from '../services/message.service';
import type {
  ChatMessage,
  ConversationMediaFilter,
  MessageConversationScope,
  PaginatedMessages,
  SendMessageRealtimePayload,
} from '../types/message.types';
import { messageKeys } from './messages.keys';

const MESSAGES_STALE_TIME_MS = 60 * 1000;
const MEDIA_STALE_TIME_MS = 60 * 1000;
const POST_PREVIEW_STALE_TIME_MS = 5 * 60 * 1000;
const DEFAULT_MESSAGES_PAGE_SIZE = 30;

export function appendMessageToInfiniteCache(
  queryClient: QueryClient,
  incoming: ChatMessage,
): void {
  const queryKey = messageKeys.list(incoming.scope, incoming.conversationId);

  queryClient.setQueryData<InfiniteData<PaginatedMessages, string | undefined>>(
    queryKey,
    (oldData) => {
      if (!oldData) {
        return {
          pages: [
            {
              items: [incoming],
              hasMore: false,
              nextBeforeId: null,
            },
          ],
          pageParams: [undefined],
        };
      }

      const alreadyExists = oldData.pages.some((page) =>
        page.items.some(
          (item) =>
            item.id === incoming.id ||
            (Boolean(incoming.clientMessageId) &&
              item.clientMessageId === incoming.clientMessageId),
        ),
      );

      if (alreadyExists) {
        return {
          ...oldData,
          pages: oldData.pages.map((page) => ({
            ...page,
            items: page.items.map((item) =>
              item.id === incoming.id ||
              (Boolean(incoming.clientMessageId) &&
                item.clientMessageId === incoming.clientMessageId)
                ? incoming
                : item,
            ),
          })),
        };
      }

      const [firstPage, ...restPages] = oldData.pages;
      const updatedFirstPage: PaginatedMessages = firstPage
        ? {
            ...firstPage,
            items: [...firstPage.items, incoming],
          }
        : {
            items: [incoming],
            hasMore: false,
            nextBeforeId: null,
          };

      return {
        ...oldData,
        pages: [updatedFirstPage, ...restPages],
      };
    },
  );
}

export function syncConversationCachesOnMessage(
  queryClient: QueryClient,
  message: ChatMessage,
): void {
  const lastMessage = toLastMessageSummary(message);

  if (message.scope === 'SOCIAL') {
    const entries = queryClient.getQueriesData<ConversationSummary[]>({
      queryKey: conversationKeys.lists(),
    });
    for (const [key, list] of entries) {
      if (!Array.isArray(list)) continue;
      const idx = list.findIndex((c) => c.id === message.conversationId);
      if (idx === -1) continue;
      const target = {
        ...list[idx],
        lastMessage,
        updatedAt: message.createdAt,
      };
      const next = [target, ...list.filter((c) => c.id !== message.conversationId)];
      queryClient.setQueryData<ConversationSummary[]>(key, next);
    }
  } else {
    const updateSupportList = (baseKey: readonly unknown[]) => {
      const entries = queryClient.getQueriesData<
        PaginatedSupportResult<SupportConversationSummary>
      >({
        queryKey: baseKey,
      });
      for (const [key, data] of entries) {
        if (!data || !Array.isArray(data.items)) continue;
        const idx = data.items.findIndex((c) => c.id === message.conversationId);
        if (idx === -1) continue;
        const target = {
          ...data.items[idx],
          lastMessage,
          updatedAt: message.createdAt,
        };
        queryClient.setQueryData<PaginatedSupportResult<SupportConversationSummary>>(
          key,
          {
            ...data,
            items: [
              target,
              ...data.items.filter((c) => c.id !== message.conversationId),
            ],
          },
        );
      }
    };

    updateSupportList(supportKeys.clientConversationLists());
    updateSupportList(supportKeys.adminConversationLists());
  }

  if (message.type !== 'TEXT') {
    void queryClient.invalidateQueries({
      queryKey: messageKeys.mediaByConversation(
        message.scope,
        message.conversationId,
      ),
    });
    if (message.scope === 'SUPPORT') {
      void queryClient.invalidateQueries({
        queryKey: supportKeys.adminConversationDetail(message.conversationId),
      });
      void queryClient.invalidateQueries({
        queryKey: supportKeys.clientConversationDetail(message.conversationId),
      });
    }
  }
}

export function useConversationMessagesQuery(
  scope: MessageConversationScope | null | undefined,
  conversationId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const id = conversationId?.trim() ?? '';
  const activeScope = scope ?? 'SOCIAL';

  return useInfiniteQuery({
    queryKey: messageKeys.list(activeScope, id),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      messageService.getMessages(activeScope, id, {
        beforeId: pageParam,
        limit: DEFAULT_MESSAGES_PAGE_SIZE,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.nextBeforeId
        ? lastPage.nextBeforeId
        : undefined,
    enabled: Boolean(scope && id) && (options?.enabled ?? true),
    staleTime: MESSAGES_STALE_TIME_MS,
  });
}

export function useConversationMediaQuery(
  scope: MessageConversationScope | null | undefined,
  conversationId: string | null | undefined,
  filterType: ConversationMediaFilter = 'ALL',
  options?: { enabled?: boolean; page?: number; limit?: number },
) {
  const id = conversationId?.trim() ?? '';
  const activeScope = scope ?? 'SOCIAL';

  return useQuery({
    queryKey: messageKeys.media(activeScope, id, filterType),
    queryFn: () =>
      messageService.getConversationMedia(activeScope, id, {
        type: filterType,
        page: options?.page ?? 1,
        limit: options?.limit ?? 30,
      }),
    enabled: Boolean(scope && id) && (options?.enabled ?? true),
    staleTime: MEDIA_STALE_TIME_MS,
  });
}

export function usePostLinkPreviewQuery(
  postId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const id = postId?.trim() ?? '';
  return useQuery({
    queryKey: messageKeys.postPreview(id),
    queryFn: () => messageService.getPostPreview(id),
    enabled: Boolean(id) && (options?.enabled ?? true),
    staleTime: POST_PREVIEW_STALE_TIME_MS,
    retry: false,
  });
}

export function useUploadMessageMediaMutation() {
  return useMutation({
    mutationFn: (files: File[]) => messageService.uploadMedia(files),
  });
}

export function useSendMessageRealtimeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: SendMessageRealtimePayload) =>
      messageService.sendMessageRealtime(payload),
    onSuccess: (message) => {
      appendMessageToInfiniteCache(queryClient, message);
      syncConversationCachesOnMessage(queryClient, message);
    },
  });
}

export function useMessagesCacheActions() {
  const queryClient = useQueryClient();

  return useMemo(
    () => ({
      appendMessage: (message: ChatMessage) => {
        appendMessageToInfiniteCache(queryClient, message);
        syncConversationCachesOnMessage(queryClient, message);
      },
      invalidateConversationMessages: (
        scope: MessageConversationScope,
        conversationId: string,
      ) =>
        queryClient.invalidateQueries({
          queryKey: messageKeys.list(scope, conversationId),
        }),
      prefetchConversationMessages: (
        scope: MessageConversationScope,
        conversationId: string,
      ) => {
        const id = conversationId.trim();
        if (!id) return Promise.resolve();
        return queryClient.prefetchInfiniteQuery({
          queryKey: messageKeys.list(scope, id),
          initialPageParam: undefined as string | undefined,
          queryFn: ({ pageParam }) =>
            messageService.getMessages(scope, id, {
              beforeId: pageParam,
              limit: DEFAULT_MESSAGES_PAGE_SIZE,
            }),
          staleTime: MESSAGES_STALE_TIME_MS,
        });
      },
      prefetchConversationMedia: (
        scope: MessageConversationScope,
        conversationId: string,
      ) => {
        const id = conversationId.trim();
        if (!id) return Promise.resolve();
        return queryClient.prefetchQuery({
          queryKey: messageKeys.media(scope, id, 'ALL'),
          queryFn: () =>
            messageService.getConversationMedia(scope, id, {
              type: 'ALL',
              page: 1,
              limit: 30,
            }),
          staleTime: MEDIA_STALE_TIME_MS,
        });
      },
    }),
    [queryClient],
  );
}
