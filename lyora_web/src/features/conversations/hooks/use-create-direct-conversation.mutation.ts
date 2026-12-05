import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { conversationService } from '../services/conversation.service';
import type {
  ConversationQueryParams,
  ConversationSummary,
  CreateDirectConversationPayload,
} from '../types/conversation.types';
import { conversationKeys } from './conversation.keys';

function isMatchingTempDirectPlaceholder(
  item: ConversationSummary,
  targetUserId: string | undefined,
): boolean {
  if (!item.id.startsWith('temp-direct-')) return false;
  if (!targetUserId) return false;
  return (
    item.directParticipant?.id === targetUserId ||
    item.id.startsWith(`temp-direct-${targetUserId}-`)
  );
}

export function upsertDirectConversationInListCaches(
  queryClient: QueryClient,
  createdDirect: ConversationSummary,
  targetUserId?: string,
): void {
  const resolvedTargetUserId =
    createdDirect.directParticipant?.id ?? targetUserId;

  const entries = queryClient.getQueriesData<ConversationSummary[]>({
    queryKey: conversationKeys.lists(),
  });

  for (const [queryKey, oldList] of entries) {
    if (!Array.isArray(oldList)) continue;
    const params = queryKey[2] as ConversationQueryParams | undefined;
    if (params?.search && params.search.trim().length > 0) continue;
    if (params?.type && params.type !== 'DIRECT') continue;

    const existingReal = oldList.find((item) => item.id === createdDirect.id);
    const matchingTemp = oldList.find((item) =>
      isMatchingTempDirectPlaceholder(item, resolvedTargetUserId),
    );

    const preservedLastMessage =
      createdDirect.lastMessage ??
      existingReal?.lastMessage ??
      matchingTemp?.lastMessage ??
      null;
    const mergedDirect: ConversationSummary = {
      ...createdDirect,
      directParticipant:
        createdDirect.directParticipant ??
        existingReal?.directParticipant ??
        matchingTemp?.directParticipant,
      lastMessage: preservedLastMessage,
      updatedAt:
        createdDirect.lastMessage || !matchingTemp?.lastMessage
          ? createdDirect.updatedAt
          : matchingTemp.updatedAt,
    };

    queryClient.setQueryData<ConversationSummary[]>(queryKey, [
      mergedDirect,
      ...oldList.filter(
        (item) =>
          item.id !== createdDirect.id &&
          !isMatchingTempDirectPlaceholder(item, resolvedTargetUserId),
      ),
    ]);
  }
}

export function useCreateDirectConversationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateDirectConversationPayload) =>
      conversationService.createDirectConversation(payload),
    onSuccess: (createdDirect, variables) => {
      upsertDirectConversationInListCaches(
        queryClient,
        createdDirect,
        variables.targetUserId,
      );

      void queryClient.invalidateQueries({
        queryKey: conversationKeys.lists(),
        refetchType: 'all',
      });
    },
  });
}
