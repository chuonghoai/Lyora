import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { UserRole } from '../../common/enums/role.enum';
import { ConversationMember } from '../conversations/entities/conversation-member.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { Friendship } from '../friends/entities/friendship.entity';
import { Post } from '../posts/entities/post.entity';
import {
  PostModerationStatus,
  PostVisibility,
} from '../posts/enums/post.enums';
import { CloudinaryService } from '../posts/services/cloudinary.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { SupportConversationMember } from '../support/entities/support-conversation-member.entity';
import { SupportConversation } from '../support/entities/support-conversation.entity';
import { SupportRequest } from '../support/entities/support-request.entity';
import {
  SupportConversationStatus,
  SupportConversationType,
} from '../support/enums/support.enums';
import { User } from '../users/entities/user.entity';
import { Message } from './entities/message.entity';
import { MessageConversationScope, MessageType } from './enums/message.enums';
import {
  extractPostIdFromLinkInput,
  MessagesService,
} from './messages.service';

function makeQueryBuilderMock(items: unknown[] = []) {
  return {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(items),
  };
}

describe('MessagesService', () => {
  const clientA = {
    id: '11111111-1111-4111-8111-111111111111',
    role: UserRole.CLIENT,
  };
  const clientB = {
    id: '22222222-2222-4222-8222-222222222222',
    role: UserRole.CLIENT,
  };
  const adminUser = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    role: UserRole.ADMIN,
  };

  const socialConvId = '33333333-3333-4333-8333-333333333333';
  const supportConvId = '44444444-4444-4444-8444-444444444444';
  const postId = '55555555-5555-4555-8555-555555555555';

  let service: MessagesService;
  let messageRepo: Record<string, jest.Mock>;
  let convRepo: Record<string, jest.Mock>;
  let convMemberRepo: Record<string, jest.Mock>;
  let supportConvRepo: Record<string, jest.Mock>;
  let supportMemberRepo: Record<string, jest.Mock>;
  let supportReqRepo: Record<string, jest.Mock>;
  let postRepo: Record<string, jest.Mock>;
  let friendshipRepo: Record<string, jest.Mock>;
  let userRepo: Record<string, jest.Mock>;
  let cloudinaryService: { isConfigured: boolean; uploadStream: jest.Mock };
  let realtimeGateway: { emitToUsers: jest.Mock };
  let txMessageRepo: Record<string, jest.Mock>;
  let txConvRepo: Record<string, jest.Mock>;
  let txSupportConvRepo: Record<string, jest.Mock>;
  let dataSource: { transaction: jest.Mock };

  beforeEach(() => {
    messageRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(makeQueryBuilderMock([])),
    };
    convRepo = { findOne: jest.fn() };
    convMemberRepo = { find: jest.fn() };
    supportConvRepo = { findOne: jest.fn() };
    supportMemberRepo = { find: jest.fn() };
    supportReqRepo = { count: jest.fn() };
    postRepo = { find: jest.fn().mockResolvedValue([]) };
    friendshipRepo = { find: jest.fn().mockResolvedValue([]) };
    userRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
    };
    cloudinaryService = {
      isConfigured: true,
      uploadStream: jest.fn(),
    };
    realtimeGateway = {
      emitToUsers: jest.fn(),
    };

    txMessageRepo = {
      create: jest.fn((v: Record<string, unknown>) => ({ ...v })),
      save: jest.fn((v: Record<string, unknown>) =>
        Promise.resolve({
          id: '66666666-6666-4666-8666-666666666666',
          createdAt: new Date('2026-12-05T02:00:00.000Z'),
          updatedAt: new Date('2026-12-05T02:00:00.000Z'),
          ...v,
        }),
      ),
    };
    txConvRepo = { update: jest.fn().mockResolvedValue(undefined) };
    txSupportConvRepo = { update: jest.fn().mockResolvedValue(undefined) };

    dataSource = {
      transaction: jest.fn(async (cb: (m: unknown) => Promise<unknown>) =>
        cb({
          getRepository: (entity: unknown) => {
            if (entity === Message) return txMessageRepo;
            if (entity === Conversation) return txConvRepo;
            if (entity === SupportConversation) return txSupportConvRepo;
            return {};
          },
        }),
      ),
    };

    service = new MessagesService(
      messageRepo as unknown as Repository<Message>,
      convRepo as unknown as Repository<Conversation>,
      convMemberRepo as unknown as Repository<ConversationMember>,
      supportConvRepo as unknown as Repository<SupportConversation>,
      supportMemberRepo as unknown as Repository<SupportConversationMember>,
      supportReqRepo as unknown as Repository<SupportRequest>,
      postRepo as unknown as Repository<Post>,
      friendshipRepo as unknown as Repository<Friendship>,
      userRepo as unknown as Repository<User>,
      cloudinaryService as unknown as CloudinaryService,
      realtimeGateway as unknown as RealtimeGateway,
      dataSource as unknown as DataSource,
    );
  });

  describe('assertConversationAccess', () => {
    it('chặn ADMIN truy cập hội thoại SOCIAL', async () => {
      await expect(
        service.assertConversationAccess(
          adminUser,
          MessageConversationScope.SOCIAL,
          socialConvId,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('chặn người dùng không phải thành viên hội thoại SOCIAL', async () => {
      convRepo.findOne.mockResolvedValue({ id: socialConvId });
      convMemberRepo.find.mockResolvedValue([{ userId: clientB.id }]);

      await expect(
        service.assertConversationAccess(
          clientA,
          MessageConversationScope.SOCIAL,
          socialConvId,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('cho phép xem lịch sử nhưng chặn gửi tin khi hội thoại SUPPORT đã khóa (0 yêu cầu đang mở)', async () => {
      supportConvRepo.findOne.mockResolvedValue({
        id: supportConvId,
        type: SupportConversationType.SUPPORT,
        status: SupportConversationStatus.ACTIVE,
      });
      supportMemberRepo.find.mockResolvedValue([
        { userId: clientA.id },
        { userId: adminUser.id },
      ]);
      supportReqRepo.count.mockResolvedValue(0);

      const membersRead = await service.assertConversationAccess(
        clientA,
        MessageConversationScope.SUPPORT,
        supportConvId,
        false,
      );
      expect(membersRead).toEqual([clientA.id, adminUser.id]);

      await expect(
        service.assertConversationAccess(
          clientA,
          MessageConversationScope.SUPPORT,
          supportConvId,
          true,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('sendMessageRealtime', () => {
    beforeEach(() => {
      convRepo.findOne.mockResolvedValue({ id: socialConvId });
      convMemberRepo.find.mockResolvedValue([
        { userId: clientA.id },
        { userId: clientB.id },
      ]);
    });

    it('gửi tin nhắn TEXT realtime và phát event message.created cho các thành viên', async () => {
      const savedEntity = {
        id: '66666666-6666-4666-8666-666666666666',
        conversationScope: MessageConversationScope.SOCIAL,
        socialConversationId: socialConvId,
        supportConversationId: null,
        senderId: clientA.id,
        sender: {
          id: clientA.id,
          fullName: 'Minh Anh',
          avatarUrl: null,
          role: UserRole.CLIENT,
          isOnline: true,
        },
        type: MessageType.TEXT,
        content: 'Xin chào Lyora!',
        attachments: [],
        sharedPostId: null,
        sharedPostUrl: null,
        clientMessageId: 'client-msg-1',
        createdAt: new Date('2026-12-05T02:00:00.000Z'),
        updatedAt: new Date('2026-12-05T02:00:00.000Z'),
      };
      messageRepo.findOne
        .mockResolvedValueOnce(null) // idempotency check
        .mockResolvedValueOnce(savedEntity);

      const result = await service.sendMessageRealtime(clientA, {
        scope: MessageConversationScope.SOCIAL,
        conversationId: socialConvId,
        type: MessageType.TEXT,
        content: '  Xin chào Lyora!  ',
        clientMessageId: 'client-msg-1',
      });

      expect(result.content).toBe('Xin chào Lyora!');
      expect(result.type).toBe(MessageType.TEXT);
      expect(txConvRepo.update).toHaveBeenCalled();
      expect(realtimeGateway.emitToUsers).toHaveBeenCalledWith(
        [clientA.id, clientB.id],
        'message.created',
        result,
      );
    });

    it('trống nội dung khi gửi TEXT phải ném BadRequestException', async () => {
      await expect(
        service.sendMessageRealtime(clientA, {
          scope: MessageConversationScope.SOCIAL,
          conversationId: socialConvId,
          type: MessageType.TEXT,
          content: '   ',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('hỗ trợ idempotency qua clientMessageId để không lưu trùng tin nhắn', async () => {
      const existing = {
        id: '66666666-6666-4666-8666-666666666666',
        conversationScope: MessageConversationScope.SOCIAL,
        socialConversationId: socialConvId,
        supportConversationId: null,
        senderId: clientA.id,
        sender: {
          id: clientA.id,
          fullName: 'Minh Anh',
          avatarUrl: null,
          role: UserRole.CLIENT,
          isOnline: true,
        },
        type: MessageType.AUDIO,
        content: '',
        attachments: [
          {
            id: 'att-1',
            type: 'AUDIO',
            url: 'https://cdn.example.com/voice.webm',
            duration: 12,
          },
        ],
        sharedPostId: null,
        sharedPostUrl: null,
        clientMessageId: 'dup-key-1',
        createdAt: new Date('2026-12-05T02:00:00.000Z'),
        updatedAt: new Date('2026-12-05T02:00:00.000Z'),
      };
      messageRepo.findOne.mockResolvedValueOnce(existing);

      const res = await service.sendMessageRealtime(clientA, {
        scope: MessageConversationScope.SOCIAL,
        conversationId: socialConvId,
        type: MessageType.AUDIO,
        attachments: existing.attachments,
        clientMessageId: 'dup-key-1',
      });

      expect(res.id).toBe(existing.id);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('gửi tin nhắn POST hợp lệ kèm bài viết công khai', async () => {
      const post = {
        id: postId,
        authorId: clientB.id,
        content: 'Bài viết chia sẻ',
        visibility: PostVisibility.PUBLIC,
        moderationStatus: PostModerationStatus.ACTIVE,
        media: [],
        createdAt: new Date('2026-12-05T01:00:00.000Z'),
        author: {
          id: clientB.id,
          fullName: 'Hoài Chương',
          avatarUrl: null,
        },
      };
      postRepo.find.mockResolvedValue([post]);

      const savedEntity = {
        id: '77777777-7777-4777-8777-777777777777',
        conversationScope: MessageConversationScope.SOCIAL,
        socialConversationId: socialConvId,
        supportConversationId: null,
        senderId: clientA.id,
        sender: {
          id: clientA.id,
          fullName: 'Minh Anh',
          avatarUrl: null,
          role: UserRole.CLIENT,
          isOnline: true,
        },
        type: MessageType.POST,
        content: '',
        attachments: [],
        sharedPostId: postId,
        sharedPostUrl: `/post/${postId}`,
        clientMessageId: null,
        createdAt: new Date('2026-12-05T02:00:00.000Z'),
        updatedAt: new Date('2026-12-05T02:00:00.000Z'),
      };
      messageRepo.findOne.mockResolvedValueOnce(savedEntity);

      const res = await service.sendMessageRealtime(clientA, {
        scope: MessageConversationScope.SOCIAL,
        conversationId: socialConvId,
        type: MessageType.POST,
        sharedPostUrl: `https://lyora.app/post/${postId}`,
      });

      expect(res.type).toBe(MessageType.POST);
      expect(res.sharedPostId).toBe(postId);
      expect(res.sharedPost?.isUnavailable).toBe(false);
    });
  });

  describe('handleTypingEvent', () => {
    it('phát sự kiện message.typing cho các thành viên khác (trừ người gửi)', async () => {
      convRepo.findOne.mockResolvedValue({ id: socialConvId });
      convMemberRepo.find.mockResolvedValue([
        { userId: clientA.id },
        { userId: clientB.id },
      ]);
      userRepo.findOne.mockResolvedValue({
        id: clientA.id,
        fullName: 'Minh Anh',
        avatarUrl: null,
      });

      await service.handleTypingEvent(
        clientA,
        {
          scope: MessageConversationScope.SOCIAL,
          conversationId: socialConvId,
        },
        true,
      );

      expect(realtimeGateway.emitToUsers).toHaveBeenCalledWith(
        [clientB.id],
        'message.typing',
        expect.objectContaining({
          scope: MessageConversationScope.SOCIAL,
          conversationId: socialConvId,
          userId: clientA.id,
          fullName: 'Minh Anh',
          isTyping: true,
        }),
      );
    });
  });

  describe('getConversationMedia & resolvePostPreview', () => {
    it('trả về danh sách media và đếm đúng theo từng loại cho Chi tiết hội thoại', async () => {
      supportConvRepo.findOne.mockResolvedValue({
        id: supportConvId,
        type: SupportConversationType.ADMIN_GROUP,
        status: SupportConversationStatus.ACTIVE,
      });
      supportMemberRepo.find.mockResolvedValue([{ userId: adminUser.id }]);

      const rows = [
        {
          id: 'm1',
          senderId: adminUser.id,
          sender: { fullName: 'Admin A' },
          type: MessageType.IMAGE,
          attachments: [
            { id: 'img-1', type: 'IMAGE', url: 'https://cdn/1.png' },
            { id: 'img-2', type: 'IMAGE', url: 'https://cdn/2.png' },
          ],
          createdAt: new Date('2026-12-05T02:00:00.000Z'),
        },
        {
          id: 'm2',
          senderId: adminUser.id,
          sender: { fullName: 'Admin A' },
          type: MessageType.AUDIO,
          attachments: [
            {
              id: 'aud-1',
              type: 'AUDIO',
              url: 'https://cdn/a.webm',
              duration: 9,
            },
          ],
          createdAt: new Date('2026-12-05T01:50:00.000Z'),
        },
      ];
      messageRepo.createQueryBuilder.mockReturnValue(
        makeQueryBuilderMock(rows),
      );

      const res = await service.getConversationMedia(
        adminUser,
        MessageConversationScope.SUPPORT,
        supportConvId,
        { type: 'AUDIO', page: 1, limit: 10 },
      );

      expect(res.counts).toEqual({
        all: 3,
        image: 2,
        video: 0,
        audio: 1,
        post: 0,
      });
      expect(res.items).toHaveLength(1);
      expect(res.items[0].type).toBe('AUDIO');
    });

    it('chặn CLIENT xem bài viết PRIVATE của người khác qua resolvePostPreview', async () => {
      postRepo.find.mockResolvedValue([
        {
          id: postId,
          authorId: clientB.id,
          content: 'Bí mật',
          visibility: PostVisibility.PRIVATE,
          moderationStatus: PostModerationStatus.ACTIVE,
          media: [],
          createdAt: new Date(),
        },
      ]);

      await expect(service.resolvePostPreview(clientA, postId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('trích xuất đúng postId với ?postId= và luôn chuẩn hóa sharedPostUrl không chứa host', async () => {
      expect(
        extractPostIdFromLinkInput(
          `http://localhost:5173/feeds?postId=${postId}`,
        ),
      ).toBe(postId);

      convRepo.findOne.mockResolvedValue({ id: socialConvId });
      convMemberRepo.find.mockResolvedValue([
        { userId: clientA.id },
        { userId: clientB.id },
      ]);
      postRepo.find.mockResolvedValue([
        {
          id: postId,
          authorId: clientA.id,
          content: 'Bài viết mới',
          visibility: PostVisibility.PUBLIC,
          moderationStatus: PostModerationStatus.ACTIVE,
          media: [],
          createdAt: new Date(),
        },
      ]);
      messageRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({
        id: '66666666-6666-4666-8666-666666666666',
        conversationScope: MessageConversationScope.SOCIAL,
        socialConversationId: socialConvId,
        supportConversationId: null,
        senderId: clientA.id,
        sender: {
          id: clientA.id,
          fullName: 'Client A',
          avatarUrl: null,
          role: UserRole.CLIENT,
          isOnline: true,
        },
        type: MessageType.POST,
        content: '',
        attachments: [],
        sharedPostId: postId,
        sharedPostUrl: `/post/${postId}`,
        replyToMessageId: null,
        clientMessageId: 'cid-post-norm',
        createdAt: new Date('2026-12-05T02:00:00.000Z'),
        updatedAt: new Date('2026-12-05T02:00:00.000Z'),
      });

      const res = await service.sendMessageRealtime(clientA, {
        scope: MessageConversationScope.SOCIAL,
        conversationId: socialConvId,
        type: MessageType.POST,
        sharedPostId: postId,
        sharedPostUrl: `http://localhost:5173/post/${postId}`,
        clientMessageId: 'cid-post-norm',
      });

      expect(txMessageRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          sharedPostUrl: `/post/${postId}`,
        }),
      );
      expect(res.sharedPostUrl).toBe(`/post/${postId}`);
    });

    it('chặn trả lời tin nhắn chéo hội thoại (anti-IDOR) và hydrate replyTo khi hợp lệ', async () => {
      const targetMsgId = '77777777-7777-4777-8777-777777777777';
      convRepo.findOne.mockResolvedValue({ id: socialConvId });
      convMemberRepo.find.mockResolvedValue([
        { userId: clientA.id },
        { userId: clientB.id },
      ]);

      messageRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({
        id: targetMsgId,
        conversationScope: MessageConversationScope.SOCIAL,
        socialConversationId: '99999999-9999-4999-8999-999999999999',
        supportConversationId: null,
      });

      await expect(
        service.sendMessageRealtime(clientA, {
          scope: MessageConversationScope.SOCIAL,
          conversationId: socialConvId,
          type: MessageType.TEXT,
          content: 'Trả lời lậu',
          replyToMessageId: targetMsgId,
          clientMessageId: 'cid-reply-idor',
        }),
      ).rejects.toThrow(BadRequestException);

      messageRepo.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: targetMsgId,
          conversationScope: MessageConversationScope.SOCIAL,
          socialConversationId: socialConvId,
          supportConversationId: null,
        })
        .mockResolvedValueOnce({
          id: '66666666-6666-4666-8666-666666666666',
          conversationScope: MessageConversationScope.SOCIAL,
          socialConversationId: socialConvId,
          supportConversationId: null,
          senderId: clientA.id,
          sender: {
            id: clientA.id,
            fullName: 'Client A',
            avatarUrl: null,
            role: UserRole.CLIENT,
            isOnline: true,
          },
          type: MessageType.TEXT,
          content: 'Phản hồi hợp lệ',
          attachments: [],
          sharedPostId: null,
          sharedPostUrl: null,
          replyToMessageId: targetMsgId,
          clientMessageId: 'cid-reply-ok',
          createdAt: new Date('2026-12-05T02:05:00.000Z'),
          updatedAt: new Date('2026-12-05T02:05:00.000Z'),
        });

      messageRepo.find.mockResolvedValueOnce([
        {
          id: targetMsgId,
          senderId: clientB.id,
          sender: { fullName: 'Client B' },
          type: MessageType.TEXT,
          content: 'Tin nhắn gốc',
          attachments: [],
        },
      ]);

      const okRes = await service.sendMessageRealtime(clientA, {
        scope: MessageConversationScope.SOCIAL,
        conversationId: socialConvId,
        type: MessageType.TEXT,
        content: 'Phản hồi hợp lệ',
        replyToMessageId: targetMsgId,
        clientMessageId: 'cid-reply-ok',
      });

      expect(okRes.replyToMessageId).toBe(targetMsgId);
      expect(okRes.replyTo).toEqual({
        id: targetMsgId,
        senderId: clientB.id,
        senderName: 'Client B',
        type: MessageType.TEXT,
        content: 'Tin nhắn gốc',
        previewText: 'Tin nhắn gốc',
      });
    });

    it('getConversationMedia trả về đầy đủ items, counts và meta phân trang theo limit=8', async () => {
      supportConvRepo.findOne.mockResolvedValue({
        id: supportConvId,
        type: SupportConversationType.ADMIN_DIRECT,
        status: SupportConversationStatus.ACTIVE,
      });
      supportMemberRepo.find.mockResolvedValue([{ userId: adminUser.id }]);

      const rows = Array.from({ length: 10 }).map((_, idx) => ({
        id: `m-${idx}`,
        senderId: adminUser.id,
        sender: {
          fullName: 'Admin A',
          avatarUrl: 'https://cdn/avatar-admin.png',
        },
        type: MessageType.IMAGE,
        attachments: [
          { id: `img-${idx}`, type: 'IMAGE', url: `https://cdn/${idx}.png` },
        ],
        createdAt: new Date(Date.UTC(2026, 11, 5, 2, idx, 0)),
      }));
      messageRepo.createQueryBuilder.mockReturnValue(
        makeQueryBuilderMock(rows),
      );

      const page1 = await service.getConversationMedia(
        adminUser,
        MessageConversationScope.SUPPORT,
        supportConvId,
        { type: 'ALL', page: 1, limit: 8 },
      );

      expect(page1.items).toHaveLength(8);
      expect(page1.items[0].senderAvatarUrl).toBe(
        'https://cdn/avatar-admin.png',
      );
      expect(page1.counts.all).toBe(10);
      expect(page1.meta.totalItems).toBe(10);
      expect(page1.meta.hasNextPage).toBe(true);
    });

    it('hydrateMessageResponses đính kèm attachments của tin nhắn media gốc trong replyTo', async () => {
      const targetMsgId = '77777777-7777-4777-8777-777777777778';
      const imgAttachment = {
        id: 'att-img-1',
        type: 'IMAGE' as const,
        url: 'https://cdn/reply-photo.jpg',
        fileName: 'photo.jpg',
      };
      convRepo.findOne.mockResolvedValue({ id: socialConvId });
      convMemberRepo.find.mockResolvedValue([
        { userId: clientA.id },
        { userId: clientB.id },
      ]);

      messageRepo.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: targetMsgId,
          conversationScope: MessageConversationScope.SOCIAL,
          socialConversationId: socialConvId,
          supportConversationId: null,
        })
        .mockResolvedValueOnce({
          id: '66666666-6666-4666-8666-666666666667',
          conversationScope: MessageConversationScope.SOCIAL,
          socialConversationId: socialConvId,
          supportConversationId: null,
          senderId: clientA.id,
          sender: {
            id: clientA.id,
            fullName: 'Client A',
            avatarUrl: null,
            role: UserRole.CLIENT,
            isOnline: true,
          },
          type: MessageType.TEXT,
          content: 'Ảnh đẹp quá',
          attachments: [],
          sharedPostId: null,
          sharedPostUrl: null,
          replyToMessageId: targetMsgId,
          clientMessageId: 'cid-reply-media',
          createdAt: new Date('2026-12-05T02:10:00.000Z'),
          updatedAt: new Date('2026-12-05T02:10:00.000Z'),
        });

      messageRepo.find.mockResolvedValueOnce([
        {
          id: targetMsgId,
          senderId: clientB.id,
          sender: { fullName: 'Client B' },
          type: MessageType.IMAGE,
          content: '',
          attachments: [imgAttachment],
        },
      ]);

      const res = await service.sendMessageRealtime(clientA, {
        scope: MessageConversationScope.SOCIAL,
        conversationId: socialConvId,
        type: MessageType.TEXT,
        content: 'Ảnh đẹp quá',
        replyToMessageId: targetMsgId,
        clientMessageId: 'cid-reply-media',
      });

      expect(res.replyTo?.attachments).toEqual([imgAttachment]);
    });

    it('hydrateMessageResponses đính kèm replyTo.sharedPost khi trả lời tin nhắn chia sẻ bài viết', async () => {
      const targetMsgId = '77777777-7777-4777-8777-777777777779';
      convRepo.findOne.mockResolvedValue({ id: socialConvId });
      convMemberRepo.find.mockResolvedValue([
        { userId: clientA.id },
        { userId: clientB.id },
      ]);
      postRepo.find.mockResolvedValue([
        {
          id: postId,
          authorId: clientB.id,
          content: 'Bài viết gốc để trả lời',
          visibility: PostVisibility.PUBLIC,
          moderationStatus: PostModerationStatus.ACTIVE,
          createdAt: new Date('2026-12-05T01:00:00.000Z'),
          author: {
            id: clientB.id,
            fullName: 'Client B',
            avatarUrl: 'https://cdn/b.png',
          },
          media: [{ url: 'https://cdn/post-img.jpg', type: 'IMAGE' }],
        },
      ]);

      messageRepo.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: targetMsgId,
          conversationScope: MessageConversationScope.SOCIAL,
          socialConversationId: socialConvId,
          supportConversationId: null,
        })
        .mockResolvedValueOnce({
          id: '66666666-6666-4666-8666-666666666668',
          conversationScope: MessageConversationScope.SOCIAL,
          socialConversationId: socialConvId,
          supportConversationId: null,
          senderId: clientA.id,
          sender: {
            id: clientA.id,
            fullName: 'Client A',
            avatarUrl: null,
            role: UserRole.CLIENT,
            isOnline: true,
          },
          type: MessageType.TEXT,
          content: 'Bài hay lắm',
          attachments: [],
          sharedPostId: null,
          sharedPostUrl: null,
          replyToMessageId: targetMsgId,
          clientMessageId: 'cid-reply-post',
          createdAt: new Date('2026-12-05T02:15:00.000Z'),
          updatedAt: new Date('2026-12-05T02:15:00.000Z'),
        });

      messageRepo.find.mockResolvedValueOnce([
        {
          id: targetMsgId,
          senderId: clientB.id,
          sender: { fullName: 'Client B' },
          type: MessageType.POST,
          content: '',
          attachments: [],
          sharedPostId: postId,
          sharedPostUrl: `/post/${postId}`,
        },
      ]);

      const res = await service.sendMessageRealtime(clientA, {
        scope: MessageConversationScope.SOCIAL,
        conversationId: socialConvId,
        type: MessageType.TEXT,
        content: 'Bài hay lắm',
        replyToMessageId: targetMsgId,
        clientMessageId: 'cid-reply-post',
      });

      expect(res.replyTo?.type).toBe(MessageType.POST);
      expect(res.replyTo?.sharedPost?.id).toBe(postId);
      expect(res.replyTo?.sharedPost?.isUnavailable).toBe(false);
      expect(res.replyTo?.sharedPost?.content).toBe('Bài viết gốc để trả lời');
    });
  });

  describe('getUnreadSummary & markConversationRead', () => {
    it('getUnreadSummary tổng hợp đúng số tin chưa đọc theo từng hội thoại và loại tab', async () => {
      const socialQb = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        addGroupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([
          {
            conversationId: socialConvId,
            conversationType: 'DIRECT',
            unreadCount: '4',
          },
          {
            conversationId: '33333333-3333-4333-8333-333333333399',
            conversationType: 'GROUP',
            unreadCount: '3',
          },
        ]),
      };
      const supportQb = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        addGroupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([
          {
            conversationId: supportConvId,
            conversationType: SupportConversationType.SUPPORT,
            unreadCount: '2',
          },
        ]),
      };

      convMemberRepo.createQueryBuilder = jest.fn().mockReturnValue(socialQb);
      supportMemberRepo.createQueryBuilder = jest
        .fn()
        .mockReturnValue(supportQb);

      const summary = await service.getUnreadSummary(clientA);

      expect(summary.direct).toBe(4);
      expect(summary.group).toBe(3);
      expect(summary.socialTotal).toBe(7);
      expect(summary.supportClient).toBe(2);
      expect(summary.supportAdmin).toBe(0);
      expect(summary.total).toBe(9);
      expect(summary.byConversation).toEqual({
        [`SOCIAL:${socialConvId}`]: 4,
        ['SOCIAL:33333333-3333-4333-8333-333333333399']: 3,
        [`SUPPORT:${supportConvId}`]: 2,
      });
    });

    it('markConversationRead cập nhật lastReadAt và phát sự kiện message.read cho user', async () => {
      convRepo.findOne.mockResolvedValue({ id: socialConvId, type: 'DIRECT' });
      convMemberRepo.find.mockResolvedValue([{ userId: clientA.id }]);
      convMemberRepo.update = jest.fn().mockResolvedValue({ affected: 1 });

      const result = await service.markConversationRead(
        clientA,
        MessageConversationScope.SOCIAL,
        socialConvId,
      );

      const updateCall = convMemberRepo.update.mock.calls[0] as [
        { conversationId: string; userId: string },
        { lastReadAt: Date },
      ];
      expect(updateCall[0]).toEqual({
        conversationId: socialConvId,
        userId: clientA.id,
      });
      expect(updateCall[1].lastReadAt).toBeInstanceOf(Date);
      expect(result.scope).toBe(MessageConversationScope.SOCIAL);
      expect(result.conversationId).toBe(socialConvId);
      expect(result.userId).toBe(clientA.id);
      expect(realtimeGateway.emitToUsers).toHaveBeenCalledWith(
        [clientA.id],
        'message.read',
        result,
      );
    });
  });

  describe('Security & performance hardening (Issue 1, 2, 3)', () => {
    it('lọc quyền xem bài viết PRIVATE theo từng người nhận khi phát realtime message.created', async () => {
      convRepo.findOne.mockResolvedValue({ id: socialConvId, type: 'DIRECT' });
      convMemberRepo.find.mockResolvedValue([
        { userId: clientA.id },
        { userId: clientB.id },
      ]);

      const privatePost = {
        id: postId,
        authorId: clientA.id,
        content: 'Nhật ký riêng tư của Client A',
        visibility: PostVisibility.PRIVATE,
        moderationStatus: PostModerationStatus.ACTIVE,
        media: [
          { url: 'https://res.cloudinary.com/demo/private.jpg', type: 'IMAGE' },
        ],
        createdAt: new Date('2026-12-05T01:00:00.000Z'),
        author: {
          id: clientA.id,
          fullName: 'Client A',
          avatarUrl: null,
        },
      };
      postRepo.find.mockResolvedValue([privatePost]);
      userRepo.find.mockResolvedValue([
        { id: clientB.id, role: UserRole.CLIENT },
      ]);
      friendshipRepo.find.mockResolvedValue([]);

      const savedEntity = {
        id: '77777777-7777-4777-8777-777777777781',
        conversationScope: MessageConversationScope.SOCIAL,
        socialConversationId: socialConvId,
        supportConversationId: null,
        senderId: clientA.id,
        sender: {
          id: clientA.id,
          fullName: 'Client A',
          avatarUrl: null,
          role: UserRole.CLIENT,
          isOnline: true,
        },
        type: MessageType.POST,
        content: '',
        attachments: [],
        sharedPostId: postId,
        sharedPostUrl: `/post/${postId}`,
        clientMessageId: 'cid-private-post',
        createdAt: new Date('2026-12-05T02:20:00.000Z'),
        updatedAt: new Date('2026-12-05T02:20:00.000Z'),
      };
      messageRepo.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(savedEntity);

      const senderResult = await service.sendMessageRealtime(clientA, {
        scope: MessageConversationScope.SOCIAL,
        conversationId: socialConvId,
        type: MessageType.POST,
        sharedPostId: postId,
        clientMessageId: 'cid-private-post',
      });

      expect(senderResult.sharedPost?.isUnavailable).toBe(false);
      expect(senderResult.sharedPost?.content).toBe(
        'Nhật ký riêng tư của Client A',
      );

      // Người gửi nhận bản đầy đủ
      const emitCalls = realtimeGateway.emitToUsers.mock.calls as Array<
        [
          string[],
          string,
          { sharedPost?: { id?: string; isUnavailable?: boolean } | null },
        ]
      >;
      const senderEmit = emitCalls.find(
        ([users, event]) =>
          users.includes(clientA.id) && event === 'message.created',
      );
      expect(senderEmit?.[2].sharedPost).toMatchObject({
        id: postId,
        isUnavailable: false,
      });

      // Người nhận (Client B) KHÔNG bị rò rỉ nội dung bài viết PRIVATE
      const recipientEmit = emitCalls.find(
        ([users, event]) =>
          users.includes(clientB.id) && event === 'message.created',
      );
      expect(recipientEmit?.[2].sharedPost).toEqual({
        id: postId,
        isUnavailable: true,
      });
    });

    it('chặn payload gửi quá 8 tệp đính kèm hoặc URL mạng nội bộ / metadata', async () => {
      convRepo.findOne.mockResolvedValue({ id: socialConvId, type: 'DIRECT' });
      convMemberRepo.find.mockResolvedValue([
        { userId: clientA.id },
        { userId: clientB.id },
      ]);

      const nineImages = Array.from({ length: 9 }).map((_, idx) => ({
        id: `img-${idx}`,
        type: 'IMAGE',
        url: `https://res.cloudinary.com/demo/image-${idx}.jpg`,
      }));

      await expect(
        service.sendMessageRealtime(clientA, {
          scope: MessageConversationScope.SOCIAL,
          conversationId: socialConvId,
          type: MessageType.IMAGE,
          attachments: nineImages,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.sendMessageRealtime(clientA, {
          scope: MessageConversationScope.SOCIAL,
          conversationId: socialConvId,
          type: MessageType.IMAGE,
          attachments: [
            {
              id: 'ssrf-1',
              type: 'IMAGE',
              url: 'http://169.254.169.254/latest/meta-data/',
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('getLastMessagesByConversationIds sử dụng DISTINCT ON ở tầng SQL', async () => {
      const qb = {
        ...makeQueryBuilderMock([]),
        distinctOn: jest.fn().mockReturnThis(),
      };
      messageRepo.createQueryBuilder.mockReturnValue(qb);

      await service.getLastMessagesByConversationIds(
        MessageConversationScope.SOCIAL,
        [socialConvId],
      );

      expect(qb.distinctOn).toHaveBeenCalledWith(['m.socialConversationId']);
      expect(qb.orderBy).toHaveBeenCalledWith('m.socialConversationId', 'ASC');
    });

    it('chặn gửi tin nhắn trực tiếp SOCIAL khi người gửi đã bị đối phương chặn', async () => {
      const userBlocksMock = {
        getBlockStatus: jest.fn().mockResolvedValue({
          isBlockedByMe: false,
          isBlockedByTarget: true,
          isAnyBlocked: true,
        }),
      };

      const serviceWithBlocks = new MessagesService(
        messageRepo as unknown as Repository<Message>,
        convRepo as unknown as Repository<Conversation>,
        convMemberRepo as unknown as Repository<ConversationMember>,
        supportConvRepo as unknown as Repository<SupportConversation>,
        supportMemberRepo as unknown as Repository<SupportConversationMember>,
        supportReqRepo as unknown as Repository<SupportRequest>,
        postRepo as unknown as Repository<Post>,
        friendshipRepo as unknown as Repository<Friendship>,
        userRepo as unknown as Repository<User>,
        cloudinaryService as unknown as CloudinaryService,
        realtimeGateway as unknown as RealtimeGateway,
        dataSource as unknown as DataSource,
        userBlocksMock as never,
      );

      convRepo.findOne.mockResolvedValue({
        id: socialConvId,
        type: 'DIRECT',
      });
      convMemberRepo.find.mockResolvedValue([
        { userId: clientA.id },
        { userId: clientB.id },
      ]);

      await expect(
        serviceWithBlocks.sendMessageRealtime(clientB, {
          scope: MessageConversationScope.SOCIAL,
          conversationId: socialConvId,
          type: MessageType.TEXT,
          content: 'Tin nhắn từ người bị chặn',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
