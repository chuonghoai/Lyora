import { describe, it, expect, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { CORE_CONSTANTS } from '@/core';
import {
  conversationKeys,
  ConversationService,
  createDirectConversationSchema,
  createGroupConversationSchema,
  type ConversationDetail,
  type ConversationMember,
  type ConversationSummary,
  type FriendUser,
  type IConversationRepository,
} from '@/features/conversations';
import {
  formatLastMessagePreview,
  MessageService,
  syncConversationLastMessageOnRecall,
  syncConversationMetaCaches,
  type ChatMessage,
} from '@/features/messages';
import type { IMessageRepository } from '@/features/messages/repositories/message.repository';
import { supportKeys } from '@/features/support/hooks/support.keys';
import {
  computeMessageClusterTimestampSet,
  getCopyableMessageText,
} from '@/ui/shared/chatMessageHelpers';
import type { MessagesController } from '@/ui/client/messages/messages.controller';

describe('Messages Page & Conversation Management Contracts', () => {
  // TC-CONV-01: API Endpoints Constants
  it('TC-CONV-01: CORE_CONSTANTS exposes CONVERSATIONS and FRIENDS endpoints', () => {
    expect(CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS).toBe('/conversations');
    expect(CORE_CONSTANTS.API_ENDPOINTS.FRIENDS).toBe('/friends');
  });

  // TC-CONV-02: Direct Conversation Schema Validation
  describe('TC-CONV-02: createDirectConversationSchema validation', () => {
    it('chấp nhận UUID hợp lệ', () => {
      const valid = createDirectConversationSchema.safeParse({
        targetUserId: '123e4567-e89b-12d3-a456-426614174000',
      });
      expect(valid.success).toBe(true);
    });

    it('từ chối chuỗi rỗng', () => {
      const empty = createDirectConversationSchema.safeParse({
        targetUserId: '   ',
      });
      expect(empty.success).toBe(false);
    });

    it('từ chối ID không đúng định dạng UUID', () => {
      const invalid = createDirectConversationSchema.safeParse({
        targetUserId: 'user-not-uuid',
      });
      expect(invalid.success).toBe(false);
    });
  });

  // TC-CONV-03: Group Conversation Schema Validation
  describe('TC-CONV-03: createGroupConversationSchema validation', () => {
    it('chấp nhận nhóm hợp lệ với tiêu đề tiếng Việt và tối thiểu 2 bạn bè', () => {
      const valid = createGroupConversationSchema.safeParse({
        title: 'Nhóm Nghiên Cứu Lyora 🚀',
        memberIds: [
          '123e4567-e89b-12d3-a456-426614174001',
          '123e4567-e89b-12d3-a456-426614174002',
        ],
      });
      expect(valid.success).toBe(true);
    });

    it('từ chối tên nhóm dưới 2 ký tự hoặc vượt quá 100 ký tự', () => {
      const short = createGroupConversationSchema.safeParse({
        title: 'a',
        memberIds: [
          '123e4567-e89b-12d3-a456-426614174001',
          '123e4567-e89b-12d3-a456-426614174002',
        ],
      });
      expect(short.success).toBe(false);

      const long = createGroupConversationSchema.safeParse({
        title: 'a'.repeat(101),
        memberIds: [
          '123e4567-e89b-12d3-a456-426614174001',
          '123e4567-e89b-12d3-a456-426614174002',
        ],
      });
      expect(long.success).toBe(false);
    });

    it('từ chối nếu danh sách thành viên dưới 2 người bạn', () => {
      const tooFew = createGroupConversationSchema.safeParse({
        title: 'Nhóm Thiếu Người',
        memberIds: ['123e4567-e89b-12d3-a456-426614174001'],
      });
      expect(tooFew.success).toBe(false);
    });

    it('từ chối nếu danh sách thành viên chứa ID trùng lặp', () => {
      const duplicate = createGroupConversationSchema.safeParse({
        title: 'Nhóm Trùng Thành Viên',
        memberIds: [
          '123e4567-e89b-12d3-a456-426614174001',
          '123e4567-e89b-12d3-a456-426614174001',
        ],
      });
      expect(duplicate.success).toBe(false);
    });
  });

  // TC-CONV-04: MessagesController Type Contract
  it('TC-CONV-04: MessagesController exposes all required state, data and action handlers', () => {
    type ExpectedKeys =
      | 'selectedConversationId'
      | 'filterType'
      | 'searchQuery'
      | 'activeView'
      | 'isInfoPanelOpen'
      | 'isNewDirectModalOpen'
      | 'isNewGroupModalOpen'
      | 'conversations'
      | 'activeConversation'
      | 'friends'
      | 'isLoadingConversations'
      | 'isLoadingActiveConversation'
      | 'isLoadingFriends'
      | 'isCreatingDirect'
      | 'isCreatingGroup'
      | 'setFilterType'
      | 'setSearchQuery'
      | 'handleSelectConversation'
      | 'handleBackToList'
      | 'handleToggleInfoPanel'
      | 'handleCloseInfoPanel'
      | 'handleOpenDirectModal'
      | 'handleCloseDirectModal'
      | 'handleOpenGroupModal'
      | 'handleCloseGroupModal'
      | 'handleCreateDirect'
      | 'handleCreateGroup'
      | 'currentUser'
      | 'composerText'
      | 'activeMessages'
      | 'handleComposerTextChange'
      | 'handleComposerKeyDown';

    type HasKey<T, K extends string> = K extends keyof T ? true : false;
    type Check = HasKey<MessagesController, ExpectedKeys>;
    const isContractValid: Check = true;
    expect(isContractValid).toBe(true);
  });

  // TC-CONV-05: Entity Models Type Contracts
  it('TC-CONV-05: ConversationSummary, ConversationDetail and FriendUser contracts are strictly typed', () => {
    type HasSummaryKeys<T, K extends string> = K extends keyof T ? true : false;

    type CheckSummary = HasSummaryKeys<
      ConversationSummary,
      'id' | 'type' | 'title' | 'memberCount' | 'createdAt' | 'updatedAt'
    >;
    const isSummaryValid: CheckSummary = true;
    expect(isSummaryValid).toBe(true);

    type CheckDetail = HasSummaryKeys<
      ConversationDetail,
      'id' | 'type' | 'title' | 'members' | 'createdAt' | 'updatedAt'
    >;
    const isDetailValid: CheckDetail = true;
    expect(isDetailValid).toBe(true);

    type CheckMember = HasSummaryKeys<
      ConversationMember,
      'id' | 'userId' | 'role' | 'joinedAt' | 'user'
    >;
    const isMemberValid: CheckMember = true;
    expect(isMemberValid).toBe(true);

    type CheckFriend = HasSummaryKeys<
      FriendUser,
      'id' | 'fullName' | 'avatarUrl' | 'isOnline' | 'email'
    >;
    const isFriendValid: CheckFriend = true;
    expect(isFriendValid).toBe(true);
  });

  it('TC-CONV-06: tin nhắn SYSTEM định dạng preview đúng, không tính vào cụm timestamp và không sao chép', () => {
    const baseMsg: ChatMessage = {
      id: 'sys-1',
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
      type: 'SYSTEM',
      content: 'Minh Anh đã đổi tên nhóm Nhóm Cũ thành Nhóm Mới',
      attachments: [],
      sharedPostId: null,
      sharedPostUrl: null,
      sharedPost: null,
      clientMessageId: null,
      createdAt: '2026-12-24T08:00:00.000Z',
      updatedAt: '2026-12-24T08:00:00.000Z',
    };

    expect(formatLastMessagePreview(baseMsg)).toBe(
      'Minh Anh đã đổi tên nhóm Nhóm Cũ thành Nhóm Mới',
    );
    expect(
      formatLastMessagePreview({ ...baseMsg, content: 'x'.repeat(120) }),
    ).toBe(`${'x'.repeat(97)}...`);
    expect(getCopyableMessageText(baseMsg)).toBe('');

    const visibleTs = computeMessageClusterTimestampSet([
      { id: 'm1', type: 'TEXT', createdAt: '2026-12-24T08:00:00.000Z' },
      { id: 'sys-1', type: 'SYSTEM', createdAt: '2026-12-24T08:05:00.000Z' },
      { id: 'm2', type: 'TEXT', createdAt: '2026-12-24T08:10:00.000Z' },
    ]);
    expect(visibleTs.has('sys-1')).toBe(false);
    expect(visibleTs.has('m1')).toBe(false);
    expect(visibleTs.has('m2')).toBe(true);
  });

  it('TC-CONV-07: syncConversationMetaCaches cập nhật tên và avatar realtime cho cả SOCIAL và SUPPORT', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(conversationKeys.detail('conv-s1'), {
      id: 'conv-s1',
      type: 'GROUP',
      title: 'Cũ',
      avatarUrl: null,
      createdAt: '2026-12-24T01:00:00.000Z',
      updatedAt: '2026-12-24T01:00:00.000Z',
      members: [],
    });
    queryClient.setQueryData(conversationKeys.list({}), [
      {
        id: 'conv-s1',
        type: 'GROUP',
        title: 'Cũ',
        avatarUrl: null,
        memberCount: 3,
        createdAt: '2026-12-24T01:00:00.000Z',
        updatedAt: '2026-12-24T01:00:00.000Z',
      },
    ]);

    syncConversationMetaCaches(queryClient, {
      scope: 'SOCIAL',
      conversationId: 'conv-s1',
      title: 'Mới',
      avatarUrl: 'https://cdn.lyora.vn/new.png',
      updatedAt: '2026-12-24T02:00:00.000Z',
    });

    expect(
      queryClient.getQueryData<ConversationDetail>(
        conversationKeys.detail('conv-s1'),
      ),
    ).toMatchObject({
      title: 'Mới',
      avatarUrl: 'https://cdn.lyora.vn/new.png',
    });
    expect(
      queryClient.getQueryData<ConversationSummary[]>(
        conversationKeys.list({}),
      )?.[0],
    ).toMatchObject({
      title: 'Mới',
      avatarUrl: 'https://cdn.lyora.vn/new.png',
    });

    queryClient.setQueryData(supportKeys.adminConversationDetail('conv-a1'), {
      id: 'conv-a1',
      type: 'ADMIN_GROUP',
      subject: 'Admin Cũ',
      avatarUrl: null,
      updatedAt: '2026-12-24T01:00:00.000Z',
    });
    queryClient.setQueryData(supportKeys.adminConversationList({}), {
      items: [
        {
          id: 'conv-a1',
          type: 'ADMIN_GROUP',
          subject: 'Admin Cũ',
          avatarUrl: null,
          updatedAt: '2026-12-24T01:00:00.000Z',
        },
      ],
      meta: {
        page: 1,
        limit: 20,
        totalItems: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
    });

    syncConversationMetaCaches(queryClient, {
      scope: 'SUPPORT',
      conversationId: 'conv-a1',
      title: 'Admin Mới',
      avatarUrl: 'https://cdn.lyora.vn/admin.png',
      updatedAt: '2026-12-24T03:00:00.000Z',
    });

    expect(
      queryClient.getQueryData<{ subject: string; avatarUrl: string | null }>(
        supportKeys.adminConversationDetail('conv-a1'),
      ),
    ).toMatchObject({
      subject: 'Admin Mới',
      avatarUrl: 'https://cdn.lyora.vn/admin.png',
    });
  });

  it('TC-CONV-07b: syncConversationMetaCaches giữ nguyên tên/avatar/updatedAt khi nhận payload conversation.updated chỉ có lastMessage và vẫn cho phép gỡ avatar bằng null', () => {
    const queryClient = new QueryClient();
    const initialLastMessage = {
      id: 'msg-last',
      type: 'TEXT' as const,
      content: 'a',
      previewText: 'a',
      senderId: 'user-1',
      senderName: 'Người Dùng Tiêu Chuẩn',
      createdAt: '2026-12-24T02:00:00.000Z',
    };
    const recalledLastMessage = {
      ...initialLastMessage,
      content: 'Tin nhắn đã được thu hồi',
      previewText: 'Tin nhắn đã được thu hồi',
    };

    // SOCIAL GROUP + DIRECT
    queryClient.setQueryData(conversationKeys.detail('conv-g1'), {
      id: 'conv-g1',
      type: 'GROUP',
      title: 'Nhóm Cộng Đồng Lyora',
      avatarUrl: 'https://cdn.lyora.vn/group.png',
      createdAt: '2026-12-24T01:00:00.000Z',
      updatedAt: '2026-12-24T02:00:00.000Z',
      members: [],
    });
    queryClient.setQueryData(conversationKeys.list({}), [
      {
        id: 'conv-g1',
        type: 'GROUP',
        title: 'Nhóm Cộng Đồng Lyora',
        avatarUrl: 'https://cdn.lyora.vn/group.png',
        memberCount: 4,
        lastMessage: initialLastMessage,
        createdAt: '2026-12-24T01:00:00.000Z',
        updatedAt: '2026-12-24T02:00:00.000Z',
      },
      {
        id: 'conv-d1',
        type: 'DIRECT',
        title: 'Nguyễn Văn A',
        avatarUrl: 'https://cdn.lyora.vn/user.png',
        memberCount: 2,
        lastMessage: { ...initialLastMessage, id: 'msg-d1' },
        createdAt: '2026-12-24T01:00:00.000Z',
        updatedAt: '2026-12-24T02:00:00.000Z',
      },
    ]);

    syncConversationMetaCaches(queryClient, {
      scope: 'SOCIAL',
      conversationId: 'conv-g1',
      lastMessage: recalledLastMessage,
    });

    expect(
      queryClient.getQueryData<ConversationDetail>(
        conversationKeys.detail('conv-g1'),
      ),
    ).toMatchObject({
      title: 'Nhóm Cộng Đồng Lyora',
      avatarUrl: 'https://cdn.lyora.vn/group.png',
      updatedAt: '2026-12-24T02:00:00.000Z',
    });
    const socialList = queryClient.getQueryData<ConversationSummary[]>(
      conversationKeys.list({}),
    );
    expect(socialList?.[0]).toMatchObject({
      title: 'Nhóm Cộng Đồng Lyora',
      avatarUrl: 'https://cdn.lyora.vn/group.png',
      updatedAt: '2026-12-24T02:00:00.000Z',
      lastMessage: recalledLastMessage,
    });

    // Explicit avatarUrl: null vẫn gỡ ảnh đại diện nhóm bình thường
    syncConversationMetaCaches(queryClient, {
      scope: 'SOCIAL',
      conversationId: 'conv-g1',
      title: 'Nhóm Cộng Đồng Lyora',
      avatarUrl: null,
      updatedAt: '2026-12-24T03:00:00.000Z',
    });
    expect(
      queryClient.getQueryData<ConversationDetail>(
        conversationKeys.detail('conv-g1'),
      )?.avatarUrl,
    ).toBeNull();
    expect(
      queryClient.getQueryData<ConversationSummary[]>(
        conversationKeys.list({}),
      )?.[0].avatarUrl,
    ).toBeNull();

    // SUPPORT
    queryClient.setQueryData(supportKeys.adminConversationDetail('conv-sup1'), {
      id: 'conv-sup1',
      type: 'ADMIN_GROUP',
      subject: 'Hỗ trợ kỹ thuật',
      avatarUrl: 'https://cdn.lyora.vn/sup.png',
      updatedAt: '2026-12-24T02:00:00.000Z',
      lastMessage: initialLastMessage,
    });
    queryClient.setQueryData(supportKeys.adminConversationList({}), {
      items: [
        {
          id: 'conv-sup1',
          type: 'ADMIN_GROUP',
          subject: 'Hỗ trợ kỹ thuật',
          avatarUrl: 'https://cdn.lyora.vn/sup.png',
          updatedAt: '2026-12-24T02:00:00.000Z',
          lastMessage: initialLastMessage,
        },
      ],
      meta: {
        page: 1,
        limit: 20,
        totalItems: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
    });

    syncConversationMetaCaches(queryClient, {
      scope: 'SUPPORT',
      conversationId: 'conv-sup1',
      lastMessage: recalledLastMessage,
    });

    expect(
      queryClient.getQueryData<{
        subject: string;
        avatarUrl: string | null;
        updatedAt: string;
        lastMessage?: { previewText: string };
      }>(supportKeys.adminConversationDetail('conv-sup1')),
    ).toMatchObject({
      subject: 'Hỗ trợ kỹ thuật',
      avatarUrl: 'https://cdn.lyora.vn/sup.png',
      updatedAt: '2026-12-24T02:00:00.000Z',
      lastMessage: recalledLastMessage,
    });
  });

  it('TC-CONV-07c: syncConversationLastMessageOnRecall chỉ đổi preview khi thu hồi đúng tin nhắn mới nhất', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(conversationKeys.list({}), [
      {
        id: 'conv-d1',
        type: 'DIRECT',
        title: 'Nguyễn Văn A',
        avatarUrl: 'https://cdn.lyora.vn/user.png',
        memberCount: 2,
        lastMessage: {
          id: 'msg-latest',
          type: 'TEXT',
          content: 'Xin chào',
          previewText: 'Xin chào',
          senderId: 'user-1',
          senderName: 'Bạn',
          createdAt: '2026-12-24T02:00:00.000Z',
        },
        createdAt: '2026-12-24T01:00:00.000Z',
        updatedAt: '2026-12-24T02:00:00.000Z',
      },
    ]);

    // Thu hồi tin nhắn cũ -> không đổi preview tin mới nhất
    syncConversationLastMessageOnRecall(
      queryClient,
      'SOCIAL',
      'conv-d1',
      'msg-older',
    );
    expect(
      queryClient.getQueryData<ConversationSummary[]>(
        conversationKeys.list({}),
      )?.[0].lastMessage?.previewText,
    ).toBe('Xin chào');

    // Thu hồi đúng tin nhắn mới nhất -> đổi preview và giữ nguyên tên/avatar
    syncConversationLastMessageOnRecall(
      queryClient,
      'SOCIAL',
      'conv-d1',
      'msg-latest',
    );
    expect(
      queryClient.getQueryData<ConversationSummary[]>(
        conversationKeys.list({}),
      )?.[0],
    ).toMatchObject({
      title: 'Nguyễn Văn A',
      avatarUrl: 'https://cdn.lyora.vn/user.png',
      lastMessage: {
        id: 'msg-latest',
        content: 'Tin nhắn đã được thu hồi',
        previewText: 'Tin nhắn đã được thu hồi',
      },
    });
  });

  it('TC-CONV-08: ConversationService hỗ trợ uploadGroupAvatar và updateGroupTitle kèm avatarUrl', async () => {
    const repoMock: IConversationRepository = {
      getConversations: vi.fn(),
      getConversationDetail: vi.fn(),
      createDirectConversation: vi.fn(),
      createGroupConversation: vi.fn(),
      uploadGroupAvatar: vi.fn().mockResolvedValue({
        success: true,
        data: { url: 'https://cdn.lyora.vn/avatar.webp' },
      }),
      updateGroupTitle: vi.fn().mockResolvedValue({
        success: true,
        data: {
          id: 'conv-1',
          type: 'GROUP',
          title: 'Tên Mới',
          avatarUrl: 'https://cdn.lyora.vn/avatar.webp',
          members: [],
          createdAt: '',
          updatedAt: '',
        },
      }),
      addGroupMembers: vi.fn(),
      getGroupMembers: vi.fn(),
      updateAiSummarySetting: vi.fn(),
      respondAiSummaryRequest: vi.fn(),
      cancelAiSummaryRequest: vi.fn(),
      updateGroupSettings: vi.fn(),
      getGroupBans: vi.fn(),
      banGroupMember: vi.fn(),
      unbanGroupMember: vi.fn(),
      getJoinRequests: vi.fn(),
      approveJoinRequest: vi.fn(),
      rejectJoinRequest: vi.fn(),
      getPendingBlockedInvitations: vi.fn(),
      respondBlockedInvitationConsent: vi.fn(),
      removeMember: vi.fn(),
      transferOwnership: vi.fn(),
      leaveGroup: vi.fn(),
      dissolveGroup: vi.fn(),
    };
    const svc = new ConversationService(repoMock);
    const fakeFile = new File(['img'], 'avatar.webp', { type: 'image/webp' });
    const uploaded = await svc.uploadGroupAvatar(fakeFile);
    expect(uploaded.url).toBe('https://cdn.lyora.vn/avatar.webp');
    expect(repoMock.uploadGroupAvatar).toHaveBeenCalledWith(fakeFile);

    const updated = await svc.updateGroupTitle({
      conversationId: 'conv-1',
      title: 'Tên Mới',
      avatarUrl: uploaded.url,
    });
    expect(repoMock.updateGroupTitle).toHaveBeenCalledWith({
      conversationId: 'conv-1',
      title: 'Tên Mới',
      avatarUrl: 'https://cdn.lyora.vn/avatar.webp',
    });
    expect(updated.avatarUrl).toBe('https://cdn.lyora.vn/avatar.webp');
  });

  it('TC-CONV-09: ConversationService.getGroupMembers ánh xạ đúng envelope mảng + meta và fallback meta khi thiếu', async () => {
    const member1 = {
      id: 'mem-1',
      userId: 'user-1',
      role: 'OWNER' as const,
      joinedAt: '2026-12-24T00:00:00.000Z',
      user: {
        id: 'user-1',
        fullName: 'Trưởng nhóm',
        avatarUrl: null,
        isOnline: true,
      },
    };
    const member2 = {
      id: 'mem-2',
      userId: 'user-2',
      role: 'MEMBER' as const,
      joinedAt: '2026-12-24T01:00:00.000Z',
      user: {
        id: 'user-2',
        fullName: 'Thành viên',
        avatarUrl: null,
        isOnline: false,
      },
    };
    const meta = {
      page: 1,
      limit: 20,
      totalItems: 25,
      totalPages: 2,
      hasNextPage: true,
      hasPrevPage: false,
    };

    const getGroupMembersMock = vi
      .fn()
      .mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: [member1, member2],
        meta,
      })
      .mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: [],
      });

    const repoMock: IConversationRepository = {
      getConversations: vi.fn(),
      getConversationDetail: vi.fn(),
      createDirectConversation: vi.fn(),
      createGroupConversation: vi.fn(),
      uploadGroupAvatar: vi.fn(),
      updateGroupTitle: vi.fn(),
      addGroupMembers: vi.fn(),
      getGroupMembers: getGroupMembersMock,
      updateAiSummarySetting: vi.fn(),
      respondAiSummaryRequest: vi.fn(),
      cancelAiSummaryRequest: vi.fn(),
      updateGroupSettings: vi.fn(),
      getGroupBans: vi.fn(),
      banGroupMember: vi.fn(),
      unbanGroupMember: vi.fn(),
      getJoinRequests: vi.fn(),
      approveJoinRequest: vi.fn(),
      rejectJoinRequest: vi.fn(),
      getPendingBlockedInvitations: vi.fn(),
      respondBlockedInvitationConsent: vi.fn(),
      removeMember: vi.fn(),
      transferOwnership: vi.fn(),
      leaveGroup: vi.fn(),
      dissolveGroup: vi.fn(),
    };

    const svc = new ConversationService(repoMock);
    const page1 = await svc.getGroupMembers('conv-1', { page: 1, limit: 20 });
    expect(page1).toEqual({ items: [member1, member2], meta });

    const emptyPage = await svc.getGroupMembers('conv-1', { page: 2, limit: 15 });
    expect(emptyPage).toEqual({
      items: [],
      meta: {
        page: 2,
        limit: 15,
        totalItems: 0,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: true,
      },
    });
  });

  it('TC-MSG-SEARCH-01: MessageService.searchMessages chuẩn hóa cả envelope mảng chuẩn backend, object { items, meta } và data rỗng', async () => {
    const sampleMsg: ChatMessage = {
      id: 'msg-1',
      scope: 'SOCIAL',
      conversationId: 'conv-1',
      senderId: 'user-1',
      sender: {
        id: 'user-1',
        fullName: 'Nguyễn Văn A',
        avatarUrl: null,
        role: 'CLIENT',
        isOnline: false,
      },
      type: 'TEXT',
      content: 'Xin chào Lyora',
      attachments: [],
      sharedPostId: null,
      sharedPostUrl: null,
      sharedPost: null,
      clientMessageId: null,
      createdAt: '2026-12-24T02:00:00.000Z',
      updatedAt: '2026-12-24T02:00:00.000Z',
    };
    const meta = {
      page: 1,
      limit: 20,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    };

    const searchMessagesMock = vi
      .fn()
      // 1) Chuẩn TransformResponseInterceptor: data là mảng ChatMessage[], meta cùng cấp
      .mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: [sampleMsg],
        meta,
      })
      // 2) Tương thích ngược: data là object { items, meta }
      .mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { items: [sampleMsg], meta },
      })
      // 3) data undefined / rỗng
      .mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: undefined,
      });

    const svc = new MessageService({
      searchMessages: searchMessagesMock,
    } as unknown as IMessageRepository);

    const resArray = await svc.searchMessages('SOCIAL', 'conv-1', { q: 'Lyora' });
    expect(resArray.items).toEqual([sampleMsg]);
    expect(resArray.meta).toEqual(meta);

    const resObject = await svc.searchMessages('SOCIAL', 'conv-1', { q: 'Lyora' });
    expect(resObject.items).toEqual([sampleMsg]);
    expect(resObject.meta).toEqual(meta);

    const resEmpty = await svc.searchMessages('SOCIAL', 'conv-1', { q: 'khongco' });
    expect(resEmpty.items).toEqual([]);
    expect(resEmpty.meta.totalItems).toBe(0);
  });
});
