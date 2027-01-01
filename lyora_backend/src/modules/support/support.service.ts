import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import { ADMIN_ROLES, isAdminRole } from '../../common/enums/role.enum';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { NotificationType } from '../notifications/entities/notification.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { PostAppeal } from '../posts/entities/post-appeal.entity';
import { CloudinaryService } from '../posts/services/cloudinary.service';
import { Message } from '../messages/entities/message.entity';
import {
  MessageConversationScope,
  MessageType,
} from '../messages/enums/message.enums';
import {
  ConversationUpdatedPayload,
  LastMessageSummary,
  MessageResponse,
} from '../messages/interfaces/message.interface';
import { buildLastMessagePreviewText } from '../messages/messages.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { User } from '../users/entities/user.entity';
import { AddSupportMemberDto } from './dto/add-support-member.dto';
import { CreateAdminDirectConversationDto } from './dto/create-admin-direct-conversation.dto';
import { CreateAdminGroupConversationDto } from './dto/create-admin-group-conversation.dto';
import { CreateSupportRequestDto } from './dto/create-support-request.dto';
import { SearchAdminsQueryDto } from './dto/search-admins-query.dto';
import { SupportConversationsQueryDto } from './dto/support-conversations-query.dto';
import { SupportRequestsQueryDto } from './dto/support-requests-query.dto';
import { TransferAdminGroupOwnerDto } from './dto/transfer-admin-group-owner.dto';
import { UpdateAdminGroupSubjectDto } from './dto/update-admin-group-subject.dto';
import { UpdateSupportRequestStatusDto } from './dto/update-support-request-status.dto';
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
  SupportRequestStatus,
} from './enums/support.enums';
import {
  AdminSupportPendingCountResponse,
  PaginatedSupportResponse,
  SupportConversationDetailResponse,
  SupportConversationMediaItem,
  SupportConversationMemberResponse,
  SupportConversationSummaryResponse,
  SupportHistoryItemResponse,
  SupportRequestAttachment,
  SupportRequestDetailResponse,
  SupportRequestItemResponse,
  SupportRequestSummaryRef,
  SupportUserSummary,
} from './interfaces/support.interface';

interface RawSupportStatsRow {
  total?: string | number;
  pending?: string | number;
  inProgress?: string | number;
  resolved?: string | number;
  closed?: string | number;
  assignedToMe?: string | number;
}

const ALLOWED_STATUS_TRANSITIONS: Record<
  SupportRequestStatus,
  SupportRequestStatus[]
> = {
  [SupportRequestStatus.PENDING]: [],
  [SupportRequestStatus.IN_PROGRESS]: [
    SupportRequestStatus.RESOLVED,
    SupportRequestStatus.CLOSED,
  ],
  [SupportRequestStatus.RESOLVED]: [
    SupportRequestStatus.CLOSED,
    SupportRequestStatus.IN_PROGRESS,
  ],
  [SupportRequestStatus.CLOSED]: [],
};

const SUPPORT_REQUEST_STATUS_VI: Record<SupportRequestStatus, string> = {
  [SupportRequestStatus.PENDING]: 'Chờ tiếp nhận',
  [SupportRequestStatus.IN_PROGRESS]: 'Đang xử lý',
  [SupportRequestStatus.RESOLVED]: 'Đã giải quyết',
  [SupportRequestStatus.CLOSED]: 'Đã đóng',
};

function formatAdminActorLabel(fullName?: string | null): string {
  const trimmed = fullName?.trim() || '';
  if (!trimmed) return 'Quản trị viên';
  if (/^quản trị viên\b/i.test(trimmed)) {
    return trimmed;
  }
  return `Quản trị viên ${trimmed}`;
}

function toCount(value: string | number | undefined): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = parseInt(value, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function isUniqueViolationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: unknown; driverError?: { code?: unknown } };
  return err.code === '23505' || err.driverError?.code === '23505';
}

function buildAdminDirectPairKey(adminA: string, adminB: string): string {
  return [adminA, adminB].sort().join(':');
}

function toUserSummary(user?: User | null): SupportUserSummary | null {
  if (!user) return null;
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    avatarUrl: user.avatarUrl ?? null,
    role: user.role,
    isOnline: Boolean(user.isOnline),
  };
}

@Injectable()
export class SupportService {
  constructor(
    @InjectRepository(SupportRequest)
    private readonly supportRequestRepository: Repository<SupportRequest>,
    @InjectRepository(SupportConversation)
    private readonly supportConversationRepository: Repository<SupportConversation>,
    @InjectRepository(SupportConversationMember)
    private readonly supportMemberRepository: Repository<SupportConversationMember>,
    @InjectRepository(SupportRequestHistory)
    private readonly supportHistoryRepository: Repository<SupportRequestHistory>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(PostAppeal)
    private readonly postAppealRepository: Repository<PostAppeal>,
    private readonly notificationsService: NotificationsService,
    private readonly dataSource: DataSource,
    @Optional()
    @InjectRepository(Message)
    private readonly messageRepository?: Repository<Message>,
    @Optional()
    private readonly realtimeGateway?: RealtimeGateway,
    @Optional()
    private readonly cloudinaryService?: CloudinaryService,
  ) {}

  async uploadSupportMedia(
    files: Express.Multer.File[],
  ): Promise<SupportRequestAttachment[]> {
    if (!files || files.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất một ảnh hoặc video');
    }
    if (!this.cloudinaryService?.isConfigured) {
      throw new BadRequestException(
        'Dịch vụ lưu trữ phương tiện chưa sẵn sàng. Vui lòng thử lại sau.',
      );
    }
    return Promise.all(
      files.map(async (file) => {
        const mimeType = (file.mimetype ?? '').toLowerCase();
        const type: 'IMAGE' | 'VIDEO' = mimeType.startsWith('image/')
          ? 'IMAGE'
          : 'VIDEO';
        const uploaded = await this.cloudinaryService!.uploadStream(
          file,
          'lyora/support',
        );
        return {
          id: uploaded.publicId,
          type,
          url: uploaded.url,
          fileName: file.originalname || null,
          mimeType,
          size: uploaded.size ?? file.size ?? null,
        };
      }),
    );
  }

  async createSupportRequest(
    clientUser: AuthenticatedUser,
    dto: CreateSupportRequestDto,
  ): Promise<SupportRequestDetailResponse> {
    const clientEntity = await this.userRepository.findOne({
      where: { id: clientUser.id },
    });
    if (!clientEntity) {
      throw new NotFoundException('Không tìm thấy thông tin người dùng');
    }

    const savedRequest = await this.dataSource.transaction(async (manager) => {
      const requestRepo = manager.getRepository(SupportRequest);
      const historyRepo = manager.getRepository(SupportRequestHistory);

      const createdRequest = await requestRepo.save(
        requestRepo.create({
          clientId: clientUser.id,
          title: dto.title.trim(),
          description: dto.description.trim(),
          attachments: (dto.attachments ?? []).map((att) => ({
            id: att.id,
            type: att.type,
            url: att.url,
            fileName: att.fileName ?? null,
            mimeType: att.mimeType ?? null,
            size: att.size ?? null,
          })),
          category: dto.category,
          status: SupportRequestStatus.PENDING,
          primaryAdminId: null,
          conversationId: null,
          acceptedAt: null,
          resolvedAt: null,
          closedAt: null,
        }),
      );

      await historyRepo.save(
        historyRepo.create({
          requestId: createdRequest.id,
          conversationId: null,
          actorId: clientUser.id,
          action: SupportHistoryAction.CREATED,
          detail: 'Người dùng đã tạo yêu cầu hỗ trợ mới',
          metadata: { category: dto.category },
        }),
      );

      return createdRequest;
    });

    const activeAdmins = await this.userRepository.find({
      where: { role: In([...ADMIN_ROLES]), isActive: true },
      select: ['id', 'fullName', 'email', 'avatarUrl', 'role', 'isOnline'],
    });

    await Promise.all(
      activeAdmins.map((admin) =>
        this.notificationsService.createSupportNotice({
          recipientId: admin.id,
          actorId: clientUser.id,
          type: NotificationType.SUPPORT_REQUEST_CREATED,
          title: `Yêu cầu hỗ trợ mới: ${savedRequest.title}`,
          description: `${clientEntity.fullName} vừa gửi một yêu cầu hỗ trợ cần tiếp nhận.`,
          targetPath: `/admin/support?requestId=${savedRequest.id}`,
        }),
      ),
    );

    return this.buildRequestDetail(savedRequest);
  }

  async findClientRequests(
    clientUser: AuthenticatedUser,
    query: SupportRequestsQueryDto,
  ): Promise<PaginatedSupportResponse<SupportRequestItemResponse>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const qb = this.supportRequestRepository
      .createQueryBuilder('req')
      .where('req.clientId = :clientId', { clientId: clientUser.id });

    this.applyRequestFilters(qb, query);

    qb.orderBy('req.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [requests, total] = await qb.getManyAndCount();
    const items = await this.hydrateRequests(requests);

    return {
      items,
      meta: new PaginationMetaDto(page, limit, total),
    };
  }

  async findClientRequestDetail(
    clientUser: AuthenticatedUser,
    requestId: string,
  ): Promise<SupportRequestDetailResponse> {
    const request = await this.supportRequestRepository.findOne({
      where: { id: requestId },
    });
    if (!request) {
      throw new NotFoundException('Không tìm thấy yêu cầu hỗ trợ');
    }
    if (request.clientId !== clientUser.id) {
      throw new ForbiddenException('Bạn không có quyền xem yêu cầu hỗ trợ này');
    }

    return this.buildRequestDetail(request);
  }

  async findClientConversations(
    clientUser: AuthenticatedUser,
    query: SupportConversationsQueryDto,
  ): Promise<PaginatedSupportResponse<SupportConversationSummaryResponse>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const qb = this.supportConversationRepository
      .createQueryBuilder('conv')
      .innerJoin(
        SupportConversationMember,
        'my_member',
        'my_member.conversationId = conv.id AND my_member.userId = :userId AND my_member.isActive = true AND my_member.deletedAt IS NULL',
        { userId: clientUser.id },
      )
      .where('conv.type IN (:...clientAllowedTypes)', {
        clientAllowedTypes: [
          SupportConversationType.SUPPORT,
          SupportConversationType.ADMIN_OUTREACH,
        ],
      });

    this.applyConversationFilters(qb, query);

    qb.orderBy('conv.updatedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [conversations, total] = await qb.getManyAndCount();
    const items = await this.hydrateConversations(conversations);

    return {
      items,
      meta: new PaginationMetaDto(page, limit, total),
    };
  }

  async findClientConversationDetail(
    clientUser: AuthenticatedUser,
    conversationId: string,
  ): Promise<SupportConversationDetailResponse> {
    const conversation = await this.supportConversationRepository.findOne({
      where: { id: conversationId },
    });
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy hội thoại hỗ trợ');
    }

    if (
      conversation.type !== SupportConversationType.SUPPORT &&
      conversation.type !== SupportConversationType.ADMIN_OUTREACH
    ) {
      throw new ForbiddenException('Bạn không có quyền truy cập hội thoại này');
    }

    const membership = await this.supportMemberRepository.findOne({
      where: {
        conversationId: conversation.id,
        userId: clientUser.id,
        isActive: true,
      },
    });
    if (!membership) {
      throw new ForbiddenException(
        'Bạn không có quyền truy cập hội thoại hỗ trợ này',
      );
    }

    return this.buildConversationDetail(conversation);
  }

  async getAdminPendingCount(
    adminUser: AuthenticatedUser,
  ): Promise<AdminSupportPendingCountResponse> {
    const raw = await this.supportRequestRepository
      .createQueryBuilder('req')
      .select('COUNT(req.id)', 'total')
      .addSelect(
        `COUNT(req.id) FILTER (WHERE req.status = :pendingStatus)`,
        'pending',
      )
      .addSelect(
        `COUNT(req.id) FILTER (WHERE req.status = :inProgressStatus)`,
        'inProgress',
      )
      .addSelect(
        `COUNT(req.id) FILTER (WHERE req.status = :resolvedStatus)`,
        'resolved',
      )
      .addSelect(
        `COUNT(req.id) FILTER (WHERE req.status = :closedStatus)`,
        'closed',
      )
      .addSelect(
        `COUNT(req.id) FILTER (WHERE req.primary_admin_id = :adminId)`,
        'assignedToMe',
      )
      .setParameters({
        pendingStatus: SupportRequestStatus.PENDING,
        inProgressStatus: SupportRequestStatus.IN_PROGRESS,
        resolvedStatus: SupportRequestStatus.RESOLVED,
        closedStatus: SupportRequestStatus.CLOSED,
        adminId: adminUser.id,
      })
      .getRawOne<RawSupportStatsRow>();

    const pending = toCount(raw?.pending);
    return {
      pendingCount: pending,
      stats: {
        total: toCount(raw?.total),
        pending,
        inProgress: toCount(raw?.inProgress),
        resolved: toCount(raw?.resolved),
        closed: toCount(raw?.closed),
        assignedToMe: toCount(raw?.assignedToMe),
      },
    };
  }

  async findAdminRequests(
    adminUser: AuthenticatedUser,
    query: SupportRequestsQueryDto,
  ): Promise<PaginatedSupportResponse<SupportRequestItemResponse>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const qb = this.supportRequestRepository
      .createQueryBuilder('req')
      .leftJoin('req.client', 'client');

    if (query.scope === 'MINE') {
      qb.andWhere('req.primaryAdminId = :adminId', { adminId: adminUser.id });
    }

    this.applyRequestFilters(qb, query, true);

    qb.orderBy('req.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [requests, total] = await qb.getManyAndCount();
    const items = await this.hydrateRequests(requests);

    return {
      items,
      meta: new PaginationMetaDto(page, limit, total),
    };
  }

  async findAdminRequestDetail(
    _adminUser: AuthenticatedUser,
    requestId: string,
  ): Promise<SupportRequestDetailResponse> {
    const request = await this.supportRequestRepository.findOne({
      where: { id: requestId },
    });
    if (!request) {
      throw new NotFoundException('Không tìm thấy yêu cầu hỗ trợ');
    }

    return this.buildRequestDetail(request);
  }

  async acceptSupportRequest(
    adminUser: AuthenticatedUser,
    requestId: string,
  ): Promise<SupportRequestDetailResponse> {
    const adminEntity = await this.requireActiveAdmin(adminUser.id);

    const acceptedResult = await this.dataSource.transaction(
      async (manager) => {
        const requestRepo = manager.getRepository(SupportRequest);
        const convRepo = manager.getRepository(SupportConversation);
        const memberRepo = manager.getRepository(SupportConversationMember);
        const historyRepo = manager.getRepository(SupportRequestHistory);

        const request = await requestRepo
          .createQueryBuilder('req')
          .setLock('pessimistic_write')
          .where('req.id = :id', { id: requestId })
          .getOne();

        if (!request) {
          throw new NotFoundException('Không tìm thấy yêu cầu hỗ trợ');
        }

        if (
          request.status !== SupportRequestStatus.PENDING ||
          request.primaryAdminId !== null
        ) {
          throw new ConflictException(
            'Yêu cầu hỗ trợ này đã được tiếp nhận hoặc không còn ở trạng thái chờ xử lý',
          );
        }

        const now = new Date();
        let targetConv = await convRepo.findOne({
          where: {
            type: SupportConversationType.SUPPORT,
            clientId: request.clientId,
            primaryAdminId: adminUser.id,
          },
        });
        let wasUnlocked = false;

        if (!targetConv) {
          targetConv = await convRepo.save(
            convRepo.create({
              type: SupportConversationType.SUPPORT,
              subject: request.title.slice(0, 200),
              status: SupportConversationStatus.ACTIVE,
              clientId: request.clientId,
              relatedEntityType: SupportRelatedEntityType.SUPPORT_REQUEST,
              relatedEntityId: request.id,
              directPairKey: null,
              createdBy: adminUser.id,
              primaryAdminId: adminUser.id,
              closedAt: null,
            }),
          );
        } else if (targetConv.status !== SupportConversationStatus.ACTIVE) {
          targetConv.status = SupportConversationStatus.ACTIVE;
          targetConv.closedAt = null;
          targetConv.updatedAt = now;
          targetConv = await convRepo.save(targetConv);
          wasUnlocked = true;
        } else {
          targetConv.updatedAt = now;
          targetConv = await convRepo.save(targetConv);
        }

        await this.ensureSupportMembershipActive(
          memberRepo,
          targetConv.id,
          request.clientId,
          SupportConversationMemberRole.CLIENT,
          adminUser.id,
          now,
        );
        await this.ensureSupportMembershipActive(
          memberRepo,
          targetConv.id,
          adminUser.id,
          SupportConversationMemberRole.PRIMARY_ADMIN,
          adminUser.id,
          now,
        );

        request.status = SupportRequestStatus.IN_PROGRESS;
        request.primaryAdminId = adminUser.id;
        request.conversationId = targetConv.id;
        request.acceptedAt = now;

        const updatedRequest = await requestRepo.save(request);

        await historyRepo.save(
          historyRepo.create({
            requestId: updatedRequest.id,
            conversationId: targetConv.id,
            actorId: adminUser.id,
            action: SupportHistoryAction.ACCEPTED,
            detail: `${formatAdminActorLabel(adminEntity.fullName)} đã tiếp nhận yêu cầu hỗ trợ`,
            metadata: {
              primaryAdminId: adminUser.id,
            },
          }),
        );

        if (wasUnlocked) {
          await historyRepo.save(
            historyRepo.create({
              requestId: updatedRequest.id,
              conversationId: targetConv.id,
              actorId: adminUser.id,
              action: SupportHistoryAction.CONVERSATION_UNLOCKED,
              detail: `Hội thoại hỗ trợ đã được mở khóa lại khi tiếp nhận yêu cầu "${updatedRequest.title}"`,
              metadata: {
                requestId: updatedRequest.id,
              },
            }),
          );
        }

        return { updatedRequest, conversationId: targetConv.id };
      },
    );

    await this.notificationsService.createSupportNotice({
      recipientId: acceptedResult.updatedRequest.clientId,
      actorId: adminUser.id,
      type: NotificationType.SUPPORT_REQUEST_ACCEPTED,
      title: 'Yêu cầu hỗ trợ đã được tiếp nhận',
      description: `${formatAdminActorLabel(adminEntity.fullName)} đã tiếp nhận yêu cầu "${acceptedResult.updatedRequest.title}".`,
      targetPath: `/messages?tab=support&conversationId=${acceptedResult.conversationId}`,
    });

    return this.buildRequestDetail(acceptedResult.updatedRequest);
  }

  async updateSupportRequestStatus(
    adminUser: AuthenticatedUser,
    requestId: string,
    dto: UpdateSupportRequestStatusDto,
  ): Promise<SupportRequestDetailResponse> {
    const adminEntity = await this.requireActiveAdmin(adminUser.id);

    const updatedRequest = await this.dataSource.transaction(
      async (manager) => {
        const requestRepo = manager.getRepository(SupportRequest);
        const memberRepo = manager.getRepository(SupportConversationMember);
        const historyRepo = manager.getRepository(SupportRequestHistory);

        const request = await requestRepo
          .createQueryBuilder('req')
          .setLock('pessimistic_write')
          .where('req.id = :id', { id: requestId })
          .getOne();

        if (!request) {
          throw new NotFoundException('Không tìm thấy yêu cầu hỗ trợ');
        }

        if (request.status === SupportRequestStatus.PENDING) {
          throw new BadRequestException(
            'Vui lòng tiếp nhận yêu cầu hỗ trợ trước khi cập nhật trạng thái',
          );
        }

        const isPrimaryAdmin = request.primaryAdminId === adminUser.id;
        let isMember = isPrimaryAdmin;
        if (!isMember && request.conversationId) {
          const membership = await memberRepo.findOne({
            where: {
              conversationId: request.conversationId,
              userId: adminUser.id,
              isActive: true,
            },
          });
          isMember = Boolean(membership);
        }

        if (!isMember) {
          throw new ForbiddenException(
            'Chỉ quản trị viên tham gia xử lý yêu cầu mới có thể cập nhật trạng thái',
          );
        }

        if (dto.status === request.status) {
          throw new BadRequestException(
            'Yêu cầu hỗ trợ hiện đã ở trạng thái này',
          );
        }

        const allowedNext = ALLOWED_STATUS_TRANSITIONS[request.status] ?? [];
        if (!allowedNext.includes(dto.status)) {
          throw new BadRequestException(
            `Không thể chuyển trạng thái từ "${SUPPORT_REQUEST_STATUS_VI[request.status]}" sang "${SUPPORT_REQUEST_STATUS_VI[dto.status]}"`,
          );
        }

        const previousStatus = request.status;
        const now = new Date();
        request.status = dto.status;

        if (dto.status === SupportRequestStatus.RESOLVED) {
          request.resolvedAt = now;
        } else if (dto.status === SupportRequestStatus.IN_PROGRESS) {
          request.resolvedAt = null;
        } else if (dto.status === SupportRequestStatus.CLOSED) {
          request.closedAt = now;
        }

        const savedRequest = await requestRepo.save(request);

        const noteSuffix = dto.note?.trim() ? ` (${dto.note.trim()})` : '';
        const prevStatusLabel = SUPPORT_REQUEST_STATUS_VI[previousStatus];
        const nextStatusLabel = SUPPORT_REQUEST_STATUS_VI[dto.status];
        await historyRepo.save(
          historyRepo.create({
            requestId: savedRequest.id,
            conversationId: savedRequest.conversationId,
            actorId: adminUser.id,
            action: SupportHistoryAction.STATUS_CHANGED,
            detail:
              `${formatAdminActorLabel(adminEntity.fullName)} đã chuyển trạng thái từ "${prevStatusLabel}" sang "${nextStatusLabel}"${noteSuffix}`.slice(
                0,
                500,
              ),
            metadata: {
              fromStatus: previousStatus,
              toStatus: dto.status,
              note: dto.note?.trim() ?? null,
            },
          }),
        );

        if (savedRequest.conversationId) {
          await this.syncSupportConversationLockState(
            manager,
            savedRequest.conversationId,
            adminUser.id,
            adminEntity.fullName,
            now,
          );
        }

        return savedRequest;
      },
    );

    return this.buildRequestDetail(updatedRequest);
  }

  async searchAdmins(
    _adminUser: AuthenticatedUser,
    query: SearchAdminsQueryDto,
  ): Promise<SupportUserSummary[]> {
    const limit = Math.min(50, Math.max(1, query.limit ?? 20));
    const qb = this.userRepository
      .createQueryBuilder('admin_user')
      .where('admin_user.role IN (:...adminRoles)', {
        adminRoles: [...ADMIN_ROLES],
      })
      .andWhere('admin_user.isActive = true');

    const keyword = query.search?.trim();
    if (keyword) {
      qb.andWhere(
        '(admin_user.fullName ILIKE :kw OR admin_user.email ILIKE :kw)',
        {
          kw: `%${keyword}%`,
        },
      );
    }

    if (query.excludeConversationId) {
      const existingMembers = await this.supportMemberRepository.find({
        where: {
          conversationId: query.excludeConversationId,
          isActive: true,
        },
        select: ['userId'],
      });
      const excludedIds = existingMembers.map((member) => member.userId);
      if (excludedIds.length > 0) {
        qb.andWhere('admin_user.id NOT IN (:...excludedIds)', {
          excludedIds,
        });
      }
    }

    qb.orderBy('admin_user.fullName', 'ASC').take(limit);

    const admins = await qb.getMany();
    return admins
      .map((admin) => toUserSummary(admin))
      .filter((item): item is SupportUserSummary => item !== null);
  }

  async findAdminConversations(
    adminUser: AuthenticatedUser,
    query: SupportConversationsQueryDto,
  ): Promise<PaginatedSupportResponse<SupportConversationSummaryResponse>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const qb = this.supportConversationRepository
      .createQueryBuilder('conv')
      .innerJoin(
        SupportConversationMember,
        'my_member',
        'my_member.conversationId = conv.id AND my_member.userId = :adminId AND my_member.isActive = true AND my_member.deletedAt IS NULL',
        { adminId: adminUser.id },
      );

    this.applyConversationFilters(qb, query);

    qb.orderBy('conv.updatedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [conversations, total] = await qb.getManyAndCount();
    const items = await this.hydrateConversations(conversations);

    return {
      items,
      meta: new PaginationMetaDto(page, limit, total),
    };
  }

  private async resolveValidatedAdminDirectTarget(
    adminUserId: string,
    targetAdminId: string,
  ): Promise<{ currentAdmin: User; targetAdmin: User; pairKey: string }> {
    if (targetAdminId === adminUserId) {
      throw new BadRequestException(
        'Không thể tạo hội thoại trực tiếp với chính mình',
      );
    }

    const [currentAdmin, targetAdmin] = await Promise.all([
      this.requireActiveAdmin(adminUserId),
      this.userRepository.findOne({ where: { id: targetAdminId } }),
    ]);

    if (!targetAdmin) {
      throw new NotFoundException('Không tìm thấy quản trị viên đích');
    }
    if (!isAdminRole(targetAdmin.role) || !targetAdmin.isActive) {
      throw new BadRequestException(
        'Chỉ có thể tạo hội thoại trực tiếp với quản trị viên đang hoạt động',
      );
    }

    return {
      currentAdmin,
      targetAdmin,
      pairKey: buildAdminDirectPairKey(adminUserId, targetAdminId),
    };
  }

  /**
   * Kiểm tra hội thoại nội bộ 1-1 giữa 2 quản trị viên (chỉ đọc, không tạo mới trong DB).
   */
  async findAdminDirectConversationByTarget(
    adminUser: AuthenticatedUser,
    targetAdminId: string,
  ): Promise<SupportConversationDetailResponse | null> {
    const { pairKey } = await this.resolveValidatedAdminDirectTarget(
      adminUser.id,
      targetAdminId,
    );

    const existing = await this.supportConversationRepository.findOne({
      where: {
        type: SupportConversationType.ADMIN_DIRECT,
        directPairKey: pairKey,
      },
    });
    if (!existing) {
      return null;
    }

    return this.buildConversationDetail(existing);
  }

  async createOrGetAdminDirectConversation(
    adminUser: AuthenticatedUser,
    dto: CreateAdminDirectConversationDto,
  ): Promise<SupportConversationDetailResponse> {
    const { currentAdmin, targetAdmin, pairKey } =
      await this.resolveValidatedAdminDirectTarget(
        adminUser.id,
        dto.targetAdminId,
      );

    const existing = await this.supportConversationRepository.findOne({
      where: {
        type: SupportConversationType.ADMIN_DIRECT,
        directPairKey: pairKey,
      },
    });
    if (existing) {
      return this.buildConversationDetail(existing);
    }

    const subject =
      dto.subject?.trim() ||
      `Trao đổi nội bộ: ${currentAdmin.fullName} & ${targetAdmin.fullName}`.slice(
        0,
        200,
      );

    try {
      const savedConversation = await this.dataSource.transaction(
        async (manager) => {
          const convRepo = manager.getRepository(SupportConversation);
          const memberRepo = manager.getRepository(SupportConversationMember);
          const historyRepo = manager.getRepository(SupportRequestHistory);

          const now = new Date();
          const createdConv = await convRepo.save(
            convRepo.create({
              type: SupportConversationType.ADMIN_DIRECT,
              subject,
              status: SupportConversationStatus.ACTIVE,
              clientId: null,
              relatedEntityType: null,
              relatedEntityId: null,
              directPairKey: pairKey,
              createdBy: adminUser.id,
              primaryAdminId: adminUser.id,
              closedAt: null,
            }),
          );

          await memberRepo.save([
            memberRepo.create({
              conversationId: createdConv.id,
              userId: adminUser.id,
              memberRole: SupportConversationMemberRole.PRIMARY_ADMIN,
              joinedAt: now,
              addedBy: adminUser.id,
              leftAt: null,
              isActive: true,
            }),
            memberRepo.create({
              conversationId: createdConv.id,
              userId: targetAdmin.id,
              memberRole: SupportConversationMemberRole.ADMIN_COLLABORATOR,
              joinedAt: now,
              addedBy: adminUser.id,
              leftAt: null,
              isActive: true,
            }),
          ]);

          await historyRepo.save(
            historyRepo.create({
              requestId: null,
              conversationId: createdConv.id,
              actorId: adminUser.id,
              action: SupportHistoryAction.ADMIN_DIRECT_CREATED,
              detail: `${currentAdmin.fullName} đã mở hội thoại nội bộ với ${targetAdmin.fullName}`,
              metadata: {
                targetAdminId: targetAdmin.id,
              },
            }),
          );

          return createdConv;
        },
      );

      return this.buildConversationDetail(savedConversation);
    } catch (error) {
      if (isUniqueViolationError(error)) {
        const conflictedExisting =
          await this.supportConversationRepository.findOne({
            where: {
              type: SupportConversationType.ADMIN_DIRECT,
              directPairKey: pairKey,
            },
          });
        if (conflictedExisting) {
          return this.buildConversationDetail(conflictedExisting);
        }
      }
      throw error;
    }
  }

  async findAdminConversationDetail(
    adminUser: AuthenticatedUser,
    conversationId: string,
  ): Promise<SupportConversationDetailResponse> {
    const conversation = await this.requireAdminConversationMembership(
      adminUser.id,
      conversationId,
    );
    return this.buildConversationDetail(conversation);
  }

  async getConversationMembers(
    adminUser: AuthenticatedUser,
    conversationId: string,
  ): Promise<SupportConversationMemberResponse[]> {
    const conversation = await this.requireAdminConversationMembership(
      adminUser.id,
      conversationId,
    );
    const members = await this.supportMemberRepository.find({
      where: { conversationId: conversation.id, isActive: true },
      order: { joinedAt: 'ASC' },
    });
    const usersMap = await this.loadUsersMap(members.map((m) => m.userId));
    return members.map((member) => ({
      id: member.id,
      conversationId: member.conversationId,
      userId: member.userId,
      memberRole: member.memberRole,
      joinedAt: member.joinedAt,
      addedBy: member.addedBy,
      leftAt: member.leftAt,
      isActive: member.isActive,
      user: usersMap.get(member.userId) ?? null,
    }));
  }

  async addAdminCollaborator(
    adminUser: AuthenticatedUser,
    conversationId: string,
    dto: AddSupportMemberDto,
  ): Promise<SupportConversationDetailResponse> {
    const currentAdmin = await this.requireActiveAdmin(adminUser.id);
    const targetAdmin = await this.userRepository.findOne({
      where: { id: dto.adminId },
    });
    if (!targetAdmin) {
      throw new NotFoundException('Không tìm thấy quản trị viên cần thêm');
    }
    if (!isAdminRole(targetAdmin.role) || !targetAdmin.isActive) {
      throw new BadRequestException(
        'Chỉ có thể thêm quản trị viên đang hoạt động vào hội thoại hỗ trợ',
      );
    }

    const updatedConversation = await this.dataSource.transaction(
      async (manager) => {
        const convRepo = manager.getRepository(SupportConversation);
        const memberRepo = manager.getRepository(SupportConversationMember);
        const requestRepo = manager.getRepository(SupportRequest);
        const historyRepo = manager.getRepository(SupportRequestHistory);

        const conversation = await convRepo.findOne({
          where: { id: conversationId },
        });
        if (!conversation) {
          throw new NotFoundException('Không tìm thấy hội thoại hỗ trợ');
        }

        const callerMembership = await memberRepo.findOne({
          where: {
            conversationId: conversation.id,
            userId: adminUser.id,
            isActive: true,
          },
        });
        if (!callerMembership) {
          throw new ForbiddenException(
            'Bạn không phải thành viên của hội thoại này',
          );
        }

        if (conversation.type === SupportConversationType.ADMIN_DIRECT) {
          throw new BadRequestException(
            'Không thể thêm quản trị viên khác vào hội thoại trực tiếp 1-1',
          );
        }

        if (conversation.status === SupportConversationStatus.CLOSED) {
          throw new BadRequestException(
            'Hội thoại đã đóng, không thể thêm thành viên mới',
          );
        }

        const existingTargetMember = await memberRepo.findOne({
          where: {
            conversationId: conversation.id,
            userId: targetAdmin.id,
          },
        });

        if (existingTargetMember?.isActive) {
          throw new ConflictException(
            'Quản trị viên này đã là thành viên của hội thoại',
          );
        }

        const now = new Date();
        if (existingTargetMember) {
          existingTargetMember.isActive = true;
          existingTargetMember.leftAt = null;
          existingTargetMember.addedBy = adminUser.id;
          existingTargetMember.joinedAt = now;
          existingTargetMember.memberRole =
            SupportConversationMemberRole.ADMIN_COLLABORATOR;
          await memberRepo.save(existingTargetMember);
        } else {
          await memberRepo.save(
            memberRepo.create({
              conversationId: conversation.id,
              userId: targetAdmin.id,
              memberRole: SupportConversationMemberRole.ADMIN_COLLABORATOR,
              joinedAt: now,
              addedBy: adminUser.id,
              leftAt: null,
              isActive: true,
            }),
          );
        }

        const linkedRequest = await requestRepo.findOne({
          where: { conversationId: conversation.id },
          order: { createdAt: 'DESC' },
        });

        await historyRepo.save(
          historyRepo.create({
            requestId: linkedRequest?.id ?? null,
            conversationId: conversation.id,
            actorId: adminUser.id,
            action: SupportHistoryAction.ADMIN_ADDED,
            detail: `${formatAdminActorLabel(currentAdmin.fullName)} đã thêm ${targetAdmin.fullName} vào hội thoại`,
            metadata: {
              addedAdminId: targetAdmin.id,
              primaryAdminId: conversation.primaryAdminId,
            },
          }),
        );

        return conversation;
      },
    );

    const adminTab =
      updatedConversation.type === SupportConversationType.ADMIN_GROUP ||
      updatedConversation.type === SupportConversationType.ADMIN_DIRECT
        ? 'admin'
        : 'client';

    const notificationTasks: Promise<unknown>[] = [
      this.notificationsService.createSupportNotice({
        recipientId: targetAdmin.id,
        actorId: adminUser.id,
        type: NotificationType.SUPPORT_ADMIN_ASSIGNED,
        title: 'Bạn được phân công hỗ trợ hội thoại mới',
        description: `${currentAdmin.fullName} đã thêm bạn vào hội thoại "${updatedConversation.subject}".`,
        targetPath: `/admin/messages?tab=${adminTab}&conversationId=${updatedConversation.id}`,
      }),
    ];

    if (updatedConversation.clientId) {
      notificationTasks.push(
        this.notificationsService.createSupportNotice({
          recipientId: updatedConversation.clientId,
          actorId: adminUser.id,
          type: NotificationType.SUPPORT_ADMIN_ADDED,
          title: 'Có thêm quản trị viên tham gia hỗ trợ',
          description: `${formatAdminActorLabel(targetAdmin.fullName)} đã được thêm vào hội thoại "${updatedConversation.subject}".`,
          targetPath: `/messages?tab=support&conversationId=${updatedConversation.id}`,
        }),
      );
    }

    await Promise.all(notificationTasks);

    return this.buildConversationDetail(updatedConversation);
  }

  async removeAdminCollaborator(
    adminUser: AuthenticatedUser,
    conversationId: string,
    targetAdminId: string,
  ): Promise<SupportConversationDetailResponse> {
    const currentAdmin = await this.requireActiveAdmin(adminUser.id);
    const targetAdmin = await this.userRepository.findOne({
      where: { id: targetAdminId },
    });

    const updatedConversation = await this.dataSource.transaction(
      async (manager) => {
        const convRepo = manager.getRepository(SupportConversation);
        const memberRepo = manager.getRepository(SupportConversationMember);
        const requestRepo = manager.getRepository(SupportRequest);
        const historyRepo = manager.getRepository(SupportRequestHistory);

        const conversation = await convRepo.findOne({
          where: { id: conversationId },
        });
        if (!conversation) {
          throw new NotFoundException('Không tìm thấy hội thoại hỗ trợ');
        }

        if (conversation.type === SupportConversationType.ADMIN_DIRECT) {
          throw new BadRequestException(
            'Không thể xóa thành viên khỏi hội thoại trực tiếp 1-1',
          );
        }

        if (conversation.primaryAdminId !== adminUser.id) {
          throw new ForbiddenException(
            'Chỉ quản trị viên phụ trách chính mới có quyền xóa quản trị viên hỗ trợ khỏi yêu cầu này',
          );
        }

        if (targetAdminId === adminUser.id) {
          throw new BadRequestException(
            'Không thể tự xóa quản trị viên phụ trách chính khỏi hội thoại',
          );
        }

        const targetMembership = await memberRepo.findOne({
          where: {
            conversationId: conversation.id,
            userId: targetAdminId,
            isActive: true,
          },
        });
        if (!targetMembership) {
          throw new NotFoundException(
            'Quản trị viên này hiện không phải thành viên hoạt động của hội thoại',
          );
        }

        if (
          targetMembership.memberRole !==
          SupportConversationMemberRole.ADMIN_COLLABORATOR
        ) {
          throw new BadRequestException(
            'Chỉ có thể xóa quản trị viên hỗ trợ được thêm vào hội thoại',
          );
        }

        const now = new Date();
        targetMembership.isActive = false;
        targetMembership.leftAt = now;
        await memberRepo.save(targetMembership);

        const linkedRequest = await requestRepo.findOne({
          where: { conversationId: conversation.id },
          order: { createdAt: 'DESC' },
        });

        const targetDisplayName = targetAdmin?.fullName ?? 'Quản trị viên';
        await historyRepo.save(
          historyRepo.create({
            requestId: linkedRequest?.id ?? null,
            conversationId: conversation.id,
            actorId: adminUser.id,
            action: SupportHistoryAction.ADMIN_REMOVED,
            detail: `${formatAdminActorLabel(currentAdmin.fullName)} đã xóa ${targetDisplayName} khỏi hội thoại`,
            metadata: {
              removedAdminId: targetAdminId,
              primaryAdminId: conversation.primaryAdminId,
            },
          }),
        );

        return conversation;
      },
    );

    if (targetAdmin && isAdminRole(targetAdmin.role)) {
      await this.notificationsService.createSupportNotice({
        recipientId: targetAdmin.id,
        actorId: adminUser.id,
        type: NotificationType.SUPPORT_ADMIN_REMOVED,
        title: 'Bạn đã được gỡ khỏi hội thoại hỗ trợ',
        description: `${currentAdmin.fullName} đã cập nhật lại danh sách quản trị viên trong hội thoại "${updatedConversation.subject}".`,
        targetPath: '/admin/support',
      });
    }

    return this.buildConversationDetail(updatedConversation);
  }

  async createAdminGroupConversation(
    adminUser: AuthenticatedUser,
    dto: CreateAdminGroupConversationDto,
  ): Promise<SupportConversationDetailResponse> {
    const currentAdmin = await this.requireActiveAdmin(adminUser.id);

    const uniqueTargetIds = [...new Set(dto.memberIds)].filter(
      (id) => id !== adminUser.id,
    );
    if (uniqueTargetIds.length < 2) {
      throw new BadRequestException(
        'Nhóm quản trị cần tối thiểu 3 thành viên (bạn và ít nhất 2 quản trị viên khác)',
      );
    }

    const targetUsers = await this.userRepository.find({
      where: { id: In(uniqueTargetIds) },
    });
    if (targetUsers.length !== uniqueTargetIds.length) {
      throw new NotFoundException(
        'Một hoặc nhiều tài khoản quản trị viên được chọn không tồn tại',
      );
    }

    const hasNonAdminOrInactive = targetUsers.some(
      (user) => !isAdminRole(user.role) || !user.isActive,
    );
    if (hasNonAdminOrInactive) {
      throw new BadRequestException(
        'Chỉ được phép tạo nhóm với các quản trị viên đang hoạt động, không được phép thêm người dùng (Client)',
      );
    }

    const subject = dto.subject.trim().slice(0, 120);
    const savedConversation = await this.dataSource.transaction(
      async (manager) => {
        const convRepo = manager.getRepository(SupportConversation);
        const memberRepo = manager.getRepository(SupportConversationMember);
        const historyRepo = manager.getRepository(SupportRequestHistory);

        const now = new Date();
        const createdConv = await convRepo.save(
          convRepo.create({
            type: SupportConversationType.ADMIN_GROUP,
            subject,
            avatarUrl: null,
            status: SupportConversationStatus.ACTIVE,
            clientId: null,
            relatedEntityType: null,
            relatedEntityId: null,
            directPairKey: null,
            createdBy: adminUser.id,
            primaryAdminId: adminUser.id,
            closedAt: null,
          }),
        );

        await memberRepo.save([
          memberRepo.create({
            conversationId: createdConv.id,
            userId: adminUser.id,
            memberRole: SupportConversationMemberRole.PRIMARY_ADMIN,
            joinedAt: now,
            addedBy: adminUser.id,
            leftAt: null,
            isActive: true,
          }),
          ...targetUsers.map((admin) =>
            memberRepo.create({
              conversationId: createdConv.id,
              userId: admin.id,
              memberRole: SupportConversationMemberRole.ADMIN_COLLABORATOR,
              joinedAt: now,
              addedBy: adminUser.id,
              leftAt: null,
              isActive: true,
            }),
          ),
        ]);

        await historyRepo.save(
          historyRepo.create({
            requestId: null,
            conversationId: createdConv.id,
            actorId: adminUser.id,
            action: SupportHistoryAction.ADMIN_GROUP_CREATED,
            detail: `${currentAdmin.fullName} đã tạo nhóm quản trị "${subject}" với ${targetUsers.length + 1} thành viên`,
            metadata: {
              memberIds: [adminUser.id, ...uniqueTargetIds],
            },
          }),
        );

        return createdConv;
      },
    );

    await Promise.all(
      targetUsers.map((admin) =>
        this.notificationsService.createSupportNotice({
          recipientId: admin.id,
          actorId: adminUser.id,
          type: NotificationType.SUPPORT_ADMIN_ASSIGNED,
          title: `Bạn được thêm vào nhóm quản trị "${subject}"`,
          description: `${currentAdmin.fullName} đã tạo nhóm hội thoại quản trị mới.`,
          targetPath: `/admin/messages?tab=admin&conversationId=${savedConversation.id}`,
        }),
      ),
    );

    return this.buildConversationDetail(savedConversation);
  }

  async updateAdminGroupSubject(
    adminUser: AuthenticatedUser,
    conversationId: string,
    dto: UpdateAdminGroupSubjectDto,
  ): Promise<SupportConversationDetailResponse> {
    const currentAdmin = await this.requireActiveAdmin(adminUser.id);

    const baseTime = new Date();
    const txResult = await this.dataSource.transaction(async (manager) => {
      const convRepo = manager.getRepository(SupportConversation);
      const memberRepo = manager.getRepository(SupportConversationMember);
      const historyRepo = manager.getRepository(SupportRequestHistory);
      const msgRepo = manager.getRepository(Message);

      const conversation = await convRepo.findOne({
        where: { id: conversationId },
      });
      if (!conversation) {
        throw new NotFoundException('Không tìm thấy hội thoại nhóm quản trị');
      }
      if (conversation.type !== SupportConversationType.ADMIN_GROUP) {
        throw new BadRequestException(
          'Chỉ có thể đổi tên đối với hội thoại nhóm quản trị',
        );
      }

      const membership = await memberRepo.findOne({
        where: {
          conversationId: conversation.id,
          userId: adminUser.id,
          isActive: true,
        },
      });
      if (!membership) {
        throw new ForbiddenException(
          'Bạn không phải thành viên của nhóm quản trị này',
        );
      }

      const nextSubject = dto.subject.trim().slice(0, 120);
      const previousSubject = conversation.subject;
      const previousAvatarUrl = conversation.avatarUrl ?? null;
      conversation.subject = nextSubject;

      let avatarChanged = false;
      if (dto.avatarUrl !== undefined) {
        const nextAvatar = dto.avatarUrl
          ? dto.avatarUrl.trim().slice(0, 500)
          : null;
        avatarChanged = nextAvatar !== previousAvatarUrl;
        conversation.avatarUrl = nextAvatar;
      }

      const subjectChanged = previousSubject !== nextSubject;
      const systemContents: string[] = [];
      const detailParts: string[] = [];
      if (subjectChanged) {
        detailParts.push(
          `đã đổi tên nhóm từ "${previousSubject}" thành "${nextSubject}"`,
        );
        systemContents.push(
          `${currentAdmin.fullName} đã đổi tên nhóm ${previousSubject} thành ${nextSubject}`,
        );
      }
      if (avatarChanged) {
        detailParts.push(
          conversation.avatarUrl
            ? 'đã cập nhật ảnh đại diện nhóm'
            : 'đã gỡ ảnh đại diện nhóm',
        );
        systemContents.push(
          conversation.avatarUrl
            ? `${currentAdmin.fullName} đã cập nhật ảnh đại diện nhóm`
            : `${currentAdmin.fullName} đã gỡ ảnh đại diện nhóm`,
        );
      }
      if (detailParts.length === 0) {
        detailParts.push(`đã cập nhật thông tin nhóm "${nextSubject}"`);
      }

      const lastMessageTime = new Date(
        baseTime.getTime() + Math.max(0, systemContents.length - 1),
      );
      if (systemContents.length > 0) {
        conversation.updatedAt = lastMessageTime;
      }

      const saved = await convRepo.save(conversation);

      const savedMessages: Message[] = [];
      if (systemContents.length > 0 && msgRepo) {
        for (let i = 0; i < systemContents.length; i += 1) {
          const msgTime = new Date(baseTime.getTime() + i);
          const msg = await msgRepo.save(
            msgRepo.create({
              conversationScope: MessageConversationScope.SUPPORT,
              socialConversationId: null,
              supportConversationId: saved.id,
              senderId: adminUser.id,
              type: MessageType.SYSTEM,
              content: systemContents[i],
              attachments: [],
              sharedPostId: null,
              sharedPostUrl: null,
              replyToMessageId: null,
              clientMessageId: null,
              createdAt: msgTime,
              updatedAt: msgTime,
            }),
          );
          savedMessages.push(msg);
        }
        if (typeof memberRepo.update === 'function') {
          await memberRepo.update(
            { conversationId: saved.id, userId: adminUser.id },
            { lastReadAt: lastMessageTime },
          );
        }
      }

      await historyRepo.save(
        historyRepo.create({
          requestId: null,
          conversationId: saved.id,
          actorId: adminUser.id,
          action: SupportHistoryAction.ADMIN_GROUP_UPDATED,
          detail: `${currentAdmin.fullName} ${detailParts.join(' và ')}`,
          metadata: {
            previousSubject,
            nextSubject,
            avatarUrl: saved.avatarUrl ?? null,
          },
        }),
      );

      return { saved, savedMessages, hasChanges: systemContents.length > 0 };
    });

    // Dựng response trước rồi mới phát WebSocket để tránh khung chat cập nhật trước lúc API trả về và báo thành công
    const detail = await this.buildConversationDetail(txResult.saved);

    if (this.realtimeGateway && txResult.hasChanges) {
      const memberIds = [
        ...new Set(
          detail.members.filter((m) => m.isActive).map((m) => m.userId),
        ),
      ];

      if (memberIds.length > 0) {
        const senderSummary = {
          id: currentAdmin.id,
          fullName: currentAdmin.fullName,
          avatarUrl: currentAdmin.avatarUrl ?? null,
          role: currentAdmin.role,
          isOnline: Boolean(currentAdmin.isOnline),
        };

        for (const msg of txResult.savedMessages) {
          const payload: MessageResponse = {
            id: msg.id,
            scope: MessageConversationScope.SUPPORT,
            conversationId: txResult.saved.id,
            conversationType: 'ADMIN_GROUP',
            senderId: currentAdmin.id,
            sender: senderSummary,
            type: MessageType.SYSTEM,
            content: msg.content,
            attachments: [],
            sharedPostId: null,
            sharedPostUrl: null,
            sharedPost: null,
            replyToMessageId: null,
            replyTo: null,
            clientMessageId: null,
            createdAt: (msg.createdAt ?? baseTime).toISOString(),
            updatedAt: (
              msg.updatedAt ??
              msg.createdAt ??
              baseTime
            ).toISOString(),
          };
          this.realtimeGateway.emitToUsers(
            memberIds,
            'message.created',
            payload,
          );
        }

        const updatedEvent: ConversationUpdatedPayload = {
          scope: MessageConversationScope.SUPPORT,
          conversationId: txResult.saved.id,
          title: txResult.saved.subject,
          avatarUrl: txResult.saved.avatarUrl ?? null,
          updatedAt: (txResult.saved.updatedAt ?? baseTime).toISOString(),
        };
        this.realtimeGateway.emitToUsers(
          memberIds,
          'conversation.updated',
          updatedEvent,
        );
      }
    }

    return detail;
  }

  async transferAdminGroupOwnership(
    adminUser: AuthenticatedUser,
    conversationId: string,
    dto: TransferAdminGroupOwnerDto,
  ): Promise<SupportConversationDetailResponse> {
    const currentAdmin = await this.requireActiveAdmin(adminUser.id);

    if (dto.newOwnerId === adminUser.id) {
      throw new BadRequestException(
        'Bạn hiện đã là trưởng nhóm của cuộc hội thoại này',
      );
    }

    const targetAdmin = await this.userRepository.findOne({
      where: { id: dto.newOwnerId },
    });
    if (
      !targetAdmin ||
      !isAdminRole(targetAdmin.role) ||
      !targetAdmin.isActive
    ) {
      throw new BadRequestException(
        'Chỉ có thể trao quyền trưởng nhóm cho quản trị viên đang hoạt động',
      );
    }

    const updatedConv = await this.dataSource.transaction(async (manager) => {
      const convRepo = manager.getRepository(SupportConversation);
      const memberRepo = manager.getRepository(SupportConversationMember);
      const historyRepo = manager.getRepository(SupportRequestHistory);

      const conversation = await convRepo.findOne({
        where: { id: conversationId },
      });
      if (!conversation) {
        throw new NotFoundException('Không tìm thấy hội thoại nhóm quản trị');
      }
      if (conversation.type !== SupportConversationType.ADMIN_GROUP) {
        throw new BadRequestException(
          'Chỉ hỗ trợ trao quyền trưởng nhóm cho hội thoại nhóm quản trị',
        );
      }
      if (conversation.primaryAdminId !== adminUser.id) {
        throw new ForbiddenException(
          'Chỉ trưởng nhóm mới có quyền trao quyền trưởng nhóm',
        );
      }

      const [callerMembership, targetMembership] = await Promise.all([
        memberRepo.findOne({
          where: {
            conversationId: conversation.id,
            userId: adminUser.id,
            isActive: true,
          },
        }),
        memberRepo.findOne({
          where: {
            conversationId: conversation.id,
            userId: dto.newOwnerId,
            isActive: true,
          },
        }),
      ]);

      if (!callerMembership) {
        throw new ForbiddenException(
          'Bạn không phải thành viên của nhóm quản trị này',
        );
      }
      if (!targetMembership) {
        throw new NotFoundException(
          'Quản trị viên được chọn hiện không phải thành viên hoạt động của nhóm',
        );
      }

      callerMembership.memberRole =
        SupportConversationMemberRole.ADMIN_COLLABORATOR;
      targetMembership.memberRole = SupportConversationMemberRole.PRIMARY_ADMIN;
      await memberRepo.save([callerMembership, targetMembership]);

      conversation.primaryAdminId = dto.newOwnerId;
      const saved = await convRepo.save(conversation);

      await historyRepo.save(
        historyRepo.create({
          requestId: null,
          conversationId: saved.id,
          actorId: adminUser.id,
          action: SupportHistoryAction.ADMIN_GROUP_OWNER_TRANSFERRED,
          detail: `${currentAdmin.fullName} đã trao quyền trưởng nhóm cho ${targetAdmin.fullName}`,
          metadata: {
            previousOwnerId: adminUser.id,
            newOwnerId: dto.newOwnerId,
          },
        }),
      );

      return saved;
    });

    await this.notificationsService.createSupportNotice({
      recipientId: targetAdmin.id,
      actorId: adminUser.id,
      type: NotificationType.SUPPORT_ADMIN_ASSIGNED,
      title: `Bạn trở thành trưởng nhóm "${updatedConv.subject}"`,
      description: `${currentAdmin.fullName} đã trao quyền trưởng nhóm cho bạn.`,
      targetPath: `/admin/messages?tab=admin&conversationId=${updatedConv.id}`,
    });

    return this.buildConversationDetail(updatedConv);
  }

  async dissolveAdminGroupConversation(
    adminUser: AuthenticatedUser,
    conversationId: string,
  ): Promise<{ conversationId: string; dissolved: boolean }> {
    const currentAdmin = await this.requireActiveAdmin(adminUser.id);

    await this.dataSource.transaction(async (manager) => {
      const convRepo = manager.getRepository(SupportConversation);
      const memberRepo = manager.getRepository(SupportConversationMember);
      const historyRepo = manager.getRepository(SupportRequestHistory);

      const conversation = await convRepo.findOne({
        where: { id: conversationId },
      });
      if (!conversation) {
        throw new NotFoundException('Không tìm thấy hội thoại nhóm quản trị');
      }
      if (conversation.type !== SupportConversationType.ADMIN_GROUP) {
        throw new BadRequestException(
          'Chỉ hỗ trợ xóa đối với hội thoại nhóm quản trị',
        );
      }
      if (conversation.primaryAdminId !== adminUser.id) {
        throw new ForbiddenException(
          'Chỉ trưởng nhóm mới có quyền xóa nhóm quản trị',
        );
      }

      const now = new Date();
      const activeMembers = await memberRepo.find({
        where: { conversationId: conversation.id, isActive: true },
      });
      if (activeMembers.length > 0) {
        for (const member of activeMembers) {
          member.isActive = false;
          member.leftAt = now;
        }
        await memberRepo.save(activeMembers);
      }

      conversation.status = SupportConversationStatus.CLOSED;
      conversation.closedAt = now;
      await convRepo.save(conversation);

      await historyRepo.save(
        historyRepo.create({
          requestId: null,
          conversationId: conversation.id,
          actorId: adminUser.id,
          action: SupportHistoryAction.ADMIN_GROUP_DISSOLVED,
          detail: `${currentAdmin.fullName} đã xóa nhóm quản trị "${conversation.subject}"`,
          metadata: {
            dissolvedBy: adminUser.id,
          },
        }),
      );

      await convRepo.softDelete(conversation.id);
    });

    return { conversationId, dissolved: true };
  }

  async leaveAdminGroupConversation(
    adminUser: AuthenticatedUser,
    conversationId: string,
  ): Promise<{ conversationId: string; left: boolean }> {
    const currentAdmin = await this.requireActiveAdmin(adminUser.id);

    await this.dataSource.transaction(async (manager) => {
      const convRepo = manager.getRepository(SupportConversation);
      const memberRepo = manager.getRepository(SupportConversationMember);
      const historyRepo = manager.getRepository(SupportRequestHistory);

      const conversation = await convRepo.findOne({
        where: { id: conversationId },
      });
      if (!conversation) {
        throw new NotFoundException('Không tìm thấy hội thoại nhóm quản trị');
      }
      if (conversation.type !== SupportConversationType.ADMIN_GROUP) {
        throw new BadRequestException(
          'Chỉ hỗ trợ rời khỏi hội thoại nhóm quản trị',
        );
      }

      const membership = await memberRepo.findOne({
        where: {
          conversationId: conversation.id,
          userId: adminUser.id,
          isActive: true,
        },
      });
      if (!membership) {
        throw new ForbiddenException(
          'Bạn không phải thành viên của nhóm quản trị này',
        );
      }

      const now = new Date();
      membership.isActive = false;
      membership.leftAt = now;
      await memberRepo.save(membership);

      const remainingMembers = await memberRepo.find({
        where: { conversationId: conversation.id, isActive: true },
        order: { joinedAt: 'ASC' },
      });

      if (
        conversation.primaryAdminId === adminUser.id ||
        membership.memberRole === SupportConversationMemberRole.PRIMARY_ADMIN
      ) {
        if (remainingMembers.length > 0) {
          const nextOwner = remainingMembers[0];
          nextOwner.memberRole = SupportConversationMemberRole.PRIMARY_ADMIN;
          await memberRepo.save(nextOwner);
          conversation.primaryAdminId = nextOwner.userId;
        } else {
          conversation.status = SupportConversationStatus.CLOSED;
          conversation.closedAt = now;
        }
        await convRepo.save(conversation);
      }

      await historyRepo.save(
        historyRepo.create({
          requestId: null,
          conversationId: conversation.id,
          actorId: adminUser.id,
          action: SupportHistoryAction.ADMIN_GROUP_MEMBER_LEFT,
          detail: `${currentAdmin.fullName} đã rời khỏi nhóm quản trị`,
          metadata: {
            remainingCount: remainingMembers.length,
            newPrimaryAdminId: conversation.primaryAdminId,
          },
        }),
      );
    });

    return { conversationId, left: true };
  }

  async initiatePostAppealOutreach(
    adminUser: AuthenticatedUser,
    appealId: string,
  ): Promise<SupportConversationDetailResponse> {
    // TODO: Extend admin-initiated conversation for additional business workflows.
    const currentAdmin = await this.requireActiveAdmin(adminUser.id);

    const appeal = await this.postAppealRepository.findOne({
      where: { id: appealId },
    });
    if (!appeal) {
      throw new NotFoundException('Không tìm thấy đơn khiếu nại bài viết');
    }

    const appellant = await this.userRepository.findOne({
      where: { id: appeal.appellantId },
    });
    if (!appellant) {
      throw new NotFoundException('Không tìm thấy người gửi khiếu nại');
    }

    const existingOutreach = await this.supportConversationRepository.findOne({
      where: {
        relatedEntityType: SupportRelatedEntityType.POST_APPEAL,
        relatedEntityId: appeal.id,
      },
    });
    if (existingOutreach) {
      return this.buildConversationDetail(existingOutreach);
    }

    const subject =
      `Trao đổi khiếu nại bài viết: ${appeal.reasonCategory}`.slice(0, 200);

    try {
      const savedOutreach = await this.dataSource.transaction(
        async (manager) => {
          const convRepo = manager.getRepository(SupportConversation);
          const memberRepo = manager.getRepository(SupportConversationMember);
          const historyRepo = manager.getRepository(SupportRequestHistory);

          const now = new Date();
          const createdConv = await convRepo.save(
            convRepo.create({
              type: SupportConversationType.ADMIN_OUTREACH,
              subject,
              status: SupportConversationStatus.ACTIVE,
              clientId: appeal.appellantId,
              relatedEntityType: SupportRelatedEntityType.POST_APPEAL,
              relatedEntityId: appeal.id,
              directPairKey: null,
              createdBy: adminUser.id,
              primaryAdminId: adminUser.id,
              closedAt: null,
            }),
          );

          await memberRepo.save([
            memberRepo.create({
              conversationId: createdConv.id,
              userId: appeal.appellantId,
              memberRole: SupportConversationMemberRole.CLIENT,
              joinedAt: now,
              addedBy: adminUser.id,
              leftAt: null,
              isActive: true,
            }),
            memberRepo.create({
              conversationId: createdConv.id,
              userId: adminUser.id,
              memberRole: SupportConversationMemberRole.PRIMARY_ADMIN,
              joinedAt: now,
              addedBy: adminUser.id,
              leftAt: null,
              isActive: true,
            }),
          ]);

          await historyRepo.save(
            historyRepo.create({
              requestId: null,
              conversationId: createdConv.id,
              actorId: adminUser.id,
              action: SupportHistoryAction.OUTREACH_INITIATED,
              detail: `Quản trị viên ${currentAdmin.fullName} đã khởi tạo hội thoại trao đổi về khiếu nại bài viết`,
              metadata: {
                appealId: appeal.id,
                postId: appeal.postId,
              },
            }),
          );

          return createdConv;
        },
      );

      await this.notificationsService.createSupportNotice({
        recipientId: appeal.appellantId,
        actorId: adminUser.id,
        type: NotificationType.SUPPORT_OUTREACH_INITIATED,
        title: 'Quản trị viên đã mở hội thoại trao đổi về khiếu nại',
        description: `Quản trị viên ${currentAdmin.fullName} đã khởi tạo kênh trao đổi cho đơn khiếu nại bài viết của bạn.`,
        targetPath: `/messages?tab=support&conversationId=${savedOutreach.id}`,
      });

      return this.buildConversationDetail(savedOutreach);
    } catch (error) {
      if (isUniqueViolationError(error)) {
        const conflictedExisting =
          await this.supportConversationRepository.findOne({
            where: {
              relatedEntityType: SupportRelatedEntityType.POST_APPEAL,
              relatedEntityId: appeal.id,
            },
          });
        if (conflictedExisting) {
          return this.buildConversationDetail(conflictedExisting);
        }
      }
      throw error;
    }
  }

  private async ensureSupportMembershipActive(
    memberRepo: Repository<SupportConversationMember>,
    conversationId: string,
    userId: string,
    memberRole: SupportConversationMemberRole,
    addedBy: string,
    now: Date,
  ): Promise<void> {
    const existing = await memberRepo.findOne({
      where: { conversationId, userId },
    });
    if (existing) {
      if (!existing.isActive || existing.memberRole !== memberRole) {
        existing.isActive = true;
        existing.leftAt = null;
        existing.memberRole = memberRole;
        existing.addedBy = addedBy;
        await memberRepo.save(existing);
      }
      return;
    }

    await memberRepo.save(
      memberRepo.create({
        conversationId,
        userId,
        memberRole,
        joinedAt: now,
        addedBy,
        leftAt: null,
        isActive: true,
      }),
    );
  }

  private async syncSupportConversationLockState(
    manager: EntityManager,
    conversationId: string,
    actorId: string,
    actorName: string,
    now: Date,
  ): Promise<void> {
    const convRepo = manager.getRepository(SupportConversation);
    const requestRepo = manager.getRepository(SupportRequest);
    const historyRepo = manager.getRepository(SupportRequestHistory);

    const conversation = await convRepo.findOne({
      where: { id: conversationId },
    });
    if (
      !conversation ||
      conversation.type !== SupportConversationType.SUPPORT
    ) {
      return;
    }

    const linkedRequests = await requestRepo.find({
      where: { conversationId },
    });
    const hasActiveRequests = linkedRequests.some(
      (req) =>
        req.status === SupportRequestStatus.PENDING ||
        req.status === SupportRequestStatus.IN_PROGRESS,
    );

    if (
      hasActiveRequests &&
      conversation.status !== SupportConversationStatus.ACTIVE
    ) {
      await convRepo.update(conversation.id, {
        status: SupportConversationStatus.ACTIVE,
        closedAt: null,
      });
      await historyRepo.save(
        historyRepo.create({
          requestId: null,
          conversationId: conversation.id,
          actorId,
          action: SupportHistoryAction.CONVERSATION_UNLOCKED,
          detail: `Hội thoại hỗ trợ đã được mở khóa do vẫn còn yêu cầu đang xử lý (${actorName})`,
          metadata: null,
        }),
      );
      return;
    }

    if (
      !hasActiveRequests &&
      conversation.status !== SupportConversationStatus.CLOSED
    ) {
      await convRepo.update(conversation.id, {
        status: SupportConversationStatus.CLOSED,
        closedAt: now,
      });
      await historyRepo.save(
        historyRepo.create({
          requestId: null,
          conversationId: conversation.id,
          actorId,
          action: SupportHistoryAction.CONVERSATION_LOCKED,
          detail: `Hội thoại đã tự động khóa vì toàn bộ yêu cầu hỗ trợ liên kết đã được xử lý xong (${actorName})`,
          metadata: null,
        }),
      );
    }
  }

  private async requireActiveAdmin(adminId: string): Promise<User> {
    const admin = await this.userRepository.findOne({
      where: { id: adminId },
    });
    if (!admin || !isAdminRole(admin.role) || !admin.isActive) {
      throw new ForbiddenException(
        'Tài khoản quản trị viên không hợp lệ hoặc đã bị vô hiệu hóa',
      );
    }
    return admin;
  }

  private async requireAdminConversationMembership(
    adminId: string,
    conversationId: string,
  ): Promise<SupportConversation> {
    const conversation = await this.supportConversationRepository.findOne({
      where: { id: conversationId },
    });
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy hội thoại hỗ trợ');
    }

    const membership = await this.supportMemberRepository.findOne({
      where: {
        conversationId: conversation.id,
        userId: adminId,
        isActive: true,
      },
    });
    if (!membership) {
      throw new ForbiddenException(
        'Bạn không phải thành viên của hội thoại này',
      );
    }

    return conversation;
  }

  private applyRequestFilters(
    qb: ReturnType<Repository<SupportRequest>['createQueryBuilder']>,
    query: SupportRequestsQueryDto,
    includeClientSearch = false,
  ): void {
    if (query.status) {
      qb.andWhere('req.status = :status', { status: query.status });
    }
    if (query.category) {
      qb.andWhere('req.category = :category', { category: query.category });
    }
    const keyword = query.search?.trim();
    if (keyword) {
      if (includeClientSearch) {
        qb.andWhere(
          '(req.title ILIKE :kw OR req.description ILIKE :kw OR client.fullName ILIKE :kw OR client.email ILIKE :kw)',
          { kw: `%${keyword}%` },
        );
      } else {
        qb.andWhere('(req.title ILIKE :kw OR req.description ILIKE :kw)', {
          kw: `%${keyword}%`,
        });
      }
    }
  }

  private applyConversationFilters(
    qb: ReturnType<Repository<SupportConversation>['createQueryBuilder']>,
    query: SupportConversationsQueryDto,
  ): void {
    if (query.audience === 'CLIENT') {
      qb.andWhere('conv.type IN (:...audienceClientTypes)', {
        audienceClientTypes: [
          SupportConversationType.SUPPORT,
          SupportConversationType.ADMIN_OUTREACH,
        ],
      });
    } else if (query.audience === 'ADMIN') {
      qb.andWhere('conv.type IN (:...audienceAdminTypes)', {
        audienceAdminTypes: [
          SupportConversationType.ADMIN_DIRECT,
          SupportConversationType.ADMIN_GROUP,
        ],
      });
    }
    if (query.type) {
      qb.andWhere('conv.type = :type', { type: query.type });
    }
    if (query.status) {
      qb.andWhere('conv.status = :status', { status: query.status });
    }
    const keyword = query.search?.trim();
    if (keyword) {
      qb.andWhere(
        `(conv.subject ILIKE :kw OR EXISTS (
          SELECT 1
          FROM support_conversation_members sm
          INNER JOIN users su ON su.id = sm.user_id
          WHERE sm.conversation_id = conv.id
            AND sm.is_active = true
            AND sm."deletedAt" IS NULL
            AND (su.full_name ILIKE :kw OR su.email ILIKE :kw)
        ))`,
        { kw: `%${keyword}%` },
      );
    }
  }

  private async loadUsersMap(
    userIds: Array<string | null | undefined>,
  ): Promise<Map<string, SupportUserSummary>> {
    const uniqueIds = [
      ...new Set(userIds.filter((id): id is string => Boolean(id))),
    ];
    if (uniqueIds.length === 0) {
      return new Map();
    }

    const users = await this.userRepository.find({
      where: { id: In(uniqueIds) },
      select: ['id', 'fullName', 'email', 'avatarUrl', 'role', 'isOnline'],
    });

    const map = new Map<string, SupportUserSummary>();
    for (const user of users) {
      const summary = toUserSummary(user);
      if (summary) {
        map.set(user.id, summary);
      }
    }
    return map;
  }

  private async hydrateRequests(
    requests: SupportRequest[],
  ): Promise<SupportRequestItemResponse[]> {
    if (requests.length === 0) return [];

    const conversationIds = [
      ...new Set(
        requests
          .map((r) => r.conversationId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    const conversations =
      conversationIds.length > 0
        ? await this.supportConversationRepository.find({
            where: { id: In(conversationIds) },
          })
        : [];
    const convById = new Map(conversations.map((c) => [c.id, c]));

    const members =
      conversationIds.length > 0
        ? await this.supportMemberRepository.find({
            where: { conversationId: In(conversationIds), isActive: true },
          })
        : [];
    const memberCountByConv = new Map<string, number>();
    for (const m of members) {
      memberCountByConv.set(
        m.conversationId,
        (memberCountByConv.get(m.conversationId) ?? 0) + 1,
      );
    }

    const usersMap = await this.loadUsersMap([
      ...requests.map((r) => r.clientId),
      ...requests.map((r) => r.primaryAdminId),
    ]);

    return requests.map((req) => {
      const conv = req.conversationId
        ? (convById.get(req.conversationId) ?? null)
        : null;
      return {
        id: req.id,
        clientId: req.clientId,
        title: req.title,
        description: req.description,
        attachments: Array.isArray(req.attachments) ? req.attachments : [],
        category: req.category,
        status: req.status,
        primaryAdminId: req.primaryAdminId ?? null,
        conversationId: req.conversationId ?? null,
        acceptedAt: req.acceptedAt ?? null,
        resolvedAt: req.resolvedAt ?? null,
        closedAt: req.closedAt ?? null,
        createdAt: req.createdAt,
        updatedAt: req.updatedAt,
        client: usersMap.get(req.clientId) ?? null,
        primaryAdmin: req.primaryAdminId
          ? (usersMap.get(req.primaryAdminId) ?? null)
          : null,
        conversation: conv
          ? {
              id: conv.id,
              type: conv.type,
              subject: conv.subject,
              status: conv.status,
              memberCount: memberCountByConv.get(conv.id) ?? 0,
            }
          : null,
      };
    });
  }

  private async buildRequestDetail(
    request: SupportRequest,
  ): Promise<SupportRequestDetailResponse> {
    const [baseItem] = await this.hydrateRequests([request]);

    const members = request.conversationId
      ? await this.supportMemberRepository.find({
          where: { conversationId: request.conversationId, isActive: true },
          order: { joinedAt: 'ASC' },
        })
      : [];

    const histories = await this.supportHistoryRepository.find({
      where: { requestId: request.id },
      order: { createdAt: 'ASC' },
    });

    const usersMap = await this.loadUsersMap([
      ...members.map((m) => m.userId),
      ...histories.map((h) => h.actorId),
    ]);

    return {
      ...baseItem,
      members: members.map((m) => ({
        id: m.id,
        conversationId: m.conversationId,
        userId: m.userId,
        memberRole: m.memberRole,
        joinedAt: m.joinedAt,
        addedBy: m.addedBy ?? null,
        leftAt: m.leftAt ?? null,
        isActive: m.isActive,
        user: usersMap.get(m.userId) ?? null,
      })),
      histories: this.mapHistories(histories, usersMap),
    };
  }

  private async hydrateConversations(
    conversations: SupportConversation[],
  ): Promise<SupportConversationSummaryResponse[]> {
    if (conversations.length === 0) return [];

    const conversationIds = conversations.map((c) => c.id);
    const [members, linkedRequests] = await Promise.all([
      this.supportMemberRepository.find({
        where: { conversationId: In(conversationIds), isActive: true },
        order: { joinedAt: 'ASC' },
      }),
      this.supportRequestRepository.find({
        where: { conversationId: In(conversationIds) },
        order: { createdAt: 'DESC' },
      }),
    ]);

    const requestsByConvId = new Map<string, SupportRequest[]>();
    for (const req of linkedRequests) {
      if (req.conversationId) {
        const list = requestsByConvId.get(req.conversationId) ?? [];
        list.push(req);
        requestsByConvId.set(req.conversationId, list);
      }
    }

    const usersMap = await this.loadUsersMap([
      ...conversations.map((c) => c.clientId),
      ...conversations.map((c) => c.primaryAdminId),
      ...members.map((m) => m.userId),
    ]);

    const lastMessageMap = await this.loadLastMessagesMap(conversationIds);

    const membersByConv = new Map<
      string,
      SupportConversationMemberResponse[]
    >();
    for (const m of members) {
      const list = membersByConv.get(m.conversationId) ?? [];
      list.push({
        id: m.id,
        conversationId: m.conversationId,
        userId: m.userId,
        memberRole: m.memberRole,
        joinedAt: m.joinedAt,
        addedBy: m.addedBy ?? null,
        leftAt: m.leftAt ?? null,
        isActive: m.isActive,
        user: usersMap.get(m.userId) ?? null,
      });
      membersByConv.set(m.conversationId, list);
    }

    return conversations.map((conv) => {
      const convRequests = requestsByConvId.get(conv.id) ?? [];
      const activeRequestCount = convRequests.filter(
        (r) =>
          r.status === SupportRequestStatus.PENDING ||
          r.status === SupportRequestStatus.IN_PROGRESS,
      ).length;
      const totalRequestCount = convRequests.length;
      const primaryRequest = convRequests[0] ?? null;

      let isLocked = conv.status === SupportConversationStatus.CLOSED;
      let lockReason: string | null = isLocked
        ? 'Hội thoại này đã đóng, chỉ có thể xem lại lịch sử.'
        : null;

      if (conv.type === SupportConversationType.SUPPORT) {
        isLocked =
          activeRequestCount === 0 ||
          conv.status === SupportConversationStatus.CLOSED;
        lockReason = isLocked
          ? 'Tất cả yêu cầu hỗ trợ liên quan đã được xử lý xong. Hội thoại bị khóa gửi tin nhắn mới và chỉ cho phép xem lại lịch sử.'
          : null;
      } else if (conv.type === SupportConversationType.ADMIN_OUTREACH) {
        isLocked = conv.status === SupportConversationStatus.CLOSED;
        lockReason = isLocked ? 'Hội thoại trao đổi khiếu nại đã đóng.' : null;
      }

      return {
        id: conv.id,
        type: conv.type,
        subject: conv.subject,
        avatarUrl: conv.avatarUrl ?? null,
        status: conv.status,
        clientId: conv.clientId ?? null,
        relatedEntityType: conv.relatedEntityType ?? null,
        relatedEntityId: conv.relatedEntityId ?? null,
        createdBy: conv.createdBy ?? null,
        primaryAdminId: conv.primaryAdminId ?? null,
        closedAt: conv.closedAt ?? null,
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
        client: conv.clientId ? (usersMap.get(conv.clientId) ?? null) : null,
        primaryAdmin: conv.primaryAdminId
          ? (usersMap.get(conv.primaryAdminId) ?? null)
          : null,
        members: membersByConv.get(conv.id) ?? [],
        requestId: primaryRequest?.id ?? null,
        activeRequestCount,
        totalRequestCount,
        canSendMessage: !isLocked,
        isLocked,
        lockReason,
        lastMessage: lastMessageMap.get(conv.id) ?? null,
      };
    });
  }

  private async buildConversationDetail(
    conversation: SupportConversation,
  ): Promise<SupportConversationDetailResponse> {
    const [summary] = await this.hydrateConversations([conversation]);
    const isClientSupportConversation =
      conversation.type === SupportConversationType.SUPPORT ||
      conversation.type === SupportConversationType.ADMIN_OUTREACH;

    const [linkedRequests, histories, mediaItems] = await Promise.all([
      isClientSupportConversation
        ? this.supportRequestRepository.find({
            where: { conversationId: conversation.id },
            order: { createdAt: 'DESC' },
          })
        : Promise.resolve<SupportRequest[]>([]),
      this.supportHistoryRepository.find({
        where: { conversationId: conversation.id },
        order: { createdAt: 'ASC' },
      }),
      this.loadSupportMediaItems(conversation.id),
    ]);

    const usersMap = await this.loadUsersMap(histories.map((h) => h.actorId));
    const mappedRequests: SupportRequestSummaryRef[] = linkedRequests.map(
      (req) => ({
        id: req.id,
        title: req.title,
        description: req.description,
        attachments: Array.isArray(req.attachments) ? req.attachments : [],
        category: req.category,
        status: req.status,
        acceptedAt: req.acceptedAt ?? null,
        resolvedAt: req.resolvedAt ?? null,
        closedAt: req.closedAt ?? null,
        createdAt: req.createdAt,
      }),
    );

    return {
      ...summary,
      requestId: mappedRequests[0]?.id ?? summary.requestId,
      histories: this.mapHistories(histories, usersMap),
      request: mappedRequests[0] ?? null,
      requests: mappedRequests,
      mediaItems,
    };
  }

  private async loadLastMessagesMap(
    conversationIds: string[],
  ): Promise<Map<string, LastMessageSummary>> {
    const map = new Map<string, LastMessageSummary>();
    if (!this.messageRepository || conversationIds.length === 0) return map;

    const rows = await this.messageRepository
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.sender', 'sender')
      .where('m.deletedAt IS NULL')
      .andWhere('m.conversationScope = :scope', {
        scope: MessageConversationScope.SUPPORT,
      })
      .andWhere('m.supportConversationId IN (:...conversationIds)', {
        conversationIds,
      })
      .orderBy('m.createdAt', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .getMany();

    for (const row of rows) {
      if (!row.supportConversationId || map.has(row.supportConversationId)) {
        continue;
      }
      const attachments = Array.isArray(row.attachments) ? row.attachments : [];
      map.set(row.supportConversationId, {
        id: row.id,
        type: row.type,
        content: row.isRecalled ? 'Tin nhắn đã được thu hồi' : row.content,
        previewText: buildLastMessagePreviewText(
          row.type,
          row.content,
          row.isRecalled ? [] : attachments,
          Boolean(row.isRecalled),
        ),
        senderId: row.senderId,
        senderName: row.sender?.fullName ?? 'Người dùng Lyora',
        createdAt: row.createdAt.toISOString(),
      });
    }
    return map;
  }

  private async loadSupportMediaItems(
    conversationId: string,
  ): Promise<SupportConversationMediaItem[]> {
    if (!this.messageRepository) return [];

    const rows = await this.messageRepository.find({
      where: {
        conversationScope: MessageConversationScope.SUPPORT,
        supportConversationId: conversationId,
        type: In([MessageType.IMAGE, MessageType.VIDEO]),
        isRecalled: false,
        deletedAt: IsNull(),
      },
      relations: ['sender'],
      order: { createdAt: 'DESC' },
      take: 50,
    });

    const items: SupportConversationMediaItem[] = [];
    for (const row of rows) {
      const attachments = Array.isArray(row.attachments) ? row.attachments : [];
      for (let i = 0; i < attachments.length; i += 1) {
        const att = attachments[i];
        if (att.type !== 'IMAGE' && att.type !== 'VIDEO') continue;
        items.push({
          id: att.id || `${row.id}-${i}`,
          type: att.type,
          url: att.url,
          thumbnailUrl: att.thumbnailUrl ?? null,
          fileName: att.fileName ?? null,
          createdAt: row.createdAt,
          senderName: row.sender?.fullName ?? null,
        });
      }
    }
    return items;
  }

  private mapHistories(
    histories: SupportRequestHistory[],
    usersMap: Map<string, SupportUserSummary>,
  ): SupportHistoryItemResponse[] {
    return histories.map((h) => ({
      id: h.id,
      requestId: h.requestId ?? null,
      conversationId: h.conversationId ?? null,
      actorId: h.actorId ?? null,
      action: h.action,
      detail: h.detail,
      metadata: h.metadata ?? null,
      createdAt: h.createdAt,
      actor: h.actorId ? (usersMap.get(h.actorId) ?? null) : null,
    }));
  }
}
