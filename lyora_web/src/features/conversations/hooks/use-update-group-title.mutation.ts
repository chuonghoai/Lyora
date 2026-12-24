import { useMutation, useQueryClient } from '@tanstack/react-query';
import { conversationService } from '../services/conversation.service';
import type {
  ConversationSummary,
  UpdateGroupTitlePayload,
} from '../types/conversation.types';
import { conversationKeys } from './conversation.keys';

export function useUpdateGroupTitleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateGroupTitlePayload) =>
      conversationService.updateGroupTitle(payload),
    onSuccess: (data) => {
      queryClient.setQueryData(conversationKeys.detail(data.id), data);

      const listEntries = queryClient.getQueriesData<ConversationSummary[]>({
        queryKey: conversationKeys.lists(),
      });
      for (const [key, list] of listEntries) {
        if (!Array.isArray(list)) continue;
        if (!list.some((item) => item.id === data.id)) continue;
        queryClient.setQueryData<ConversationSummary[]>(
          key,
          list.map((item) =>
            item.id === data.id
              ? {
                  ...item,
                  title: data.title,
                  avatarUrl: data.avatarUrl,
                  updatedAt: data.updatedAt,
                }
              : item,
          ),
        );
      }

      void queryClient.invalidateQueries({
        queryKey: conversationKeys.lists(),
        refetchType: 'active',
      });
    },
  });
}
