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
});
