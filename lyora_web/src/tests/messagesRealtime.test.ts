import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { CORE_CONSTANTS } from '@/core';
import {
  appendMessageToInfiniteCache,
  extractPostIdFromLink,
  messageKeys,
  normalizeSharedPostPath,
  removeOptimisticMessageFromCache,
  sendTextMessageSchema,
  updateOptimisticMessageStatus,
  type ChatMessage,
  type PaginatedMessages,
} from '@/features/messages';
import { computeMessageClusterTimestampSet, buildComposerSendPlan } from '@/ui/shared/chatMessageHelpers';
import type { AdminMessagesController } from '@/ui/admin/messages/admin-messages.controller';
import type { AdminUsersController } from '@/ui/admin/users/admin-users.controller';
import type { AdminUserDetailController } from '@/ui/admin/users/admin-user-detail.controller';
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
      expect(
        extractPostIdFromLink(`http://localhost:5173/posts?postId=${sampleUuid}`),
      ).toBe(sampleUuid);
      expect(extractPostIdFromLink(sampleUuid)).toBe(sampleUuid);
      expect(normalizeSharedPostPath(sampleUuid)).toBe(`/post/${sampleUuid}`);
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

    it('hỗ trợ vòng đời optimistic SENDING -> SENT và cập nhật FAILED / xóa khi thất bại', () => {
      const queryClient = new QueryClient();
      const pendingMsg: ChatMessage = {
        id: 'cid-opt',
        scope: 'SOCIAL',
        conversationId: 'conv-opt',
        senderId: 'user-1',
        sender: {
          id: 'user-1',
          fullName: 'Minh Anh',
          avatarUrl: null,
          role: 'CLIENT',
          isOnline: true,
        },
        type: 'TEXT',
        content: 'Đang gửi thử',
        attachments: [],
        sharedPostId: null,
        sharedPostUrl: null,
        sharedPost: null,
        clientMessageId: 'cid-opt',
        createdAt: '2026-12-05T02:00:00.000Z',
        updatedAt: '2026-12-05T02:00:00.000Z',
        deliveryStatus: 'SENDING',
      };

      appendMessageToInfiniteCache(queryClient, pendingMsg);
      updateOptimisticMessageStatus(
        queryClient,
        'SOCIAL',
        'conv-opt',
        'cid-opt',
        { deliveryStatus: 'FAILED', localErrorMessage: 'Mất kết nối' },
      );

      let cached = queryClient.getQueryData<{ pages: PaginatedMessages[] }>(
        messageKeys.list('SOCIAL', 'conv-opt'),
      );
      expect(cached?.pages[0].items[0].deliveryStatus).toBe('FAILED');
      expect(cached?.pages[0].items[0].localErrorMessage).toBe('Mất kết nối');

      appendMessageToInfiniteCache(queryClient, {
        ...pendingMsg,
        id: 'server-msg-1',
        deliveryStatus: 'SENT',
      });
      cached = queryClient.getQueryData<{ pages: PaginatedMessages[] }>(
        messageKeys.list('SOCIAL', 'conv-opt'),
      );
      expect(cached?.pages[0].items).toHaveLength(1);
      expect(cached?.pages[0].items[0].id).toBe('server-msg-1');
      expect(cached?.pages[0].items[0].deliveryStatus).toBe('SENT');

      removeOptimisticMessageFromCache(
        queryClient,
        'SOCIAL',
        'conv-opt',
        'cid-opt',
      );
      cached = queryClient.getQueryData<{ pages: PaginatedMessages[] }>(
        messageKeys.list('SOCIAL', 'conv-opt'),
      );
      expect(cached?.pages[0].items).toHaveLength(0);
    });
  });

  describe('computeMessageClusterTimestampSet', () => {
    it('chỉ hiện nhãn giờ ở tin cuối cùng mỗi cụm cách nhau >= 2 giờ (1:00-1:30 và 4:00-5:00)', () => {
      const clusterMessages = [
        { id: 'm1', createdAt: '2026-12-05T01:00:00.000Z' },
        { id: 'm2', createdAt: '2026-12-05T01:10:00.000Z' },
        { id: 'm3', createdAt: '2026-12-05T01:30:00.000Z' },
        { id: 'm4', createdAt: '2026-12-05T04:00:00.000Z' },
        { id: 'm5', createdAt: '2026-12-05T04:30:00.000Z' },
        { id: 'm6', createdAt: '2026-12-05T05:00:00.000Z' },
      ];

      const visible = computeMessageClusterTimestampSet(clusterMessages);
      expect([...visible]).toEqual(['m3', 'm6']);
    });
  });

  describe('buildComposerSendPlan (split media & text)', () => {
    it('tách media và văn bản thành 2 hoặc nhiều tin nhắn riêng biệt theo đúng thứ tự', () => {
      const planImgText = buildComposerSendPlan({
        trimmedText: 'Xin chào',
        hasAudio: false,
        files: [
          { id: 'i1', mediaType: 'IMAGE' },
          { id: 'i2', mediaType: 'IMAGE' },
        ],
        hasPost: false,
      });
      expect(planImgText).toEqual([
        {
          kind: 'FILES',
          mediaType: 'IMAGE',
          fileIds: ['i1', 'i2'],
          attachReply: true,
        },
        { kind: 'TEXT', content: 'Xin chào', attachReply: false },
      ]);

      const planMixed = buildComposerSendPlan({
        trimmedText: 'Đính kèm cả ảnh và video',
        hasAudio: false,
        files: [
          { id: 'i1', mediaType: 'IMAGE' },
          { id: 'v1', mediaType: 'VIDEO' },
        ],
        hasPost: false,
      });
      expect(planMixed).toEqual([
        {
          kind: 'FILES',
          mediaType: 'IMAGE',
          fileIds: ['i1'],
          attachReply: true,
        },
        {
          kind: 'FILES',
          mediaType: 'VIDEO',
          fileIds: ['v1'],
          attachReply: false,
        },
        {
          kind: 'TEXT',
          content: 'Đính kèm cả ảnh và video',
          attachReply: false,
        },
      ]);

      const planAudioOnly = buildComposerSendPlan({
        trimmedText: '',
        hasAudio: true,
        files: [],
        hasPost: false,
      });
      expect(planAudioOnly).toEqual([{ kind: 'AUDIO', attachReply: true }]);
    });
  });

  it('AdminUsersController, AdminUserDetailController & AdminMessagesController expose admin-direct messaging contracts', () => {
    type HasKey<T, K extends string> = [K] extends [keyof T] ? true : false;
    const isAdminUsersValid: HasKey<
      AdminUsersController,
      'currentUserId' | 'handleMessageAdmin'
    > = true;
    const isAdminDetailValid: HasKey<
      AdminUserDetailController,
      'canMessageTarget' | 'handleMessageAdmin'
    > = true;
    const isAdminMsgDraftValid: HasKey<
      AdminMessagesController,
      'draftDirectAdmin' | 'isLoadingDraftAdmin'
    > = true;

    expect(isAdminUsersValid).toBe(true);
    expect(isAdminDetailValid).toBe(true);
    expect(isAdminMsgDraftValid).toBe(true);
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
      | 'replyingMessage'
      | 'forwardingMessage'
      | 'forwardTargets'
      | 'isRecordingAudio'
      | 'recordingDuration'
      | 'recordingLevels'
      | 'isSendingMessage'
      | 'lightbox'
      | 'handleComposerTextChange'
      | 'handleComposerKeyDown'
      | 'handleSendMessage'
      | 'handleRetryFailedMessage'
      | 'handleRemoveFailedMessage'
      | 'handleReplyMessage'
      | 'handleCancelReply'
      | 'handleOpenForwardModal'
      | 'handleCloseForwardModal'
      | 'handleForwardMessageToTarget'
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

    type HasKey<T, K extends string> = [K] extends [keyof T] ? true : false;
    const isClientValid: HasKey<MessagesController, ExpectedChatKeys> = true;
    const isAdminValid: HasKey<AdminMessagesController, ExpectedChatKeys> = true;

    expect(isClientValid).toBe(true);
    expect(isAdminValid).toBe(true);
  });
});
