import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { UserRole } from '../../common/enums/role.enum';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import {
  Notification,
  NotificationType,
} from '../notifications/entities/notification.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { PostAppeal } from '../posts/entities/post-appeal.entity';
import { Message } from '../messages/entities/message.entity';
import {
  MessageConversationScope,
  MessageType,
} from '../messages/enums/message.enums';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { User } from '../users/entities/user.entity';
import { SupportConversationMember } from './entities/support-conversation-member.entity';
import { SupportConversation } from './entities/support-conversation.entity';
import { SupportRequestHistory } from './entities/support-request-history.entity';
import { SupportRequest } from './entities/support-request.entity';
import {
  SupportConversationMemberRole,
  SupportConversationStatus,
  SupportConversationType,
  SupportHistoryAction,
  SupportRelatedEntityType,
  SupportRequestCategory,
  SupportRequestStatus,
} from './enums/support.enums';
import { SupportService } from './support.service';

function makeQueryBuilderMock(overrides: Record<string, jest.Mock> = {}) {
  const qb: Record<string, jest.Mock> = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    setParameters: jest.fn().mockReturnThis(),
    setLock: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(null),
    getMany: jest.fn().mockResolvedValue([]),
    getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    getRawOne: jest.fn().mockResolvedValue({}),
    ...overrides,
  };
  return qb;
}

describe('SupportService', () => {
  const clientUser: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'client@lyora.test',
    role: UserRole.CLIENT,
  };
  const otherClientUser: AuthenticatedUser = {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'other-client@lyora.test',
    role: UserRole.CLIENT,
  };
  const adminA: AuthenticatedUser = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    email: 'admin-a@lyora.test',
    role: UserRole.ADMIN,
  };
  const adminB: AuthenticatedUser = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    email: 'admin-b@lyora.test',
    role: UserRole.ADMIN,
  };
  const adminC: AuthenticatedUser = {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    email: 'admin-c@lyora.test',
    role: UserRole.ADMIN,
  };

  let service: SupportService;
  let supportRequestRepo: Record<string, jest.Mock>;
  let supportConvRepo: Record<string, jest.Mock>;
  let supportMemberRepo: Record<string, jest.Mock>;
  let supportHistoryRepo: Record<string, jest.Mock>;
  let userRepo: Record<string, jest.Mock>;
  let postAppealRepo: Record<string, jest.Mock>;
  let notificationsService: { createSupportNotice: jest.Mock };
  let txManager: { getRepository: jest.Mock };
  let dataSource: { transaction: jest.Mock };

  const clientEntity = {
    id: clientUser.id,
    fullName: 'Nguyễn Minh Anh',
    email: clientUser.email,
    avatarUrl: null,
    role: UserRole.CLIENT,
    isActive: true,
    isOnline: true,
  } as User;

  const adminAEntity = {
    id: adminA.id,
    fullName: 'Quản trị viên A',
    email: adminA.email,
    avatarUrl: null,
    role: UserRole.ADMIN,
    isActive: true,
    isOnline: true,
  } as User;

  const adminBEntity = {
    id: adminB.id,
    fullName: 'Quản trị viên B',
    email: adminB.email,
    avatarUrl: null,
    role: UserRole.ADMIN,
    isActive: true,
    isOnline: false,
  } as User;

  const adminCEntity = {
    id: adminC.id,
    fullName: 'Quản trị viên C',
    email: adminC.email,
    avatarUrl: null,
    role: UserRole.ADMIN,
    isActive: true,
    isOnline: true,
  } as User;

  beforeEach(() => {
    supportRequestRepo = {
      create: jest.fn((data: Partial<SupportRequest>) => data),
      save: jest.fn((data: Partial<SupportRequest>) =>
        Promise.resolve({
          id: 'req-1',
          createdAt: new Date('2026-12-03T01:00:00.000Z'),
          updatedAt: new Date('2026-12-03T01:00:00.000Z'),
          ...data,
        }),
      ),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      createQueryBuilder: jest.fn(() => makeQueryBuilderMock()),
    };

    supportConvRepo = {
      create: jest.fn((data: Partial<SupportConversation>) => data),
      save: jest.fn((data: Partial<SupportConversation>) =>
        Promise.resolve({
          id: 'conv-1',
          createdAt: new Date('2026-12-03T01:05:00.000Z'),
          updatedAt: new Date('2026-12-03T01:05:00.000Z'),
          ...data,
        }),
      ),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      softDelete: jest.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: jest.fn(() => makeQueryBuilderMock()),
    };

    supportMemberRepo = {
      create: jest.fn((data: Partial<SupportConversationMember>) => data),
      save: jest.fn((data: unknown) => Promise.resolve(data)),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
    };

    supportHistoryRepo = {
      create: jest.fn((data: Partial<SupportRequestHistory>) => data),
      save: jest.fn((data: Partial<SupportRequestHistory>) =>
        Promise.resolve({
          id: 'hist-1',
          createdAt: new Date('2026-12-03T01:00:00.000Z'),
          ...data,
        }),
      ),
      find: jest.fn().mockResolvedValue([]),
    };

    userRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      createQueryBuilder: jest.fn(() => makeQueryBuilderMock()),
    };

    postAppealRepo = {
      findOne: jest.fn().mockResolvedValue(null),
    };

    notificationsService = {
      createSupportNotice: jest.fn().mockResolvedValue({}),
    };

    txManager = {
      getRepository: jest.fn((entity: unknown) => {
        if (entity === SupportRequest) return supportRequestRepo;
        if (entity === SupportConversation) return supportConvRepo;
        if (entity === SupportConversationMember) return supportMemberRepo;
        if (entity === SupportRequestHistory) return supportHistoryRepo;
        if (entity === User) return userRepo;
        return null;
      }),
    };

    dataSource = {
      transaction: jest.fn(
        async <T>(cb: (manager: typeof txManager) => Promise<T>) =>
          cb(txManager),
      ),
    };

    service = new SupportService(
      supportRequestRepo as unknown as Repository<SupportRequest>,
      supportConvRepo as unknown as Repository<SupportConversation>,
      supportMemberRepo as unknown as Repository<SupportConversationMember>,
      supportHistoryRepo as unknown as Repository<SupportRequestHistory>,
      userRepo as unknown as Repository<User>,
      postAppealRepo as unknown as Repository<PostAppeal>,
      notificationsService as unknown as NotificationsService,
      dataSource as unknown as DataSource,
    );
  });

  describe('Client workflows', () => {
    it('tạo yêu cầu hỗ trợ mới, lưu lịch sử CREATED và thông báo tới toàn bộ admin hoạt động', async () => {
      userRepo.findOne.mockResolvedValueOnce(clientEntity);
      userRepo.find
        .mockResolvedValueOnce([adminAEntity, adminBEntity])
        .mockResolvedValueOnce([clientEntity]);

      const result = await service.createSupportRequest(clientUser, {
        title: '  Không thể cập nhật ảnh đại diện  ',
        description: '  Hệ thống báo lỗi khi tải ảnh lên.  ',
        category: SupportRequestCategory.TECHNICAL_ISSUE,
      });

      expect(result.status).toBe(SupportRequestStatus.PENDING);
      expect(result.title).toBe('Không thể cập nhật ảnh đại diện');
      expect(supportHistoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          action: SupportHistoryAction.CREATED,
          actorId: clientUser.id,
        }),
      );
      expect(notificationsService.createSupportNotice).toHaveBeenCalledTimes(2);
      expect(notificationsService.createSupportNotice).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientId: adminA.id,
          actorId: clientUser.id,
          type: NotificationType.SUPPORT_REQUEST_CREATED,
          targetPath: '/admin/support?requestId=req-1',
        }),
      );
    });

    it('chặn client xem chi tiết yêu cầu của client khác', async () => {
      supportRequestRepo.findOne.mockResolvedValueOnce({
        id: 'req-1',
        clientId: clientUser.id,
        status: SupportRequestStatus.PENDING,
      });

      await expect(
        service.findClientRequestDetail(otherClientUser, 'req-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('chặn client truy cập hội thoại ADMIN_DIRECT hoặc hội thoại không phải thành viên', async () => {
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-direct',
        type: SupportConversationType.ADMIN_DIRECT,
      });

      await expect(
        service.findClientConversationDetail(clientUser, 'conv-direct'),
      ).rejects.toThrow(ForbiddenException);

      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-support',
        type: SupportConversationType.SUPPORT,
      });
      supportMemberRepo.findOne.mockResolvedValueOnce(null);

      await expect(
        service.findClientConversationDetail(otherClientUser, 'conv-support'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('lọc danh sách hội thoại của client và loại trừ ADMIN_DIRECT', async () => {
      const qb = makeQueryBuilderMock({
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      });
      supportConvRepo.createQueryBuilder.mockReturnValueOnce(qb);

      const res = await service.findClientConversations(clientUser, {
        page: 1,
        limit: 10,
      });

      expect(qb.innerJoin).toHaveBeenCalledWith(
        SupportConversationMember,
        'my_member',
        'my_member.conversationId = conv.id AND my_member.userId = :userId AND my_member.isActive = true AND my_member.deletedAt IS NULL',
        { userId: clientUser.id },
      );
      expect(qb.where).toHaveBeenCalledWith(
        'conv.type IN (:...clientAllowedTypes)',
        {
          clientAllowedTypes: [
            SupportConversationType.SUPPORT,
            SupportConversationType.ADMIN_OUTREACH,
          ],
        },
      );
      expect(res.items).toEqual([]);
      expect(res.meta.totalItems).toBe(0);
    });

    it('chặn client truy cập hội thoại ADMIN_GROUP', async () => {
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-admin-group',
        type: SupportConversationType.ADMIN_GROUP,
      });

      await expect(
        service.findClientConversationDetail(clientUser, 'conv-admin-group'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Admin request queue, accept & status workflows', () => {
    it('trả về pendingCount và thống kê yêu cầu hỗ trợ chính xác', async () => {
      const qb = makeQueryBuilderMock({
        getRawOne: jest.fn().mockResolvedValue({
          total: '12',
          pending: '4',
          inProgress: '5',
          resolved: '2',
          closed: '1',
          assignedToMe: '3',
        }),
      });
      supportRequestRepo.createQueryBuilder.mockReturnValueOnce(qb);

      const res = await service.getAdminPendingCount(adminA);

      expect(res).toEqual({
        pendingCount: 4,
        stats: {
          total: 12,
          pending: 4,
          inProgress: 5,
          resolved: 2,
          closed: 1,
          assignedToMe: 3,
        },
      });
    });

    it('tiếp nhận yêu cầu với pessimistic_write lock, tạo hội thoại SUPPORT và thông báo cho client', async () => {
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      const lockedRequest = {
        id: 'req-1',
        clientId: clientUser.id,
        title: 'Khôi phục tài khoản',
        description: 'Nhờ hỗ trợ kiểm tra',
        category: SupportRequestCategory.ACCOUNT_SUPPORT,
        status: SupportRequestStatus.PENDING,
        primaryAdminId: null,
        conversationId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as SupportRequest;

      const lockQb = makeQueryBuilderMock({
        getOne: jest.fn().mockResolvedValue(lockedRequest),
      });
      supportRequestRepo.createQueryBuilder.mockReturnValueOnce(lockQb);
      supportConvRepo.findOne.mockResolvedValueOnce(null);
      supportMemberRepo.findOne.mockResolvedValue(null);
      supportConvRepo.find.mockResolvedValueOnce([
        {
          id: 'conv-1',
          type: SupportConversationType.SUPPORT,
          subject: 'Khôi phục tài khoản',
          status: SupportConversationStatus.ACTIVE,
        },
      ]);
      userRepo.find.mockResolvedValue([clientEntity, adminAEntity]);

      const result = await service.acceptSupportRequest(adminA, 'req-1');

      expect(lockQb.setLock).toHaveBeenCalledWith('pessimistic_write');
      expect(result.status).toBe(SupportRequestStatus.IN_PROGRESS);
      expect(result.primaryAdminId).toBe(adminA.id);
      expect(result.conversationId).toBe('conv-1');
      expect(supportMemberRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: clientUser.id,
          memberRole: SupportConversationMemberRole.CLIENT,
        }),
      );
      expect(supportMemberRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: adminA.id,
          memberRole: SupportConversationMemberRole.PRIMARY_ADMIN,
        }),
      );
      expect(notificationsService.createSupportNotice).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientId: clientUser.id,
          actorId: adminA.id,
          type: NotificationType.SUPPORT_REQUEST_ACCEPTED,
          targetPath: '/messages?tab=support&conversationId=conv-1',
        }),
      );
    });

    it('tái sử dụng và tự động mở khóa hội thoại chung khi admin tiếp nhận yêu cầu mới từ cùng client', async () => {
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      const secondRequest = {
        id: 'req-2',
        clientId: clientUser.id,
        title: 'Thắc mắc bảo mật lần 2',
        description: 'Chi tiết lần 2',
        category: SupportRequestCategory.ACCOUNT_SUPPORT,
        status: SupportRequestStatus.PENDING,
        primaryAdminId: null,
        conversationId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as SupportRequest;

      const existingClosedConv = {
        id: 'conv-shared',
        type: SupportConversationType.SUPPORT,
        subject: 'Yêu cầu trước đó',
        status: SupportConversationStatus.CLOSED,
        clientId: clientUser.id,
        primaryAdminId: adminA.id,
        closedAt: new Date('2026-12-01T00:00:00.000Z'),
      } as SupportConversation;

      supportRequestRepo.createQueryBuilder.mockReturnValueOnce(
        makeQueryBuilderMock({
          getOne: jest.fn().mockResolvedValue(secondRequest),
        }),
      );
      supportConvRepo.findOne.mockResolvedValueOnce(existingClosedConv);
      supportConvRepo.save.mockResolvedValueOnce({
        ...existingClosedConv,
        status: SupportConversationStatus.ACTIVE,
        closedAt: null,
      });
      supportMemberRepo.findOne
        .mockResolvedValueOnce({
          id: 'm-client',
          conversationId: 'conv-shared',
          userId: clientUser.id,
          memberRole: SupportConversationMemberRole.CLIENT,
          isActive: true,
        })
        .mockResolvedValueOnce({
          id: 'm-admin',
          conversationId: 'conv-shared',
          userId: adminA.id,
          memberRole: SupportConversationMemberRole.PRIMARY_ADMIN,
          isActive: true,
        });
      supportConvRepo.find.mockResolvedValueOnce([
        {
          ...existingClosedConv,
          status: SupportConversationStatus.ACTIVE,
          closedAt: null,
        },
      ]);
      userRepo.find.mockResolvedValue([clientEntity, adminAEntity]);

      const result = await service.acceptSupportRequest(adminA, 'req-2');

      expect(result.conversationId).toBe('conv-shared');
      expect(supportConvRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'conv-shared',
          status: SupportConversationStatus.ACTIVE,
          closedAt: null,
        }),
      );
      expect(supportHistoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          action: SupportHistoryAction.CONVERSATION_UNLOCKED,
          conversationId: 'conv-shared',
        }),
      );
    });

    it('từ chối tiếp nhận lần 2 khi yêu cầu đã được admin khác tiếp nhận (ConflictException)', async () => {
      userRepo.findOne.mockResolvedValueOnce(adminBEntity);
      const alreadyAcceptedRequest = {
        id: 'req-1',
        clientId: clientUser.id,
        status: SupportRequestStatus.IN_PROGRESS,
        primaryAdminId: adminA.id,
      };
      const lockQb = makeQueryBuilderMock({
        getOne: jest.fn().mockResolvedValue(alreadyAcceptedRequest),
      });
      supportRequestRepo.createQueryBuilder.mockReturnValueOnce(lockQb);

      await expect(
        service.acceptSupportRequest(adminB, 'req-1'),
      ).rejects.toThrow(ConflictException);
    });

    it('cập nhật trạng thái IN_PROGRESS -> CLOSED và đồng bộ đóng hội thoại liên kết', async () => {
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      const activeRequest = {
        id: 'req-1',
        clientId: clientUser.id,
        title: 'Lỗi đăng bài',
        description: 'Chi tiết',
        category: SupportRequestCategory.TECHNICAL_ISSUE,
        status: SupportRequestStatus.IN_PROGRESS,
        primaryAdminId: adminA.id,
        conversationId: 'conv-1',
        createdAt: new Date(),
        updatedAt: new Date(),
      } as SupportRequest;

      const lockQb = makeQueryBuilderMock({
        getOne: jest.fn().mockResolvedValue(activeRequest),
      });
      supportRequestRepo.createQueryBuilder.mockReturnValueOnce(lockQb);
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-1',
        type: SupportConversationType.SUPPORT,
        status: SupportConversationStatus.ACTIVE,
      });
      supportRequestRepo.find.mockResolvedValueOnce([
        {
          ...activeRequest,
          status: SupportRequestStatus.CLOSED,
        },
      ]);

      const res = await service.updateSupportRequestStatus(adminA, 'req-1', {
        status: SupportRequestStatus.CLOSED,
        note: 'Đã xử lý xong',
      });

      expect(res.status).toBe(SupportRequestStatus.CLOSED);
      expect(supportConvRepo.update).toHaveBeenCalledWith(
        'conv-1',
        expect.objectContaining({
          status: SupportConversationStatus.CLOSED,
        }),
      );
      expect(supportHistoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          action: SupportHistoryAction.STATUS_CHANGED,
          metadata: {
            fromStatus: SupportRequestStatus.IN_PROGRESS,
            toStatus: SupportRequestStatus.CLOSED,
            note: 'Đã xử lý xong',
          },
        }),
      );
      expect(supportHistoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          action: SupportHistoryAction.CONVERSATION_LOCKED,
          conversationId: 'conv-1',
        }),
      );
    });

    it('tự động khóa khi yêu cầu cuối cùng chuyển sang RESOLVED, giữ mở nếu còn yêu cầu IN_PROGRESS, và mở khóa lại khi RESOLVED -> IN_PROGRESS', async () => {
      // 1. Keep unlocked if another request is still IN_PROGRESS
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      const req1 = {
        id: 'req-1',
        clientId: clientUser.id,
        title: 'Yêu cầu 1',
        description: 'Chi tiết',
        category: SupportRequestCategory.TECHNICAL_ISSUE,
        status: SupportRequestStatus.IN_PROGRESS,
        primaryAdminId: adminA.id,
        conversationId: 'conv-shared',
        createdAt: new Date(),
        updatedAt: new Date(),
      } as SupportRequest;
      supportRequestRepo.createQueryBuilder.mockReturnValueOnce(
        makeQueryBuilderMock({ getOne: jest.fn().mockResolvedValue(req1) }),
      );
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-shared',
        type: SupportConversationType.SUPPORT,
        status: SupportConversationStatus.ACTIVE,
      });
      supportRequestRepo.find.mockResolvedValueOnce([
        { ...req1, status: SupportRequestStatus.RESOLVED },
        { id: 'req-2', status: SupportRequestStatus.IN_PROGRESS },
      ]);

      await service.updateSupportRequestStatus(adminA, 'req-1', {
        status: SupportRequestStatus.RESOLVED,
      });
      expect(supportConvRepo.update).not.toHaveBeenCalled();

      // 2. Reopen RESOLVED -> IN_PROGRESS unlocks CLOSED conversation
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      const resolvedReq = {
        ...req1,
        status: SupportRequestStatus.RESOLVED,
      } as SupportRequest;
      supportRequestRepo.createQueryBuilder.mockReturnValueOnce(
        makeQueryBuilderMock({
          getOne: jest.fn().mockResolvedValue(resolvedReq),
        }),
      );
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-shared',
        type: SupportConversationType.SUPPORT,
        status: SupportConversationStatus.CLOSED,
      });
      supportRequestRepo.find.mockResolvedValueOnce([
        { ...resolvedReq, status: SupportRequestStatus.IN_PROGRESS },
      ]);

      await service.updateSupportRequestStatus(adminA, 'req-1', {
        status: SupportRequestStatus.IN_PROGRESS,
      });
      expect(supportConvRepo.update).toHaveBeenCalledWith('conv-shared', {
        status: SupportConversationStatus.ACTIVE,
        closedAt: null,
      });
      expect(supportHistoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          action: SupportHistoryAction.CONVERSATION_UNLOCKED,
          conversationId: 'conv-shared',
        }),
      );
    });

    it('chặn cập nhật trạng thái nếu yêu cầu vẫn đang PENDING hoặc admin không tham gia xử lý', async () => {
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      supportRequestRepo.createQueryBuilder.mockReturnValueOnce(
        makeQueryBuilderMock({
          getOne: jest.fn().mockResolvedValue({
            id: 'req-pending',
            status: SupportRequestStatus.PENDING,
            primaryAdminId: null,
          }),
        }),
      );

      await expect(
        service.updateSupportRequestStatus(adminA, 'req-pending', {
          status: SupportRequestStatus.RESOLVED,
        }),
      ).rejects.toThrow(BadRequestException);

      userRepo.findOne.mockResolvedValueOnce(adminBEntity);
      supportRequestRepo.createQueryBuilder.mockReturnValueOnce(
        makeQueryBuilderMock({
          getOne: jest.fn().mockResolvedValue({
            id: 'req-other',
            status: SupportRequestStatus.IN_PROGRESS,
            primaryAdminId: adminA.id,
            conversationId: 'conv-1',
          }),
        }),
      );
      supportMemberRepo.findOne.mockResolvedValueOnce(null);

      await expect(
        service.updateSupportRequestStatus(adminB, 'req-other', {
          status: SupportRequestStatus.RESOLVED,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Admin conversations, collaborator & outreach workflows', () => {
    it('tìm kiếm admin loại trừ thành viên hội thoại bằng alias admin_user và NOT IN', async () => {
      const qb = makeQueryBuilderMock({
        getMany: jest.fn().mockResolvedValue([adminBEntity]),
      });
      userRepo.createQueryBuilder.mockReturnValueOnce(qb);
      supportMemberRepo.find.mockResolvedValueOnce([{ userId: adminA.id }]);

      const result = await service.searchAdmins(adminA, {
        search: 'Quản trị',
        excludeConversationId: 'conv-1',
        limit: 10,
      });

      expect(userRepo.createQueryBuilder).toHaveBeenCalledWith('admin_user');
      expect(supportMemberRepo.find).toHaveBeenCalledWith({
        where: { conversationId: 'conv-1', isActive: true },
        select: ['userId'],
      });
      expect(qb.where).toHaveBeenCalledWith(
        'admin_user.role IN (:...adminRoles)',
        {
          adminRoles: [UserRole.ADMIN, UserRole.SUPER_ADMIN],
        },
      );
      expect(qb.andWhere).toHaveBeenCalledWith('admin_user.isActive = true');
      expect(qb.andWhere).toHaveBeenCalledWith(
        '(admin_user.fullName ILIKE :kw OR admin_user.email ILIKE :kw)',
        { kw: '%Quản trị%' },
      );
      expect(qb.andWhere).toHaveBeenCalledWith(
        'admin_user.id NOT IN (:...excludedIds)',
        { excludedIds: [adminA.id] },
      );
      expect(qb.orderBy).toHaveBeenCalledWith('admin_user.fullName', 'ASC');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe(adminB.id);
    });

    it('lọc danh sách hội thoại của admin theo thành viên đang hoạt động với SupportConversationMember', async () => {
      const qb = makeQueryBuilderMock({
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      });
      supportConvRepo.createQueryBuilder.mockReturnValueOnce(qb);

      const res = await service.findAdminConversations(adminA, {
        page: 1,
        limit: 10,
      });

      expect(qb.innerJoin).toHaveBeenCalledWith(
        SupportConversationMember,
        'my_member',
        'my_member.conversationId = conv.id AND my_member.userId = :adminId AND my_member.isActive = true AND my_member.deletedAt IS NULL',
        { adminId: adminA.id },
      );
      expect(res.items).toEqual([]);
      expect(res.meta.totalItems).toBe(0);
    });

    it('chặn admin không phải thành viên đọc chi tiết ADMIN_DIRECT hoặc hội thoại chưa được gán', async () => {
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-direct-ab',
        type: SupportConversationType.ADMIN_DIRECT,
      });
      supportMemberRepo.findOne.mockResolvedValueOnce(null);

      await expect(
        service.findAdminConversationDetail(adminC, 'conv-direct-ab'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('tạo hoặc lấy lại hội thoại ADMIN_DIRECT idempotent khi trùng cặp hoặc race 23505', async () => {
      await expect(
        service.createOrGetAdminDirectConversation(adminA, {
          targetAdminId: adminA.id,
        }),
      ).rejects.toThrow(BadRequestException);

      userRepo.findOne
        .mockResolvedValueOnce(adminAEntity)
        .mockResolvedValueOnce(adminBEntity);
      const existingDirect = {
        id: 'conv-direct-1',
        type: SupportConversationType.ADMIN_DIRECT,
        subject: 'Trao đổi nội bộ',
        status: SupportConversationStatus.ACTIVE,
        directPairKey: `${adminA.id}:${adminB.id}`,
        primaryAdminId: adminA.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as SupportConversation;

      // Simulate race condition: initial findOne returns null, transaction throws PG 23505, fallback findOne returns existingDirect
      supportConvRepo.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(existingDirect);
      dataSource.transaction.mockRejectedValueOnce({ code: '23505' });

      const result = await service.createOrGetAdminDirectConversation(adminA, {
        targetAdminId: adminB.id,
      });

      expect(result.id).toBe('conv-direct-1');
      expect(result.type).toBe(SupportConversationType.ADMIN_DIRECT);
    });

    it('thêm cộng tác viên admin giữ nguyên primaryAdminId và thông báo cho cả admin mới lẫn client', async () => {
      userRepo.findOne
        .mockResolvedValueOnce(adminAEntity)
        .mockResolvedValueOnce(adminBEntity);

      const supportConv = {
        id: 'conv-1',
        type: SupportConversationType.SUPPORT,
        subject: 'Hỗ trợ khôi phục bài viết',
        status: SupportConversationStatus.ACTIVE,
        clientId: clientUser.id,
        primaryAdminId: adminA.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as SupportConversation;

      supportConvRepo.findOne.mockResolvedValueOnce(supportConv);
      supportMemberRepo.findOne
        .mockResolvedValueOnce({
          id: 'mem-a',
          conversationId: 'conv-1',
          userId: adminA.id,
          isActive: true,
        })
        .mockResolvedValueOnce(null);
      supportRequestRepo.findOne
        .mockResolvedValueOnce({ id: 'req-1', conversationId: 'conv-1' })
        .mockResolvedValueOnce({ id: 'req-1', conversationId: 'conv-1' });

      const result = await service.addAdminCollaborator(adminA, 'conv-1', {
        adminId: adminB.id,
      });

      expect(result.primaryAdminId).toBe(adminA.id);
      expect(supportMemberRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 'conv-1',
          userId: adminB.id,
          memberRole: SupportConversationMemberRole.ADMIN_COLLABORATOR,
          addedBy: adminA.id,
          isActive: true,
        }),
      );
      expect(notificationsService.createSupportNotice).toHaveBeenCalledTimes(2);
      expect(notificationsService.createSupportNotice).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientId: adminB.id,
          type: NotificationType.SUPPORT_ADMIN_ASSIGNED,
        }),
      );
      expect(notificationsService.createSupportNotice).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientId: clientUser.id,
          type: NotificationType.SUPPORT_ADMIN_ADDED,
        }),
      );
    });

    it('từ chối thêm CLIENT hoặc trùng thành viên vào hội thoại hỗ trợ', async () => {
      userRepo.findOne
        .mockResolvedValueOnce(adminAEntity)
        .mockResolvedValueOnce(clientEntity);

      await expect(
        service.addAdminCollaborator(adminA, 'conv-1', {
          adminId: clientUser.id,
        }),
      ).rejects.toThrow(BadRequestException);

      userRepo.findOne
        .mockResolvedValueOnce(adminAEntity)
        .mockResolvedValueOnce(adminBEntity);
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-1',
        type: SupportConversationType.SUPPORT,
        status: SupportConversationStatus.ACTIVE,
      });
      supportMemberRepo.findOne
        .mockResolvedValueOnce({
          id: 'mem-a',
          userId: adminA.id,
          isActive: true,
        })
        .mockResolvedValueOnce({
          id: 'mem-b',
          userId: adminB.id,
          isActive: true,
        });

      await expect(
        service.addAdminCollaborator(adminA, 'conv-1', {
          adminId: adminB.id,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('khởi tạo ADMIN_OUTREACH cho post appeal mới và xử lý idempotent khi đã tồn tại hoặc gặp 23505', async () => {
      userRepo.findOne
        .mockResolvedValueOnce(adminAEntity)
        .mockResolvedValueOnce(clientEntity);
      postAppealRepo.findOne.mockResolvedValueOnce({
        id: 'appeal-1',
        postId: 'post-1',
        appellantId: clientUser.id,
        reasonCategory: 'Không vi phạm tiêu chuẩn',
      });
      supportConvRepo.findOne.mockResolvedValueOnce(null);

      const createdOutreach = await service.initiatePostAppealOutreach(
        adminA,
        'appeal-1',
      );

      expect(createdOutreach.type).toBe(SupportConversationType.ADMIN_OUTREACH);
      expect(createdOutreach.relatedEntityType).toBe(
        SupportRelatedEntityType.POST_APPEAL,
      );
      expect(createdOutreach.relatedEntityId).toBe('appeal-1');
      expect(notificationsService.createSupportNotice).toHaveBeenCalledTimes(1);
      expect(notificationsService.createSupportNotice).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientId: clientUser.id,
          actorId: adminA.id,
          type: NotificationType.SUPPORT_OUTREACH_INITIATED,
          targetPath: '/messages?tab=support&conversationId=conv-1',
        }),
      );

      // Second call hits unique violation (concurrent race) -> returns existing without duplicate notice
      notificationsService.createSupportNotice.mockClear();
      userRepo.findOne
        .mockResolvedValueOnce(adminBEntity)
        .mockResolvedValueOnce(clientEntity);
      postAppealRepo.findOne.mockResolvedValueOnce({
        id: 'appeal-1',
        postId: 'post-1',
        appellantId: clientUser.id,
        reasonCategory: 'Không vi phạm tiêu chuẩn',
      });
      supportConvRepo.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 'conv-1',
          type: SupportConversationType.ADMIN_OUTREACH,
          subject: 'Trao đổi khiếu nại bài viết: Không vi phạm tiêu chuẩn',
          status: SupportConversationStatus.ACTIVE,
          relatedEntityType: SupportRelatedEntityType.POST_APPEAL,
          relatedEntityId: 'appeal-1',
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      dataSource.transaction.mockRejectedValueOnce({
        driverError: { code: '23505' },
      });

      const idempotentOutreach = await service.initiatePostAppealOutreach(
        adminB,
        'appeal-1',
      );
      expect(idempotentOutreach.id).toBe('conv-1');
      expect(notificationsService.createSupportNotice).not.toHaveBeenCalled();
    });

    it('trả về NotFoundException khi post appeal không tồn tại', async () => {
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      postAppealRepo.findOne.mockResolvedValueOnce(null);

      await expect(
        service.initiatePostAppealOutreach(adminA, 'missing-appeal'),
      ).rejects.toThrow(NotFoundException);
    });

    it('cho phép primary admin xóa admin cộng tác viên khỏi yêu cầu/hội thoại hỗ trợ và chặn admin không phải phụ trách chính', async () => {
      // Non-primary admin cannot remove collaborator
      userRepo.findOne
        .mockResolvedValueOnce(adminBEntity)
        .mockResolvedValueOnce(adminCEntity);
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-1',
        type: SupportConversationType.SUPPORT,
        primaryAdminId: adminA.id,
      });

      await expect(
        service.removeAdminCollaborator(adminB, 'conv-1', adminC.id),
      ).rejects.toThrow(ForbiddenException);

      // Primary admin removes collaborator cleanly
      userRepo.findOne
        .mockResolvedValueOnce(adminAEntity)
        .mockResolvedValueOnce(adminBEntity);
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-1',
        type: SupportConversationType.SUPPORT,
        subject: 'Hỗ trợ tài khoản',
        status: SupportConversationStatus.ACTIVE,
        clientId: clientUser.id,
        primaryAdminId: adminA.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      supportMemberRepo.findOne.mockResolvedValueOnce({
        id: 'mem-b',
        conversationId: 'conv-1',
        userId: adminB.id,
        memberRole: SupportConversationMemberRole.ADMIN_COLLABORATOR,
        isActive: true,
      });
      supportRequestRepo.findOne.mockResolvedValueOnce({
        id: 'req-1',
        conversationId: 'conv-1',
      });

      await service.removeAdminCollaborator(adminA, 'conv-1', adminB.id);

      expect(supportMemberRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'mem-b',
          isActive: false,
        }),
      );
      expect(supportHistoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          action: SupportHistoryAction.ADMIN_REMOVED,
          conversationId: 'conv-1',
        }),
      );
      expect(notificationsService.createSupportNotice).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientId: adminB.id,
          type: NotificationType.SUPPORT_ADMIN_REMOVED,
        }),
      );
    });

    it('tạo nhóm ADMIN_GROUP chỉ với các admin hoạt động, tối thiểu 2 thành viên khác và chặn tạo nhóm có client', async () => {
      // Reject fewer than 2 other admins (total < 3)
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);

      await expect(
        service.createAdminGroupConversation(adminA, {
          subject: 'Nhóm 2 người',
          memberIds: [adminB.id],
        }),
      ).rejects.toThrow(BadRequestException);

      // Reject client in memberIds
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      userRepo.find.mockResolvedValueOnce([adminBEntity, clientEntity]);

      await expect(
        service.createAdminGroupConversation(adminA, {
          subject: 'Nhóm nội bộ',
          memberIds: [adminB.id, clientUser.id],
        }),
      ).rejects.toThrow(BadRequestException);

      // Succeed with active admins only
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      userRepo.find
        .mockResolvedValueOnce([adminBEntity, adminCEntity])
        .mockResolvedValueOnce([adminAEntity, adminBEntity, adminCEntity])
        .mockResolvedValueOnce([adminAEntity]);

      const group = await service.createAdminGroupConversation(adminA, {
        subject: 'Nhóm điều phối kiểm duyệt',
        memberIds: [adminB.id, adminC.id],
      });

      expect(group.type).toBe(SupportConversationType.ADMIN_GROUP);
      expect(group.subject).toBe('Nhóm điều phối kiểm duyệt');
      expect(group.requests).toEqual([]);
      expect(supportHistoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          action: SupportHistoryAction.ADMIN_GROUP_CREATED,
        }),
      );
      expect(notificationsService.createSupportNotice).toHaveBeenCalledTimes(2);
    });

    it('gửi 2 tin nhắn SYSTEM riêng biệt và phát realtime khi đổi đồng thời tên và avatar nhóm ADMIN_GROUP', async () => {
      const savedMessages: Message[] = [];
      const messageRepoMock = {
        create: jest.fn((data: Partial<Message>) => ({ ...data }) as Message),
        save: jest.fn((data: Message) => {
          const saved = {
            ...data,
            id: `admin-sys-${savedMessages.length + 1}`,
          };
          savedMessages.push(saved);
          return Promise.resolve(saved);
        }),
        createQueryBuilder: jest.fn(() =>
          makeQueryBuilderMock({
            leftJoinAndSelect: jest.fn().mockReturnThis(),
            addOrderBy: jest.fn().mockReturnThis(),
          }),
        ),
        find: jest.fn().mockResolvedValue([]),
      };
      const realtimeGatewayMock = {
        emitToUsers: jest.fn(),
      };
      const localTxManager = {
        getRepository: jest.fn((entity: unknown) => {
          if (entity === SupportRequest) return supportRequestRepo;
          if (entity === SupportConversation) return supportConvRepo;
          if (entity === SupportConversationMember) return supportMemberRepo;
          if (entity === SupportRequestHistory) return supportHistoryRepo;
          if (entity === Message) return messageRepoMock;
          if (entity === User) return userRepo;
          return null;
        }),
      };
      const localDataSource = {
        transaction: jest.fn(
          async <T>(cb: (manager: typeof localTxManager) => Promise<T>) =>
            cb(localTxManager),
        ),
      };

      const realtimeService = new SupportService(
        supportRequestRepo as unknown as Repository<SupportRequest>,
        supportConvRepo as unknown as Repository<SupportConversation>,
        supportMemberRepo as unknown as Repository<SupportConversationMember>,
        supportHistoryRepo as unknown as Repository<SupportRequestHistory>,
        userRepo as unknown as Repository<User>,
        postAppealRepo as unknown as Repository<PostAppeal>,
        notificationsService as unknown as NotificationsService,
        localDataSource as unknown as DataSource,
        messageRepoMock as unknown as Repository<Message>,
        realtimeGatewayMock as unknown as RealtimeGateway,
      );

      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-group-rt',
        type: SupportConversationType.ADMIN_GROUP,
        subject: 'Nhóm Cũ',
        avatarUrl: null,
        status: SupportConversationStatus.ACTIVE,
        primaryAdminId: adminA.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      supportMemberRepo.findOne.mockResolvedValueOnce({
        id: 'mem-a',
        conversationId: 'conv-group-rt',
        userId: adminA.id,
        isActive: true,
      });
      supportConvRepo.save.mockResolvedValueOnce({
        id: 'conv-group-rt',
        type: SupportConversationType.ADMIN_GROUP,
        subject: 'Nhóm Mới',
        avatarUrl: '/uploads/profiles/admin-group.webp',
        status: SupportConversationStatus.ACTIVE,
        primaryAdminId: adminA.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      supportMemberRepo.find.mockResolvedValue([
        {
          id: 'mem-a',
          conversationId: 'conv-group-rt',
          userId: adminA.id,
          memberRole: SupportConversationMemberRole.PRIMARY_ADMIN,
          joinedAt: new Date(),
          isActive: true,
        },
        {
          id: 'mem-b',
          conversationId: 'conv-group-rt',
          userId: adminB.id,
          memberRole: SupportConversationMemberRole.ADMIN_COLLABORATOR,
          joinedAt: new Date(),
          isActive: true,
        },
      ]);

      await realtimeService.updateAdminGroupSubject(adminA, 'conv-group-rt', {
        subject: 'Nhóm Mới',
        avatarUrl: '/uploads/profiles/admin-group.webp',
      });

      expect(supportMemberRepo.find).toHaveBeenCalledTimes(1);

      expect(savedMessages).toHaveLength(2);
      expect(savedMessages[0].type).toBe(MessageType.SYSTEM);
      expect(savedMessages[0].conversationScope).toBe(
        MessageConversationScope.SUPPORT,
      );
      expect(savedMessages[0].content).toBe(
        'Quản trị viên A đã đổi tên nhóm Nhóm Cũ thành Nhóm Mới',
      );
      expect(savedMessages[1].content).toBe(
        'Quản trị viên A đã cập nhật ảnh đại diện nhóm',
      );
      expect(savedMessages[1].createdAt.getTime()).toBeGreaterThan(
        savedMessages[0].createdAt.getTime(),
      );
      expect(
        (
          realtimeGatewayMock.emitToUsers.mock.calls as Array<
            [string[], string, unknown]
          >
        ).filter((call) => call[1] === 'message.created'),
      ).toHaveLength(2);
      expect(realtimeGatewayMock.emitToUsers).toHaveBeenCalledWith(
        [adminA.id, adminB.id],
        'conversation.updated',
        expect.objectContaining({
          scope: MessageConversationScope.SUPPORT,
          conversationId: 'conv-group-rt',
          title: 'Nhóm Mới',
          avatarUrl: '/uploads/profiles/admin-group.webp',
        }),
      );
    });

    it('hỗ trợ đổi tên nhóm ADMIN_GROUP và rời nhóm có chuyển quyền primary admin', async () => {
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-group-1',
        type: SupportConversationType.ADMIN_GROUP,
        subject: 'Tên cũ',
        status: SupportConversationStatus.ACTIVE,
        primaryAdminId: adminA.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      supportMemberRepo.findOne.mockResolvedValueOnce({
        id: 'mem-a',
        conversationId: 'conv-group-1',
        userId: adminA.id,
        isActive: true,
      });
      supportConvRepo.save.mockResolvedValueOnce({
        id: 'conv-group-1',
        type: SupportConversationType.ADMIN_GROUP,
        subject: 'Tên mới',
        status: SupportConversationStatus.ACTIVE,
        primaryAdminId: adminA.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const renamed = await service.updateAdminGroupSubject(
        adminA,
        'conv-group-1',
        { subject: 'Tên mới' },
      );
      expect(renamed.subject).toBe('Tên mới');

      // Leave group as primary admin -> transfers ownership to adminB
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-group-1',
        type: SupportConversationType.ADMIN_GROUP,
        subject: 'Tên mới',
        status: SupportConversationStatus.ACTIVE,
        primaryAdminId: adminA.id,
      });
      supportMemberRepo.findOne.mockResolvedValueOnce({
        id: 'mem-a',
        conversationId: 'conv-group-1',
        userId: adminA.id,
        memberRole: SupportConversationMemberRole.PRIMARY_ADMIN,
        isActive: true,
      });
      const nextMember = {
        id: 'mem-b',
        conversationId: 'conv-group-1',
        userId: adminB.id,
        memberRole: SupportConversationMemberRole.ADMIN_COLLABORATOR,
        isActive: true,
      };
      supportMemberRepo.find.mockResolvedValueOnce([nextMember]);

      const leftRes = await service.leaveAdminGroupConversation(
        adminA,
        'conv-group-1',
      );
      expect(leftRes).toEqual({ conversationId: 'conv-group-1', left: true });
      expect(supportMemberRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'mem-b',
          memberRole: SupportConversationMemberRole.PRIMARY_ADMIN,
        }),
      );
      expect(supportConvRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'conv-group-1',
          primaryAdminId: adminB.id,
        }),
      );
    });

    it('hỗ trợ cập nhật avatar nhóm, trao quyền trưởng nhóm và xóa nhóm cho trưởng nhóm', async () => {
      // Update group subject + avatar
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-group-1',
        type: SupportConversationType.ADMIN_GROUP,
        subject: 'Nhóm cũ',
        avatarUrl: null,
        status: SupportConversationStatus.ACTIVE,
        primaryAdminId: adminA.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      supportMemberRepo.findOne.mockResolvedValueOnce({
        id: 'mem-a',
        conversationId: 'conv-group-1',
        userId: adminA.id,
        isActive: true,
      });
      supportConvRepo.save.mockResolvedValueOnce({
        id: 'conv-group-1',
        type: SupportConversationType.ADMIN_GROUP,
        subject: 'Nhóm mới',
        avatarUrl: '/uploads/profiles/group-1.webp',
        status: SupportConversationStatus.ACTIVE,
        primaryAdminId: adminA.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const updated = await service.updateAdminGroupSubject(
        adminA,
        'conv-group-1',
        { subject: 'Nhóm mới', avatarUrl: '/uploads/profiles/group-1.webp' },
      );
      expect(updated.avatarUrl).toBe('/uploads/profiles/group-1.webp');

      // Non-owner cannot transfer ownership
      userRepo.findOne
        .mockResolvedValueOnce(adminBEntity)
        .mockResolvedValueOnce(adminCEntity);
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-group-1',
        type: SupportConversationType.ADMIN_GROUP,
        subject: 'Nhóm mới',
        status: SupportConversationStatus.ACTIVE,
        primaryAdminId: adminA.id,
      });

      await expect(
        service.transferAdminGroupOwnership(adminB, 'conv-group-1', {
          newOwnerId: adminC.id,
        }),
      ).rejects.toThrow(ForbiddenException);

      // Owner transfers ownership to adminB
      userRepo.findOne
        .mockResolvedValueOnce(adminAEntity)
        .mockResolvedValueOnce(adminBEntity);
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-group-1',
        type: SupportConversationType.ADMIN_GROUP,
        subject: 'Nhóm mới',
        status: SupportConversationStatus.ACTIVE,
        primaryAdminId: adminA.id,
      });
      supportMemberRepo.findOne
        .mockResolvedValueOnce({
          id: 'mem-a',
          conversationId: 'conv-group-1',
          userId: adminA.id,
          memberRole: SupportConversationMemberRole.PRIMARY_ADMIN,
          isActive: true,
        })
        .mockResolvedValueOnce({
          id: 'mem-b',
          conversationId: 'conv-group-1',
          userId: adminB.id,
          memberRole: SupportConversationMemberRole.ADMIN_COLLABORATOR,
          isActive: true,
        });
      supportConvRepo.save.mockResolvedValueOnce({
        id: 'conv-group-1',
        type: SupportConversationType.ADMIN_GROUP,
        subject: 'Nhóm mới',
        status: SupportConversationStatus.ACTIVE,
        primaryAdminId: adminB.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const transferred = await service.transferAdminGroupOwnership(
        adminA,
        'conv-group-1',
        { newOwnerId: adminB.id },
      );
      expect(transferred.primaryAdminId).toBe(adminB.id);
      expect(supportMemberRepo.save).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            id: 'mem-a',
            memberRole: SupportConversationMemberRole.ADMIN_COLLABORATOR,
          }),
          expect.objectContaining({
            id: 'mem-b',
            memberRole: SupportConversationMemberRole.PRIMARY_ADMIN,
          }),
        ]),
      );

      // Non-owner cannot dissolve group
      userRepo.findOne.mockResolvedValueOnce(adminAEntity);
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-group-1',
        type: SupportConversationType.ADMIN_GROUP,
        subject: 'Nhóm mới',
        status: SupportConversationStatus.ACTIVE,
        primaryAdminId: adminB.id,
      });

      await expect(
        service.dissolveAdminGroupConversation(adminA, 'conv-group-1'),
      ).rejects.toThrow(ForbiddenException);

      // New owner (adminB) dissolves group
      userRepo.findOne.mockResolvedValueOnce(adminBEntity);
      supportConvRepo.findOne.mockResolvedValueOnce({
        id: 'conv-group-1',
        type: SupportConversationType.ADMIN_GROUP,
        subject: 'Nhóm mới',
        status: SupportConversationStatus.ACTIVE,
        primaryAdminId: adminB.id,
      });
      supportMemberRepo.find.mockResolvedValueOnce([
        {
          id: 'mem-a',
          conversationId: 'conv-group-1',
          userId: adminA.id,
          isActive: true,
        },
        {
          id: 'mem-b',
          conversationId: 'conv-group-1',
          userId: adminB.id,
          isActive: true,
        },
      ]);

      const dissolved = await service.dissolveAdminGroupConversation(
        adminB,
        'conv-group-1',
      );
      expect(dissolved).toEqual({
        conversationId: 'conv-group-1',
        dissolved: true,
      });
      expect(supportConvRepo.softDelete).toHaveBeenCalledWith('conv-group-1');
    });
  });

  describe('NotificationsService support integration', () => {
    it('lưu DB, phát notification.created và tìm được theo từ khóa tiếng Việt/Anh', async () => {
      const storedNotifications: Notification[] = [];
      const notificationRepo = {
        create: jest.fn(
          (payload: Partial<Notification>) => payload as Notification,
        ),
        save: jest.fn(async (entity: Notification) => {
          const saved = {
            ...entity,
            id: `noti-${storedNotifications.length + 1}`,
            createdAt: new Date('2026-12-03T08:00:00.000Z'),
            updatedAt: new Date('2026-12-03T08:00:00.000Z'),
          };
          storedNotifications.push(saved);
          return Promise.resolve(saved);
        }),
        find: jest.fn(async () => Promise.resolve(storedNotifications)),
        findOne: jest.fn(),
        update: jest.fn(),
      };
      const nUserRepo = {
        find: jest.fn().mockResolvedValue([adminAEntity]),
      };
      const gateway = { emitToUser: jest.fn() };

      const nService = new NotificationsService(
        notificationRepo as unknown as Repository<Notification>,
        nUserRepo as unknown as Repository<User>,
        gateway as unknown as RealtimeGateway,
      );

      const created = await nService.createSupportNotice({
        recipientId: clientUser.id,
        actorId: adminA.id,
        type: NotificationType.SUPPORT_OUTREACH_INITIATED,
        title: 'Quản trị viên đã mở hội thoại trao đổi',
        description: 'Vui lòng kiểm tra mục Hỗ trợ.',
        targetPath: '/support?conversationId=conv-1',
      });

      expect(created.type).toBe(NotificationType.SUPPORT_OUTREACH_INITIATED);
      expect(gateway.emitToUser).toHaveBeenCalledWith(
        clientUser.id,
        'notification.created',
        created,
      );

      const searchResult = await nService.findMinePaginated(clientUser.id, {
        search: 'outreach',
      });
      expect(searchResult.items).toHaveLength(1);
    });
  });

  describe('findAdminDirectConversationByTarget (lazy lookup)', () => {
    it('trả về null và KHÔNG ghi DB khi chưa tồn tại hội thoại 1-1 giữa 2 admin', async () => {
      userRepo.findOne
        .mockResolvedValueOnce(adminAEntity)
        .mockResolvedValueOnce(adminBEntity);
      supportConvRepo.findOne.mockResolvedValueOnce(null);

      const res = await service.findAdminDirectConversationByTarget(
        adminA,
        adminB.id,
      );

      expect(res).toBeNull();
      expect(supportConvRepo.save).not.toHaveBeenCalled();
    });

    it('chặn kiểm tra hội thoại nội bộ trực tiếp tới tài khoản CLIENT', async () => {
      userRepo.findOne
        .mockResolvedValueOnce(adminAEntity)
        .mockResolvedValueOnce(clientEntity);

      await expect(
        service.findAdminDirectConversationByTarget(adminA, clientUser.id),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
