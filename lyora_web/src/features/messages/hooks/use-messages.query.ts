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
import type {
  ConversationDetail,
  ConversationSummary,
} from '@/features/conversations/types/conversation.types';
import { supportKeys } from '@/features/support/hooks/support.keys';
import type {
  PaginatedSupportResult,
  SupportConversationDetail,
  SupportConversationSummary,
} from '@/features/support/types/support.types';
import {
  messageService,
  toLastMessageSummary,
} from '../services/message.service';
import type {
  ChatConversationTypeTag,
  ChatMessage,
  ConversationMediaFilter,
  ConversationMessageSummary,
  ConversationUpdatedEvent,
  CreateConversationSummaryPayload,
  MessageConversationScope,
  MessageReactionSummary,
  MessageUnreadSummary,
  PaginatedMessages,
  SendMessageRealtimePayload,
} from '../types/message.types';
import { messageKeys } from './messages.keys';

const MESSAGES_STALE_TIME_MS = 3 * 60 * 1000;
const SUMMARIES_STALE_TIME_MS = 3 * 60 * 1000;
const MEDIA_STALE_TIME_MS = 3 * 60 * 1000;
const POST_PREVIEW_STALE_TIME_MS = 5 * 60 * 1000;
const UNREAD_SUMMARY_STALE_TIME_MS = 2 * 60 * 1000;
const DEFAULT_MESSAGES_PAGE_SIZE = 30;
const DEFAULT_MEDIA_PREVIEW_LIMIT = 8;
const DEFAULT_MEDIA_MODAL_LIMIT = 24;

export const EMPTY_MESSAGE_UNREAD_SUMMARY: MessageUnreadSummary = {
  total: 0,
  socialTotal: 0,
  direct: 0,
  group: 0,
  supportClient: 0,
  supportAdmin: 0,
  byConversation: {},
};

export function formatMessageBadgeCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '';
  return count > 99 ? '99+' : String(Math.floor(count));
}

const knownConversationTypes = new Map<string, ChatConversationTypeTag>();
const MAX_KNOWN_CONVERSATION_TYPES = 500;

function rememberConversationType(
  scope: MessageConversationScope,
  conversationId: string,
  conversationType?: ChatConversationTypeTag,
): void {
  if (!conversationId || !conversationType) return;
  const key = `${scope}:${conversationId}`;
  if (knownConversationTypes.has(key)) {
    knownConversationTypes.delete(key);
  }
  knownConversationTypes.set(key, conversationType);
  if (knownConversationTypes.size > MAX_KNOWN_CONVERSATION_TYPES) {
    const oldestKey = knownConversationTypes.keys().next().value;
    if (oldestKey) knownConversationTypes.delete(oldestKey);
  }
}

function resolveConversationTypeFromCaches(
  queryClient: QueryClient,
  scope: MessageConversationScope,
  conversationId: string,
  hint?: ChatConversationTypeTag,
): ChatConversationTypeTag | undefined {
  if (hint) {
    rememberConversationType(scope, conversationId, hint);
    return hint;
  }
  if (scope === 'SOCIAL') {
    const detail = queryClient.getQueryData<ConversationDetail>(
      conversationKeys.detail(conversationId),
    );
    if (detail?.type) {
      rememberConversationType(scope, conversationId, detail.type);
      return detail.type;
    }

    const entries = queryClient.getQueriesData<ConversationSummary[]>({
      queryKey: conversationKeys.lists(),
    });
    for (const [, list] of entries) {
      if (!Array.isArray(list)) continue;
      const found = list.find((c) => c.id === conversationId);
      if (found?.type) {
        rememberConversationType(scope, conversationId, found.type);
        return found.type;
      }
    }
    return knownConversationTypes.get(`${scope}:${conversationId}`);
  }

  const adminDetail = queryClient.getQueryData<SupportConversationDetail>(
    supportKeys.adminConversationDetail(conversationId),
  );
  if (adminDetail?.type) {
    rememberConversationType(scope, conversationId, adminDetail.type);
    return adminDetail.type;
  }
  const clientDetail = queryClient.getQueryData<SupportConversationDetail>(
    supportKeys.clientConversationDetail(conversationId),
  );
  if (clientDetail?.type) {
    rememberConversationType(scope, conversationId, clientDetail.type);
    return clientDetail.type;
  }

  const supportLists = [
    ...queryClient.getQueriesData<PaginatedSupportResult<SupportConversationSummary>>({
      queryKey: supportKeys.clientConversationLists(),
    }),
    ...queryClient.getQueriesData<PaginatedSupportResult<SupportConversationSummary>>({
      queryKey: supportKeys.adminConversationLists(),
    }),
  ];
  for (const [, page] of supportLists) {
    const found = page?.items?.find((c) => c.id === conversationId);
    if (found?.type) {
      rememberConversationType(scope, conversationId, found.type);
      return found.type;
    }
  }
  return knownConversationTypes.get(`${scope}:${conversationId}`);
}

export function applyIncomingMessageUnreadCache(
  queryClient: QueryClient,
  incoming: ChatMessage,
  currentUserId: string | null | undefined,
  isCurrentlyViewing: boolean,
): void {
  if (!incoming.conversationId || isCurrentlyViewing) return;
  if (incoming.conversationType) {
    rememberConversationType(
      incoming.scope,
      incoming.conversationId,
      incoming.conversationType,
    );
  }
  if (currentUserId && incoming.senderId === currentUserId) return;

  const convType = resolveConversationTypeFromCaches(
    queryClient,
    incoming.scope,
    incoming.conversationId,
    incoming.conversationType,
  );
  const convKey = `${incoming.scope}:${incoming.conversationId}`;

  queryClient.setQueryData<MessageUnreadSummary>(
    messageKeys.unreadSummary(),
    (prev) => {
      const base = prev ?? EMPTY_MESSAGE_UNREAD_SUMMARY;
      const nextByConv = {
        ...base.byConversation,
        [convKey]: (base.byConversation[convKey] ?? 0) + 1,
      };

      if (incoming.scope === 'SOCIAL') {
        const isGroup = convType === 'GROUP';
        const nextDirect = base.direct + (isGroup ? 0 : 1);
        const nextGroup = base.group + (isGroup ? 1 : 0);
        const nextSocialTotal = nextDirect + nextGroup;
        return {
          ...base,
          direct: nextDirect,
          group: nextGroup,
          socialTotal: nextSocialTotal,
          total: nextSocialTotal + base.supportClient + base.supportAdmin,
          byConversation: nextByConv,
        };
      }

      const isAdminInternal =
        convType === 'ADMIN_DIRECT' || convType === 'ADMIN_GROUP';
      const nextSupportClient =
        base.supportClient + (isAdminInternal ? 0 : 1);
      const nextSupportAdmin =
        base.supportAdmin + (isAdminInternal ? 1 : 0);

      return {
        ...base,
        supportClient: nextSupportClient,
        supportAdmin: nextSupportAdmin,
        total: base.socialTotal + nextSupportClient + nextSupportAdmin,
        byConversation: nextByConv,
      };
    },
  );
}

export function applyConversationReadCache(
  queryClient: QueryClient,
  scope: MessageConversationScope,
  conversationId: string,
  conversationTypeHint?: ChatConversationTypeTag,
): void {
  if (!conversationId) return;
  const convKey = `${scope}:${conversationId}`;
  const convType = resolveConversationTypeFromCaches(
    queryClient,
    scope,
    conversationId,
    conversationTypeHint,
  );
  let needsServerReconcile = false;

  queryClient.setQueryData<MessageUnreadSummary>(
    messageKeys.unreadSummary(),
    (prev) => {
      if (!prev) return prev;
      const currentConvUnread = prev.byConversation[convKey] ?? 0;
      if (currentConvUnread <= 0) return prev;

      const nextByConv = { ...prev.byConversation };
      delete nextByConv[convKey];

      if (scope === 'SOCIAL') {
        let nextDirect = prev.direct;
        let nextGroup = prev.group;
        if (convType === 'GROUP') {
          nextGroup = Math.max(0, prev.group - currentConvUnread);
        } else if (convType === 'DIRECT') {
          nextDirect = Math.max(0, prev.direct - currentConvUnread);
        } else {
          needsServerReconcile = true;
          if (prev.direct === 0 && prev.group > 0) {
            nextGroup = Math.max(0, prev.group - currentConvUnread);
            nextDirect = 0;
          } else if (prev.group === 0 && prev.direct > 0) {
            nextDirect = Math.max(0, prev.direct - currentConvUnread);
            nextGroup = 0;
          } else {
            const targetSocialTotal = Math.max(
              0,
              prev.socialTotal - currentConvUnread,
            );
            nextGroup = Math.min(prev.group, targetSocialTotal);
            nextDirect = Math.max(0, targetSocialTotal - nextGroup);
          }
        }
        const nextSocialTotal = nextDirect + nextGroup;
        return {
          ...prev,
          direct: nextDirect,
          group: nextGroup,
          socialTotal: nextSocialTotal,
          total: Math.max(
            0,
            nextSocialTotal + prev.supportClient + prev.supportAdmin,
          ),
          byConversation: nextByConv,
        };
      }

      let nextSupportClient = prev.supportClient;
      let nextSupportAdmin = prev.supportAdmin;
      if (convType === 'ADMIN_DIRECT' || convType === 'ADMIN_GROUP') {
        nextSupportAdmin = Math.max(0, prev.supportAdmin - currentConvUnread);
      } else if (convType === 'SUPPORT' || convType === 'ADMIN_OUTREACH') {
        nextSupportClient = Math.max(0, prev.supportClient - currentConvUnread);
      } else {
        needsServerReconcile = true;
        if (prev.supportClient === 0 && prev.supportAdmin > 0) {
          nextSupportAdmin = Math.max(0, prev.supportAdmin - currentConvUnread);
          nextSupportClient = 0;
        } else if (prev.supportAdmin === 0 && prev.supportClient > 0) {
          nextSupportClient = Math.max(
            0,
            prev.supportClient - currentConvUnread,
          );
          nextSupportAdmin = 0;
        } else {
          const targetSupportTotal = Math.max(
            0,
            prev.supportClient + prev.supportAdmin - currentConvUnread,
          );
          nextSupportAdmin = Math.min(prev.supportAdmin, targetSupportTotal);
          nextSupportClient = Math.max(0, targetSupportTotal - nextSupportAdmin);
        }
      }

      return {
        ...prev,
        supportClient: nextSupportClient,
        supportAdmin: nextSupportAdmin,
        total: Math.max(
          0,
          prev.socialTotal + nextSupportClient + nextSupportAdmin,
        ),
        byConversation: nextByConv,
      };
    },
  );

  if (needsServerReconcile) {
    void queryClient.invalidateQueries({
      queryKey: messageKeys.unreadSummary(),
    });
  }
}

export function migrateConversationMessagesCache(
  queryClient: QueryClient,
  scope: MessageConversationScope,
  fromTempId: string,
  toRealId: string,
): void {
  if (!fromTempId || !toRealId || fromTempId === toRealId) return;
  const tempKey = messageKeys.list(scope, fromTempId);
  const tempData = queryClient.getQueryData<
    InfiniteData<PaginatedMessages, string | undefined>
  >(tempKey);

  if (tempData?.pages?.length) {
    const flattened = tempData.pages.flatMap((p) => p.items);
    for (const msg of flattened) {
      appendMessageToInfiniteCache(queryClient, {
        ...msg,
        conversationId: toRealId,
      });
    }
  }
  queryClient.removeQueries({ queryKey: tempKey, exact: true });
}

export function appendMessageToInfiniteCache(
  queryClient: QueryClient,
  incoming: ChatMessage,
): void {
  const normalizedIncoming: ChatMessage = {
    ...incoming,
    deliveryStatus: incoming.deliveryStatus ?? 'SENT',
    localErrorMessage: incoming.localErrorMessage ?? null,
  };
  const queryKey = messageKeys.list(
    normalizedIncoming.scope,
    normalizedIncoming.conversationId,
  );

  queryClient.setQueryData<InfiniteData<PaginatedMessages, string | undefined>>(
    queryKey,
    (oldData) => {
      if (!oldData) {
        return {
          pages: [
            {
              items: [normalizedIncoming],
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
            item.id === normalizedIncoming.id ||
            (Boolean(normalizedIncoming.clientMessageId) &&
              item.clientMessageId === normalizedIncoming.clientMessageId),
        ),
      );

      if (alreadyExists) {
        return {
          ...oldData,
          pages: oldData.pages.map((page) => ({
            ...page,
            items: page.items.map((item) =>
              item.id === normalizedIncoming.id ||
              (Boolean(normalizedIncoming.clientMessageId) &&
                item.clientMessageId === normalizedIncoming.clientMessageId)
                ? normalizedIncoming
                : item,
            ),
          })),
        };
      }

      const [firstPage, ...restPages] = oldData.pages;
      const updatedFirstPage: PaginatedMessages = firstPage
        ? {
            ...firstPage,
            items: [...firstPage.items, normalizedIncoming],
          }
        : {
            items: [normalizedIncoming],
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

export function updateOptimisticMessageStatus(
  queryClient: QueryClient,
  scope: MessageConversationScope,
  conversationId: string,
  clientMessageId: string,
  patch: Partial<Pick<ChatMessage, 'deliveryStatus' | 'localErrorMessage' | 'attachments'>>,
): void {
  const queryKey = messageKeys.list(scope, conversationId);

  queryClient.setQueryData<InfiniteData<PaginatedMessages, string | undefined>>(
    queryKey,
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

export function removeOptimisticMessageFromCache(
  queryClient: QueryClient,
  scope: MessageConversationScope,
  conversationId: string,
  clientMessageId: string,
): void {
  const queryKey = messageKeys.list(scope, conversationId);

  queryClient.setQueryData<InfiniteData<PaginatedMessages, string | undefined>>(
    queryKey,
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

const pendingMessageReactionCounts = new Map<string, number>();

export function incrementPendingMessageReaction(messageId: string): number {
  const next = (pendingMessageReactionCounts.get(messageId) ?? 0) + 1;
  pendingMessageReactionCounts.set(messageId, next);
  return next;
}

export function decrementPendingMessageReaction(messageId: string): number {
  const current = pendingMessageReactionCounts.get(messageId) ?? 0;
  if (current <= 1) {
    pendingMessageReactionCounts.delete(messageId);
    return 0;
  }
  const next = current - 1;
  pendingMessageReactionCounts.set(messageId, next);
  return next;
}

export function hasPendingMessageReaction(messageId: string): boolean {
  return (pendingMessageReactionCounts.get(messageId) ?? 0) > 0;
}

export function getMessageReactionsFromCache(
  queryClient: QueryClient,
  scope: MessageConversationScope,
  conversationId: string,
  messageId: string,
): MessageReactionSummary | undefined {
  const data = queryClient.getQueryData<
    InfiniteData<PaginatedMessages, string | undefined>
  >(messageKeys.list(scope, conversationId));
  if (data) {
    for (const page of data.pages) {
      const found = page.items.find((item) => item.id === messageId);
      if (found) return found.reactions;
    }
  }
  return queryClient.getQueryData<MessageReactionSummary>(
    messageKeys.reactions(messageId),
  );
}

export function updateMessageReactionsInCache(
  queryClient: QueryClient,
  scope: MessageConversationScope,
  conversationId: string,
  messageId: string,
  reactions: MessageReactionSummary,
): void {
  if (!conversationId || !messageId) return;
  const queryKey = messageKeys.list(scope, conversationId);

  queryClient.setQueryData<InfiniteData<PaginatedMessages, string | undefined>>(
    queryKey,
    (oldData) => {
      if (!oldData) return oldData;
      let changed = false;
      const nextPages = oldData.pages.map((page) => {
        let pageChanged = false;
        const nextItems = page.items.map((item) => {
          if (item.id !== messageId) return item;
          pageChanged = true;
          changed = true;
          return {
            ...item,
            reactions,
          };
        });
        return pageChanged ? { ...page, items: nextItems } : page;
      });
      return changed ? { ...oldData, pages: nextPages } : oldData;
    },
  );

  queryClient.setQueryData<MessageReactionSummary>(
    messageKeys.reactions(messageId),
    reactions,
  );
}

export function syncConversationCachesOnMessage(
  queryClient: QueryClient,
  message: ChatMessage,
): boolean {
  if (message.conversationType) {
    rememberConversationType(
      message.scope,
      message.conversationId,
      message.conversationType,
    );
  }
  const lastMessage = toLastMessageSummary(message);
  let matchedInAnyList = false;

  if (message.scope === 'SOCIAL') {
    const entries = queryClient.getQueriesData<ConversationSummary[]>({
      queryKey: conversationKeys.lists(),
    });
    for (const [key, list] of entries) {
      if (!Array.isArray(list)) continue;
      const idx = list.findIndex((c) => c.id === message.conversationId);
      if (idx === -1) continue;
      matchedInAnyList = true;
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
        matchedInAnyList = true;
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

  if (message.type !== 'TEXT' && message.type !== 'SYSTEM') {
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

  return matchedInAnyList;
}

const RECALLED_MESSAGE_TEXT = 'Tin nhắn đã được thu hồi';

export function syncConversationLastMessageOnRecall(
  queryClient: QueryClient,
  scope: MessageConversationScope,
  conversationId: string,
  messageId: string,
): void {
  if (!conversationId || !messageId) return;

  if (scope === 'SOCIAL') {
    const entries = queryClient.getQueriesData<ConversationSummary[]>({
      queryKey: conversationKeys.lists(),
    });
    for (const [key, list] of entries) {
      if (!Array.isArray(list)) continue;
      let changed = false;
      const nextList = list.map((c) => {
        if (c.id !== conversationId || c.lastMessage?.id !== messageId) {
          return c;
        }
        changed = true;
        return {
          ...c,
          lastMessage: {
            ...c.lastMessage,
            content: RECALLED_MESSAGE_TEXT,
            previewText: RECALLED_MESSAGE_TEXT,
          },
        };
      });
      if (changed) {
        queryClient.setQueryData<ConversationSummary[]>(key, nextList);
      }
    }
    return;
  }

  const updateSupportList = (baseKey: readonly unknown[]) => {
    const entries = queryClient.getQueriesData<
      PaginatedSupportResult<SupportConversationSummary>
    >({
      queryKey: baseKey,
    });
    for (const [key, data] of entries) {
      if (!data || !Array.isArray(data.items)) continue;
      let changed = false;
      const nextItems = data.items.map((c) => {
        if (c.id !== conversationId || c.lastMessage?.id !== messageId) {
          return c;
        }
        changed = true;
        return {
          ...c,
          lastMessage: {
            ...c.lastMessage,
            content: RECALLED_MESSAGE_TEXT,
            previewText: RECALLED_MESSAGE_TEXT,
          },
        };
      });
      if (changed) {
        queryClient.setQueryData<
          PaginatedSupportResult<SupportConversationSummary>
        >(key, {
          ...data,
          items: nextItems,
        });
      }
    }
  };
  updateSupportList(supportKeys.clientConversationLists());
  updateSupportList(supportKeys.adminConversationLists());
}

export function syncConversationMetaCaches(
  queryClient: QueryClient,
  event: ConversationUpdatedEvent,
): void {
  if (!event.conversationId) return;

  if (event.scope === 'SOCIAL') {
    queryClient.setQueryData<ConversationDetail>(
      conversationKeys.detail(event.conversationId),
      (prev) =>
        prev
          ? {
              ...prev,
              ...(event.title !== undefined ? { title: event.title } : {}),
              ...(event.avatarUrl !== undefined
                ? { avatarUrl: event.avatarUrl }
                : {}),
              ...(event.updatedAt !== undefined
                ? { updatedAt: event.updatedAt }
                : {}),
            }
          : prev,
    );

    const entries = queryClient.getQueriesData<ConversationSummary[]>({
      queryKey: conversationKeys.lists(),
    });
    for (const [key, list] of entries) {
      if (!Array.isArray(list)) continue;
      if (!list.some((c) => c.id === event.conversationId)) continue;
      queryClient.setQueryData<ConversationSummary[]>(
        key,
        list.map((c) =>
          c.id === event.conversationId
            ? {
                ...c,
                ...(event.title !== undefined ? { title: event.title } : {}),
                ...(event.avatarUrl !== undefined
                  ? { avatarUrl: event.avatarUrl }
                  : {}),
                ...(event.updatedAt !== undefined
                  ? { updatedAt: event.updatedAt }
                  : {}),
                ...(event.lastMessage !== undefined
                  ? { lastMessage: event.lastMessage }
                  : {}),
              }
            : c,
        ),
      );
    }
    return;
  }

  const updateSupportDetail = (key: readonly unknown[]) => {
    queryClient.setQueryData<SupportConversationDetail>(key, (prev) =>
      prev
        ? {
            ...prev,
            ...(event.title !== undefined ? { subject: event.title } : {}),
            ...(event.avatarUrl !== undefined
              ? { avatarUrl: event.avatarUrl }
              : {}),
            ...(event.updatedAt !== undefined
              ? { updatedAt: event.updatedAt }
              : {}),
            ...(event.lastMessage !== undefined
              ? { lastMessage: event.lastMessage }
              : {}),
          }
        : prev,
    );
  };
  updateSupportDetail(supportKeys.adminConversationDetail(event.conversationId));
  updateSupportDetail(supportKeys.clientConversationDetail(event.conversationId));

  const updateSupportList = (baseKey: readonly unknown[]) => {
    const entries = queryClient.getQueriesData<
      PaginatedSupportResult<SupportConversationSummary>
    >({
      queryKey: baseKey,
    });
    for (const [key, data] of entries) {
      if (!data || !Array.isArray(data.items)) continue;
      if (!data.items.some((c) => c.id === event.conversationId)) continue;
      queryClient.setQueryData<
        PaginatedSupportResult<SupportConversationSummary>
      >(key, {
        ...data,
        items: data.items.map((c) =>
          c.id === event.conversationId
            ? {
                ...c,
                ...(event.title !== undefined ? { subject: event.title } : {}),
                ...(event.avatarUrl !== undefined
                  ? { avatarUrl: event.avatarUrl }
                  : {}),
                ...(event.updatedAt !== undefined
                  ? { updatedAt: event.updatedAt }
                  : {}),
                ...(event.lastMessage !== undefined
                  ? { lastMessage: event.lastMessage }
                  : {}),
              }
            : c,
        ),
      });
    }
  };
  updateSupportList(supportKeys.adminConversationLists());
  updateSupportList(supportKeys.clientConversationLists());
}

export function removeConversationFromCaches(
  queryClient: QueryClient,
  scope: MessageConversationScope,
  conversationId: string,
  options?: { deferActiveDetailRemoval?: boolean },
): void {
  if (!conversationId) return;

  if (scope === 'SOCIAL') {
    const entries = queryClient.getQueriesData<ConversationSummary[]>({
      queryKey: conversationKeys.lists(),
    });
    for (const [queryKey, oldList] of entries) {
      if (!Array.isArray(oldList)) continue;
      if (!oldList.some((item) => item.id === conversationId)) continue;
      queryClient.setQueryData<ConversationSummary[]>(
        queryKey,
        oldList.filter((item) => item.id !== conversationId),
      );
    }

    void queryClient.cancelQueries({
      queryKey: conversationKeys.detail(conversationId),
    });
    void queryClient.cancelQueries({
      queryKey: messageKeys.list(scope, conversationId),
    });

    const cleanupDetailAndMessages = () => {
      queryClient.removeQueries({
        queryKey: conversationKeys.detail(conversationId),
      });
      queryClient.removeQueries({
        queryKey: [...conversationKeys.all, 'members', conversationId],
      });
      queryClient.removeQueries({
        queryKey: conversationKeys.bans(conversationId),
      });
      queryClient.removeQueries({
        queryKey: conversationKeys.joinRequests(conversationId),
      });
      queryClient.removeQueries({
        queryKey: messageKeys.list(scope, conversationId),
      });
      queryClient.removeQueries({
        queryKey: messageKeys.mediaByConversation(scope, conversationId),
      });
      queryClient.removeQueries({
        queryKey: [...messageKeys.summariesRoot(), conversationId],
      });
    };

    if (options?.deferActiveDetailRemoval) {
      setTimeout(cleanupDetailAndMessages, 0);
    } else {
      cleanupDetailAndMessages();
    }

    applyConversationReadCache(queryClient, scope, conversationId, 'GROUP');
    void queryClient.invalidateQueries({
      queryKey: messageKeys.unreadSummary(),
    });
  }
}

export function useMessageUnreadSummaryQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: messageKeys.unreadSummary(),
    queryFn: () => messageService.getUnreadSummary(),
    staleTime: UNREAD_SUMMARY_STALE_TIME_MS,
    enabled: options?.enabled ?? true,
  });
}

export function useMarkConversationReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      scope,
      conversationId,
    }: {
      scope: MessageConversationScope;
      conversationId: string;
      conversationTypeHint?: ChatConversationTypeTag;
    }) => messageService.markConversationRead(scope, conversationId),
    onMutate: (variables) => {
      applyConversationReadCache(
        queryClient,
        variables.scope,
        variables.conversationId,
        variables.conversationTypeHint,
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: messageKeys.unreadSummary(),
      });
    },
  });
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
    enabled: Boolean(scope && id && !id.startsWith('temp-')) && (options?.enabled ?? true),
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
  const limit = options?.limit ?? DEFAULT_MEDIA_PREVIEW_LIMIT;

  return useQuery({
    queryKey: messageKeys.media(activeScope, id, filterType),
    queryFn: () =>
      messageService.getConversationMedia(activeScope, id, {
        type: filterType,
        page: options?.page ?? 1,
        limit,
      }),
    enabled: Boolean(scope && id && !id.startsWith('temp-')) && (options?.enabled ?? true),
    staleTime: MEDIA_STALE_TIME_MS,
  });
}

export function useInfiniteConversationMediaQuery(
  scope: MessageConversationScope | null | undefined,
  conversationId: string | null | undefined,
  filterType: ConversationMediaFilter = 'ALL',
  options?: { enabled?: boolean; limit?: number },
) {
  const id = conversationId?.trim() ?? '';
  const activeScope = scope ?? 'SOCIAL';
  const limit = options?.limit ?? DEFAULT_MEDIA_MODAL_LIMIT;

  return useInfiniteQuery({
    queryKey: messageKeys.mediaInfinite(activeScope, id, filterType, limit),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      messageService.getConversationMedia(activeScope, id, {
        type: filterType,
        page: pageParam,
        limit,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.meta?.hasNextPage ? (lastPage.meta.page ?? 1) + 1 : undefined,
    enabled: Boolean(scope && id && !id.startsWith('temp-')) && (options?.enabled ?? true),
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

export function useMessageReactionsQuery(
  messageId: string | null | undefined,
  options?: { enabled?: boolean; initialData?: MessageReactionSummary },
) {
  const id = messageId?.trim() ?? '';
  return useQuery({
    queryKey: messageKeys.reactions(id),
    queryFn: () => messageService.getMessageReactions(id),
    enabled: Boolean(id) && (options?.enabled ?? true),
    staleTime: 30_000,
    initialData: options?.initialData,
  });
}

export function useUploadMessageMediaMutation() {
  return useMutation({
    mutationFn: (files: File[]) => messageService.uploadMedia(files),
  });
}

export function useConversationSummariesQuery(
  conversationId: string | null | undefined,
  currentUserId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const id = conversationId?.trim() ?? '';
  const userId = currentUserId?.trim() ?? '';

  return useQuery({
    queryKey: messageKeys.summaries(id, userId),
    queryFn: () => messageService.getConversationSummaries(id),
    enabled:
      Boolean(id && userId && !id.startsWith('temp-')) &&
      (options?.enabled ?? true),
    staleTime: SUMMARIES_STALE_TIME_MS,
  });
}

export function useCreateConversationSummaryMutation(
  currentUserId: string | null | undefined,
) {
  const queryClient = useQueryClient();
  const userId = currentUserId?.trim() ?? '';

  return useMutation({
    mutationFn: ({
      conversationId,
      payload,
    }: {
      conversationId: string;
      payload?: CreateConversationSummaryPayload;
    }) => messageService.createConversationSummary(conversationId, payload),
    onSuccess: (createdSummary, variables) => {
      if (!userId || createdSummary.ownerId !== userId) {
        return;
      }
      const queryKey = messageKeys.summaries(variables.conversationId, userId);
      queryClient.setQueryData<ConversationMessageSummary[]>(
        queryKey,
        (prev) => {
          const base = Array.isArray(prev) ? prev : [];
          const filtered = base.filter(
            (item) => item.ownerId === userId && item.id !== createdSummary.id,
          );
          return [...filtered, createdSummary].sort(
            (a, b) =>
              new Date(a.anchorMessageCreatedAt).getTime() -
                new Date(b.anchorMessageCreatedAt).getTime() ||
              new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
          );
        },
      );
    },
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
      insertOptimisticMessage: (message: ChatMessage) => {
        appendMessageToInfiniteCache(queryClient, {
          ...message,
          deliveryStatus: 'SENDING',
          localErrorMessage: null,
        });
      },
      updateOptimisticMessage: (
        scope: MessageConversationScope,
        conversationId: string,
        clientMessageId: string,
        patch: Partial<Pick<ChatMessage, 'deliveryStatus' | 'localErrorMessage' | 'attachments'>>,
      ) => {
        updateOptimisticMessageStatus(
          queryClient,
          scope,
          conversationId,
          clientMessageId,
          patch,
        );
      },
      removeOptimisticMessage: (
        scope: MessageConversationScope,
        conversationId: string,
        clientMessageId: string,
      ) => {
        removeOptimisticMessageFromCache(
          queryClient,
          scope,
          conversationId,
          clientMessageId,
        );
      },
      updateMessageReactions: (
        scope: MessageConversationScope,
        conversationId: string,
        messageId: string,
        reactions: MessageReactionSummary,
      ) => {
        updateMessageReactionsInCache(
          queryClient,
          scope,
          conversationId,
          messageId,
          reactions,
        );
      },
      invalidateConversationMessages: (
        scope: MessageConversationScope,
        conversationId: string,
      ) =>
        queryClient.invalidateQueries({
          queryKey: messageKeys.list(scope, conversationId),
        }),
      invalidateConversationMedia: (
        scope: MessageConversationScope,
        conversationId: string,
      ) =>
        queryClient.invalidateQueries({
          queryKey: messageKeys.mediaByConversation(scope, conversationId),
        }),
      prefetchConversationMessages: (
        scope: MessageConversationScope,
        conversationId: string,
      ) => {
        const id = conversationId.trim();
        if (!id || id.startsWith('temp-')) return Promise.resolve();
        return queryClient.prefetchInfiniteQuery({
          queryKey: messageKeys.list(scope, id),
          initialPageParam: undefined as string | undefined,
          queryFn: ({ pageParam }) =>
            messageService.getMessages(scope, id, {
              beforeId: pageParam,
              limit: DEFAULT_MESSAGES_PAGE_SIZE,
            }),
          getNextPageParam: (lastPage: PaginatedMessages) =>
            lastPage.hasMore && lastPage.nextBeforeId
              ? lastPage.nextBeforeId
              : undefined,
          staleTime: MESSAGES_STALE_TIME_MS,
        });
      },
      prefetchConversationMedia: (
        scope: MessageConversationScope,
        conversationId: string,
      ) => {
        const id = conversationId.trim();
        if (!id || id.startsWith('temp-')) return Promise.resolve();
        return queryClient.prefetchQuery({
          queryKey: messageKeys.media(scope, id, 'ALL'),
          queryFn: () =>
            messageService.getConversationMedia(scope, id, {
              type: 'ALL',
              page: 1,
              limit: DEFAULT_MEDIA_PREVIEW_LIMIT,
            }),
          staleTime: MEDIA_STALE_TIME_MS,
        });
      },
    }),
    [queryClient],
  );
}
