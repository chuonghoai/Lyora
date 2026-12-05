import type { AiMediaFilter } from '../types/ai-chat.types';

export const aiChatKeys = {
  all: ['ai-chat'] as const,
  conversation: () => [...aiChatKeys.all, 'conversation'] as const,
  messages: () => [...aiChatKeys.all, 'messages'] as const,
  mediaAll: () => [...aiChatKeys.all, 'media'] as const,
  media: (type: AiMediaFilter, page = 1, limit = 24) =>
    [...aiChatKeys.mediaAll(), type, page, limit] as const,
};
