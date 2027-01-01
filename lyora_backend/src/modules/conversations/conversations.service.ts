import * as crypto from 'crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Brackets,
  DataSource,
  EntityManager,
  In,
  IsNull,
  Repository,
} from 'typeorm';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import { UserRole } from '../../common/enums/role.enum';
import { AiRuntimeConfigService } from '../ai/services/ai-runtime-config.service';
import { UserBlocksService } from '../blocks/blocks.service';
import { FriendsService } from '../friends/friends.service';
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
import {
  buildLastMessagePreviewText,
  createEmptyMessageReactionSummary,
} from '../messages/messages.service';
import { NotificationType } from '../notifications/entities/notification.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { User } from '../users/entities/user.entity';
import { AddGroupMembersDto } from './dto/add-group-members.dto';
import { ConversationQueryDto } from './dto/conversation-query.dto';
import {
  ConversationDetailDto,
  ConversationMemberDto,
  ConversationSummaryDto,
  ConversationUserSummaryDto,
  PaginatedConversationsDto,
} from './dto/conversation-response.dto';
import { CreateDirectConversationDto } from './dto/create-direct-conversation.dto';
import { CreateGroupConversationDto } from './dto/create-group-conversation.dto';
import { LeaveGroupDto } from './dto/leave-group.dto';
import { TransferGroupOwnershipDto } from './dto/transfer-group-ownership.dto';
import { UpdateGroupTitleDto } from './dto/update-group-title.dto';
import { ConversationBan } from './entities/conversation-ban.entity';
import { ConversationJoinRequest } from './entities/conversation-join-request.entity';
import { ConversationMember } from './entities/conversation-member.entity';
import { Conversation } from './entities/conversation.entity';
import { IdempotencyRecord } from './entities/idempotency-record.entity';
import { ConversationMemberRole } from './enums/conversation-member-role.enum';
import { ConversationType } from './enums/conversation-type.enum';

interface DatabaseError {
  code?: string;
  message?: string;
  detail?: string;
  constraint?: string;
}

function isDatabaseError(err: unknown): err is DatabaseError {
  return typeof err === 'object' && err !== null;
}

@Injectable()
export class ConversationsService {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,
    @InjectRepository(ConversationMember)
    private readonly memberRepository: Repository<ConversationMember>,
    @InjectRepository(IdempotencyRecord)
    private readonly idempotencyRepository: Repository<IdempotencyRecord>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly friendsService: FriendsService,
    private readonly dataSource: DataSource,
    @Optional()
    @InjectRepository(Message)
    private readonly messageRepository?: Repository<Message>,
    @Optional()
    private readonly userBlocksService?: UserBlocksService,
    @Optional()
    private readonly realtimeGateway?: RealtimeGateway,
    @Optional()
    @InjectRepository(ConversationBan)
    private readonly banRepository?: Repository<ConversationBan>,
    @Optional()
    @InjectRepository(ConversationJoinRequest)
    private readonly joinRequestRepository?: Repository<ConversationJoinRequest>,
    @Optional()
    private readonly notificationsService?: NotificationsService,
    @Optional()
    private readonly aiRuntimeConfigService?: AiRuntimeConfigService,
  ) {}

  private async isMessageSummaryFeatureEnabled(): Promise<boolean> {
    if (!this.aiRuntimeConfigService) {
      return true;
    }
    const settings = await this.aiRuntimeConfigService.getEffectiveSettings();
    return settings.messageSummaryEnabled;
  }

  /**
   * Tạo hoặc lấy lại cuộc hội thoại trực tiếp 1-1 (Idempotent & Race-condition safe)
   */
  async createDirectConversation(
    currentUserId: string,
    dto: CreateDirectConversationDto,
  ): Promise<ConversationSummaryDto> {
    const { targetUserId } = dto;

    if (currentUserId === targetUserId) {
      throw new BadRequestException(
        'Không thể tạo cuộc hội thoại trực tiếp với chính mình',
      );
    }

    const targetUser = await this.userRepository.findOne({
      where: { id: targetUserId, isActive: true },
      select: ['id', 'fullName', 'avatarUrl', 'isActive', 'role'],
    });

    if (!targetUser || targetUser.role !== UserRole.CLIENT) {
      throw new NotFoundException(
        'Người dùng không tồn tại hoặc tài khoản không khả dụng',
      );
    }

    // Bắt buộc không có quan hệ chặn giữa 2 người dùng (kể cả khi vẫn là bạn bè)
    if (this.userBlocksService) {
      const blockStatus = await this.userBlocksService.getBlockStatus(
        currentUserId,
        targetUserId,
      );
      if (blockStatus.isBlockedByTarget) {
        throw new ForbiddenException(
          'Bạn không thể nhắn tin cho người dùng này',
        );
      }
      if (blockStatus.isBlockedByMe) {
        throw new ForbiddenException(
          'Bạn đã chặn người dùng này. Vui lòng bỏ chặn để nhắn tin',
        );
      }
    }

    // Bắt buộc phải là bạn bè trạng thái ACCEPTED
    const areFriends = await this.friendsService.areFriends(
      currentUserId,
      targetUserId,
    );
    if (!areFriends) {
      throw new ForbiddenException(
        'Chỉ có thể tạo cuộc hội thoại với người dùng trong danh sách bạn bè',
      );
    }

    // Canonical direct user key (sắp xếp UUID từ điển)
    const directUserKey = [currentUserId, targetUserId].sort().join(':');

    // Kiểm tra xem hội thoại đã tồn tại chưa
    const existing = await this.findDirectConversationByKey(
      directUserKey,
      currentUserId,
    );
    if (existing) {
      return existing;
    }

    // Thực thi transaction với cơ chế bắt lỗi PostgreSQL 23505 chặt chẽ
    try {
      return await this.dataSource.transaction(async (manager) => {
        const conversation = manager.create(Conversation, {
          type: ConversationType.DIRECT,
          directUserKey,
        });
        const savedConv = await manager.save(conversation);

        // Cả 2 thành viên đều mang quyền MEMBER (không có OWNER trong chat 1-1)
        const members = manager.create(ConversationMember, [
          {
            conversationId: savedConv.id,
            userId: currentUserId,
            role: ConversationMemberRole.MEMBER,
          },
          {
            conversationId: savedConv.id,
            userId: targetUserId,
            role: ConversationMemberRole.MEMBER,
          },
        ]);
        await manager.save(members);

        return {
          id: savedConv.id,
          type: savedConv.type,
          title: targetUser.fullName,
          avatarUrl: targetUser.avatarUrl ?? null,
          memberCount: 2,
          directParticipant: {
            id: targetUser.id,
            fullName: targetUser.fullName,
            avatarUrl: targetUser.avatarUrl ?? null,
            isOnline: Boolean(targetUser.isOnline),
          },
          createdAt: savedConv.createdAt,
          updatedAt: savedConv.updatedAt,
        };
      });
    } catch (error: unknown) {
      const dbErr = isDatabaseError(error) ? error : undefined;
      // Chỉ bắt mã lỗi 23505 thuộc đúng unique index direct_user_key
      const isDirectUniqueConflict =
        dbErr?.code === '23505' &&
        (dbErr?.constraint?.includes('UQ_conversations_direct_user_key') ||
          dbErr?.detail?.includes('direct_user_key'));

      if (isDirectUniqueConflict) {
        const raceWinner = await this.findDirectConversationByKey(
          directUserKey,
          currentUserId,
        );
        if (raceWinner) {
          return raceWinner;
        }
      }
      throw error;
    }
  }

  /**
   * Tạo cuộc hội thoại nhóm (Group Conversation) với PostgreSQL Transactional Idempotency
   */
  async createGroupConversation(
    currentUserId: string,
    dto: CreateGroupConversationDto,
    idempotencyKey?: string,
  ): Promise<ConversationDetailDto> {
    const trimmedTitle = dto.title.trim();
    if (trimmedTitle.length < 2 || trimmedTitle.length > 100) {
      throw new BadRequestException(
        'Tên nhóm phải có độ dài từ 2 đến 100 ký tự',
      );
    }

    // Loại bỏ currentUserId nếu vô tình có trong danh sách và sắp xếp nhất quán
    const uniqueMemberIds = [
      ...new Set(dto.memberIds.filter((id) => id !== currentUserId)),
    ].sort();

    const totalMembers = uniqueMemberIds.length + 1; // +1 creator
    if (totalMembers < 3) {
      throw new BadRequestException(
        'Hội thoại nhóm cần tối thiểu 2 người bạn (tổng 3 thành viên bao gồm người tạo)',
      );
    }
    if (totalMembers > 100) {
      throw new BadRequestException(
        'Hội thoại nhóm không được vượt quá 100 thành viên',
      );
    }

    // Bắt buộc tất cả thành viên đều phải là bạn bè của currentUserId
    await this.friendsService.validateAllAreFriends(
      currentUserId,
      uniqueMemberIds,
    );

    if (this.userBlocksService) {
      const blockMap = await this.userBlocksService.getBlockMapForPartners(
        currentUserId,
        uniqueMemberIds,
      );
      const hasBlocked = uniqueMemberIds.some(
        (id) => blockMap.get(id)?.isAnyBlocked,
      );
      if (hasBlocked) {
        throw new ForbiddenException(
          'Không thể tạo nhóm trò chuyện với người dùng đang có trạng thái chặn',
        );
      }
    }

    // Tính canonical request hash cho payload
    const canonicalPayload = JSON.stringify({
      title: trimmedTitle,
      memberIds: uniqueMemberIds,
    });
    const requestHash = crypto
      .createHash('sha256')
      .update(canonicalPayload)
      .digest('hex');

    // Kiểm tra idempotency key trước transaction nếu có
    if (idempotencyKey) {
      const existingRecord = await this.idempotencyRepository.findOne({
        where: { userId: currentUserId, idempotencyKey },
      });
      if (existingRecord) {
        if (existingRecord.requestHash === requestHash) {
          return this.findById(currentUserId, existingRecord.resourceId);
        }
        throw new BadRequestException(
          'Idempotency key đã được sử dụng cho một yêu cầu khác với nội dung khác',
        );
      }
    }

    try {
      const createdId = await this.dataSource.transaction(async (manager) => {
        const conv = manager.create(Conversation, {
          type: ConversationType.GROUP,
          title: trimmedTitle,
          creatorId: currentUserId,
        });
        const savedConv = await manager.save(conv);

        // Creator là OWNER, các thành viên khác là MEMBER
        const memberEntities = [
          manager.create(ConversationMember, {
            conversationId: savedConv.id,
            userId: currentUserId,
            role: ConversationMemberRole.OWNER,
          }),
          ...uniqueMemberIds.map((userId) =>
            manager.create(ConversationMember, {
              conversationId: savedConv.id,
              userId,
              role: ConversationMemberRole.MEMBER,
            }),
          ),
        ];

        await manager.save(memberEntities);

        if (idempotencyKey) {
          const record = manager.create(IdempotencyRecord, {
            userId: currentUserId,
            idempotencyKey,
            resourceType: 'GROUP_CONVERSATION',
            resourceId: savedConv.id,
            requestHash,
          });
          await manager.save(record);
        }

        return savedConv.id;
      });

      return this.findById(currentUserId, createdId);
    } catch (error: unknown) {
      const dbErr = isDatabaseError(error) ? error : undefined;
      const isIdempotencyConflict =
        dbErr?.code === '23505' &&
        (dbErr?.constraint?.includes('UQ_idempotency_records_user_key') ||
          dbErr?.detail?.includes('idempotency_key'));

      if (isIdempotencyConflict && idempotencyKey) {
        const raceWinner = await this.idempotencyRepository.findOne({
          where: { userId: currentUserId, idempotencyKey },
        });
        if (raceWinner && raceWinner.requestHash === requestHash) {
          return this.findById(currentUserId, raceWinner.resourceId);
        }
        throw new BadRequestException(
          'Idempotency key đã được sử dụng cho một yêu cầu khác với nội dung khác',
        );
      }
      throw error;
    }
  }

  /**
   * Lấy danh sách hội thoại phân trang của người dùng hiện tại
   */
  async findAllPaginated(
    currentUserId: string,
    query: ConversationQueryDto,
  ): Promise<PaginatedConversationsDto> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(1, query.limit ?? 20));
    const offset = (page - 1) * limit;

    // Subquery tìm danh sách conversation_id mà currentUserId tham gia
    const userConvQb = this.memberRepository
      .createQueryBuilder('cm')
      .select('cm.conversationId', 'convId')
      .where('cm.userId = :currentUserId', { currentUserId })
      .andWhere('cm.deletedAt IS NULL');

    // Main query
    const qb = this.conversationRepository
      .createQueryBuilder('c')
      .where(`c.id IN (${userConvQb.getQuery()})`)
      .setParameters(userConvQb.getParameters())
      .andWhere('c.deletedAt IS NULL');

    if (query.type) {
      qb.andWhere('c.type = :type', { type: query.type });
    }

    const searchKeyword = query.search?.trim();
    if (searchKeyword) {
      const searchTerm = `%${searchKeyword}%`;
      const directMatchQb = this.memberRepository
        .createQueryBuilder('cm_s')
        .select('1')
        .innerJoin('cm_s.user', 'u_s')
        .where('cm_s.conversationId = c.id')
        .andWhere('cm_s.userId != :currentUserId')
        .andWhere('cm_s.deletedAt IS NULL')
        .andWhere('u_s.fullName ILIKE :searchTerm');

      qb.andWhere(
        new Brackets((searchQb) => {
          searchQb
            .where('(c.type = :groupType AND c.title ILIKE :searchTerm)', {
              groupType: ConversationType.GROUP,
              searchTerm,
            })
            .orWhere(
              `(c.type = :directType AND EXISTS (${directMatchQb.getQuery()}))`,
              {
                directType: ConversationType.DIRECT,
                currentUserId,
                searchTerm,
              },
            );
        }),
      );
    }

    qb.orderBy('c.updatedAt', 'DESC').addOrderBy('c.id', 'DESC');

    const total = await qb.getCount();
    const rawConversations = await qb.skip(offset).take(limit).getMany();

    if (rawConversations.length === 0) {
      return {
        items: [],
        meta: new PaginationMetaDto(page, limit, total),
      };
    }

    const convIds = rawConversations.map((c) => c.id);

    // Lấy thông tin thành viên đối tác đối với các cuộc trò chuyện DIRECT
    const directOtherMembers = await this.memberRepository
      .createQueryBuilder('cm')
      .leftJoinAndSelect('cm.user', 'u')
      .where('cm.conversationId IN (:...convIds)', { convIds })
      .andWhere('cm.userId != :currentUserId', { currentUserId })
      .andWhere('cm.deletedAt IS NULL')
      .getMany();

    const directMemberMap = new Map<string, ConversationUserSummaryDto>();
    for (const dm of directOtherMembers) {
      if (dm.user) {
        directMemberMap.set(dm.conversationId, {
          id: dm.user.id,
          fullName: dm.user.fullName,
          avatarUrl: dm.user.avatarUrl ?? null,
          isOnline: Boolean(dm.user.isOnline),
        });
      }
    }

    // Đếm số thành viên cho mỗi hội thoại GROUP bằng scalar aggregation
    const groupMemberCounts = await this.memberRepository
      .createQueryBuilder('cm')
      .select('cm.conversationId', 'conversationId')
      .addSelect('COUNT(cm.id)', 'count')
      .where('cm.conversationId IN (:...convIds)', { convIds })
      .andWhere('cm.deletedAt IS NULL')
      .groupBy('cm.conversationId')
      .getRawMany<{ conversationId: string; count: string }>();

    const memberCountMap = new Map<string, number>();
    for (const gmc of groupMemberCounts) {
      memberCountMap.set(gmc.conversationId, parseInt(gmc.count, 10));
    }

    const lastMessageMap = await this.loadLastMessagesMap(convIds);

    const groupConvIds = rawConversations
      .filter((c) => c.type === ConversationType.GROUP)
      .map((c) => c.id);

    const pendingJoinRequestCountMap = new Map<string, number>();
    if (groupConvIds.length > 0 && this.joinRequestRepository) {
      const ownedGroupMemberships = await this.memberRepository.find({
        where: {
          conversationId: In(groupConvIds),
          userId: currentUserId,
          role: ConversationMemberRole.OWNER,
          deletedAt: IsNull(),
        },
        select: ['conversationId'],
      });
      const ownedGroupConvIds = ownedGroupMemberships.map(
        (m) => m.conversationId,
      );

      if (ownedGroupConvIds.length > 0) {
        const pendingRows = await this.joinRequestRepository
          .createQueryBuilder('jr')
          .select('jr.conversationId', 'conversationId')
          .addSelect('COUNT(jr.id)', 'count')
          .where('jr.conversationId IN (:...ownedGroupConvIds)', {
            ownedGroupConvIds,
          })
          .andWhere('jr.status = :status', { status: 'PENDING_APPROVAL' })
          .andWhere('jr.deletedAt IS NULL')
          .groupBy('jr.conversationId')
          .getRawMany<{ conversationId: string; count: string }>();

        for (const row of pendingRows) {
          pendingJoinRequestCountMap.set(
            row.conversationId,
            parseInt(row.count, 10) || 0,
          );
        }
      }
    }

    const directPartnerIds = [
      ...new Set(
        [...directMemberMap.values()]
          .map((member) => member.id)
          .filter(Boolean),
      ),
    ];
    const directBlockMap =
      this.userBlocksService && directPartnerIds.length > 0
        ? await this.userBlocksService.getBlockMapForPartners(
            currentUserId,
            directPartnerIds,
          )
        : new Map<
            string,
            {
              isBlockedByMe: boolean;
              isBlockedByTarget: boolean;
              isAnyBlocked: boolean;
            }
          >();

    const aiSummaryFeatureEnabled = await this.isMessageSummaryFeatureEnabled();

    const items: ConversationSummaryDto[] = rawConversations.map((c) => {
      if (c.type === ConversationType.DIRECT) {
        const partner = directMemberMap.get(c.id);
        const block = partner ? directBlockMap.get(partner.id) : undefined;
        const isBlockedByMe = Boolean(block?.isBlockedByMe);
        const isBlockedByPartner = Boolean(block?.isBlockedByTarget);
        const isAnyBlocked = isBlockedByMe || isBlockedByPartner;
        const blockReason = isBlockedByMe
          ? 'Bạn đã chặn người dùng này. Hãy bỏ chặn để tiếp tục nhắn tin.'
          : isBlockedByPartner
            ? 'Bạn không thể nhắn tin cho người dùng này.'
            : null;
        return {
          id: c.id,
          type: c.type,
          title: partner?.fullName ?? 'Người dùng Lyora',
          avatarUrl: partner?.avatarUrl ?? null,
          memberCount: 2,
          directParticipant: partner
            ? {
                ...partner,
                isOnline: isAnyBlocked ? false : partner.isOnline,
              }
            : null,
          lastMessage: lastMessageMap.get(c.id) ?? null,
          isBlockedByMe,
          isBlockedByPartner,
          canSendMessage: !isAnyBlocked,
          blockReason,
          aiSummaryEnabled: Boolean(c.aiSummaryEnabled),
          aiSummaryFeatureEnabled,
          aiSummaryPendingAction: c.aiSummaryPendingAction ?? null,
          aiSummaryRequestedById: c.aiSummaryRequestedById ?? null,
          aiSummaryRequestedAt: c.aiSummaryRequestedAt
            ? c.aiSummaryRequestedAt.toISOString()
            : null,
          requireJoinApproval: Boolean(c.requireJoinApproval),
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
        };
      }

      return {
        id: c.id,
        type: c.type,
        title: c.title ?? 'Nhóm trò chuyện',
        avatarUrl: c.avatarUrl ?? null,
        memberCount: memberCountMap.get(c.id) ?? 0,
        directParticipant: null,
        lastMessage: lastMessageMap.get(c.id) ?? null,
        canSendMessage: true,
        blockReason: null,
        aiSummaryEnabled: Boolean(c.aiSummaryEnabled),
        aiSummaryFeatureEnabled,
        aiSummaryPendingAction: null,
        aiSummaryRequestedById: null,
        aiSummaryRequestedAt: null,
        requireJoinApproval: Boolean(c.requireJoinApproval),
        pendingJoinRequestsCount: pendingJoinRequestCountMap.get(c.id) ?? 0,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      };
    });

    return {
      items,
      meta: new PaginationMetaDto(page, limit, total),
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
        scope: MessageConversationScope.SOCIAL,
      })
      .andWhere('m.socialConversationId IN (:...conversationIds)', {
        conversationIds,
      })
      .orderBy('m.createdAt', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .getMany();

    for (const row of rows) {
      if (!row.socialConversationId || map.has(row.socialConversationId)) {
        continue;
      }
      const attachments = Array.isArray(row.attachments) ? row.attachments : [];
      map.set(row.socialConversationId, {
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

  /**
   * Lấy chi tiết một hội thoại (bảo vệ chống IDOR: chỉ thành viên mới được xem)
   */
  async findById(
    currentUserId: string,
    conversationId: string,
  ): Promise<ConversationDetailDto> {
    // 1. Kiểm tra quyền thành viên (IDOR Protection)
    const membership = await this.memberRepository.findOne({
      where: {
        conversationId,
        userId: currentUserId,
        deletedAt: IsNull(),
      },
    });

    if (!membership) {
      throw new NotFoundException(
        'Không tìm thấy cuộc hội thoại hoặc bạn không có quyền truy cập',
      );
    }

    // 2. Nạp cuộc hội thoại
    const conversation = await this.conversationRepository.findOne({
      where: { id: conversationId, deletedAt: IsNull() },
    });

    if (!conversation) {
      throw new NotFoundException('Cuộc hội thoại không tồn tại');
    }

    return this.buildConversationDetailFromLoaded(currentUserId, conversation);
  }

  /**
   * Dựng ConversationDetailDto từ entity Conversation đã nạp sẵn (tránh truy vấn lặp).
   */
  private async buildConversationDetailFromLoaded(
    currentUserId: string,
    conversation: Conversation,
  ): Promise<ConversationDetailDto> {
    const conversationId = conversation.id;

    // 3. Nạp danh sách thành viên kèm User an toàn (Bảo mật: Không email)
    const members = await this.memberRepository.find({
      where: { conversationId, deletedAt: IsNull() },
      relations: ['user'],
      order: { role: 'ASC', joinedAt: 'ASC' }, // OWNER trước, MEMBER sau
    });

    const otherMemberIds = members
      .map((m) => m.userId)
      .filter((id) => id !== currentUserId);
    const memberBlockMap =
      this.userBlocksService && otherMemberIds.length > 0
        ? await this.userBlocksService.getBlockMapForPartners(
            currentUserId,
            otherMemberIds,
          )
        : new Map<
            string,
            {
              isBlockedByMe: boolean;
              isBlockedByTarget: boolean;
              isAnyBlocked: boolean;
            }
          >();

    const memberDtos: ConversationMemberDto[] = members.map((m) => {
      const block = memberBlockMap.get(m.userId);
      const isAnyBlocked = Boolean(block?.isAnyBlocked);
      return {
        id: m.id,
        userId: m.userId,
        role: m.role,
        joinedAt: m.joinedAt,
        isBlockedByMe: Boolean(block?.isBlockedByMe),
        isBlockedByPartner: Boolean(block?.isBlockedByTarget),
        user: {
          id: m.user?.id ?? m.userId,
          fullName: m.user?.fullName ?? 'Người dùng Lyora',
          avatarUrl: m.user?.avatarUrl ?? null,
          isOnline: isAnyBlocked ? false : Boolean(m.user?.isOnline),
        },
      };
    });

    // Tiêu đề cho DIRECT chat là tên đối tác
    let displayTitle = conversation.title ?? 'Cuộc trò chuyện';
    let displayAvatar = conversation.avatarUrl ?? null;
    let isBlockedByMe = false;
    let isBlockedByPartner = false;
    let canSendMessage = true;
    let blockReason: string | null = null;

    if (conversation.type === ConversationType.DIRECT) {
      const partner = memberDtos.find((m) => m.userId !== currentUserId);
      if (partner) {
        displayTitle = partner.user.fullName;
        displayAvatar = partner.user.avatarUrl;
        isBlockedByMe = Boolean(partner.isBlockedByMe);
        isBlockedByPartner = Boolean(partner.isBlockedByPartner);
        canSendMessage = !isBlockedByMe && !isBlockedByPartner;
        blockReason = isBlockedByMe
          ? 'Bạn đã chặn người dùng này. Hãy bỏ chặn để tiếp tục nhắn tin.'
          : isBlockedByPartner
            ? 'Bạn không thể nhắn tin cho người dùng này.'
            : null;
      }
    }

    const callerMember = members.find((m) => m.userId === currentUserId);
    const pendingJoinRequestsCount =
      conversation.type === ConversationType.GROUP &&
      callerMember?.role === ConversationMemberRole.OWNER &&
      this.joinRequestRepository
        ? await this.joinRequestRepository.count({
            where: {
              conversationId,
              status: 'PENDING_APPROVAL',
              deletedAt: IsNull(),
            },
          })
        : 0;

    let aiSummaryRequestedByName: string | null = null;
    if (conversation.aiSummaryRequestedById) {
      const reqMember = members.find(
        (m) => m.userId === conversation.aiSummaryRequestedById,
      );
      aiSummaryRequestedByName = reqMember?.user?.fullName ?? null;
    }

    const aiSummaryFeatureEnabled = await this.isMessageSummaryFeatureEnabled();

    return {
      id: conversation.id,
      type: conversation.type,
      title: displayTitle,
      avatarUrl: displayAvatar,
      directUserKey: conversation.directUserKey ?? null,
      creatorId: conversation.creatorId ?? null,
      isBlockedByMe,
      isBlockedByPartner,
      canSendMessage,
      blockReason,
      aiSummaryEnabled: Boolean(conversation.aiSummaryEnabled),
      aiSummaryFeatureEnabled,
      aiSummaryPendingAction: conversation.aiSummaryPendingAction ?? null,
      aiSummaryRequestedById: conversation.aiSummaryRequestedById ?? null,
      aiSummaryRequestedByName,
      aiSummaryRequestedAt: conversation.aiSummaryRequestedAt
        ? conversation.aiSummaryRequestedAt.toISOString()
        : null,
      requireJoinApproval: Boolean(conversation.requireJoinApproval),
      pendingJoinRequestsCount,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
      members: memberDtos,
    };
  }

  /**
   * Helper tìm cuộc hội thoại DIRECT theo directUserKey
   */
  private async findDirectConversationByKey(
    directUserKey: string,
    currentUserId: string,
  ): Promise<ConversationSummaryDto | null> {
    const conv = await this.conversationRepository.findOne({
      where: {
        directUserKey,
        type: ConversationType.DIRECT,
        deletedAt: IsNull(),
      },
    });

    if (!conv) {
      return null;
    }

    // Tìm partner member
    const partnerMember = await this.memberRepository.findOne({
      where: {
        conversationId: conv.id,
        userId: In(
          directUserKey.split(':').filter((id) => id !== currentUserId),
        ),
        deletedAt: IsNull(),
      },
      relations: ['user'],
    });

    const partnerSummary: ConversationUserSummaryDto | null =
      partnerMember?.user
        ? {
            id: partnerMember.user.id,
            fullName: partnerMember.user.fullName,
            avatarUrl: partnerMember.user.avatarUrl ?? null,
            isOnline: Boolean(partnerMember.user.isOnline),
          }
        : null;

    return {
      id: conv.id,
      type: conv.type,
      title: partnerSummary?.fullName ?? 'Người dùng Lyora',
      avatarUrl: partnerSummary?.avatarUrl ?? null,
      memberCount: 2,
      directParticipant: partnerSummary,
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
    };
  }

  /**
   * Helper kiểm tra tư cách thành viên nhóm và vai trò (IDOR Safe)
   * Hỗ trợ Transactional Pessimistic Locking chống Race Conditions
   */
  private async assertGroupMembership(
    currentUserId: string,
    conversationId: string,
    requireOwner = false,
    manager?: EntityManager,
  ): Promise<{ conversation: Conversation; callerMember: ConversationMember }> {
    const convRepo = manager
      ? manager.getRepository(Conversation)
      : this.conversationRepository;

    const conversation = await convRepo.findOne({
      where: { id: conversationId, deletedAt: IsNull() },
      lock: manager ? { mode: 'pessimistic_write' } : undefined,
    });

    if (!conversation) {
      throw new NotFoundException(
        'Không tìm thấy cuộc hội thoại hoặc bạn không có quyền truy cập',
      );
    }

    if (conversation.type !== ConversationType.GROUP) {
      throw new BadRequestException(
        'Thao tác này chỉ áp dụng cho hội thoại nhóm',
      );
    }

    const memberRepo = manager
      ? manager.getRepository(ConversationMember)
      : this.memberRepository;

    const callerMember = await memberRepo.findOne({
      where: {
        conversationId,
        userId: currentUserId,
        deletedAt: IsNull(),
      },
    });

    if (!callerMember) {
      throw new NotFoundException(
        'Không tìm thấy cuộc hội thoại hoặc bạn không có quyền truy cập',
      );
    }

    if (requireOwner && callerMember.role !== ConversationMemberRole.OWNER) {
      throw new ForbiddenException(
        'Chỉ Trưởng nhóm mới có quyền thực hiện thao tác này',
      );
    }

    return { conversation, callerMember };
  }

  /**
   * Cập nhật tên nhóm và/hoặc ảnh đại diện nhóm trò chuyện (Mọi thành viên active trong nhóm)
   * Tự động gửi tin nhắn hệ thống riêng biệt cho mỗi loại thay đổi và phát sự kiện realtime.
   */
  async updateGroupTitle(
    currentUserId: string,
    conversationId: string,
    dto: UpdateGroupTitleDto,
  ): Promise<ConversationDetailDto> {
    if (dto.title === undefined && dto.avatarUrl === undefined) {
      throw new BadRequestException(
        'Vui lòng cung cấp tên nhóm hoặc ảnh đại diện cần cập nhật',
      );
    }

    let trimmedTitle: string | undefined;
    if (dto.title !== undefined) {
      trimmedTitle = dto.title.trim();
      if (trimmedTitle.length < 2 || trimmedTitle.length > 100) {
        throw new BadRequestException(
          'Tên nhóm phải có độ dài từ 2 đến 100 ký tự',
        );
      }
    }

    const { conversation } = await this.assertGroupMembership(
      currentUserId,
      conversationId,
      false,
    );

    const previousTitle = (conversation.title ?? '').trim();
    const nextTitle = trimmedTitle !== undefined ? trimmedTitle : previousTitle;
    const titleChanged =
      trimmedTitle !== undefined && nextTitle !== previousTitle;

    const previousAvatarUrl = conversation.avatarUrl ?? null;
    const nextAvatarUrl =
      dto.avatarUrl !== undefined
        ? dto.avatarUrl
          ? dto.avatarUrl.trim().slice(0, 500)
          : null
        : previousAvatarUrl;
    const avatarChanged =
      dto.avatarUrl !== undefined && nextAvatarUrl !== previousAvatarUrl;

    if (!titleChanged && !avatarChanged) {
      return this.buildConversationDetailFromLoaded(
        currentUserId,
        conversation,
      );
    }

    const actor = await this.userRepository.findOne({
      where: { id: currentUserId },
      select: ['id', 'fullName', 'avatarUrl', 'role', 'isOnline'],
    });
    const actorName = actor?.fullName?.trim() || 'Thành viên nhóm';

    const systemContents: string[] = [];
    if (titleChanged) {
      systemContents.push(
        `${actorName} đã đổi tên nhóm ${previousTitle} thành ${nextTitle}`,
      );
    }
    if (avatarChanged) {
      systemContents.push(
        nextAvatarUrl
          ? `${actorName} đã cập nhật ảnh đại diện nhóm`
          : `${actorName} đã gỡ ảnh đại diện nhóm`,
      );
    }

    const baseTime = new Date();
    const lastMessageTime = new Date(
      baseTime.getTime() + Math.max(0, systemContents.length - 1),
    );
    conversation.title = nextTitle;
    conversation.avatarUrl = nextAvatarUrl;
    conversation.updatedAt = lastMessageTime;

    let savedMessages: Message[] = [];
    if (this.messageRepository) {
      savedMessages = await this.dataSource.transaction(async (manager) => {
        const convRepo = manager.getRepository(Conversation);
        const msgRepo = manager.getRepository(Message);
        const memRepo = manager.getRepository(ConversationMember);

        await convRepo.save(conversation);

        const created: Message[] = [];
        for (let i = 0; i < systemContents.length; i += 1) {
          const msgTime = new Date(baseTime.getTime() + i);
          const msg = await msgRepo.save(
            msgRepo.create({
              conversationScope: MessageConversationScope.SOCIAL,
              socialConversationId: conversation.id,
              supportConversationId: null,
              senderId: currentUserId,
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
          created.push(msg);
        }

        if (typeof memRepo.update === 'function') {
          await memRepo.update(
            { conversationId: conversation.id, userId: currentUserId },
            { lastReadAt: lastMessageTime },
          );
        }

        return created;
      });
    } else {
      await this.conversationRepository.save(conversation);
    }

    // Dựng response trước rồi mới phát WebSocket để HTTP hoàn tất ngay, tránh chat cập nhật trước toast thành công
    const detail = await this.buildConversationDetailFromLoaded(
      currentUserId,
      conversation,
    );

    if (this.realtimeGateway) {
      const memberIds = [...new Set(detail.members.map((m) => m.userId))];

      if (memberIds.length > 0) {
        const senderSummary = {
          id: currentUserId,
          fullName: actorName,
          avatarUrl: actor?.avatarUrl ?? null,
          role: actor?.role ?? UserRole.CLIENT,
          isOnline: Boolean(actor?.isOnline),
        };

        for (const msg of savedMessages) {
          const payload: MessageResponse = {
            id: msg.id,
            scope: MessageConversationScope.SOCIAL,
            conversationId: conversation.id,
            conversationType: 'GROUP',
            senderId: currentUserId,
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
          scope: MessageConversationScope.SOCIAL,
          conversationId: conversation.id,
          title: nextTitle,
          avatarUrl: nextAvatarUrl,
          updatedAt: lastMessageTime.toISOString(),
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

  /**
   * Helper tạo và phát tin nhắn SYSTEM trong hội thoại nhóm
   */
  private async createAndEmitGroupSystemMessage(
    conversationId: string,
    actorId: string,
    content: string,
    recipientIds: string[],
    manager?: EntityManager,
  ): Promise<void> {
    const msgRepo = manager
      ? manager.getRepository(Message)
      : this.messageRepository;
    if (!msgRepo) return;

    const actor = await (
      manager ? manager.getRepository(User) : this.userRepository
    ).findOne({
      where: { id: actorId },
      select: ['id', 'fullName', 'avatarUrl', 'role', 'isOnline'],
    });

    const saved = await msgRepo.save(
      msgRepo.create({
        conversationScope: MessageConversationScope.SOCIAL,
        socialConversationId: conversationId,
        supportConversationId: null,
        senderId: actorId,
        type: MessageType.SYSTEM,
        content,
        attachments: [],
        sharedPostId: null,
        sharedPostUrl: null,
        replyToMessageId: null,
        clientMessageId: null,
      }),
    );

    if (this.realtimeGateway && recipientIds.length > 0) {
      const payload: MessageResponse = {
        id: saved.id,
        scope: MessageConversationScope.SOCIAL,
        conversationId,
        conversationType: 'GROUP',
        senderId: actorId,
        sender: {
          id: actor?.id ?? actorId,
          fullName: actor?.fullName ?? 'Người dùng Lyora',
          avatarUrl: actor?.avatarUrl ?? null,
          role: actor?.role ?? UserRole.CLIENT,
          isOnline: Boolean(actor?.isOnline),
        },
        type: MessageType.SYSTEM,
        content,
        attachments: [],
        sharedPostId: null,
        sharedPostUrl: null,
        sharedPost: null,
        replyToMessageId: null,
        replyTo: null,
        reactions: createEmptyMessageReactionSummary(),
        clientMessageId: null,
        isRecalled: false,
        recalledAt: null,
        createdAt: saved.createdAt.toISOString(),
        updatedAt: saved.updatedAt.toISOString(),
      };
      this.realtimeGateway.emitToUsers(
        [...new Set(recipientIds)],
        'message.created',
        payload,
      );
    }
  }

  /**
   * Thêm thực sự một người dùng vào nhóm + phát SYSTEM message + cảnh báo TH1 nếu thành viên cũ đã chặn người mới
   */
  private async finalizeAddUserToGroup(params: {
    conversation: Conversation;
    targetUser: User;
    inviter: User;
    existingMemberIds: string[];
  }): Promise<void> {
    const { conversation, targetUser, inviter, existingMemberIds } = params;
    await this.dataSource.transaction(async (manager) => {
      const existingRecord = await manager.findOne(ConversationMember, {
        where: { conversationId: conversation.id, userId: targetUser.id },
        withDeleted: true,
      });
      if (existingRecord) {
        existingRecord.deletedAt = null;
        existingRecord.joinedAt = new Date();
        existingRecord.role = ConversationMemberRole.MEMBER;
        await manager.save(existingRecord);
      } else {
        await manager.save(
          manager.create(ConversationMember, {
            conversationId: conversation.id,
            userId: targetUser.id,
            role: ConversationMemberRole.MEMBER,
          }),
        );
      }
      await manager.update(Conversation, conversation.id, {
        updatedAt: new Date(),
      });
    });

    const allMemberIds = [...new Set([...existingMemberIds, targetUser.id])];
    await this.createAndEmitGroupSystemMessage(
      conversation.id,
      inviter.id,
      `${inviter.fullName} đã mời ${targetUser.fullName} vào nhóm`,
      allMemberIds,
    );

    // TH1 (Mục 15-Chat): Nếu có thành viên đang trong nhóm đã chặn targetUser -> gửi thông báo realtime
    if (
      this.userBlocksService &&
      this.notificationsService &&
      existingMemberIds.length > 0
    ) {
      const blockChecks = await Promise.all(
        existingMemberIds.map(async (memberId) => {
          const status = await this.userBlocksService!.getBlockStatus(
            memberId,
            targetUser.id,
          );
          return status.isBlockedByMe ? memberId : null;
        }),
      );
      const blockerIds = blockChecks.filter((id): id is string => Boolean(id));
      const groupTitle = conversation.title || 'Nhóm trò chuyện';
      await Promise.all(
        blockerIds.map((blockerId) =>
          this.notificationsService!.createNotice({
            recipientId: blockerId,
            actorId: inviter.id,
            type: NotificationType.GROUP_CHAT_BLOCKED_MEMBER_ADDED,
            title: 'Người bạn đã chặn đã vào nhóm trò chuyện',
            description: `Người bạn đã chặn (${targetUser.fullName}) đã được mời vào nhóm ${groupTitle}`,
            targetPath: `/messages?conversationId=${conversation.id}`,
          }).catch(() => undefined),
        ),
      );
    }
  }

  /**
   * Kiểm tra những thành viên hiện tại mà targetUser đã chặn (TH2 Mục 15-Chat)
   */
  private async findMembersBlockedByTarget(
    targetUserId: string,
    existingMemberIds: string[],
  ): Promise<string[]> {
    if (!this.userBlocksService || existingMemberIds.length === 0) return [];
    const blockedByTarget =
      await this.userBlocksService.getBlockedByMeIds(targetUserId);
    const blockedSet = new Set(blockedByTarget);
    return existingMemberIds.filter((id) => blockedSet.has(id));
  }

  /**
   * Thêm thành viên vào nhóm từ danh sách bạn bè (Mọi thành viên đều có quyền mời)
   * Tôn trọng: Cấm vĩnh viễn (Mục 14), Phê duyệt trước khi vào (Mục 16), TH1 & TH2 Chặn trong nhóm (Mục 15-Chat)
   */
  async addGroupMembers(
    currentUserId: string,
    conversationId: string,
    dto: AddGroupMembersDto,
  ): Promise<
    ConversationDetailDto & {
      addedUserIds: string[];
      pendingApprovalUserIds: string[];
      pendingConsentUserIds: string[];
    }
  > {
    const memberIdsToAdd = [
      ...new Set(dto.memberIds.filter((id) => id !== currentUserId)),
    ];
    if (memberIdsToAdd.length === 0) {
      throw new BadRequestException(
        'Cần chọn ít nhất 1 thành viên để thêm vào nhóm',
      );
    }

    const { conversation, callerMember } = await this.assertGroupMembership(
      currentUserId,
      conversationId,
      false,
    );

    // Bắt buộc tất cả thành viên được thêm phải là bạn bè của người mời
    await this.friendsService.validateAllAreFriends(
      currentUserId,
      memberIdsToAdd,
    );

    if (this.banRepository) {
      const banned = await this.banRepository.find({
        where: {
          conversationId,
          userId: In(memberIdsToAdd),
          deletedAt: IsNull(),
        },
        select: ['userId'],
      });
      if (banned.length > 0) {
        throw new BadRequestException(
          'Người dùng này đã bị cấm vĩnh viễn khỏi nhóm',
        );
      }
    }

    const activeMembers = await this.memberRepository.find({
      where: { conversationId, deletedAt: IsNull() },
      select: ['userId', 'role'],
    });
    const activeUserIds = new Set(activeMembers.map((m) => m.userId));
    const alreadyInGroup = memberIdsToAdd.filter((id) => activeUserIds.has(id));
    if (alreadyInGroup.length > 0) {
      throw new BadRequestException(
        'Một số người dùng được chọn đã là thành viên trong nhóm',
      );
    }
    if (activeMembers.length + memberIdsToAdd.length > 100) {
      throw new BadRequestException(
        'Hội thoại nhóm không được vượt quá 100 thành viên',
      );
    }

    const [inviter, targetUsers] = await Promise.all([
      this.userRepository.findOne({
        where: { id: currentUserId },
        select: ['id', 'fullName', 'avatarUrl', 'role', 'isOnline'],
      }),
      this.userRepository.find({
        where: { id: In(memberIdsToAdd) },
        select: ['id', 'fullName', 'avatarUrl', 'role', 'isOnline'],
      }),
    ]);

    const inviterUser =
      inviter ??
      ({
        id: currentUserId,
        fullName: 'Người dùng Lyora',
        avatarUrl: null,
        role: UserRole.CLIENT,
        isOnline: true,
      } as User);
    const targetUserMap = new Map(targetUsers.map((u) => [u.id, u]));
    const ownerMember = activeMembers.find(
      (m) => m.role === ConversationMemberRole.OWNER,
    );
    const isCallerOwner = callerMember.role === ConversationMemberRole.OWNER;
    const requireApproval =
      Boolean(conversation.requireJoinApproval) && !isCallerOwner;
    const existingMemberIds = activeMembers.map((m) => m.userId);

    const addedUserIds: string[] = [];
    const pendingApprovalUserIds: string[] = [];
    const pendingConsentUserIds: string[] = [];

    for (const targetUserId of memberIdsToAdd) {
      const targetUser = targetUserMap.get(targetUserId);
      if (!targetUser) continue;

      const conflictMemberIds = await this.findMembersBlockedByTarget(
        targetUserId,
        existingMemberIds,
      );

      if (requireApproval && this.joinRequestRepository) {
        let req = await this.joinRequestRepository.findOne({
          where: {
            conversationId,
            targetUserId,
            status: 'PENDING_APPROVAL',
            deletedAt: IsNull(),
          },
        });
        if (!req) {
          req = await this.joinRequestRepository.save(
            this.joinRequestRepository.create({
              conversationId,
              targetUserId,
              invitedById: currentUserId,
              status: 'PENDING_APPROVAL',
              blockedConflictUserIds: conflictMemberIds,
            }),
          );
        }
        pendingApprovalUserIds.push(targetUserId);

        if (ownerMember) {
          this.realtimeGateway?.emitToUsers(
            [ownerMember.userId],
            'conversation.join_request.updated',
            { conversationId, requestId: req.id },
          );
          await this.notificationsService
            ?.createNotice({
              recipientId: ownerMember.userId,
              actorId: currentUserId,
              type: NotificationType.GROUP_CHAT_JOIN_REQUEST,
              title: 'Yêu cầu tham gia nhóm trò chuyện',
              description: `${inviterUser.fullName} đã mời ${targetUser.fullName} vào nhóm ${conversation.title || 'Nhóm trò chuyện'}. Vui lòng phê duyệt.`,
              targetPath: `/messages?conversationId=${conversationId}`,
            })
            .catch(() => undefined);
        }
        continue;
      }

      if (conflictMemberIds.length > 0 && this.joinRequestRepository) {
        let req = await this.joinRequestRepository.findOne({
          where: {
            conversationId,
            targetUserId,
            status: 'PENDING_USER_CONSENT',
            deletedAt: IsNull(),
          },
        });
        if (!req) {
          req = await this.joinRequestRepository.save(
            this.joinRequestRepository.create({
              conversationId,
              targetUserId,
              invitedById: currentUserId,
              status: 'PENDING_USER_CONSENT',
              blockedConflictUserIds: conflictMemberIds,
            }),
          );
        }
        pendingConsentUserIds.push(targetUserId);

        const conflictUsers = await this.userRepository.find({
          where: { id: In(conflictMemberIds) },
          select: ['id', 'fullName'],
        });
        const conflictNames = conflictUsers.map((u) => u.fullName);

        this.realtimeGateway?.emitToUsers(
          [targetUserId],
          'conversation.blocked_invite',
          {
            requestId: req.id,
            conversationId,
            conversationTitle: conversation.title || 'Nhóm trò chuyện',
            invitedByName: inviterUser.fullName,
            blockedUserNames: conflictNames,
          },
        );
        await this.notificationsService
          ?.createNotice({
            recipientId: targetUserId,
            actorId: currentUserId,
            type: NotificationType.GROUP_CHAT_BLOCKED_INVITE,
            title: 'Cảnh báo lời mời vào nhóm trò chuyện',
            description: `Người bạn chặn (${conflictNames.join(', ')}) đang ở trong nhóm ${conversation.title || 'Nhóm trò chuyện'}.`,
            targetPath: `/messages?conversationId=${conversationId}`,
          })
          .catch(() => undefined);
        continue;
      }

      await this.finalizeAddUserToGroup({
        conversation,
        targetUser,
        inviter: inviterUser,
        existingMemberIds,
      });
      existingMemberIds.push(targetUserId);
      addedUserIds.push(targetUserId);
    }

    const detail = await this.findById(currentUserId, conversationId);
    return {
      ...detail,
      addedUserIds,
      pendingApprovalUserIds,
      pendingConsentUserIds,
    };
  }

  /**
   * Lấy danh sách thành viên nhóm có phân trang (infinite scroll - Mục 13)
   */
  async getGroupMembersPaginated(
    currentUserId: string,
    conversationId: string,
    page = 1,
    limit = 20,
    search?: string,
  ): Promise<{ items: ConversationMemberDto[]; meta: PaginationMetaDto }> {
    await this.assertGroupMembership(currentUserId, conversationId, false);
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const trimmed = search?.trim();

    const qb = this.memberRepository
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.user', 'user')
      .where('m.conversationId = :conversationId', { conversationId })
      .andWhere('m.deletedAt IS NULL');

    if (trimmed) {
      qb.andWhere('user.fullName ILIKE :pattern', { pattern: `%${trimmed}%` });
    }

    const [rows, total] = await qb
      .orderBy('m.role', 'ASC')
      .addOrderBy('m.joinedAt', 'ASC')
      .skip((safePage - 1) * safeLimit)
      .take(safeLimit)
      .getManyAndCount();

    const otherIds = rows
      .map((r) => r.userId)
      .filter((id) => id !== currentUserId);
    const blockMap =
      this.userBlocksService && otherIds.length > 0
        ? await this.userBlocksService.getBlockMapForPartners(
            currentUserId,
            otherIds,
          )
        : new Map<
            string,
            {
              isBlockedByMe: boolean;
              isBlockedByTarget: boolean;
              isAnyBlocked: boolean;
            }
          >();

    const items: ConversationMemberDto[] = rows.map((m) => {
      const block = blockMap.get(m.userId);
      const isAnyBlocked = Boolean(block?.isAnyBlocked);
      return {
        id: m.id,
        userId: m.userId,
        role: m.role,
        joinedAt: m.joinedAt,
        isBlockedByMe: Boolean(block?.isBlockedByMe),
        isBlockedByPartner: Boolean(block?.isBlockedByTarget),
        user: {
          id: m.user?.id ?? m.userId,
          fullName: m.user?.fullName ?? 'Người dùng Lyora',
          avatarUrl: m.user?.avatarUrl ?? null,
          isOnline: isAnyBlocked ? false : Boolean(m.user?.isOnline),
        },
      };
    });

    return { items, meta: new PaginationMetaDto(safePage, safeLimit, total) };
  }

  /**
   * Mục 12: Bật/tắt AI tóm tắt tin nhắn
   * - Nhóm: chỉ OWNER bật/tắt ngay lập tức
   * - 1-1: tạo yêu cầu chờ đối phương xác nhận
   */
  async updateAiSummarySetting(
    currentUserId: string,
    conversationId: string,
    enabled: boolean,
  ): Promise<ConversationDetailDto> {
    if (!(await this.isMessageSummaryFeatureEnabled())) {
      throw new ServiceUnavailableException(
        'Tính năng AI tóm tắt tin nhắn hiện đang được quản trị viên tạm tắt trên toàn hệ thống',
      );
    }
    const member = await this.memberRepository.findOne({
      where: { conversationId, userId: currentUserId, deletedAt: IsNull() },
    });
    if (!member) {
      throw new ForbiddenException('Bạn không thuộc cuộc hội thoại này');
    }
    const conversation = await this.conversationRepository.findOne({
      where: { id: conversationId, deletedAt: IsNull() },
    });
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc hội thoại');
    }

    const allMembers = await this.memberRepository.find({
      where: { conversationId, deletedAt: IsNull() },
      select: ['userId'],
    });
    const allMemberIds = allMembers.map((m) => m.userId);

    if (conversation.type === ConversationType.GROUP) {
      if (member.role !== ConversationMemberRole.OWNER) {
        throw new ForbiddenException(
          'Chỉ Trưởng nhóm mới có quyền bật hoặc tắt AI tóm tắt tin nhắn',
        );
      }
      await this.conversationRepository.update(conversationId, {
        aiSummaryEnabled: enabled,
        aiSummaryPendingAction: null,
        aiSummaryRequestedById: null,
        aiSummaryRequestedAt: null,
      });
      this.realtimeGateway?.emitToUsers(
        allMemberIds,
        'conversation.ai_summary.updated',
        { conversationId, aiSummaryEnabled: enabled, pendingAction: null },
      );
    } else {
      const pendingAction = enabled ? 'ENABLE' : 'DISABLE';
      const now = new Date();
      await this.conversationRepository.update(conversationId, {
        aiSummaryPendingAction: pendingAction,
        aiSummaryRequestedById: currentUserId,
        aiSummaryRequestedAt: now,
      });
      const requester = await this.userRepository.findOne({
        where: { id: currentUserId },
        select: ['id', 'fullName'],
      });
      this.realtimeGateway?.emitToUsers(
        allMemberIds,
        'conversation.ai_summary.request',
        {
          conversationId,
          pendingAction,
          requestedById: currentUserId,
          requestedByName: requester?.fullName ?? 'Người dùng Lyora',
          requestedAt: now.toISOString(),
        },
      );
    }

    return this.findById(currentUserId, conversationId);
  }

  async respondAiSummaryRequest(
    currentUserId: string,
    conversationId: string,
    accept: boolean,
  ): Promise<ConversationDetailDto> {
    if (!(await this.isMessageSummaryFeatureEnabled())) {
      throw new ServiceUnavailableException(
        'Tính năng AI tóm tắt tin nhắn hiện đang được quản trị viên tạm tắt trên toàn hệ thống',
      );
    }
    const member = await this.memberRepository.findOne({
      where: { conversationId, userId: currentUserId, deletedAt: IsNull() },
    });
    if (!member) {
      throw new ForbiddenException('Bạn không thuộc cuộc hội thoại này');
    }
    const conversation = await this.conversationRepository.findOne({
      where: { id: conversationId, deletedAt: IsNull() },
    });
    if (!conversation || !conversation.aiSummaryPendingAction) {
      throw new BadRequestException('Không có yêu cầu AI tóm tắt nào đang chờ');
    }
    if (conversation.aiSummaryRequestedById === currentUserId) {
      throw new ForbiddenException(
        'Bạn không thể tự phản hồi yêu cầu của chính mình',
      );
    }

    const nextEnabled = accept
      ? conversation.aiSummaryPendingAction === 'ENABLE'
      : Boolean(conversation.aiSummaryEnabled);

    await this.conversationRepository.update(conversationId, {
      aiSummaryEnabled: nextEnabled,
      aiSummaryPendingAction: null,
      aiSummaryRequestedById: null,
      aiSummaryRequestedAt: null,
    });

    const allMembers = await this.memberRepository.find({
      where: { conversationId, deletedAt: IsNull() },
      select: ['userId'],
    });
    this.realtimeGateway?.emitToUsers(
      allMembers.map((m) => m.userId),
      'conversation.ai_summary.updated',
      {
        conversationId,
        aiSummaryEnabled: nextEnabled,
        pendingAction: null,
        accepted: accept,
      },
    );

    return this.findById(currentUserId, conversationId);
  }

  async cancelAiSummaryRequest(
    currentUserId: string,
    conversationId: string,
  ): Promise<ConversationDetailDto> {
    const conversation = await this.conversationRepository.findOne({
      where: { id: conversationId, deletedAt: IsNull() },
    });
    if (!conversation || !conversation.aiSummaryPendingAction) {
      throw new BadRequestException('Không có yêu cầu đang chờ để hủy');
    }
    if (conversation.aiSummaryRequestedById !== currentUserId) {
      throw new ForbiddenException('Chỉ người gửi yêu cầu mới có thể hủy');
    }

    await this.conversationRepository.update(conversationId, {
      aiSummaryPendingAction: null,
      aiSummaryRequestedById: null,
      aiSummaryRequestedAt: null,
    });

    const allMembers = await this.memberRepository.find({
      where: { conversationId, deletedAt: IsNull() },
      select: ['userId'],
    });
    this.realtimeGateway?.emitToUsers(
      allMembers.map((m) => m.userId),
      'conversation.ai_summary.updated',
      {
        conversationId,
        aiSummaryEnabled: Boolean(conversation.aiSummaryEnabled),
        pendingAction: null,
      },
    );

    return this.findById(currentUserId, conversationId);
  }

  /**
   * Mục 16: Cài đặt nhóm (Phê duyệt trước khi vào nhóm) - Chỉ OWNER
   */
  async updateGroupSettings(
    currentUserId: string,
    conversationId: string,
    requireJoinApproval: boolean,
  ): Promise<ConversationDetailDto> {
    await this.assertGroupMembership(currentUserId, conversationId, true);
    await this.conversationRepository.update(conversationId, {
      requireJoinApproval: Boolean(requireJoinApproval),
    });
    return this.findById(currentUserId, conversationId);
  }

  /**
   * Mục 14: Cấm vĩnh viễn thành viên / Gỡ cấm / Xem danh sách cấm (Chỉ OWNER)
   */
  async getGroupBans(currentUserId: string, conversationId: string) {
    await this.assertGroupMembership(currentUserId, conversationId, true);
    if (!this.banRepository) return [];
    const bans = await this.banRepository.find({
      where: { conversationId, deletedAt: IsNull() },
      relations: ['user', 'bannedBy'],
      order: { createdAt: 'DESC' },
    });
    return bans.map((b) => ({
      id: b.id,
      userId: b.userId,
      reason: b.reason,
      bannedAt: b.createdAt.toISOString(),
      user: {
        id: b.user?.id ?? b.userId,
        fullName: b.user?.fullName ?? 'Người dùng Lyora',
        avatarUrl: b.user?.avatarUrl ?? null,
        isOnline: false,
      },
      bannedByName: b.bannedBy?.fullName ?? null,
    }));
  }

  async banGroupMember(
    currentUserId: string,
    conversationId: string,
    targetUserId: string,
    reason?: string,
  ): Promise<ConversationDetailDto> {
    if (targetUserId === currentUserId) {
      throw new BadRequestException('Không thể tự cấm chính mình khỏi nhóm');
    }
    const { conversation } = await this.assertGroupMembership(
      currentUserId,
      conversationId,
      true,
    );

    const [ownerUser, targetUser, existingMembers] = await Promise.all([
      this.userRepository.findOne({
        where: { id: currentUserId },
        select: ['id', 'fullName'],
      }),
      this.userRepository.findOne({
        where: { id: targetUserId },
        select: ['id', 'fullName'],
      }),
      this.memberRepository.find({
        where: { conversationId, deletedAt: IsNull() },
        select: ['id', 'userId'],
      }),
    ]);

    await this.dataSource.transaction(async (manager) => {
      const targetMember = await manager.findOne(ConversationMember, {
        where: { conversationId, userId: targetUserId, deletedAt: IsNull() },
      });
      if (targetMember) {
        if (targetMember.role === ConversationMemberRole.OWNER) {
          throw new BadRequestException('Không thể cấm Trưởng nhóm');
        }
        await manager.softDelete(ConversationMember, targetMember.id);
      }

      const existingBan = await manager.findOne(ConversationBan, {
        where: { conversationId, userId: targetUserId },
        withDeleted: true,
      });
      if (existingBan) {
        existingBan.deletedAt = null;
        existingBan.bannedById = currentUserId;
        existingBan.reason = reason?.trim() || null;
        await manager.save(existingBan);
      } else {
        await manager.save(
          manager.create(ConversationBan, {
            conversationId,
            userId: targetUserId,
            bannedById: currentUserId,
            reason: reason?.trim() || null,
          }),
        );
      }

      await manager.update(Conversation, conversationId, {
        updatedAt: new Date(),
      });
    });

    const recipientIds = existingMembers
      .map((m) => m.userId)
      .filter((id) => id !== targetUserId);
    await this.createAndEmitGroupSystemMessage(
      conversationId,
      currentUserId,
      `${ownerUser?.fullName ?? 'Trưởng nhóm'} đã mời ${targetUser?.fullName ?? 'thành viên'} ra khỏi nhóm và cấm vĩnh viễn`,
      recipientIds,
    );

    this.realtimeGateway?.emitToUsers([targetUserId], 'conversation.removed', {
      scope: MessageConversationScope.SOCIAL,
      conversationId,
      conversationTitle: conversation.title || 'Nhóm trò chuyện',
      reason: 'BANNED',
      actorId: currentUserId,
    });

    return this.findById(currentUserId, conversationId);
  }

  async unbanGroupMember(
    currentUserId: string,
    conversationId: string,
    targetUserId: string,
  ): Promise<{ success: boolean }> {
    await this.assertGroupMembership(currentUserId, conversationId, true);
    if (!this.banRepository) return { success: true };
    const existingBan = await this.banRepository.findOne({
      where: { conversationId, userId: targetUserId, deletedAt: IsNull() },
    });
    if (existingBan) {
      await this.banRepository.softDelete(existingBan.id);
    }
    return { success: true };
  }

  /**
   * Mục 16: Danh sách & phê duyệt yêu cầu vào nhóm (Chỉ OWNER)
   */
  async getJoinRequests(currentUserId: string, conversationId: string) {
    await this.assertGroupMembership(currentUserId, conversationId, true);
    if (!this.joinRequestRepository) return [];
    const requests = await this.joinRequestRepository.find({
      where: {
        conversationId,
        status: 'PENDING_APPROVAL',
        deletedAt: IsNull(),
      },
      relations: ['targetUser', 'invitedBy'],
      order: { createdAt: 'ASC' },
    });
    return requests.map((r) => ({
      id: r.id,
      conversationId: r.conversationId,
      targetUserId: r.targetUserId,
      targetUser: {
        id: r.targetUser?.id ?? r.targetUserId,
        fullName: r.targetUser?.fullName ?? 'Người dùng Lyora',
        avatarUrl: r.targetUser?.avatarUrl ?? null,
        isOnline: false,
      },
      invitedByName: r.invitedBy?.fullName ?? 'Thành viên',
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async approveJoinRequest(
    currentUserId: string,
    conversationId: string,
    requestId: string,
  ): Promise<{ status: 'APPROVED' | 'PENDING_USER_CONSENT' }> {
    const { conversation } = await this.assertGroupMembership(
      currentUserId,
      conversationId,
      true,
    );
    if (!this.joinRequestRepository) {
      throw new NotFoundException('Không tìm thấy yêu cầu tham gia');
    }
    const req = await this.joinRequestRepository.findOne({
      where: {
        id: requestId,
        conversationId,
        status: 'PENDING_APPROVAL',
        deletedAt: IsNull(),
      },
      relations: ['targetUser', 'invitedBy'],
    });
    if (!req) {
      throw new NotFoundException('Không tìm thấy yêu cầu chờ phê duyệt');
    }

    if (this.banRepository) {
      const banned = await this.banRepository.findOne({
        where: {
          conversationId,
          userId: req.targetUserId,
          deletedAt: IsNull(),
        },
      });
      if (banned) {
        req.status = 'REJECTED';
        req.reviewedById = currentUserId;
        req.reviewedAt = new Date();
        await this.joinRequestRepository.save(req);
        this.realtimeGateway?.emitToUsers(
          [currentUserId],
          'conversation.join_request.updated',
          { conversationId, requestId: req.id },
        );
        throw new BadRequestException(
          'Người dùng này đã bị cấm vĩnh viễn khỏi nhóm',
        );
      }
    }

    const activeMembers = await this.memberRepository.find({
      where: { conversationId, deletedAt: IsNull() },
      select: ['userId'],
    });
    const existingMemberIds = activeMembers.map((m) => m.userId);
    if (existingMemberIds.includes(req.targetUserId)) {
      req.status = 'APPROVED';
      req.reviewedById = currentUserId;
      req.reviewedAt = new Date();
      await this.joinRequestRepository.save(req);
      this.realtimeGateway?.emitToUsers(
        [currentUserId],
        'conversation.join_request.updated',
        { conversationId, requestId: req.id },
      );
      return { status: 'APPROVED' };
    }

    const conflictMemberIds = await this.findMembersBlockedByTarget(
      req.targetUserId,
      existingMemberIds,
    );
    if (conflictMemberIds.length > 0) {
      req.status = 'PENDING_USER_CONSENT';
      req.blockedConflictUserIds = conflictMemberIds;
      req.reviewedById = currentUserId;
      req.reviewedAt = new Date();
      await this.joinRequestRepository.save(req);
      this.realtimeGateway?.emitToUsers(
        [currentUserId],
        'conversation.join_request.updated',
        { conversationId, requestId: req.id },
      );

      const conflictUsers = await this.userRepository.find({
        where: { id: In(conflictMemberIds) },
        select: ['id', 'fullName'],
      });
      const conflictNames = conflictUsers.map((u) => u.fullName);

      this.realtimeGateway?.emitToUsers(
        [req.targetUserId],
        'conversation.blocked_invite',
        {
          requestId: req.id,
          conversationId,
          conversationTitle: conversation.title || 'Nhóm trò chuyện',
          invitedByName: req.invitedBy?.fullName ?? 'Thành viên',
          blockedUserNames: conflictNames,
        },
      );
      await this.notificationsService
        ?.createNotice({
          recipientId: req.targetUserId,
          actorId: req.invitedById ?? currentUserId,
          type: NotificationType.GROUP_CHAT_BLOCKED_INVITE,
          title: 'Cảnh báo lời mời vào nhóm trò chuyện',
          description: `Người bạn chặn (${conflictNames.join(', ')}) đang ở trong nhóm ${conversation.title || 'Nhóm trò chuyện'}.`,
          targetPath: `/messages?conversationId=${conversationId}`,
        })
        .catch(() => undefined);

      return { status: 'PENDING_USER_CONSENT' };
    }

    req.status = 'APPROVED';
    req.reviewedById = currentUserId;
    req.reviewedAt = new Date();
    await this.joinRequestRepository.save(req);
    this.realtimeGateway?.emitToUsers(
      [currentUserId],
      'conversation.join_request.updated',
      { conversationId, requestId: req.id },
    );

    const inviterUser =
      req.invitedBy ??
      (await this.userRepository.findOne({ where: { id: currentUserId } }))!;
    const targetUser =
      req.targetUser ??
      (await this.userRepository.findOne({ where: { id: req.targetUserId } }))!;

    await this.finalizeAddUserToGroup({
      conversation,
      targetUser,
      inviter: inviterUser,
      existingMemberIds,
    });

    return { status: 'APPROVED' };
  }

  async rejectJoinRequest(
    currentUserId: string,
    conversationId: string,
    requestId: string,
  ): Promise<{ success: boolean }> {
    await this.assertGroupMembership(currentUserId, conversationId, true);
    if (!this.joinRequestRepository) return { success: true };
    const req = await this.joinRequestRepository.findOne({
      where: {
        id: requestId,
        conversationId,
        status: 'PENDING_APPROVAL',
        deletedAt: IsNull(),
      },
    });
    if (!req) {
      throw new NotFoundException('Không tìm thấy yêu cầu chờ phê duyệt');
    }
    req.status = 'REJECTED';
    req.reviewedById = currentUserId;
    req.reviewedAt = new Date();
    await this.joinRequestRepository.save(req);
    this.realtimeGateway?.emitToUsers(
      [currentUserId],
      'conversation.join_request.updated',
      { conversationId, requestId: req.id },
    );
    return { success: true };
  }

  /**
   * Mục 15-Chat TH2: Danh sách lời mời vào nhóm có người đã chặn đang chờ đồng ý
   */
  async getPendingBlockedInvitations(currentUserId: string) {
    if (!this.joinRequestRepository) return [];
    const requests = await this.joinRequestRepository.find({
      where: {
        targetUserId: currentUserId,
        status: 'PENDING_USER_CONSENT',
        deletedAt: IsNull(),
      },
      relations: ['conversation', 'invitedBy'],
      order: { createdAt: 'DESC' },
    });

    const allConflictIds = [
      ...new Set(requests.flatMap((r) => r.blockedConflictUserIds ?? [])),
    ];
    const conflictUsers =
      allConflictIds.length > 0
        ? await this.userRepository.find({
            where: { id: In(allConflictIds) },
            select: ['id', 'fullName'],
          })
        : [];
    const conflictMap = new Map(conflictUsers.map((u) => [u.id, u.fullName]));

    return requests.map((r) => ({
      requestId: r.id,
      conversationId: r.conversationId,
      conversationTitle: r.conversation?.title || 'Nhóm trò chuyện',
      invitedByName: r.invitedBy?.fullName ?? 'Thành viên',
      blockedUserNames: (r.blockedConflictUserIds ?? []).map(
        (id) => conflictMap.get(id) ?? 'Người dùng',
      ),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async respondBlockedInvitationConsent(
    currentUserId: string,
    requestId: string,
    accept: boolean,
  ): Promise<{ success: boolean; conversationId: string }> {
    if (!this.joinRequestRepository) {
      throw new NotFoundException('Không tìm thấy lời mời');
    }
    const req = await this.joinRequestRepository.findOne({
      where: {
        id: requestId,
        targetUserId: currentUserId,
        status: 'PENDING_USER_CONSENT',
        deletedAt: IsNull(),
      },
      relations: ['conversation', 'invitedBy', 'targetUser'],
    });
    if (!req || !req.conversation) {
      throw new NotFoundException('Không tìm thấy lời mời chờ xác nhận');
    }

    if (!accept) {
      req.status = 'DECLINED_BY_USER';
      req.reviewedById = currentUserId;
      req.reviewedAt = new Date();
      await this.joinRequestRepository.save(req);
      return { success: true, conversationId: req.conversationId };
    }

    if (this.banRepository) {
      const banned = await this.banRepository.findOne({
        where: {
          conversationId: req.conversationId,
          userId: currentUserId,
          deletedAt: IsNull(),
        },
      });
      if (banned) {
        req.status = 'REJECTED';
        await this.joinRequestRepository.save(req);
        throw new BadRequestException(
          'Bạn đã bị cấm vĩnh viễn khỏi nhóm trò chuyện này',
        );
      }
    }

    req.status = 'APPROVED';
    req.reviewedById = currentUserId;
    req.reviewedAt = new Date();
    await this.joinRequestRepository.save(req);

    const activeMembers = await this.memberRepository.find({
      where: { conversationId: req.conversationId, deletedAt: IsNull() },
      select: ['userId'],
    });
    const existingMemberIds = activeMembers.map((m) => m.userId);
    if (!existingMemberIds.includes(currentUserId)) {
      const inviterUser =
        req.invitedBy ??
        ({
          id: req.invitedById ?? currentUserId,
          fullName: 'Thành viên',
        } as User);
      const targetUser =
        req.targetUser ??
        (await this.userRepository.findOne({ where: { id: currentUserId } }))!;
      await this.finalizeAddUserToGroup({
        conversation: req.conversation,
        targetUser,
        inviter: inviterUser,
        existingMemberIds,
      });
    }

    return { success: true, conversationId: req.conversationId };
  }

  /**
   * Xóa thành viên ra khỏi nhóm (Chỉ OWNER)
   */
  async removeMember(
    currentUserId: string,
    conversationId: string,
    targetUserId: string,
  ): Promise<ConversationDetailDto> {
    if (targetUserId === currentUserId) {
      throw new BadRequestException(
        'Không thể tự xóa chính mình khỏi nhóm. Vui lòng sử dụng chức năng Rời nhóm',
      );
    }

    let conversationTitle = 'Nhóm trò chuyện';

    await this.dataSource.transaction(async (manager) => {
      const { conversation } = await this.assertGroupMembership(
        currentUserId,
        conversationId,
        true,
        manager,
      );
      conversationTitle = conversation.title || 'Nhóm trò chuyện';

      const targetMember = await manager.findOne(ConversationMember, {
        where: {
          conversationId,
          userId: targetUserId,
          deletedAt: IsNull(),
        },
      });

      if (!targetMember) {
        throw new NotFoundException(
          'Thành viên không tồn tại trong cuộc hội thoại này',
        );
      }

      await manager.softDelete(ConversationMember, targetMember.id);
      await manager.update(Conversation, conversationId, {
        updatedAt: new Date(),
      });
    });

    this.realtimeGateway?.emitToUsers([targetUserId], 'conversation.removed', {
      scope: MessageConversationScope.SOCIAL,
      conversationId,
      conversationTitle,
      reason: 'KICKED',
      actorId: currentUserId,
    });

    return this.findById(currentUserId, conversationId);
  }

  /**
   * Chuyển quyền Trưởng nhóm (Chỉ OWNER)
   */
  async transferOwnership(
    currentUserId: string,
    conversationId: string,
    dto: TransferGroupOwnershipDto,
  ): Promise<ConversationDetailDto> {
    if (dto.newOwnerId === currentUserId) {
      throw new BadRequestException('Bạn hiện đã là Trưởng nhóm');
    }

    await this.dataSource.transaction(async (manager) => {
      const { callerMember } = await this.assertGroupMembership(
        currentUserId,
        conversationId,
        true,
        manager,
      );

      const targetMember = await manager.findOne(ConversationMember, {
        where: {
          conversationId,
          userId: dto.newOwnerId,
          deletedAt: IsNull(),
        },
      });

      if (!targetMember) {
        throw new BadRequestException(
          'Người được chỉ định không phải là thành viên hợp lệ của nhóm',
        );
      }

      callerMember.role = ConversationMemberRole.MEMBER;
      targetMember.role = ConversationMemberRole.OWNER;

      await manager.save([callerMember, targetMember]);
      await manager.update(Conversation, conversationId, {
        updatedAt: new Date(),
      });
    });

    this.realtimeGateway?.emitToUsers(
      [currentUserId, dto.newOwnerId],
      'conversation.join_request.updated',
      { conversationId },
    );

    return this.findById(currentUserId, conversationId);
  }

  /**
   * Rời khỏi cuộc hội thoại nhóm (OWNER hoặc MEMBER)
   * Nếu OWNER rời nhóm và nhóm còn > 1 người, bắt buộc chỉ định successor.
   * Nếu thành viên duy nhất (OWNER) rời nhóm, tự động giải tán nhóm.
   */
  async leaveGroup(
    currentUserId: string,
    conversationId: string,
    dto: LeaveGroupDto,
  ): Promise<{ success: boolean; message: string }> {
    let transferredToUserId: string | null = null;
    const result = await this.dataSource.transaction(async (manager) => {
      const { callerMember } = await this.assertGroupMembership(
        currentUserId,
        conversationId,
        false,
        manager,
      );

      const activeMembers = await manager.find(ConversationMember, {
        where: { conversationId, deletedAt: IsNull() },
      });

      if (callerMember.role === ConversationMemberRole.OWNER) {
        if (activeMembers.length > 1) {
          if (!dto.newOwnerId) {
            throw new BadRequestException(
              'Trưởng nhóm cần chỉ định người kế nhiệm trước khi rời nhóm',
            );
          }
          if (dto.newOwnerId === currentUserId) {
            throw new BadRequestException(
              'Người kế nhiệm không thể là chính bạn',
            );
          }
          const successor = activeMembers.find(
            (m) => m.userId === dto.newOwnerId,
          );
          if (!successor) {
            throw new BadRequestException(
              'Người được chỉ định không phải là thành viên hợp lệ của nhóm',
            );
          }

          successor.role = ConversationMemberRole.OWNER;
          transferredToUserId = successor.userId;
          await manager.save(successor);
        } else {
          // Thành viên duy nhất rời nhóm -> Tự động giải tán nhóm
          await manager.softDelete(ConversationMember, callerMember.id);
          await manager.softDelete(Conversation, conversationId);
          return {
            success: true,
            message:
              'Bạn đã rời khỏi nhóm và nhóm đã được tự động giải tán vì không còn thành viên nào',
          };
        }
      }

      await manager.softDelete(ConversationMember, callerMember.id);
      await manager.update(Conversation, conversationId, {
        updatedAt: new Date(),
      });

      return {
        success: true,
        message: 'Bạn đã rời khỏi nhóm thành công',
      };
    });

    if (transferredToUserId) {
      this.realtimeGateway?.emitToUsers(
        [transferredToUserId],
        'conversation.join_request.updated',
        { conversationId },
      );
    }

    return result;
  }

  /**
   * Giải tán cuộc hội thoại nhóm (Chỉ OWNER)
   */
  async dissolveGroup(
    currentUserId: string,
    conversationId: string,
  ): Promise<{ success: boolean; message: string }> {
    await this.dataSource.transaction(async (manager) => {
      await this.assertGroupMembership(
        currentUserId,
        conversationId,
        true,
        manager,
      );

      await manager.softDelete(Conversation, conversationId);
      const members = await manager.find(ConversationMember, {
        where: { conversationId, deletedAt: IsNull() },
      });
      if (members.length > 0) {
        const memberIds = members.map((m) => m.id);
        await manager.softDelete(ConversationMember, memberIds);
      }
    });

    return {
      success: true,
      message: 'Đã giải tán nhóm thành công',
    };
  }
}
