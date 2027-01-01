import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast, useAuthStore, webSocketService } from '@/core';
import { conversationKeys } from '@/features/conversations/hooks/conversation.keys';
import type {
  ConversationDetail,
  ConversationSummary,
} from '@/features/conversations/types/conversation.types';
import {
  appendMessageToInfiniteCache,
  applyConversationReadCache,
  applyIncomingMessageUnreadCache,
  EMPTY_MESSAGE_UNREAD_SUMMARY,
  hasPendingMessageReaction,
  messageKeys,
  messageService,
  removeConversationFromCaches,
  syncConversationCachesOnMessage,
  updateMessageReactionsInCache,
  useMessageUnreadSummaryQuery,
  type ChatMessage,
  type ConversationRemovedEvent,
  type MessageConversationScope,
  type MessageReactionUpdatedEvent,
  type MessageReadEvent,
} from '@/features/messages';
import { supportKeys } from '@/features/support/hooks/support.keys';
import { ROUTES } from '@/routes/paths';

function resolveActiveOpenChatFromLocation(): {
  scope: MessageConversationScope;
  conversationId: string;
} | null {
  if (typeof window === 'undefined') return null;
  const { pathname, search } = window.location;
  const params = new URLSearchParams(search);
  const convId = params.get('conversationId')?.trim() || '';
  if (!convId) return null;

  if (pathname.startsWith(ROUTES.ADMIN.MESSAGES)) {
    return { scope: 'SUPPORT', conversationId: convId };
  }
  if (pathname.startsWith(ROUTES.CLIENT.MESSAGES)) {
    const scope: MessageConversationScope =
      params.get('tab') === 'support' ? 'SUPPORT' : 'SOCIAL';
    return { scope, conversationId: convId };
  }
  return null;
}

export function useGlobalMessageUnreadRealtime() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const currentUserId = user?.id ?? null;

  const unreadQuery = useMessageUnreadSummaryQuery({
    enabled: Boolean(isAuthenticated && currentUserId),
  });

  useEffect(() => {
    if (!isAuthenticated || !currentUserId) return;

    const unsubscribeCreated = webSocketService.subscribe<{
      payload?: ChatMessage;
    }>('message.created', (event) => {
      const incoming = event?.payload;
      if (!incoming || !incoming.id || !incoming.conversationId) return;

      appendMessageToInfiniteCache(queryClient, incoming);
      const foundInList = syncConversationCachesOnMessage(queryClient, incoming);

      const activeChat = resolveActiveOpenChatFromLocation();
      const isViewingSameConversation = Boolean(
        activeChat &&
          activeChat.scope === incoming.scope &&
          activeChat.conversationId === incoming.conversationId,
      );

      if (!foundInList) {
        if (incoming.scope === 'SOCIAL') {
          void queryClient.invalidateQueries({
            queryKey: conversationKeys.lists(),
          });
        } else {
          void queryClient.invalidateQueries({
            queryKey: supportKeys.clientConversationLists(),
          });
          void queryClient.invalidateQueries({
            queryKey: supportKeys.adminConversationLists(),
          });
        }
      }

      if (incoming.senderId !== currentUserId) {
        if (isViewingSameConversation) {
          void messageService
            .markConversationRead(incoming.scope, incoming.conversationId)
            .catch(() => {});
        } else {
          applyIncomingMessageUnreadCache(
            queryClient,
            incoming,
            currentUserId,
            false,
          );
        }
      }
    });

    const unsubscribeRead = webSocketService.subscribe<{
      payload?: MessageReadEvent;
    }>('message.read', (event) => {
      const payload = event?.payload;
      if (!payload || !payload.conversationId || !payload.scope) return;
      applyConversationReadCache(
        queryClient,
        payload.scope,
        payload.conversationId,
        payload.conversationType,
      );
    });

    const unsubscribeReaction = webSocketService.subscribe<{
      payload?: MessageReactionUpdatedEvent;
    }>('message.reaction.updated', (event) => {
      const payload = event?.payload;
      if (
        !payload ||
        !payload.messageId ||
        !payload.conversationId ||
        !payload.scope ||
        !payload.reactions ||
        !Array.isArray(payload.reactions.reactors) ||
        !payload.reactions.breakdown
      ) {
        return;
      }
      if (
        payload.actorId === currentUserId &&
        hasPendingMessageReaction(payload.messageId)
      ) {
        return;
      }
      updateMessageReactionsInCache(
        queryClient,
        payload.scope,
        payload.conversationId,
        payload.messageId,
        payload.reactions,
      );
    });

    const unsubscribeConversationRemoved = webSocketService.subscribe<{
      payload?: ConversationRemovedEvent;
    }>('conversation.removed', (event) => {
      const payload = event?.payload;
      if (!payload || !payload.conversationId || !payload.scope) return;

      const activeChat = resolveActiveOpenChatFromLocation();
      const isViewingRemoved = Boolean(
        activeChat &&
          activeChat.scope === payload.scope &&
          activeChat.conversationId === payload.conversationId,
      );

      removeConversationFromCaches(
        queryClient,
        payload.scope,
        payload.conversationId,
        { deferActiveDetailRemoval: isViewingRemoved },
      );

      if (payload.scope === 'SOCIAL') {
        const title = payload.conversationTitle?.trim();
        if (payload.reason === 'BANNED') {
          toast.info(
            title
              ? `Bạn đã bị mời ra khỏi nhóm "${title}" và bị cấm tham gia lại`
              : 'Bạn đã bị mời ra khỏi nhóm trò chuyện và bị cấm tham gia lại',
          );
        } else if (payload.reason === 'KICKED') {
          toast.info(
            title
              ? `Bạn đã bị mời ra khỏi nhóm "${title}"`
              : 'Bạn đã bị mời ra khỏi nhóm trò chuyện',
          );
        }
      }
    });

    const unsubscribeAiSettingsUpdated = webSocketService.subscribe<{
      payload?: { messageSummaryEnabled?: boolean };
    }>('ai.settings.updated', (event) => {
      const enabled = event?.payload?.messageSummaryEnabled;
      if (typeof enabled !== 'boolean') return;

      const listEntries = queryClient.getQueriesData<ConversationSummary[]>({
        queryKey: conversationKeys.lists(),
      });
      for (const [key, list] of listEntries) {
        if (!Array.isArray(list)) continue;
        queryClient.setQueryData<ConversationSummary[]>(
          key,
          list.map((item) => ({
            ...item,
            aiSummaryFeatureEnabled: enabled,
          })),
        );
      }

      const detailEntries = queryClient.getQueriesData<ConversationDetail>({
        queryKey: conversationKeys.details(),
      });
      for (const [key, detail] of detailEntries) {
        if (!detail) continue;
        queryClient.setQueryData<ConversationDetail>(key, {
          ...detail,
          aiSummaryFeatureEnabled: enabled,
        });
      }
    });

    let previousStatus = webSocketService.getStatus();
    const unsubscribeStatus = webSocketService.onStatusChange((nextStatus) => {
      if (nextStatus === 'CONNECTED' && previousStatus !== 'CONNECTED') {
        void queryClient.invalidateQueries({
          queryKey: messageKeys.unreadSummary(),
        });
      }
      previousStatus = nextStatus;
    });

    return () => {
      unsubscribeCreated();
      unsubscribeRead();
      unsubscribeReaction();
      unsubscribeConversationRemoved();
      unsubscribeAiSettingsUpdated();
      unsubscribeStatus();
    };
  }, [currentUserId, isAuthenticated, queryClient]);

  return {
    unreadSummary: unreadQuery.data ?? EMPTY_MESSAGE_UNREAD_SUMMARY,
    isLoadingUnreadSummary: unreadQuery.isLoading,
  };
}
