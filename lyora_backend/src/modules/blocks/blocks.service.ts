import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import {
  REDIS_KEYS,
  REDIS_TTL,
} from '../../common/constants/redis-keys.constant';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import { isAdminRole } from '../../common/enums/role.enum';
import { RedisService } from '../../redis/redis.service';
import { Friendship } from '../friends/entities/friendship.entity';
import { FriendshipStatus } from '../friends/enums/friendship-status.enum';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { User } from '../users/entities/user.entity';
import {
  BlockActionResponseDto,
  BlockedUserItemDto,
  BlockStatusResponseDto,
  PaginatedBlockedUsersDto,
  UnblockActionResponseDto,
} from './dto/block-response.dto';
import { BlockedUsersQueryDto } from './dto/blocked-users-query.dto';
import { UserBlock } from './entities/user-block.entity';

function isPostgresUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as { code?: unknown; driverError?: { code?: unknown } };
  return record.code === '23505' || record.driverError?.code === '23505';
}

@Injectable()
export class UserBlocksService {
  private readonly logger = new Logger(UserBlocksService.name);

  constructor(
    @InjectRepository(UserBlock)
    private readonly userBlockRepository: Repository<UserBlock>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Friendship)
    private readonly friendshipRepository: Repository<Friendship>,
    private readonly dataSource: DataSource,
    @Optional()
    private readonly redisService?: RedisService,
    @Optional()
    private readonly realtimeGateway?: RealtimeGateway,
  ) {}

  async blockUser(
    blockerId: string,
    targetUserId: string,
  ): Promise<BlockActionResponseDto> {
    if (blockerId === targetUserId) {
      throw new BadRequestException('Bạn không thể tự chặn chính mình');
    }

    const targetUser = await this.userRepository.findOne({
      where: { id: targetUserId, isActive: true },
      select: ['id', 'fullName', 'avatarUrl', 'workplace', 'location', 'role'],
    });

    if (!targetUser) {
      throw new NotFoundException('Không tìm thấy người dùng để chặn');
    }

    if (isAdminRole(targetUser.role)) {
      throw new ForbiddenException('Không thể chặn tài khoản quản trị viên');
    }

    const { blockRecord, isFriend, removedPendingRequest } =
      await this.dataSource.transaction(async (manager) => {
        const blockRepo = manager.getRepository(UserBlock);
        const friendshipRepo = manager.getRepository(Friendship);

        let record = await blockRepo.findOne({
          where: {
            blockerId,
            blockedId: targetUserId,
            deletedAt: IsNull(),
          },
        });

        if (!record) {
          try {
            record = await blockRepo.save(
              blockRepo.create({
                blockerId,
                blockedId: targetUserId,
              }),
            );
          } catch (error: unknown) {
            if (!isPostgresUniqueViolation(error)) {
              throw error;
            }
            record = await blockRepo.findOne({
              where: {
                blockerId,
                blockedId: targetUserId,
                deletedAt: IsNull(),
              },
            });
            if (!record) {
              throw error;
            }
          }
        }

        const relationship = await friendshipRepo
          .createQueryBuilder('f')
          .where(
            '((f.userId = :a AND f.friendId = :b) OR (f.userId = :b AND f.friendId = :a))',
            { a: blockerId, b: targetUserId },
          )
          .getOne();

        let pendingRemoved = false;
        let acceptedFriend = false;

        if (relationship) {
          if (relationship.status === FriendshipStatus.ACCEPTED) {
            acceptedFriend = true;
          } else if (relationship.status === FriendshipStatus.PENDING) {
            await friendshipRepo.remove(relationship);
            pendingRemoved = true;
          }
        }

        if (typeof manager.query === 'function') {
          await manager.query(
            `UPDATE "user_follows" SET "deletedAt" = now()
             WHERE "deletedAt" IS NULL
               AND (("follower_id" = $1 AND "following_id" = $2)
                 OR ("follower_id" = $2 AND "following_id" = $1))`,
            [blockerId, targetUserId],
          );
        }

        return {
          blockRecord: record,
          isFriend: acceptedFriend,
          removedPendingRequest: pendingRemoved,
        };
      });

    await this.invalidateFeedSnapshotsForPair(blockerId, targetUserId);
    this.emitBlockUpdated(blockerId, targetUserId, true);

    if (removedPendingRequest) {
      this.realtimeGateway?.emitToUser(blockerId, 'friendship.updated', {
        userId: targetUserId,
        friendshipStatus: 'NONE',
      });
      this.realtimeGateway?.emitToUser(targetUserId, 'friendship.updated', {
        userId: blockerId,
        friendshipStatus: 'NONE',
      });
    }

    return {
      blockedUserId: targetUser.id,
      blockedUser: {
        id: targetUser.id,
        fullName: targetUser.fullName,
        avatarUrl: targetUser.avatarUrl ?? null,
        workplace: targetUser.workplace ?? null,
        location: targetUser.location ?? null,
      },
      isBlockedByMe: true,
      isFriend,
      blockedAt: (blockRecord.createdAt ?? new Date()).toISOString(),
    };
  }

  async unblockUser(
    blockerId: string,
    targetUserId: string,
  ): Promise<UnblockActionResponseDto> {
    if (blockerId === targetUserId) {
      throw new BadRequestException('Thao tác bỏ chặn không hợp lệ');
    }

    const existing = await this.userBlockRepository.findOne({
      where: {
        blockerId,
        blockedId: targetUserId,
        deletedAt: IsNull(),
      },
    });

    if (!existing) {
      throw new NotFoundException('Bạn chưa chặn người dùng này');
    }

    await this.userBlockRepository.remove(existing);
    await this.invalidateFeedSnapshotsForPair(blockerId, targetUserId);
    this.emitBlockUpdated(blockerId, targetUserId, false);

    return {
      unblockedUserId: targetUserId,
      isBlockedByMe: false,
    };
  }

  async getBlockedUsers(
    blockerId: string,
    query: BlockedUsersQueryDto,
  ): Promise<PaginatedBlockedUsersDto> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const keyword = query.search?.trim() ?? '';

    const qb = this.userBlockRepository
      .createQueryBuilder('ub')
      .innerJoinAndSelect('ub.blocked', 'blockedUser')
      .where('ub.blockerId = :blockerId', { blockerId })
      .andWhere('ub.deletedAt IS NULL')
      .andWhere('blockedUser.isActive = true');

    if (keyword) {
      qb.andWhere('blockedUser.fullName ILIKE :keyword', {
        keyword: `%${keyword}%`,
      });
    }

    const [rows, totalItems] = await qb
      .orderBy('ub.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    if (rows.length === 0) {
      return {
        items: [],
        meta: new PaginationMetaDto(page, limit, totalItems),
      };
    }

    const blockedIds = rows.map((row) => row.blockedId);
    const acceptedFriendships = await this.friendshipRepository
      .createQueryBuilder('f')
      .where('f.status = :status', { status: FriendshipStatus.ACCEPTED })
      .andWhere(
        '((f.userId = :uid AND f.friendId IN (:...ids)) OR (f.friendId = :uid AND f.userId IN (:...ids)))',
        { uid: blockerId, ids: blockedIds },
      )
      .getMany();

    const friendIdSet = new Set<string>();
    for (const f of acceptedFriendships) {
      friendIdSet.add(f.userId === blockerId ? f.friendId : f.userId);
    }

    const items: BlockedUserItemDto[] = rows.map((row) => ({
      id: row.id,
      blockedUserId: row.blockedId,
      blockedAt: row.createdAt.toISOString(),
      isFriend: friendIdSet.has(row.blockedId),
      user: {
        id: row.blocked.id,
        fullName: row.blocked.fullName,
        avatarUrl: row.blocked.avatarUrl ?? null,
        workplace: row.blocked.workplace ?? null,
        location: row.blocked.location ?? null,
      },
    }));

    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async getBlockStatus(
    viewerId: string,
    targetUserId: string,
  ): Promise<BlockStatusResponseDto> {
    if (!viewerId || !targetUserId || viewerId === targetUserId) {
      return {
        isBlockedByMe: false,
        isBlockedByTarget: false,
        isAnyBlocked: false,
      };
    }

    const rows = await this.userBlockRepository.find({
      where: [
        { blockerId: viewerId, blockedId: targetUserId, deletedAt: IsNull() },
        { blockerId: targetUserId, blockedId: viewerId, deletedAt: IsNull() },
      ],
      select: ['blockerId', 'blockedId'],
    });

    let isBlockedByMe = false;
    let isBlockedByTarget = false;
    for (const row of rows) {
      if (row.blockerId === viewerId && row.blockedId === targetUserId) {
        isBlockedByMe = true;
      }
      if (row.blockerId === targetUserId && row.blockedId === viewerId) {
        isBlockedByTarget = true;
      }
    }

    return {
      isBlockedByMe,
      isBlockedByTarget,
      isAnyBlocked: isBlockedByMe || isBlockedByTarget,
    };
  }

  async isAnyBlockedBetween(
    userAId: string,
    userBId: string,
  ): Promise<boolean> {
    const status = await this.getBlockStatus(userAId, userBId);
    return status.isAnyBlocked;
  }

  async getBlockedByMeIds(userId: string): Promise<string[]> {
    const rows = await this.userBlockRepository.find({
      where: { blockerId: userId, deletedAt: IsNull() },
      select: ['blockedId'],
    });
    return rows.map((row) => row.blockedId);
  }

  async getAllBlockedRelationUserIds(userId: string): Promise<string[]> {
    const rows = await this.userBlockRepository.find({
      where: [
        { blockerId: userId, deletedAt: IsNull() },
        { blockedId: userId, deletedAt: IsNull() },
      ],
      select: ['blockerId', 'blockedId'],
    });

    const ids = new Set<string>();
    for (const row of rows) {
      ids.add(row.blockerId === userId ? row.blockedId : row.blockerId);
    }
    return [...ids];
  }

  async getBlockMapForPartners(
    userId: string,
    partnerIds: string[],
  ): Promise<Map<string, BlockStatusResponseDto>> {
    const map = new Map<string, BlockStatusResponseDto>();
    const uniquePartners = [
      ...new Set(partnerIds.filter((id) => id && id !== userId)),
    ];
    if (uniquePartners.length === 0) {
      return map;
    }

    const rows = await this.userBlockRepository.find({
      where: [
        {
          blockerId: userId,
          blockedId: In(uniquePartners),
          deletedAt: IsNull(),
        },
        {
          blockerId: In(uniquePartners),
          blockedId: userId,
          deletedAt: IsNull(),
        },
      ],
      select: ['blockerId', 'blockedId'],
    });

    for (const row of rows) {
      const partnerId =
        row.blockerId === userId ? row.blockedId : row.blockerId;
      const current = map.get(partnerId) ?? {
        isBlockedByMe: false,
        isBlockedByTarget: false,
        isAnyBlocked: false,
      };
      if (row.blockerId === userId) {
        current.isBlockedByMe = true;
      } else {
        current.isBlockedByTarget = true;
      }
      current.isAnyBlocked = current.isBlockedByMe || current.isBlockedByTarget;
      map.set(partnerId, current);
    }

    return map;
  }

  async getBlockedAuthorIdsMapForViewers(
    viewerIds: string[],
    authorIds: string[],
  ): Promise<Map<string, Set<string>>> {
    const result = new Map<string, Set<string>>();
    const uniqueViewers = [...new Set(viewerIds.filter(Boolean))];
    const uniqueAuthors = [...new Set(authorIds.filter(Boolean))];

    for (const vid of uniqueViewers) {
      result.set(vid, new Set<string>());
    }
    if (uniqueViewers.length === 0 || uniqueAuthors.length === 0) {
      return result;
    }

    const rows = await this.userBlockRepository.find({
      where: [
        {
          blockerId: In(uniqueViewers),
          blockedId: In(uniqueAuthors),
          deletedAt: IsNull(),
        },
        {
          blockerId: In(uniqueAuthors),
          blockedId: In(uniqueViewers),
          deletedAt: IsNull(),
        },
      ],
      select: ['blockerId', 'blockedId'],
    });

    const viewerSet = new Set(uniqueViewers);
    const authorSet = new Set(uniqueAuthors);

    for (const row of rows) {
      if (viewerSet.has(row.blockerId) && authorSet.has(row.blockedId)) {
        result.get(row.blockerId)?.add(row.blockedId);
      }
      if (viewerSet.has(row.blockedId) && authorSet.has(row.blockerId)) {
        result.get(row.blockedId)?.add(row.blockerId);
      }
    }

    return result;
  }

  private async invalidateFeedSnapshotsForPair(
    userAId: string,
    userBId: string,
  ): Promise<void> {
    if (!this.redisService) return;
    const keys = [
      REDIS_KEYS.feedSnapshot(userAId, 'all'),
      REDIS_KEYS.feedSnapshot(userAId, 'friends'),
      REDIS_KEYS.feedSnapshot(userBId, 'all'),
      REDIS_KEYS.feedSnapshot(userBId, 'friends'),
    ];
    const marker = String(Date.now());
    try {
      const tasks: Array<Promise<unknown>> = keys.map((key) =>
        this.redisService!.del(key),
      );
      if (typeof this.redisService.set === 'function') {
        tasks.push(
          this.redisService.set(
            REDIS_KEYS.friendSuggestionsInvalidatedAt(userAId),
            marker,
            REDIS_TTL.FRIEND_SUGGESTIONS_INVALIDATION_SECONDS,
          ),
          this.redisService.set(
            REDIS_KEYS.friendSuggestionsInvalidatedAt(userBId),
            marker,
            REDIS_TTL.FRIEND_SUGGESTIONS_INVALIDATION_SECONDS,
          ),
        );
      }
      await Promise.all(tasks);
    } catch (error) {
      this.logger.warn(
        `Không thể xóa cache bảng tin sau khi cập nhật chặn: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private emitBlockUpdated(
    blockerId: string,
    blockedId: string,
    isBlocked: boolean,
  ): void {
    this.realtimeGateway?.emitToUser(blockerId, 'user.block.updated', {
      targetUserId: blockedId,
      isBlockedByMe: isBlocked,
    });
    this.realtimeGateway?.emitToUser(blockedId, 'user.block.updated', {
      targetUserId: blockerId,
      isBlockedByPartner: isBlocked,
    });
  }
}
