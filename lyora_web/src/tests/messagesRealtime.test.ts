import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { CORE_CONSTANTS } from '@/core';
import {
  appendMessageToInfiniteCache,
  extractPostIdFromLink,
  messageKeys,
  sendTextMessageSchema,
  type ChatMessage,
  type PaginatedMessages,
} from '@/features/messages';
import type { AdminMessagesController } from '@/ui/admin/messages/admin-messages.controller';
import type { MessagesController } from '@/ui/client/messages/messages.controller';

describe('Realtime Messaging Layer & Contracts', () => {
  const sampleUuid = '123e4567-e89b-12d3-a456-426614174000';

  it('CORE_CONSTANTS exposes MESSAGES endpoint', () => {
    expect(CORE_CONSTANTS.API_ENDPOINTS.MESSAGES).toBe('/messages');
  });

  describe('extractPostIdFromLink', () => {
    it('trích xuất đúng postId từ URL đầy đủ, relative path, video query và UUID thuần', () => {
      expect(
        extractPostIdFromLink(`https://lyora.app/post/${sampleUuid}`),
      ).toBe(sampleUuid);
      expect(extractPostIdFromLink(`/posts/${sampleUuid}?tab=comments`)).toBe(
        sampleUuid,
      );
      expect(
        extractPostIdFromLink(`https://lyora.app/videos?post=${sampleUuid}`),
      ).toBe(sampleUuid);
      expect(extractPostIdFromLink(sampleUuid)).toBe(sampleUuid);
    });

    it('trả về null với đường dẫn không hợp lệ hoặc rỗng', () => {
      expect(extractPostIdFromLink('')).toBeNull();
      expect(extractPostIdFromLink('   ')).toBeNull();
      expect(extractPostIdFromLink('https://lyora.app/messages')).toBeNull();
      expect(extractPostIdFromLink('/post/not-a-uuid')).toBeNull();
    });
  });

  describe('sendTextMessageSchema & messageKeys', () => {
    it('kiểm tra hợp lệ tin nhắn văn bản và từ chối tin nhắn rỗng hoặc quá dài', () => {
      expect(sendTextMessageSchema.safeParse({ content: 'Xin chào' }).success).toBe(
        true,
      );
      expect(sendTextMessageSchema.safeParse({ content: '   ' }).success).toBe(
        false,
      );
      expect(
        sendTextMessageSchema.safeParse({ content: 'a'.repeat(5001) }).success,
      ).toBe(false);
    });

    it('messageKeys tạo key phân cấp chuẩn cho list, media và postPreview', () => {
      expect(messageKeys.list('SOCIAL', 'conv-1')).toEqual([
        'messages',
        'list',
        'SOCIAL',
        'conv-1',
      ]);
      expect(messageKeys.media('SUPPORT', 'conv-2', 'AUDIO')).toEqual([
        'messages',
        'media',
        'SUPPORT',
        'conv-2',
        'AUDIO',
      ]);
      expect(messageKeys.postPreview(sampleUuid)).toEqual([
        'messages',
        'post-preview',
        sampleUuid,
      ]);
    });
  });

  describe('appendMessageToInfiniteCache', () => {
    it('thêm tin nhắn mới vào page đầu và chống trùng theo id hoặc clientMessageId', () => {
      const queryClient = new QueryClient();
      const baseMsg: ChatMessage = {
        id: 'msg-1',
        scope: 'SOCIAL',
        conversationId: 'conv-1',
        senderId: 'user-1',
        sender: {
          id: 'user-1',
          fullName: 'Minh Anh',
          avatarUrl: null,
          role: 'CLIENT',
          isOnline: true,
        },
        type: 'TEXT',
        content: 'Tin nhắn đầu',
        attachments: [],
        sharedPostId: null,
        sharedPostUrl: null,
        sharedPost: null,
        clientMessageId: 'cid-1',
        createdAt: '2026-12-05T02:00:00.000Z',
        updatedAt: '2026-12-05T02:00:00.000Z',
      };

      appendMessageToInfiniteCache(queryClient, baseMsg);
      // Gửi lặp lại cùng clientMessageId hoặc cùng id -> không bị nhân đôi
      appendMessageToInfiniteCache(queryClient, {
        ...baseMsg,
        content: 'Tin nhắn đầu (cập nhật)',
      });

      const cached = queryClient.getQueryData<{
        pages: PaginatedMessages[];
      }>(messageKeys.list('SOCIAL', 'conv-1'));

      expect(cached?.pages).toHaveLength(1);
      expect(cached?.pages[0].items).toHaveLength(1);
      expect(cached?.pages[0].items[0].content).toBe('Tin nhắn đầu (cập nhật)');

      appendMessageToInfiniteCache(queryClient, {
        ...baseMsg,
        id: 'msg-2',
        clientMessageId: 'cid-2',
        content: 'Tin nhắn thứ hai',
      });

      const updated = queryClient.getQueryData<{
        pages: PaginatedMessages[];
      }>(messageKeys.list('SOCIAL', 'conv-1'));

      expect(updated?.pages[0].items).toHaveLength(2);
      expect(updated?.pages[0].items[1].id).toBe('msg-2');
    });
  });

  it('MessagesController & AdminMessagesController exposes full realtime messaging contracts', () => {
    type ExpectedChatKeys =
      | 'composerText'
      | 'activeMessages'
      | 'isLoadingMessages'
      | 'isMessagesError'
      | 'hasMoreOlderMessages'
      | 'isLoadingOlderMessages'
      | 'typingUsers'
      | 'pendingFiles'
      | 'recordedAudio'
      | 'pendingPost'
      | 'isRecordingAudio'
      | 'recordingDuration'
      | 'recordingLevels'
      | 'isSendingMessage'
      | 'lightbox'
      | 'handleComposerTextChange'
      | 'handleComposerKeyDown'
      | 'handleSendMessage'
      | 'handlePickFiles'
      | 'handleRemovePendingFile'
      | 'handleStartRecording'
      | 'handleStopRecording'
      | 'handleCancelRecording'
      | 'handleClearRecordedAudio'
      | 'handleSelectPost'
      | 'handleClearPendingPost'
      | 'handleLoadOlderMessages'
      | 'handleRetryMessages'
      | 'handleOpenLightbox'
      | 'handleCloseLightbox'
      | 'handlePrevLightbox'
      | 'handleNextLightbox'
      | 'handleOpenPostFromMessage'
      | 'handlePrefetchConversation';

    type HasKey<T, K extends string> = K extends keyof T ? true : false;
    const isClientValid: HasKey<MessagesController, ExpectedChatKeys> = true;
    const isAdminValid: HasKey<AdminMessagesController, ExpectedChatKeys> = true;

    expect(isClientValid).toBe(true);
    expect(isAdminValid).toBe(true);
  });
});
