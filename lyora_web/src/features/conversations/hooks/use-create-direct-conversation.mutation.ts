import { useMutation, useQueryClient } from '@tanstack/react-query';
import { conversationService } from '../services/conversation.service';
import type {
  ConversationQueryParams,
  ConversationSummary,
  CreateDirectConversationPayload,
} from '../types/conversation.types';
import { conversationKeys } from './conversation.keys';

export function useCreateDirectConversationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateDirectConversationPayload) =>
      conversationService.createDirectConversation(payload),
    onSuccess: (createdDirect) => {
      const entries = queryClient.getQueriesData<ConversationSummary[]>({
        queryKey: conversationKeys.lists(),
      });

      for (const [queryKey, oldList] of entries) {
        if (!Array.isArray(oldList)) continue;
        const params = queryKey[2] as ConversationQueryParams | undefined;
        if (params?.search && params.search.trim().length > 0) continue;
        if (params?.type && params.type !== 'DIRECT') continue;

        queryClient.setQueryData<ConversationSummary[]>(queryKey, [
          createdDirect,
          ...oldList.filter((item) => item.id !== createdDirect.id),
        ]);
      }

      return queryClient.invalidateQueries({
        queryKey: conversationKeys.lists(),
        refetchType: 'all',
      });
    },
  });
}
