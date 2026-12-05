import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import {
  aiChatKeys,
  AiChatService,
  appendAiMessageToCache,
  formatAiLastMessagePreview,
  LYORA_AI_ASSISTANT_ID,
  LYORA_AI_ASSISTANT_NAME,
  mapAiMessageToChatMessage,
  syncAiConversationLastMessage,
  type AiChatMessage,
  type AiConversationSummary,
  type IAiChatRepository,
  type PaginatedAiMessages,
} from '@/features/ai-chat';

describe('AI Chat Feature Layer', () => {
  const sampleConversation: AiConversationSummary = {
    id: 'ai-conv-1',
    assistantId: LYORA_AI_ASSISTANT_ID,
    assistantName: LYORA_AI_ASSISTANT_NAME,
    assistantRoleLabel: 'Trợ lý Lyora',
    userRole: 'CLIENT',
    isAiAvailable: true,
    quickPrompts: ['Làm sao để tạo nhóm chat?'],
    lastMessage: null,
    createdAt: '2026-12-05T10:00:00.000Z',
    updatedAt: '2026-12-05T10:00:00.000Z',
  };

  const sampleAssistantMessage: AiChatMessage = {
    id: 'ai-msg-2',
    conversationId: 'ai-conv-1',
    senderRole: 'ASSISTANT',
    type: 'TEXT',
    content: 'Bước 1: Mở mục Tin nhắn và bấm dấu cộng.',
    attachments: [],
    sharedPostId: null,
    sharedPostUrl: null,
    sharedPost: null,
    replyToMessageId: null,
    replyTo: null,
    clientMessageId: null,
    status: 'STOPPED',
    modelName: 'gemini-3.5-flash-lite',
    latencyMs: 420,
    createdAt: '2026-12-05T10:01:00.000Z',
    updatedAt: '2026-12-05T10:01:00.000Z',
  };

  it('maps AiChatMessage to ChatMessage with AI assistant metadata and user identity', () => {
    const mappedAssistant = mapAiMessageToChatMessage(sampleAssistantMessage, {
      id: 'user-1',
      fullName: 'Minh An',
      avatarUrl: null,
      role: 'CLIENT',
    });

    expect(mappedAssistant.senderId).toBe(LYORA_AI_ASSISTANT_ID);
    expect(mappedAssistant.sender.fullName).toBe(LYORA_AI_ASSISTANT_NAME);
    expect(mappedAssistant.isAiAssistant).toBe(true);
    expect(mappedAssistant.aiStatus).toBe('STOPPED');

    const userMsg: AiChatMessage = {
      ...sampleAssistantMessage,
      id: 'ai-msg-1',
      senderRole: 'USER',
      type: 'IMAGE',
      content: '',
      attachments: [
        {
          id: 'img-1',
          type: 'IMAGE',
          url: 'https://res.cloudinary.com/demo/image/upload/v1/a.png',
        },
        {
          id: 'img-2',
          type: 'IMAGE',
          url: 'https://res.cloudinary.com/demo/image/upload/v1/b.png',
        },
      ],
      status: 'COMPLETED',
    };

    const mappedUser = mapAiMessageToChatMessage(userMsg, {
      id: 'user-1',
      fullName: 'Minh An',
      avatarUrl: null,
      role: 'CLIENT',
    });

    expect(mappedUser.senderId).toBe('user-1');
    expect(mappedUser.isAiAssistant).toBe(false);
    expect(mappedUser.aiStatus).toBeUndefined();
    expect(formatAiLastMessagePreview(userMsg)).toBe('Đã gửi 2 hình ảnh');
  });

  it('appends and deduplicates AI messages in infinite cache and syncs conversation lastMessage', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(aiChatKeys.conversation(), sampleConversation);

    const optimisticUser: AiChatMessage = {
      ...sampleAssistantMessage,
      id: 'client-uuid-1',
      senderRole: 'USER',
      content: 'Hỏi cách khiếu nại bài viết bị ẩn',
      clientMessageId: 'client-uuid-1',
      status: 'COMPLETED',
      deliveryStatus: 'SENDING',
    };

    appendAiMessageToCache(queryClient, optimisticUser);
    // Replace optimistic message when server confirms with real DB id & matching clientMessageId
    appendAiMessageToCache(queryClient, {
      ...optimisticUser,
      id: 'db-uuid-1',
      deliveryStatus: 'SENT',
    });
    appendAiMessageToCache(queryClient, sampleAssistantMessage);
    syncAiConversationLastMessage(queryClient, sampleAssistantMessage);

    const cachedMessages = queryClient.getQueryData<{
      pages: PaginatedAiMessages[];
    }>(aiChatKeys.messages());
    expect(cachedMessages?.pages[0].items).toHaveLength(2);
    expect(cachedMessages?.pages[0].items[0].id).toBe('db-uuid-1');
    expect(cachedMessages?.pages[0].items[1].id).toBe('ai-msg-2');

    const cachedConv = queryClient.getQueryData<AiConversationSummary>(
      aiChatKeys.conversation(),
    );
    expect(cachedConv?.lastMessage?.id).toBe('ai-msg-2');
    expect(cachedConv?.lastMessage?.status).toBe('STOPPED');
  });

  it('AiChatService unwraps repository responses and forwards realtime commands', async () => {
    const mockRepo: IAiChatRepository = {
      getConversation: vi.fn().mockResolvedValue({
        success: true,
        message: 'OK',
        data: sampleConversation,
      }),
      getMessages: vi.fn().mockResolvedValue({
        success: true,
        message: 'OK',
        data: { items: [sampleAssistantMessage], hasMore: false, nextBeforeId: null },
      }),
      getMedia: vi.fn().mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          items: [],
          counts: { all: 0, image: 0, audio: 0, post: 0 },
          meta: {
            page: 1,
            limit: 12,
            totalItems: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPrevPage: false,
          },
        },
      }),
      markRead: vi.fn().mockResolvedValue({
        success: true,
        message: 'OK',
        data: { conversationId: 'ai-conv-1', readAt: '2026-12-05T10:02:00.000Z' },
      }),
      clearHistory: vi.fn().mockResolvedValue({
        success: true,
        message: 'OK',
        data: { conversationId: 'ai-conv-1', cleared: true },
      }),
      sendMessageRealtime: vi.fn().mockResolvedValue({
        conversationId: 'ai-conv-1',
        userMessage: sampleAssistantMessage,
        streamId: 'stream-1',
      }),
      stopStreamRealtime: vi.fn().mockResolvedValue({ stopped: true }),
      retryMessageRealtime: vi.fn().mockResolvedValue({
        conversationId: 'ai-conv-1',
        streamId: 'stream-2',
      }),
    };

    const service = new AiChatService(mockRepo);
    const conv = await service.getConversation();
    expect(conv.id).toBe('ai-conv-1');

    const ack = await service.sendMessageRealtime({
      type: 'TEXT',
      content: 'Cách đổi ảnh đại diện?',
    });
    expect(ack.streamId).toBe('stream-1');

    const stopped = await service.stopStreamRealtime('stream-1');
    expect(stopped).toEqual({ stopped: true });

    const retried = await service.retryMessageRealtime('ai-msg-1');
    expect(retried.streamId).toBe('stream-2');
  });
});
