import { useMemo } from 'react';
import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  aiChatService,
  toAiLastMessageSummary,
} from '../services/ai-chat.service';
import type {
  AiChatMessage,
  AiConversationSummary,
  AiMediaFilter,
  PaginatedAiMessages,
  SendAiChatPayload,
} from '../types/ai-chat.types';
import { aiChatKeys } from './ai-chat.keys';

const AI_MESSAGES_PAGE_SIZE = 30;
const AI_CONVERSATION_STALE_MS = 3 * 60 * 1000;
const AI_MESSAGES_STALE_MS = 3 * 60 * 1000;
const AI_MEDIA_STALE_MS = 2 * 60 * 1000;

export function appendAiMessageToCache(
  queryClient: QueryClient,
  incoming: AiChatMessage,
): void {
  const normalized: AiChatMessage = {
    ...incoming,
    deliveryStatus: incoming.deliveryStatus ?? 'SENT',
    localErrorMessage: incoming.localErrorMessage ?? null,
  };

  queryClient.setQueryData<InfiniteData<PaginatedAiMessages, string | undefined>>(
    aiChatKeys.messages(),
    (oldData) => {
      if (!oldData) {
        return {
          pages: [
            {
              items: [normalized],
              hasMore: false,
              nextBeforeId: null,
            },
          ],
          pageParams: [undefined],
        };
      }

      const exists = oldData.pages.some((page) =>
        page.items.some(
          (item) =>
            item.id === normalized.id ||
            (Boolean(normalized.clientMessageId) &&
              item.clientMessageId === normalized.clientMessageId),
        ),
      );

      if (exists) {
        return {
          ...oldData,
          pages: oldData.pages.map((page) => ({
            ...page,
            items: page.items.map((item) =>
              item.id === normalized.id ||
              (Boolean(normalized.clientMessageId) &&
                item.clientMessageId === normalized.clientMessageId)
                ? normalized
                : item,
            ),
          })),
        };
      }

      const [firstPage, ...restPages] = oldData.pages;
      const updatedFirst: PaginatedAiMessages = firstPage
        ? { ...firstPage, items: [...firstPage.items, normalized] }
        : { items: [normalized], hasMore: false, nextBeforeId: null };

      return {
        ...oldData,
        pages: [updatedFirst, ...restPages],
      };
    },
  );
}

export function updateOptimisticAiMessageInCache(
  queryClient: QueryClient,
  clientMessageId: string,
  patch: Partial<
    Pick<AiChatMessage, 'deliveryStatus' | 'localErrorMessage' | 'attachments'>
  >,
): void {
  queryClient.setQueryData<InfiniteData<PaginatedAiMessages, string | undefined>>(
    aiChatKeys.messages(),
    (oldData) => {
      if (!oldData) return oldData;
      return {
        ...oldData,
        pages: oldData.pages.map((page) => ({
          ...page,
          items: page.items.map((item) =>
            item.clientMessageId === clientMessageId
              ? { ...item, ...patch }
              : item,
          ),
        })),
      };
    },
  );
}

export function removeOptimisticAiMessageInCache(
  queryClient: QueryClient,
  clientMessageId: string,
): void {
  queryClient.setQueryData<InfiniteData<PaginatedAiMessages, string | undefined>>(
    aiChatKeys.messages(),
    (oldData) => {
      if (!oldData) return oldData;
      return {
        ...oldData,
        pages: oldData.pages.map((page) => ({
          ...page,
          items: page.items.filter(
            (item) => item.clientMessageId !== clientMessageId,
          ),
        })),
      };
    },
  );
}

export function syncAiConversationLastMessage(
  queryClient: QueryClient,
  message: AiChatMessage,
): void {
  const summary = toAiLastMessageSummary(message);
  queryClient.setQueryData<AiConversationSummary>(
    aiChatKeys.conversation(),
    (prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lastMessage: summary,
        updatedAt: message.createdAt,
      };
    },
  );
}

export function useAiConversationQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: aiChatKeys.conversation(),
    queryFn: () => aiChatService.getConversation(),
    staleTime: AI_CONVERSATION_STALE_MS,
    enabled: options?.enabled ?? true,
  });
}

export function useAiMessagesQuery(options?: { enabled?: boolean }) {
  return useInfiniteQuery({
    queryKey: aiChatKeys.messages(),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      aiChatService.getMessages({
        beforeId: pageParam,
        limit: AI_MESSAGES_PAGE_SIZE,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.nextBeforeId
        ? lastPage.nextBeforeId
        : undefined,
    staleTime: AI_MESSAGES_STALE_MS,
    enabled: options?.enabled ?? true,
  });
}

export function useAiMediaQuery(
  filterType: AiMediaFilter = 'ALL',
  options?: { enabled?: boolean; page?: number; limit?: number },
) {
  const page = options?.page ?? 1;
  const limit = options?.limit ?? 12;

  return useQuery({
    queryKey: aiChatKeys.media(filterType, page, limit),
    queryFn: () => aiChatService.getMedia({ type: filterType, page, limit }),
    staleTime: AI_MEDIA_STALE_MS,
    enabled: options?.enabled ?? true,
  });
}

export function useSendAiChatMutation() {
  return useMutation({
    mutationFn: (payload: SendAiChatPayload) =>
      aiChatService.sendMessageRealtime(payload),
  });
}

export function useClearAiHistoryMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => aiChatService.clearHistory(),
    onSuccess: () => {
      queryClient.setQueryData<
        InfiniteData<PaginatedAiMessages, string | undefined>
      >(aiChatKeys.messages(), {
        pages: [{ items: [], hasMore: false, nextBeforeId: null }],
        pageParams: [undefined],
      });
      queryClient.setQueryData<AiConversationSummary>(
        aiChatKeys.conversation(),
        (prev) => (prev ? { ...prev, lastMessage: null } : prev),
      );
      void queryClient.invalidateQueries({ queryKey: aiChatKeys.mediaAll() });
    },
  });
}

export function useAiChatCacheActions() {
  const queryClient = useQueryClient();

  return useMemo(
    () => ({
      appendMessage: (msg: AiChatMessage) => {
        appendAiMessageToCache(queryClient, msg);
        syncAiConversationLastMessage(queryClient, msg);
      },
      insertOptimisticMessage: (msg: AiChatMessage) => {
        appendAiMessageToCache(queryClient, {
          ...msg,
          deliveryStatus: 'SENDING',
          localErrorMessage: null,
        });
      },
      updateOptimisticMessage: (
        clientMessageId: string,
        patch: Partial<
          Pick<
            AiChatMessage,
            'deliveryStatus' | 'localErrorMessage' | 'attachments'
          >
        >,
      ) => {
        updateOptimisticAiMessageInCache(queryClient, clientMessageId, patch);
      },
      removeOptimisticMessage: (clientMessageId: string) => {
        removeOptimisticAiMessageInCache(queryClient, clientMessageId);
      },
      invalidateMessages: () =>
        queryClient.invalidateQueries({ queryKey: aiChatKeys.messages() }),
      invalidateMedia: () =>
        queryClient.invalidateQueries({ queryKey: aiChatKeys.mediaAll() }),
      prefetchAiChat: () => {
        void queryClient.prefetchQuery({
          queryKey: aiChatKeys.conversation(),
          queryFn: () => aiChatService.getConversation(),
          staleTime: AI_CONVERSATION_STALE_MS,
        });
        void queryClient.prefetchInfiniteQuery({
          queryKey: aiChatKeys.messages(),
          initialPageParam: undefined as string | undefined,
          queryFn: ({ pageParam }) =>
            aiChatService.getMessages({
              beforeId: pageParam,
              limit: AI_MESSAGES_PAGE_SIZE,
            }),
          getNextPageParam: (lastPage: PaginatedAiMessages) =>
            lastPage.hasMore && lastPage.nextBeforeId
              ? lastPage.nextBeforeId
              : undefined,
          staleTime: AI_MESSAGES_STALE_MS,
        });
      },
    }),
    [queryClient],
  );
}
