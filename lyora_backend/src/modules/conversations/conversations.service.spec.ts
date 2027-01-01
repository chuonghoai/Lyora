import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { UserRole } from '../../common/enums/role.enum';
import { FriendsService } from '../friends/friends.service';
import { Message } from '../messages/entities/message.entity';
import {
  MessageConversationScope,
  MessageType,
} from '../messages/enums/message.enums';
import { User } from '../users/entities/user.entity';
import { ConversationsService } from './conversations.service';
import { ConversationMember } from './entities/conversation-member.entity';
import { ConversationBan } from './entities/conversation-ban.entity';
import { Conversation } from './entities/conversation.entity';
import { IdempotencyRecord } from './entities/idempotency-record.entity';
import { ConversationMemberRole } from './enums/conversation-member-role.enum';
import { ConversationType } from './enums/conversation-type.enum';

describe('ConversationsService', () => {
  let service: ConversationsService;
  let convRepo: jest.Mocked<Partial<Repository<Conversation>>>;
  let memberRepo: jest.Mocked<Partial<Repository<ConversationMember>>>;
  let idempotencyRepo: jest.Mocked<Partial<Repository<IdempotencyRecord>>>;
  let userRepo: jest.Mocked<Partial<Repository<User>>>;
  let friendsService: jest.Mocked<Partial<FriendsService>>;
  let dataSource: jest.Mocked<Partial<DataSource>>;

  const currentUserId = 'user-current-id';
  const targetFriendId = 'user-friend-id';

  beforeEach(() => {
    convRepo = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    memberRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    idempotencyRepo = {
      findOne: jest.fn(),
      save: jest.fn(),
    };
    userRepo = {
      findOne: jest.fn(),
    };
    friendsService = {
      areFriends: jest.fn(),
      validateAllAreFriends: jest.fn(),
    };
    dataSource = {
      transaction: jest.fn(),
    };

    service = new ConversationsService(
      convRepo as Repository<Conversation>,
      memberRepo as Repository<ConversationMember>,
      idempotencyRepo as Repository<IdempotencyRecord>,
      userRepo as Repository<User>,
      friendsService as FriendsService,
      dataSource as DataSource,
    );
  });

  describe('createDirectConversation', () => {
    it('chặn tự tạo cuộc hội thoại trực tiếp với chính mình', async () => {
      await expect(
        service.createDirectConversation(currentUserId, {
          targetUserId: currentUserId,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('ném lỗi NotFoundException nếu người dùng đích không tồn tại hoặc không phải CLIENT', async () => {
      (userRepo.findOne as jest.Mock).mockResolvedValue(null);

      await expect(
        service.createDirectConversation(currentUserId, {
          targetUserId: 'invalid-id',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('ném lỗi ForbiddenException nếu hai người dùng chưa phải bạn bè', async () => {
      (userRepo.findOne as jest.Mock).mockResolvedValue({
        id: targetFriendId,
        role: UserRole.CLIENT,
        isActive: true,
      });
      (friendsService.areFriends as jest.Mock).mockResolvedValue(false);

      await expect(
        service.createDirectConversation(currentUserId, {
          targetUserId: targetFriendId,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('trả về cuộc hội thoại hiện có nếu đã tồn tại (Idempotent)', async () => {
      (userRepo.findOne as jest.Mock).mockResolvedValue({
        id: targetFriendId,
        role: UserRole.CLIENT,
        isActive: true,
      });
      (friendsService.areFriends as jest.Mock).mockResolvedValue(true);

      const existingConv = {
        id: 'existing-conv-id',
        type: ConversationType.DIRECT,
        directUserKey: [currentUserId, targetFriendId].sort().join(':'),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Conversation;

      (convRepo.findOne as jest.Mock).mockResolvedValue(existingConv);
      (memberRepo.findOne as jest.Mock).mockResolvedValue({
        userId: targetFriendId,
        user: {
          id: targetFriendId,
          fullName: 'Nguyễn Văn Bạn',
          avatarUrl: null,
          isActive: true,
        },
      });

      const result = await service.createDirectConversation(currentUserId, {
        targetUserId: targetFriendId,
      });

      expect(result.id).toBe('existing-conv-id');
      expect(result.title).toBe('Nguyễn Văn Bạn');
      expect(result.memberCount).toBe(2);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('tạo thành công hội thoại trực tiếp mới và gán quyền MEMBER cho cả hai (không có OWNER)', async () => {
      (userRepo.findOne as jest.Mock).mockResolvedValue({
        id: targetFriendId,
        fullName: 'Trần Thị Bạn',
        avatarUrl: null,
        role: UserRole.CLIENT,
        isActive: true,
      });
      (friendsService.areFriends as jest.Mock).mockResolvedValue(true);
      (convRepo.findOne as jest.Mock).mockResolvedValue(null);

      (dataSource.transaction as jest.Mock).mockImplementation(
        (callback: (manager: unknown) => Promise<unknown>) => {
          const managerMock = {
            create: jest
              .fn()
              .mockImplementation(
                (_entityClass: unknown, data: unknown) => data,
              ),
            save: jest.fn().mockImplementation((data: unknown) => {
              if (Array.isArray(data)) {
                // Kiểm tra gán role MEMBER cho cả 2 người
                expect(data).toHaveLength(2);
                expect((data[0] as ConversationMember).role).toBe(
                  ConversationMemberRole.MEMBER,
                );
                expect((data[1] as ConversationMember).role).toBe(
                  ConversationMemberRole.MEMBER,
                );
                return Promise.resolve(data);
              }
              return Promise.resolve({
                ...(data as object),
                id: 'new-conv-id',
                createdAt: new Date(),
                updatedAt: new Date(),
              });
            }),
          };
          return callback(managerMock);
        },
      );

      const result = await service.createDirectConversation(currentUserId, {
        targetUserId: targetFriendId,
      });

      expect(result.id).toBe('new-conv-id');
      expect(result.title).toBe('Trần Thị Bạn');
      expect(result.memberCount).toBe(2);
    });

    it('bắt mã lỗi xung đột khóa duy nhất PostgreSQL 23505 và trả về an toàn cuộc hội thoại vừa tạo song song', async () => {
      (userRepo.findOne as jest.Mock).mockResolvedValue({
        id: targetFriendId,
        fullName: 'Lê Văn Bạn',
        avatarUrl: null,
        role: UserRole.CLIENT,
        isActive: true,
      });
      (friendsService.areFriends as jest.Mock).mockResolvedValue(true);

      // Lần đầu check chưa thấy
      (convRepo.findOne as jest.Mock).mockResolvedValueOnce(null);

      // Transaction ném lỗi vi phạm khóa duy nhất 23505
      const pgUniqueError = Object.assign(
        new Error('duplicate key value violates unique constraint'),
        {
          code: '23505',
          constraint: 'UQ_conversations_direct_user_key',
        },
      );
      (dataSource.transaction as jest.Mock).mockRejectedValue(pgUniqueError);

      // Lần thứ 2 tìm lại sau xung đột thì tìm thấy
      const existingAfterRace = {
        id: 'race-winner-id',
        type: ConversationType.DIRECT,
        directUserKey: [currentUserId, targetFriendId].sort().join(':'),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Conversation;

      (convRepo.findOne as jest.Mock).mockResolvedValueOnce(existingAfterRace);
      (memberRepo.findOne as jest.Mock).mockResolvedValue({
        userId: targetFriendId,
        user: {
          id: targetFriendId,
          fullName: 'Lê Văn Bạn',
          avatarUrl: null,
          isActive: true,
        },
      });

      const result = await service.createDirectConversation(currentUserId, {
        targetUserId: targetFriendId,
      });

      expect(result.id).toBe('race-winner-id');
      expect(result.title).toBe('Lê Văn Bạn');
    });
  });

  describe('createGroupConversation', () => {
    it('chặn tạo nhóm nếu tên nhóm dưới 2 ký tự hoặc trên 100 ký tự', async () => {
      await expect(
        service.createGroupConversation(currentUserId, {
          title: ' a ',
          memberIds: ['f-1', 'f-2'],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('chặn tạo nhóm nếu tổng thành viên dưới 3', async () => {
      await expect(
        service.createGroupConversation(currentUserId, {
          title: 'Nhóm Test',
          memberIds: ['f-1'], // Chỉ có 1 bạn bè + 1 creator = 2 (< 3)
        }),
      ).rejects.toThrow('Hội thoại nhóm cần tối thiểu 2 người bạn');
    });

    it('chặn tạo nhóm nếu bạn bè được chọn không hợp lệ', async () => {
      (friendsService.validateAllAreFriends as jest.Mock).mockRejectedValue(
        new BadRequestException('Thành viên không phải bạn bè'),
      );

      await expect(
        service.createGroupConversation(currentUserId, {
          title: 'Nhóm Hợp Lệ',
          memberIds: ['f-1', 'stranger-id'],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('tạo thành công nhóm với người tạo là OWNER và các bạn bè là MEMBER', async () => {
      (friendsService.validateAllAreFriends as jest.Mock).mockResolvedValue(
        undefined,
      );

      (dataSource.transaction as jest.Mock).mockImplementation(
        (callback: (manager: unknown) => Promise<unknown>) => {
          const managerMock = {
            create: jest
              .fn()
              .mockImplementation(
                (_entityClass: unknown, data: unknown) => data,
              ),
            save: jest.fn().mockImplementation((data: unknown) => {
              if (Array.isArray(data)) {
                expect((data[0] as ConversationMember).userId).toBe(
                  currentUserId,
                );
                expect((data[0] as ConversationMember).role).toBe(
                  ConversationMemberRole.OWNER,
                );
                expect((data[1] as ConversationMember).role).toBe(
                  ConversationMemberRole.MEMBER,
                );
                expect((data[2] as ConversationMember).role).toBe(
                  ConversationMemberRole.MEMBER,
                );
                return Promise.resolve(data);
              }
              return Promise.resolve({
                ...(data as object),
                id: 'group-id-1',
                createdAt: new Date(),
                updatedAt: new Date(),
              });
            }),
          };
          return callback(managerMock);
        },
      );

      // Giả lập findById
      jest.spyOn(service, 'findById').mockResolvedValue({
        id: 'group-id-1',
        type: ConversationType.GROUP,
        title: 'Nhóm Dự Án Mới',
        avatarUrl: null,
        creatorId: currentUserId,
        createdAt: new Date(),
        updatedAt: new Date(),
        members: [],
      });

      const result = await service.createGroupConversation(currentUserId, {
        title: ' Nhóm Dự Án Mới ',
        memberIds: ['friend-1', 'friend-2'],
      });

      expect(result.id).toBe('group-id-1');
      expect(result.type).toBe(ConversationType.GROUP);
      expect(result.title).toBe('Nhóm Dự Án Mới');
    });
  });

  describe('findById (IDOR Security)', () => {
    it('ném lỗi NotFoundException nếu người dùng không thuộc hội thoại (ngăn chặn IDOR)', async () => {
      (memberRepo.findOne as jest.Mock).mockResolvedValue(null);

      await expect(service.findById('hacker-id', 'conv-123')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('trả về chi tiết hội thoại nếu người dùng là thành viên hợp lệ', async () => {
      (memberRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'm-1',
        userId: currentUserId,
        conversationId: 'conv-123',
      });

      (convRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'conv-123',
        type: ConversationType.GROUP,
        title: 'Nhóm Teamwork',
        avatarUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      (memberRepo.find as jest.Mock).mockResolvedValue([
        {
          id: 'm-1',
          userId: currentUserId,
          role: ConversationMemberRole.OWNER,
          joinedAt: new Date(),
          user: {
            id: currentUserId,
            fullName: 'Tôi',
            avatarUrl: null,
            isActive: true,
          },
        },
      ] as ConversationMember[]);

      const detail = await service.findById(currentUserId, 'conv-123');
      expect(detail.id).toBe('conv-123');
      expect(detail.title).toBe('Nhóm Teamwork');
      expect(detail.members).toHaveLength(1);
    });
  });

  describe('findAllPaginated (SQL-level Search & Empty State)', () => {
    it('áp dụng tìm kiếm ở mức SQL trước khi đếm tổng và phân trang', async () => {
      const userConvQbMock = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getQuery: jest.fn().mockReturnValue('SELECT cm.conversationId FROM cm'),
        getParameters: jest.fn().mockReturnValue({ currentUserId }),
      };
      const directMatchQbMock = {
        select: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getQuery: jest.fn().mockReturnValue('SELECT 1 FROM cm_s'),
      };

      (memberRepo.createQueryBuilder as jest.Mock)
        .mockReturnValueOnce(userConvQbMock)
        .mockReturnValueOnce(directMatchQbMock);

      const mainQbMock = {
        where: jest.fn().mockReturnThis(),
        setParameters: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(0),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      (convRepo.createQueryBuilder as jest.Mock).mockReturnValue(mainQbMock);

      const result = await service.findAllPaginated(currentUserId, {
        page: 1,
        limit: 20,
        search: 'Minh Anh',
      });

      expect(mainQbMock.andWhere).toHaveBeenCalledTimes(2);
      expect(mainQbMock.getCount).toHaveBeenCalledTimes(1);
      expect(result.items).toEqual([]);
      expect(result.meta.totalItems).toBe(0);
    });
  });

  describe('user block enforcement', () => {
    it('chặn người bị chặn tạo/mở hội thoại 1-1 dù hai người vẫn giữ trạng thái bạn bè', async () => {
      const userBlocksMock = {
        getBlockStatus: jest.fn().mockResolvedValue({
          isBlockedByMe: false,
          isBlockedByTarget: true,
          isAnyBlocked: true,
        }),
      };
      const serviceWithBlocks = new ConversationsService(
        convRepo as Repository<Conversation>,
        memberRepo as Repository<ConversationMember>,
        idempotencyRepo as Repository<IdempotencyRecord>,
        userRepo as Repository<User>,
        friendsService as FriendsService,
        dataSource as DataSource,
        undefined,
        userBlocksMock as never,
      );

      (userRepo.findOne as jest.Mock).mockResolvedValue({
        id: targetFriendId,
        role: UserRole.CLIENT,
        isActive: true,
      });
      (friendsService.areFriends as jest.Mock).mockResolvedValue(true);

      await expect(
        serviceWithBlocks.createDirectConversation(currentUserId, {
          targetUserId: targetFriendId,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('updateGroupTitle (tên nhóm, avatar & tin nhắn hệ thống)', () => {
    const groupId = 'group-conv-1';
    const memberUserId = 'member-user-1';
    const ownerUserId = 'owner-user-1';

    function setupGroupUpdateService() {
      const savedMessages: Message[] = [];
      const convSaveMock = jest.fn((c: Conversation) => Promise.resolve(c));
      const msgRepoMock = {
        create: jest.fn((data: Partial<Message>) => ({ ...data }) as Message),
        save: jest.fn((data: Message) => {
          const saved = {
            ...data,
            id: `sys-msg-${savedMessages.length + 1}`,
          };
          savedMessages.push(saved);
          return Promise.resolve(saved);
        }),
      };
      const callOrder: string[] = [];
      const memUpdateMock = jest.fn().mockResolvedValue({ affected: 1 });
      const memRepoMock = {
        findOne: jest.fn(),
        find: jest.fn().mockImplementation(() => {
          callOrder.push('memRepo.find');
          return Promise.resolve([]);
        }),
        update: memUpdateMock,
      };
      const convRepoMock = {
        findOne: jest.fn(),
        save: convSaveMock,
      };
      const userRepoMock = {
        findOne: jest.fn().mockResolvedValue({
          id: memberUserId,
          fullName: 'Nguyễn Minh Anh',
          avatarUrl: null,
          role: UserRole.CLIENT,
          isOnline: true,
        }),
      };
      const txMock = {
        transaction: jest.fn(
          async <T>(
            cb: (manager: {
              getRepository: (entity: unknown) => unknown;
            }) => Promise<T>,
          ) =>
            cb({
              getRepository: (entity: unknown) => {
                if (entity === Conversation) return convRepoMock;
                if (entity === Message) return msgRepoMock;
                if (entity === ConversationMember) return memRepoMock;
                return null;
              },
            }),
        ),
      };
      const realtimeMock = {
        emitToUsers: jest.fn().mockImplementation(() => {
          callOrder.push('realtime.emitToUsers');
        }),
      };

      const svc = new ConversationsService(
        convRepoMock as unknown as Repository<Conversation>,
        memRepoMock as unknown as Repository<ConversationMember>,
        idempotencyRepo as Repository<IdempotencyRecord>,
        userRepoMock as unknown as Repository<User>,
        friendsService as FriendsService,
        txMock as unknown as DataSource,
        msgRepoMock as unknown as Repository<Message>,
        undefined,
        realtimeMock as never,
      );

      return {
        svc,
        savedMessages,
        convRepoMock,
        memRepoMock,
        userRepoMock,
        memUpdateMock,
        realtimeMock,
        callOrder,
      };
    }

    const mockMember = (
      id: string,
      userId: string,
      role: ConversationMemberRole,
      fullName: string,
    ) => ({
      id,
      userId,
      role,
      joinedAt: new Date('2026-12-01T00:00:00.000Z'),
      user: {
        id: userId,
        fullName,
        avatarUrl: null,
        isOnline: true,
      },
    });

    it('cho phép thành viên thường (MEMBER) đổi tên nhóm và tạo 1 tin nhắn SYSTEM', async () => {
      const ctx = setupGroupUpdateService();
      ctx.convRepoMock.findOne.mockResolvedValue({
        id: groupId,
        type: ConversationType.GROUP,
        title: 'Nhóm Cũ',
        avatarUrl: null,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-01T00:00:00.000Z'),
      });
      ctx.memRepoMock.findOne.mockResolvedValue({
        id: 'm-1',
        conversationId: groupId,
        userId: memberUserId,
        role: ConversationMemberRole.MEMBER,
      });
      ctx.memRepoMock.find.mockImplementation(() => {
        ctx.callOrder.push('memRepo.find');
        return Promise.resolve([
          mockMember(
            'm-owner',
            ownerUserId,
            ConversationMemberRole.OWNER,
            'Trưởng Nhóm',
          ),
          mockMember(
            'm-1',
            memberUserId,
            ConversationMemberRole.MEMBER,
            'Nguyễn Minh Anh',
          ),
        ]);
      });

      const result = await ctx.svc.updateGroupTitle(memberUserId, groupId, {
        title: 'Nhóm Mới',
      });

      expect(result.title).toBe('Nhóm Mới');
      expect(ctx.convRepoMock.findOne).toHaveBeenCalledTimes(1);
      expect(ctx.callOrder[0]).toBe('memRepo.find');
      expect(ctx.callOrder.slice(1)).toEqual([
        'realtime.emitToUsers',
        'realtime.emitToUsers',
      ]);
      expect(ctx.savedMessages).toHaveLength(1);
      expect(ctx.savedMessages[0].type).toBe(MessageType.SYSTEM);
      expect(ctx.savedMessages[0].conversationScope).toBe(
        MessageConversationScope.SOCIAL,
      );
      expect(ctx.savedMessages[0].content).toBe(
        'Nguyễn Minh Anh đã đổi tên nhóm Nhóm Cũ thành Nhóm Mới',
      );
      expect(ctx.memUpdateMock).toHaveBeenCalled();
      expect(ctx.realtimeMock.emitToUsers).toHaveBeenCalledWith(
        [ownerUserId, memberUserId],
        'message.created',
        expect.objectContaining({
          type: MessageType.SYSTEM,
          content: 'Nguyễn Minh Anh đã đổi tên nhóm Nhóm Cũ thành Nhóm Mới',
        }),
      );
      expect(ctx.realtimeMock.emitToUsers).toHaveBeenCalledWith(
        [ownerUserId, memberUserId],
        'conversation.updated',
        expect.objectContaining({
          scope: MessageConversationScope.SOCIAL,
          conversationId: groupId,
          title: 'Nhóm Mới',
          avatarUrl: null,
        }),
      );
    });

    it('khi đổi đồng thời cả tên và avatar sẽ gửi 2 tin nhắn SYSTEM riêng biệt theo thứ tự', async () => {
      const ctx = setupGroupUpdateService();
      ctx.convRepoMock.findOne.mockResolvedValue({
        id: groupId,
        type: ConversationType.GROUP,
        title: 'Nhóm Cũ',
        avatarUrl: null,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-01T00:00:00.000Z'),
      });
      ctx.memRepoMock.findOne.mockResolvedValue({
        id: 'm-1',
        conversationId: groupId,
        userId: memberUserId,
        role: ConversationMemberRole.MEMBER,
      });
      ctx.memRepoMock.find.mockResolvedValue([
        mockMember(
          'm-owner',
          ownerUserId,
          ConversationMemberRole.OWNER,
          'Trưởng Nhóm',
        ),
        mockMember(
          'm-1',
          memberUserId,
          ConversationMemberRole.MEMBER,
          'Nguyễn Minh Anh',
        ),
      ]);

      await ctx.svc.updateGroupTitle(memberUserId, groupId, {
        title: 'Nhóm Đẹp',
        avatarUrl: 'https://cdn.lyora.vn/group-avatar.webp',
      });

      expect(ctx.savedMessages).toHaveLength(2);
      expect(ctx.savedMessages[0].content).toBe(
        'Nguyễn Minh Anh đã đổi tên nhóm Nhóm Cũ thành Nhóm Đẹp',
      );
      expect(ctx.savedMessages[1].content).toBe(
        'Nguyễn Minh Anh đã cập nhật ảnh đại diện nhóm',
      );
      expect(ctx.savedMessages[1].createdAt.getTime()).toBeGreaterThan(
        ctx.savedMessages[0].createdAt.getTime(),
      );
      const emitCalls = ctx.realtimeMock.emitToUsers.mock.calls as Array<
        [string[], string, unknown]
      >;
      expect(
        emitCalls.filter((call) => call[1] === 'message.created'),
      ).toHaveLength(2);
      expect(
        emitCalls.filter((call) => call[1] === 'conversation.updated'),
      ).toHaveLength(1);
    });

    it('gỡ ảnh đại diện nhóm tạo tin nhắn SYSTEM gỡ ảnh và không tạo tin nếu không thay đổi', async () => {
      const ctx = setupGroupUpdateService();
      ctx.convRepoMock.findOne.mockResolvedValue({
        id: groupId,
        type: ConversationType.GROUP,
        title: 'Nhóm A',
        avatarUrl: 'https://cdn.lyora.vn/old.webp',
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-01T00:00:00.000Z'),
      });
      ctx.memRepoMock.findOne.mockResolvedValue({
        id: 'm-1',
        conversationId: groupId,
        userId: memberUserId,
        role: ConversationMemberRole.MEMBER,
      });
      ctx.memRepoMock.find.mockResolvedValue([
        mockMember(
          'm-1',
          memberUserId,
          ConversationMemberRole.MEMBER,
          'Nguyễn Minh Anh',
        ),
      ]);

      await ctx.svc.updateGroupTitle(memberUserId, groupId, {
        avatarUrl: null,
      });
      expect(ctx.savedMessages).toHaveLength(1);
      expect(ctx.savedMessages[0].content).toBe(
        'Nguyễn Minh Anh đã gỡ ảnh đại diện nhóm',
      );

      // Không đổi gì -> không tạo thêm tin nhắn
      ctx.convRepoMock.findOne.mockResolvedValue({
        id: groupId,
        type: ConversationType.GROUP,
        title: 'Nhóm A',
        avatarUrl: null,
      });
      await ctx.svc.updateGroupTitle(memberUserId, groupId, {
        title: 'Nhóm A',
        avatarUrl: null,
      });
      expect(ctx.savedMessages).toHaveLength(1);
    });

    it('chặn người ngoài nhóm sửa tên hoặc avatar (NotFoundException)', async () => {
      const ctx = setupGroupUpdateService();
      ctx.convRepoMock.findOne.mockResolvedValue({
        id: groupId,
        type: ConversationType.GROUP,
        title: 'Nhóm Bí Mật',
        avatarUrl: null,
      });
      ctx.memRepoMock.findOne.mockResolvedValue(null);

      await expect(
        ctx.svc.updateGroupTitle('outsider-id', groupId, {
          title: 'Hack tên nhóm',
        }),
      ).rejects.toThrow(NotFoundException);
      expect(ctx.savedMessages).toHaveLength(0);
    });
  });

  describe('removeMember & banGroupMember realtime conversation.removed', () => {
    const groupId = 'group-kick-1';
    const ownerUserId = 'owner-kick-1';
    const targetUserId = 'member-kick-1';

    function setupKickService() {
      const convRepoMock = {
        findOne: jest.fn(),
        update: jest.fn().mockResolvedValue(undefined),
      };
      const memRepoMock = {
        findOne: jest.fn(),
        find: jest.fn(),
        softDelete: jest.fn().mockResolvedValue(undefined),
      };
      const userRepoMock = {
        findOne: jest.fn(),
      };
      const msgRepoMock = {
        create: jest.fn((v: Record<string, unknown>) => ({ ...v })),
        save: jest.fn((v: Record<string, unknown>) =>
          Promise.resolve({
            id: 'sys-msg-ban-1',
            createdAt: new Date('2026-12-05T03:00:00.000Z'),
            updatedAt: new Date('2026-12-05T03:00:00.000Z'),
            ...v,
          }),
        ),
        find: jest.fn().mockResolvedValue([]),
        createQueryBuilder: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          orderBy: jest.fn().mockReturnThis(),
          getRawMany: jest.fn().mockResolvedValue([]),
        }),
      };
      const banRepoMock = {
        findOne: jest.fn(),
        create: jest.fn((v: Record<string, unknown>) => ({ ...v })),
        save: jest.fn((v: Record<string, unknown>) => Promise.resolve(v)),
      };
      const realtimeMock = {
        emitToUsers: jest.fn(),
      };
      const managerMock = {
        getRepository: jest.fn((entity: unknown) => {
          if (entity === Conversation) return convRepoMock;
          if (entity === ConversationMember) return memRepoMock;
          if (entity === ConversationBan) return banRepoMock;
          return null;
        }),
        findOne: jest.fn(),
        softDelete: jest.fn().mockResolvedValue(undefined),
        update: jest.fn().mockResolvedValue(undefined),
        create: jest.fn((_entity: unknown, v: Record<string, unknown>) => ({
          ...v,
        })),
        save: jest.fn((v: unknown) => Promise.resolve(v)),
      };
      const txMock = {
        transaction: jest.fn(async (cb: (m: unknown) => Promise<unknown>) =>
          cb(managerMock),
        ),
      };

      const svc = new ConversationsService(
        convRepoMock as unknown as Repository<Conversation>,
        memRepoMock as unknown as Repository<ConversationMember>,
        {} as Repository<IdempotencyRecord>,
        userRepoMock as unknown as Repository<User>,
        {} as FriendsService,
        txMock as unknown as DataSource,
        msgRepoMock as unknown as Repository<Message>,
        undefined,
        realtimeMock as never,
        banRepoMock as unknown as Repository<ConversationBan>,
      );

      return {
        svc,
        convRepoMock,
        memRepoMock,
        userRepoMock,
        managerMock,
        realtimeMock,
      };
    }

    it('removeMember soft-delete thành viên và phát conversation.removed (KICKED) tới targetUserId', async () => {
      const ctx = setupKickService();
      const groupConv = {
        id: groupId,
        type: ConversationType.GROUP,
        title: 'Nhóm Kiểm Thử',
        avatarUrl: null,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-01T00:00:00.000Z'),
      };
      const ownerMember = {
        id: 'm-owner',
        conversationId: groupId,
        userId: ownerUserId,
        role: ConversationMemberRole.OWNER,
        joinedAt: new Date('2026-12-01T00:00:00.000Z'),
        user: {
          id: ownerUserId,
          fullName: 'Trưởng Nhóm',
          avatarUrl: null,
          isOnline: true,
        },
      };
      const targetMember = {
        id: 'm-target',
        conversationId: groupId,
        userId: targetUserId,
        role: ConversationMemberRole.MEMBER,
      };

      ctx.managerMock.findOne.mockImplementation(
        async (entity: unknown, options: { where?: { userId?: string } }) => {
          if (entity === Conversation) return groupConv;
          if (entity === ConversationMember) {
            return options?.where?.userId === ownerUserId
              ? ownerMember
              : targetMember;
          }
          return null;
        },
      );
      ctx.convRepoMock.findOne.mockResolvedValue(groupConv);
      ctx.memRepoMock.findOne.mockResolvedValue(ownerMember);
      ctx.memRepoMock.find.mockResolvedValue([ownerMember]);

      await ctx.svc.removeMember(ownerUserId, groupId, targetUserId);

      expect(ctx.managerMock.softDelete).toHaveBeenCalledWith(
        ConversationMember,
        targetMember.id,
      );
      expect(ctx.realtimeMock.emitToUsers).toHaveBeenCalledWith(
        [targetUserId],
        'conversation.removed',
        expect.objectContaining({
          scope: MessageConversationScope.SOCIAL,
          conversationId: groupId,
          conversationTitle: 'Nhóm Kiểm Thử',
          reason: 'KICKED',
          actorId: ownerUserId,
        }),
      );
    });

    it('banGroupMember phát conversation.removed (BANNED) tới targetUserId', async () => {
      const ctx = setupKickService();
      const groupConv = {
        id: groupId,
        type: ConversationType.GROUP,
        title: 'Nhóm Bảo Mật',
        avatarUrl: null,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-01T00:00:00.000Z'),
      };
      const ownerMember = {
        id: 'm-owner',
        conversationId: groupId,
        userId: ownerUserId,
        role: ConversationMemberRole.OWNER,
        joinedAt: new Date('2026-12-01T00:00:00.000Z'),
        user: {
          id: ownerUserId,
          fullName: 'Trưởng Nhóm',
          avatarUrl: null,
          isOnline: true,
        },
      };
      const targetMember = {
        id: 'm-target',
        conversationId: groupId,
        userId: targetUserId,
        role: ConversationMemberRole.MEMBER,
      };

      ctx.convRepoMock.findOne.mockResolvedValue(groupConv);
      ctx.memRepoMock.findOne.mockResolvedValue(ownerMember);
      ctx.memRepoMock.find.mockResolvedValue([ownerMember]);
      ctx.userRepoMock.findOne.mockImplementation(
        async (options: { where?: { id?: string } }) => ({
          id: options?.where?.id ?? '',
          fullName:
            options?.where?.id === ownerUserId ? 'Trưởng Nhóm' : 'Thành Viên',
          avatarUrl: null,
          role: UserRole.CLIENT,
          isOnline: false,
        }),
      );
      ctx.managerMock.findOne.mockImplementation(async (entity: unknown) => {
        if (entity === ConversationMember) return targetMember;
        if (entity === ConversationBan) return null;
        return null;
      });

      await ctx.svc.banGroupMember(ownerUserId, groupId, targetUserId, 'Spam');

      expect(ctx.managerMock.softDelete).toHaveBeenCalledWith(
        ConversationMember,
        targetMember.id,
      );
      expect(ctx.realtimeMock.emitToUsers).toHaveBeenCalledWith(
        [targetUserId],
        'conversation.removed',
        expect.objectContaining({
          scope: MessageConversationScope.SOCIAL,
          conversationId: groupId,
          conversationTitle: 'Nhóm Bảo Mật',
          reason: 'BANNED',
          actorId: ownerUserId,
        }),
      );
    });
  });

  describe('pendingJoinRequestsCount & join request realtime events', () => {
    const ownerUserId = 'owner-user-id';
    const ownedGroupId = 'group-owned-id';
    const memberGroupId = 'group-member-id';

    it('findAllPaginated trả về pendingJoinRequestsCount cho nhóm là OWNER và 0 cho nhóm chỉ là MEMBER', async () => {
      const userConvQbMock = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getQuery: jest.fn().mockReturnValue('SELECT cm.conversationId FROM cm'),
        getParameters: jest
          .fn()
          .mockReturnValue({ currentUserId: ownerUserId }),
      };
      const directOtherMembersQbMock = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      const groupMemberCountsQbMock = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([
          { conversationId: ownedGroupId, count: '4' },
          { conversationId: memberGroupId, count: '3' },
        ]),
      };
      const joinRequestCountsQbMock = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        getRawMany: jest
          .fn()
          .mockResolvedValue([{ conversationId: ownedGroupId, count: '3' }]),
      };

      const ownedConv = {
        id: ownedGroupId,
        type: ConversationType.GROUP,
        title: 'Nhóm Tôi Quản Lý',
        avatarUrl: null,
        requireJoinApproval: true,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-02T00:00:00.000Z'),
      } as Conversation;
      const memberConv = {
        id: memberGroupId,
        type: ConversationType.GROUP,
        title: 'Nhóm Tôi Tham Gia',
        avatarUrl: null,
        requireJoinApproval: true,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-01T12:00:00.000Z'),
      } as Conversation;

      const mainQbMock = {
        where: jest.fn().mockReturnThis(),
        setParameters: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(2),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([ownedConv, memberConv]),
      };

      const convRepoMock = {
        createQueryBuilder: jest.fn().mockReturnValue(mainQbMock),
      };
      const memRepoMock = {
        createQueryBuilder: jest
          .fn()
          .mockReturnValueOnce(userConvQbMock)
          .mockReturnValueOnce(directOtherMembersQbMock)
          .mockReturnValueOnce(groupMemberCountsQbMock),
        find: jest.fn().mockResolvedValue([{ conversationId: ownedGroupId }]),
      };
      const joinRequestRepoMock = {
        createQueryBuilder: jest.fn().mockReturnValue(joinRequestCountsQbMock),
      };

      const svc = new ConversationsService(
        convRepoMock as unknown as Repository<Conversation>,
        memRepoMock as unknown as Repository<ConversationMember>,
        {} as Repository<IdempotencyRecord>,
        {} as Repository<User>,
        {} as FriendsService,
        {} as DataSource,
        undefined,
        undefined,
        undefined,
        undefined,
        joinRequestRepoMock as never,
      );

      const result = await svc.findAllPaginated(ownerUserId, {
        page: 1,
        limit: 20,
      });

      expect(result.items).toHaveLength(2);
      expect(result.items[0].id).toBe(ownedGroupId);
      expect(result.items[0].pendingJoinRequestsCount).toBe(3);
      expect(result.items[1].id).toBe(memberGroupId);
      expect(result.items[1].pendingJoinRequestsCount).toBe(0);
    });

    it('approveJoinRequest và rejectJoinRequest phát conversation.join_request.updated tới currentUserId', async () => {
      const groupConv = {
        id: ownedGroupId,
        type: ConversationType.GROUP,
        title: 'Nhóm Kiểm Duyệt',
        avatarUrl: null,
        requireJoinApproval: true,
      } as Conversation;
      const ownerMember = {
        id: 'm-owner',
        conversationId: ownedGroupId,
        userId: ownerUserId,
        role: ConversationMemberRole.OWNER,
      } as ConversationMember;

      const convRepoMock = {
        findOne: jest.fn().mockResolvedValue(groupConv),
      };
      const memRepoMock = {
        findOne: jest.fn().mockResolvedValue(ownerMember),
        find: jest.fn().mockResolvedValue([{ userId: 'target-user-id' }]),
      };
      const joinRequestRepoMock = {
        findOne: jest.fn(),
        save: jest.fn().mockImplementation((x: unknown) => Promise.resolve(x)),
      };
      const realtimeMock = {
        emitToUsers: jest.fn(),
      };

      const svc = new ConversationsService(
        convRepoMock as unknown as Repository<Conversation>,
        memRepoMock as unknown as Repository<ConversationMember>,
        {} as Repository<IdempotencyRecord>,
        {} as Repository<User>,
        {} as FriendsService,
        {} as DataSource,
        undefined,
        undefined,
        realtimeMock as never,
        undefined,
        joinRequestRepoMock as never,
      );

      joinRequestRepoMock.findOne.mockResolvedValueOnce({
        id: 'req-approve-1',
        conversationId: ownedGroupId,
        targetUserId: 'target-user-id',
        status: 'PENDING_APPROVAL',
      });
      await svc.approveJoinRequest(ownerUserId, ownedGroupId, 'req-approve-1');
      expect(realtimeMock.emitToUsers).toHaveBeenCalledWith(
        [ownerUserId],
        'conversation.join_request.updated',
        { conversationId: ownedGroupId, requestId: 'req-approve-1' },
      );

      realtimeMock.emitToUsers.mockClear();
      joinRequestRepoMock.findOne.mockResolvedValueOnce({
        id: 'req-reject-1',
        conversationId: ownedGroupId,
        targetUserId: 'other-user-id',
        status: 'PENDING_APPROVAL',
      });
      await svc.rejectJoinRequest(ownerUserId, ownedGroupId, 'req-reject-1');
      expect(realtimeMock.emitToUsers).toHaveBeenCalledWith(
        [ownerUserId],
        'conversation.join_request.updated',
        { conversationId: ownedGroupId, requestId: 'req-reject-1' },
      );
    });
  });
});
