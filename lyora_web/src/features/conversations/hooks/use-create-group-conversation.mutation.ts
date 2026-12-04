import { useMutation, useQueryClient } from '@tanstack/react-query';
import { conversationService } from '../services/conversation.service';
import type {
  ConversationQueryParams,
  ConversationSummary,
  CreateGroupConversationPayload,
} from '../types/conversation.types';
import { conversationKeys } from './conversation.keys';

export function useCreateGroupConversationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateGroupConversationPayload) =>
      conversationService.createGroupConversation(payload),
    onSuccess: (createdGroup) => {
      queryClient.setQueryData(
        conversationKeys.detail(createdGroup.id),
        createdGroup,
      );

      const summary: ConversationSummary = {
        id: createdGroup.id,
        type: createdGroup.type,
        title: createdGroup.title,
        avatarUrl: createdGroup.avatarUrl ?? null,
        memberCount: createdGroup.members?.length ?? 0,
        directParticipant: null,
        createdAt: createdGroup.createdAt,
        updatedAt: createdGroup.updatedAt,
      };

      const entries = queryClient.getQueriesData<ConversationSummary[]>({
        queryKey: conversationKeys.lists(),
      });

      for (const [queryKey, oldList] of entries) {
        if (!Array.isArray(oldList)) continue;
        const params = queryKey[2] as ConversationQueryParams | undefined;
        if (params?.search && params.search.trim().length > 0) continue;
        if (params?.type && params.type !== 'GROUP') continue;

        queryClient.setQueryData<ConversationSummary[]>(queryKey, [
          summary,
          ...oldList.filter((item) => item.id !== summary.id),
        ]);
      }

      return queryClient.invalidateQueries({
        queryKey: conversationKeys.lists(),
        refetchType: 'all',
      });
    },
  });
}
