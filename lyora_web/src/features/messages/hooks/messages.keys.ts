import type {
  ConversationMediaFilter,
  MessageConversationScope,
} from '../types/message.types';

export const messageKeys = {
  all: ['messages'] as const,
  unreadSummary: () => [...messageKeys.all, 'unread-summary'] as const,
  lists: () => [...messageKeys.all, 'list'] as const,
  list: (scope: MessageConversationScope, conversationId: string) =>
    [...messageKeys.lists(), scope, conversationId] as const,
  mediaRoot: () => [...messageKeys.all, 'media'] as const,
  mediaByConversation: (
    scope: MessageConversationScope,
    conversationId: string,
  ) => [...messageKeys.mediaRoot(), scope, conversationId] as const,
  media: (
    scope: MessageConversationScope,
    conversationId: string,
    type: ConversationMediaFilter = 'ALL',
  ) => [...messageKeys.mediaByConversation(scope, conversationId), type] as const,
  mediaInfinite: (
    scope: MessageConversationScope,
    conversationId: string,
    type: ConversationMediaFilter = 'ALL',
    limit = 24,
  ) =>
    [
      ...messageKeys.mediaByConversation(scope, conversationId),
      'infinite',
      type,
      limit,
    ] as const,
  postPreviews: () => [...messageKeys.all, 'post-preview'] as const,
  postPreview: (postId: string) => [...messageKeys.postPreviews(), postId] as const,
  reactionsRoot: () => [...messageKeys.all, 'reactions'] as const,
  reactions: (messageId: string) => [...messageKeys.reactionsRoot(), messageId] as const,
  summariesRoot: () => [...messageKeys.all, 'summaries'] as const,
  summaries: (conversationId: string, userId?: string | null) =>
    [...messageKeys.summariesRoot(), conversationId, userId ?? 'anonymous'] as const,
};
