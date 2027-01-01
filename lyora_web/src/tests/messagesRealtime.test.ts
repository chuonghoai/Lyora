import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { CORE_CONSTANTS } from '@/core';
import {
  conversationKeys,
  upsertDirectConversationInListCaches,
  type ConversationSummary,
} from '@/features/conversations';
import {
  appendMessageToInfiniteCache,
  applyConversationReadCache,
  applyIncomingMessageUnreadCache,
  applyOptimisticMessageReaction,
  applyOptimisticMessageReactionRemove,
  EMPTY_MESSAGE_UNREAD_SUMMARY,
  extractPostIdFromLink,
  formatMessageBadgeCount,
  getMyMessageReactionState,
  MAX_MESSAGE_REACTION_COUNT_PER_TYPE,
  messageKeys,
  migrateConversationMessagesCache,
  normalizeSharedPostPath,
  removeConversationFromCaches,
  removeOptimisticMessageFromCache,
  sendTextMessageSchema,
  updateMessageReactionsInCache,
  updateOptimisticMessageStatus,
  type ChatMessage,
  type MessageReactionSummary,
  type MessageUnreadSummary,
  type PaginatedMessages,
} from '@/features/messages';
import {
  supportKeys,
  upsertAdminConversationInListCaches,
  type PaginatedSupportResult,
  type SupportConversationDetail,
  type SupportConversationSummary,
} from '@/features/support';
import { computeMessageClusterTimestampSet, buildComposerSendPlan } from '@/ui/shared/chatMessageHelpers';
import type { AdminMessagesController } from '@/ui/admin/messages/admin-messages.controller';
import type { AdminUsersController } from '@/ui/admin/users/admin-users.controller';
import type { AdminUserDetailController } from '@/ui/admin/users/admin-user-detail.controller';
import {
  buildSharePostMessagePayload,
  type SharePostToFriendsController,
} from '@/ui/client/home/share-post-to-friends.controller';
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
      | 'reactionsModalMessage'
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
      | 'handleReactMessage'
      | 'handleRemoveMessageReaction'
      | 'handleOpenMessageReactions'
      | 'handleCloseMessageReactions'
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

  describe('Unread Message Badges & Temp Migration Cache Helpers', () => {
    it('formatMessageBadgeCount hiển thị chính xác giá trị và giới hạn 99+', () => {
      expect(formatMessageBadgeCount(0)).toBe('');
      expect(formatMessageBadgeCount(-3)).toBe('');
      expect(formatMessageBadgeCount(1)).toBe('1');
      expect(formatMessageBadgeCount(99)).toBe('99');
      expect(formatMessageBadgeCount(100)).toBe('99+');
      expect(formatMessageBadgeCount(250)).toBe('99+');
    });

    it('applyIncomingMessageUnreadCache & applyConversationReadCache cộng/trừ chính xác theo từng scope và conv', () => {
      const queryClient = new QueryClient();
      queryClient.setQueryData<MessageUnreadSummary>(
        messageKeys.unreadSummary(),
        { ...EMPTY_MESSAGE_UNREAD_SUMMARY, byConversation: {} },
      );

      const baseMsg: ChatMessage = {
        id: 'm-1',
        scope: 'SOCIAL',
        conversationId: 'conv-direct-1',
        conversationType: 'DIRECT',
        senderId: 'user-other',
        sender: {
          id: 'user-other',
          fullName: 'Bạn A',
          avatarUrl: null,
          role: 'CLIENT',
          isOnline: true,
        },
        type: 'TEXT',
        content: 'Xin chào',
        attachments: [],
        sharedPostId: null,
        sharedPostUrl: null,
        sharedPost: null,
        clientMessageId: 'cid-m1',
        createdAt: '2026-12-05T03:00:00.000Z',
        updatedAt: '2026-12-05T03:00:00.000Z',
      };

      // Tin của chính mình -> không cộng unread
      applyIncomingMessageUnreadCache(
        queryClient,
        { ...baseMsg, senderId: 'me' },
        'me',
        false,
      );
      // Tin từ người khác khi không xem -> cộng vào direct, socialTotal, total
      applyIncomingMessageUnreadCache(queryClient, baseMsg, 'me', false);
      // Tin ở hội thoại support admin nội bộ -> cộng supportAdmin
      applyIncomingMessageUnreadCache(
        queryClient,
        {
          ...baseMsg,
          id: 'm-2',
          scope: 'SUPPORT',
          conversationId: 'conv-admin-1',
          conversationType: 'ADMIN_DIRECT',
        },
        'me',
        false,
      );

      let summary = queryClient.getQueryData<MessageUnreadSummary>(
        messageKeys.unreadSummary(),
      );
      expect(summary?.direct).toBe(1);
      expect(summary?.socialTotal).toBe(1);
      expect(summary?.supportAdmin).toBe(1);
      expect(summary?.total).toBe(2);
      expect(summary?.byConversation['SOCIAL:conv-direct-1']).toBe(1);
      expect(summary?.byConversation['SUPPORT:conv-admin-1']).toBe(1);

      // Đọc hội thoại SOCIAL:conv-direct-1 -> chỉ giảm direct và total, giữ nguyên supportAdmin
      applyConversationReadCache(queryClient, 'SOCIAL', 'conv-direct-1', 'DIRECT');
      summary = queryClient.getQueryData<MessageUnreadSummary>(
        messageKeys.unreadSummary(),
      );
      expect(summary?.direct).toBe(0);
      expect(summary?.socialTotal).toBe(0);
      expect(summary?.supportAdmin).toBe(1);
      expect(summary?.total).toBe(1);
      expect(summary?.byConversation['SOCIAL:conv-direct-1']).toBeUndefined();
    });

    it('applyConversationReadCache giảm đúng badge tab Nhóm kể cả khi chưa truyền hint hoặc cache danh sách chưa có hội thoại', () => {
      const queryClient = new QueryClient();
      const groupId = 'conv-group-realtime-1';

      // Case 1: nhận tin nhắn mới của nhóm có conversationType = 'GROUP' nhưng chưa có list cache
      queryClient.setQueryData<MessageUnreadSummary>(
        messageKeys.unreadSummary(),
        { ...EMPTY_MESSAGE_UNREAD_SUMMARY, byConversation: {} },
      );
      applyIncomingMessageUnreadCache(
        queryClient,
        {
          id: 'gm-1',
          scope: 'SOCIAL',
          conversationId: groupId,
          conversationType: 'GROUP',
          senderId: 'user-other',
          sender: {
            id: 'user-other',
            fullName: 'Thành viên B',
            avatarUrl: null,
            role: 'CLIENT',
            isOnline: true,
          },
          type: 'TEXT',
          content: 'Chào nhóm',
          attachments: [],
          sharedPostId: null,
          sharedPostUrl: null,
          sharedPost: null,
          clientMessageId: 'cid-gm1',
          createdAt: '2026-12-05T03:00:00.000Z',
          updatedAt: '2026-12-05T03:00:00.000Z',
        },
        'me',
        false,
      );

      applyConversationReadCache(queryClient, 'SOCIAL', groupId);
      let summary = queryClient.getQueryData<MessageUnreadSummary>(
        messageKeys.unreadSummary(),
      );
      expect(summary?.group).toBe(0);
      expect(summary?.direct).toBe(0);
      expect(summary?.socialTotal).toBe(0);
      expect(summary?.total).toBe(0);
      expect(summary?.byConversation[`SOCIAL:${groupId}`]).toBeUndefined();

      // Case 2: summary tải từ server có group=1, direct=0 nhưng chưa hề biết loại conv -> không được kẹt badge Nhóm
      const unknownGroupId = 'conv-group-unknown-1';
      queryClient.setQueryData<MessageUnreadSummary>(
        messageKeys.unreadSummary(),
        {
          ...EMPTY_MESSAGE_UNREAD_SUMMARY,
          total: 1,
          socialTotal: 1,
          direct: 0,
          group: 1,
          byConversation: { [`SOCIAL:${unknownGroupId}`]: 1 },
        },
      );
      applyConversationReadCache(queryClient, 'SOCIAL', unknownGroupId);
      summary = queryClient.getQueryData<MessageUnreadSummary>(
        messageKeys.unreadSummary(),
      );
      expect(summary?.group).toBe(0);
      expect(summary?.direct).toBe(0);
      expect(summary?.socialTotal).toBe(0);
      expect(summary?.total).toBe(0);
      expect(summary?.byConversation[`SOCIAL:${unknownGroupId}`]).toBeUndefined();
    });

    it('migrateConversationMessagesCache di chuyển tin nhắn Render-First từ temp-* sang conversation ID thật', () => {
      const queryClient = new QueryClient();
      const tempId = 'temp-direct-123';
      const realId = 'real-conv-456';

      appendMessageToInfiniteCache(queryClient, {
        id: 'cid-1',
        scope: 'SOCIAL',
        conversationId: tempId,
        senderId: 'me',
        sender: {
          id: 'me',
          fullName: 'Me',
          avatarUrl: null,
          role: 'CLIENT',
          isOnline: true,
        },
        type: 'TEXT',
        content: 'Tin chuyển tiếp Render-First',
        attachments: [],
        sharedPostId: null,
        sharedPostUrl: null,
        sharedPost: null,
        clientMessageId: 'cid-1',
        createdAt: '2026-12-05T03:05:00.000Z',
        updatedAt: '2026-12-05T03:05:00.000Z',
        deliveryStatus: 'SENDING',
      });

      migrateConversationMessagesCache(queryClient, 'SOCIAL', tempId, realId);

      const oldTemp = queryClient.getQueryData(messageKeys.list('SOCIAL', tempId));
      const migrated = queryClient.getQueryData<{ pages: PaginatedMessages[] }>(
        messageKeys.list('SOCIAL', realId),
      );
      expect(oldTemp).toBeUndefined();
      expect(migrated?.pages[0].items).toHaveLength(1);
      expect(migrated?.pages[0].items[0].conversationId).toBe(realId);
      expect(migrated?.pages[0].items[0].content).toBe(
        'Tin chuyển tiếp Render-First',
      );
    });

    it('upsertDirectConversationInListCaches thay thế nguyên tử temp-direct-* bằng ID thật, không tạo 2 item và giữ lastMessage optimistic', () => {
      const queryClient = new QueryClient();
      const tempId = 'temp-direct-friend-9-1000';
      const optimisticLastMessage = {
        id: 'fwd-1',
        type: 'TEXT' as const,
        content: 'Chia sẻ ngay',
        previewText: 'Chia sẻ ngay',
        senderId: 'me',
        senderName: 'Me',
        createdAt: '2026-12-05T03:10:00.000Z',
      };

      const tempSummary: ConversationSummary = {
        id: tempId,
        type: 'DIRECT',
        title: 'Minh Anh',
        avatarUrl: null,
        memberCount: 2,
        directParticipant: {
          id: 'friend-9',
          fullName: 'Minh Anh',
          avatarUrl: null,
          isOnline: true,
        },
        lastMessage: optimisticLastMessage,
        createdAt: '2026-12-05T03:10:00.000Z',
        updatedAt: '2026-12-05T03:10:00.000Z',
      };

      const existingOther: ConversationSummary = {
        id: 'conv-other',
        type: 'GROUP',
        title: 'Nhóm Chung',
        avatarUrl: null,
        memberCount: 3,
        createdAt: '2026-12-05T01:00:00.000Z',
        updatedAt: '2026-12-05T01:00:00.000Z',
      };

      queryClient.setQueryData<ConversationSummary[]>(
        conversationKeys.list({}),
        [tempSummary, existingOther],
      );
      queryClient.setQueryData<ConversationSummary[]>(
        conversationKeys.list({ type: 'GROUP' }),
        [existingOther],
      );

      const createdDirect: ConversationSummary = {
        id: 'conv-real-9',
        type: 'DIRECT',
        title: 'Minh Anh',
        avatarUrl: null,
        memberCount: 2,
        directParticipant: {
          id: 'friend-9',
          fullName: 'Minh Anh',
          avatarUrl: null,
          isOnline: true,
        },
        lastMessage: null,
        createdAt: '2026-12-05T03:10:01.000Z',
        updatedAt: '2026-12-05T03:10:01.000Z',
      };

      upsertDirectConversationInListCaches(
        queryClient,
        createdDirect,
        'friend-9',
      );

      const allList = queryClient.getQueryData<ConversationSummary[]>(
        conversationKeys.list({}),
      );
      expect(allList).toHaveLength(2);
      expect(allList?.map((c) => c.id)).toEqual(['conv-real-9', 'conv-other']);
      expect(allList?.[0].lastMessage).toEqual(optimisticLastMessage);

      // Tab GROUP không bị chèn hội thoại DIRECT
      const groupList = queryClient.getQueryData<ConversationSummary[]>(
        conversationKeys.list({ type: 'GROUP' }),
      );
      expect(groupList).toHaveLength(1);
      expect(groupList?.[0].id).toBe('conv-other');
    });

    it('upsertAdminConversationInListCaches thay thế nguyên tử temp-admin-direct-* bằng ID thật và không tăng trùng totalItems', () => {
      const queryClient = new QueryClient();
      const tempId = 'temp-admin-direct-admin-2-1000';
      const optimisticLastMessage = {
        id: 'fwd-admin-1',
        type: 'TEXT' as const,
        content: 'Nhắn nội bộ Admin',
        previewText: 'Nhắn nội bộ Admin',
        senderId: 'admin-1',
        senderName: 'Admin 1',
        createdAt: '2026-12-05T03:15:00.000Z',
      };

      const tempAdminSummary: SupportConversationSummary = {
        id: tempId,
        type: 'ADMIN_DIRECT',
        subject: 'Admin 2',
        avatarUrl: null,
        status: 'ACTIVE',
        clientId: null,
        relatedEntityType: null,
        relatedEntityId: null,
        createdBy: 'admin-1',
        primaryAdminId: 'admin-1',
        closedAt: null,
        createdAt: '2026-12-05T03:15:00.000Z',
        updatedAt: '2026-12-05T03:15:00.000Z',
        client: null,
        primaryAdmin: {
          id: 'admin-1',
          fullName: 'Admin 1',
          email: 'a1@lyora.vn',
          avatarUrl: null,
          role: 'ADMIN',
          isOnline: true,
        },
        members: [
          {
            id: 'm1',
            conversationId: tempId,
            userId: 'admin-1',
            memberRole: 'PRIMARY_ADMIN',
            joinedAt: '2026-12-05T03:15:00.000Z',
            addedBy: null,
            leftAt: null,
            isActive: true,
            user: null,
          },
          {
            id: 'm2',
            conversationId: tempId,
            userId: 'admin-2',
            memberRole: 'ADMIN_COLLABORATOR',
            joinedAt: '2026-12-05T03:15:00.000Z',
            addedBy: 'admin-1',
            leftAt: null,
            isActive: true,
            user: null,
          },
        ],
        requestId: null,
        activeRequestCount: 0,
        totalRequestCount: 0,
        canSendMessage: true,
        isLocked: false,
        lockReason: null,
        lastMessage: optimisticLastMessage,
      };

      queryClient.setQueryData<
        PaginatedSupportResult<SupportConversationSummary>
      >(supportKeys.adminConversationList({ audience: 'ADMIN' }), {
        items: [tempAdminSummary],
        meta: {
          page: 1,
          limit: 50,
          totalItems: 1,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      });

      const createdDetail: SupportConversationDetail = {
        ...tempAdminSummary,
        id: 'real-admin-conv-2',
        lastMessage: null,
        createdAt: '2026-12-05T03:15:01.000Z',
        updatedAt: '2026-12-05T03:15:01.000Z',
        histories: [],
        request: null,
        requests: [],
        mediaItems: [],
      };

      upsertAdminConversationInListCaches(
        queryClient,
        createdDetail,
        'admin-2',
      );

      const adminList = queryClient.getQueryData<
        PaginatedSupportResult<SupportConversationSummary>
      >(supportKeys.adminConversationList({ audience: 'ADMIN' }));
      expect(adminList?.items).toHaveLength(1);
      expect(adminList?.items[0].id).toBe('real-admin-conv-2');
      expect(adminList?.items[0].lastMessage).toEqual(optimisticLastMessage);
      expect(adminList?.meta.totalItems).toBe(1);
    });
  });

  describe('SharePostToFriends payload & controller contract', () => {
    it('buildSharePostMessagePayload dựng đúng payload gửi tin nhắn đính kèm bài viết chuẩn realtime', () => {
      const payload = buildSharePostMessagePayload(
        'conv-direct-9',
        sampleUuid,
        'cid-share-9',
      );
      expect(payload).toEqual({
        scope: 'SOCIAL',
        conversationId: 'conv-direct-9',
        type: 'POST',
        sharedPostId: sampleUuid,
        sharedPostUrl: `/post/${sampleUuid}`,
        clientMessageId: 'cid-share-9',
      });
    });

    it('SharePostToFriendsController exposes required fields and handlers', () => {
      type ExpectedShareFriendsKeys =
        | 'friends'
        | 'searchQuery'
        | 'setSearchQuery'
        | 'sendingFriendIds'
        | 'sentFriendIds'
        | 'isLoading'
        | 'isError'
        | 'hasNextPage'
        | 'isFetchingNextPage'
        | 'handleLoadMore'
        | 'handleRetry'
        | 'handleSendToFriend';

      type HasKey<T, K extends string> = [K] extends [keyof T] ? true : false;
      const isContractValid: HasKey<
        SharePostToFriendsController,
        ExpectedShareFriendsKeys
      > = true;
      expect(isContractValid).toBe(true);
    });
  });

  describe('Zalo-style Message Reactions (optimistic & cache sync)', () => {
    const actorA = {
      id: 'user-a',
      fullName: 'Minh Anh',
      avatarUrl: null,
      role: 'CLIENT' as const,
    };
    const actorB = {
      id: 'user-b',
      fullName: 'Hoàng Nam',
      avatarUrl: null,
      role: 'ADMIN' as const,
    };

    it('cộng dồn nhiều lần thả cảm xúc cho cùng một tin nhắn, trộn nhiều loại và giới hạn tối đa 50 mỗi loại', () => {
      let summary = applyOptimisticMessageReaction(undefined, actorA, 'LOVE');
      summary = applyOptimisticMessageReaction(summary, actorA, 'LOVE');
      summary = applyOptimisticMessageReaction(summary, actorA, 'HAHA');
      summary = applyOptimisticMessageReaction(summary, actorB, 'LIKE');

      expect(summary.totalCount).toBe(4);
      expect(summary.breakdown.LOVE).toBe(2);
      expect(summary.breakdown.HAHA).toBe(1);
      expect(summary.breakdown.LIKE).toBe(1);
      expect(summary.topTypes[0]).toBe('LOVE');
      expect(summary.topTypes).toHaveLength(3);

      const myState = getMyMessageReactionState(summary, 'user-a');
      expect(myState.hasReacted).toBe(true);
      expect(myState.myTotalCount).toBe(3);
      expect(myState.myLastReactionType).toBe('HAHA');
      expect(myState.myBreakdown).toEqual({ LOVE: 2, HAHA: 1 });

      // Giới hạn tối đa MAX_MESSAGE_REACTION_COUNT_PER_TYPE (50) cho mỗi loại
      for (let i = 0; i < MAX_MESSAGE_REACTION_COUNT_PER_TYPE + 5; i += 1) {
        summary = applyOptimisticMessageReaction(summary, actorA, 'LOVE');
      }
      expect(summary.breakdown.LOVE).toBe(MAX_MESSAGE_REACTION_COUNT_PER_TYPE);
    });

    it('gỡ từng loại cảm xúc hoặc gỡ toàn bộ cảm xúc của người dùng hiện tại', () => {
      let summary = applyOptimisticMessageReaction(undefined, actorA, 'LOVE');
      summary = applyOptimisticMessageReaction(summary, actorA, 'HAHA');
      summary = applyOptimisticMessageReaction(summary, actorB, 'WOW');

      // Chỉ gỡ HAHA của actorA -> giữ LOVE của actorA và WOW của actorB
      summary = applyOptimisticMessageReactionRemove(summary, 'user-a', 'HAHA');
      expect(summary.totalCount).toBe(2);
      expect(summary.breakdown.HAHA).toBe(0);
      expect(summary.breakdown.LOVE).toBe(1);
      expect(summary.breakdown.WOW).toBe(1);

      // Gỡ toàn bộ cảm xúc của actorA -> chỉ còn WOW của actorB
      summary = applyOptimisticMessageReactionRemove(summary, 'user-a');
      expect(summary.totalCount).toBe(1);
      expect(summary.reactors).toHaveLength(1);
      expect(summary.reactors[0].userId).toBe('user-b');
      expect(getMyMessageReactionState(summary, 'user-a').hasReacted).toBe(false);
    });

    it('updateMessageReactionsInCache đồng bộ đồng thời infinite messages cache và reactions detail cache', () => {
      const queryClient = new QueryClient();
      const baseMsg: ChatMessage = {
        id: 'msg-react-1',
        scope: 'SOCIAL',
        conversationId: 'conv-react-1',
        senderId: 'user-b',
        sender: {
          id: 'user-b',
          fullName: 'Hoàng Nam',
          avatarUrl: null,
          role: 'CLIENT',
          isOnline: true,
        },
        type: 'TEXT',
        content: 'Hẹn tối nay nhé!',
        attachments: [],
        sharedPostId: null,
        sharedPostUrl: null,
        sharedPost: null,
        clientMessageId: 'cid-react-1',
        createdAt: '2026-12-18T10:00:00.000Z',
        updatedAt: '2026-12-18T10:00:00.000Z',
      };

      appendMessageToInfiniteCache(queryClient, baseMsg);

      const nextSummary: MessageReactionSummary = applyOptimisticMessageReaction(
        undefined,
        actorA,
        'LOVE',
      );
      updateMessageReactionsInCache(
        queryClient,
        'SOCIAL',
        'conv-react-1',
        'msg-react-1',
        nextSummary,
      );

      const listCache = queryClient.getQueryData<{ pages: PaginatedMessages[] }>(
        messageKeys.list('SOCIAL', 'conv-react-1'),
      );
      const detailCache = queryClient.getQueryData<MessageReactionSummary>(
        messageKeys.reactions('msg-react-1'),
      );

      expect(listCache?.pages[0].items[0].reactions?.totalCount).toBe(1);
      expect(listCache?.pages[0].items[0].reactions?.topTypes).toEqual(['LOVE']);
      expect(detailCache?.totalCount).toBe(1);
    });
  });

  describe('removeConversationFromCaches', () => {
    it('xóa hội thoại khỏi mọi cache list, detail, messages và giảm đúng unread badge nhóm', () => {
      const queryClient = new QueryClient();
      const removedGroupId = 'conv-group-removed';
      const keepDirectId = 'conv-direct-keep';
      const makeSummary = (
        id: string,
        type: 'GROUP' | 'DIRECT',
        title: string,
      ): ConversationSummary => ({
        id,
        type,
        title,
        avatarUrl: null,
        memberCount: type === 'GROUP' ? 3 : 2,
        lastMessage: null,
        updatedAt: '2026-12-20T10:00:00.000Z',
        createdAt: '2026-12-20T09:00:00.000Z',
      });

      const removedGroup = makeSummary(removedGroupId, 'GROUP', 'Nhóm Bị Mời Ra');
      const keepDirect = makeSummary(keepDirectId, 'DIRECT', 'Bạn Bè');

      queryClient.setQueryData(conversationKeys.list({ type: undefined }), [
        removedGroup,
        keepDirect,
      ]);
      queryClient.setQueryData(conversationKeys.list({ type: 'GROUP' }), [
        removedGroup,
      ]);
      queryClient.setQueryData(conversationKeys.detail(removedGroupId), {
        id: removedGroupId,
        type: 'GROUP',
        title: 'Nhóm Bị Mời Ra',
        members: [],
      });
      queryClient.setQueryData(messageKeys.list('SOCIAL', removedGroupId), {
        pages: [{ items: [], hasMore: false, nextBeforeId: null }],
        pageParams: [undefined],
      });
      queryClient.setQueryData<MessageUnreadSummary>(messageKeys.unreadSummary(), {
        total: 3,
        socialTotal: 3,
        direct: 1,
        group: 2,
        supportClient: 0,
        supportAdmin: 0,
        byConversation: {
          [`SOCIAL:${removedGroupId}`]: 2,
          [`SOCIAL:${keepDirectId}`]: 1,
        },
      });

      removeConversationFromCaches(queryClient, 'SOCIAL', removedGroupId);

      const allList = queryClient.getQueryData<ConversationSummary[]>(
        conversationKeys.list({ type: undefined }),
      );
      const groupList = queryClient.getQueryData<ConversationSummary[]>(
        conversationKeys.list({ type: 'GROUP' }),
      );
      expect(allList?.map((item) => item.id)).toEqual([keepDirectId]);
      expect(groupList).toEqual([]);
      expect(
        queryClient.getQueryData(conversationKeys.detail(removedGroupId)),
      ).toBeUndefined();
      expect(
        queryClient.getQueryData(messageKeys.list('SOCIAL', removedGroupId)),
      ).toBeUndefined();

      const unread = queryClient.getQueryData<MessageUnreadSummary>(
        messageKeys.unreadSummary(),
      );
      expect(unread?.group).toBe(0);
      expect(unread?.direct).toBe(1);
      expect(unread?.socialTotal).toBe(1);
      expect(unread?.total).toBe(1);
      expect(unread?.byConversation[`SOCIAL:${removedGroupId}`]).toBeUndefined();
      expect(unread?.byConversation[`SOCIAL:${keepDirectId}`]).toBe(1);
    });
  });
});
