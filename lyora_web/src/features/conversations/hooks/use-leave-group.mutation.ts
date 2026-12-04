import { useMutation, useQueryClient } from '@tanstack/react-query';
import { conversationService } from '../services/conversation.service';
import type {
  ConversationSummary,
  LeaveGroupPayload,
} from '../types/conversation.types';
import { conversationKeys } from './conversation.keys';

export function useLeaveGroupMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: LeaveGroupPayload) =>
      conversationService.leaveGroup(payload),
    onSuccess: (_data, variables) => {
      const entries = queryClient.getQueriesData<ConversationSummary[]>({
        queryKey: conversationKeys.lists(),
      });
      for (const [queryKey, oldList] of entries) {
        if (!Array.isArray(oldList)) continue;
        queryClient.setQueryData<ConversationSummary[]>(
          queryKey,
          oldList.filter((item) => item.id !== variables.conversationId),
        );
      }
      queryClient.removeQueries({
        queryKey: conversationKeys.detail(variables.conversationId),
      });
      return queryClient.invalidateQueries({
        queryKey: conversationKeys.lists(),
        refetchType: 'all',
      });
    },
  });
}
