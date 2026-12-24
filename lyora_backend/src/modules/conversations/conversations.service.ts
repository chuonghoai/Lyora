import * as crypto from 'crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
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
import { buildLastMessagePreviewText } from '../messages/messages.service';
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
  ) {}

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
        content: row.content,
        previewText: buildLastMessagePreviewText(
          row.type,
          row.content,
          attachments,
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
   * Thêm thành viên vào nhóm từ danh sách bạn bè (CHỈ OWNER)
   * Sử dụng Transactional Pessimistic Locking & cơ chế phục hồi Soft-Delete
   */
  async addGroupMembers(
    currentUserId: string,
    conversationId: string,
    dto: AddGroupMembersDto,
  ): Promise<ConversationDetailDto> {
    const memberIdsToAdd = [
      ...new Set(dto.memberIds.filter((id) => id !== currentUserId)),
    ];
    if (memberIdsToAdd.length === 0) {
      throw new BadRequestException(
        'Cần chọn ít nhất 1 thành viên để thêm vào nhóm',
      );
    }

    // Kiểm tra quyền OWNER trước tiên để đảm bảo IDOR và RBAC an toàn
    await this.assertGroupMembership(currentUserId, conversationId, true);

    // Bắt buộc tất cả thành viên được thêm phải là bạn bè của người mời
    await this.friendsService.validateAllAreFriends(
      currentUserId,
      memberIdsToAdd,
    );

    if (this.userBlocksService) {
      const blockMap = await this.userBlocksService.getBlockMapForPartners(
        currentUserId,
        memberIdsToAdd,
      );
      const hasBlocked = memberIdsToAdd.some(
        (id) => blockMap.get(id)?.isAnyBlocked,
      );
      if (hasBlocked) {
        throw new ForbiddenException(
          'Không thể thêm người dùng đang có trạng thái chặn vào nhóm trò chuyện',
        );
      }
    }

    await this.dataSource.transaction(async (manager) => {
      // Chỉ OWNER mới được thêm thành viên (chống race condition với lock)
      await this.assertGroupMembership(
        currentUserId,
        conversationId,
        true,
        manager,
      );

      const activeMembers = await manager.find(ConversationMember, {
        where: { conversationId, deletedAt: IsNull() },
      });

      const activeUserIds = new Set(activeMembers.map((m) => m.userId));
      const alreadyInGroup = memberIdsToAdd.filter((id) =>
        activeUserIds.has(id),
      );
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

      for (const targetUserId of memberIdsToAdd) {
        // Tìm bản ghi cũ (kể cả đã soft-deleted) để khôi phục hoặc tạo mới
        const existingRecord = await manager.findOne(ConversationMember, {
          where: { conversationId, userId: targetUserId },
          withDeleted: true,
        });

        if (existingRecord) {
          existingRecord.deletedAt = null;
          existingRecord.joinedAt = new Date();
          existingRecord.role = ConversationMemberRole.MEMBER;
          await manager.save(existingRecord);
        } else {
          const newMember = manager.create(ConversationMember, {
            conversationId,
            userId: targetUserId,
            role: ConversationMemberRole.MEMBER,
          });
          await manager.save(newMember);
        }
      }

      await manager.update(Conversation, conversationId, {
        updatedAt: new Date(),
      });
    });

    return this.findById(currentUserId, conversationId);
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

    await this.dataSource.transaction(async (manager) => {
      await this.assertGroupMembership(
        currentUserId,
        conversationId,
        true,
        manager,
      );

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
    return this.dataSource.transaction(async (manager) => {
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
