import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import { UserRole } from '../../common/enums/role.enum';
import { UserBlocksService } from '../blocks/blocks.service';
import { User } from '../users/entities/user.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { AcceptedFriendsQueryDto } from './dto/accepted-friends-query.dto';
import { FriendResponseDto } from './dto/friend-response.dto';
import {
  FriendDiscoveryResponseDto,
  FriendRelationshipStatus,
  FriendSuggestionsPageDto,
} from './dto/friend-discovery-response.dto';
import { FriendSearchQueryDto } from './dto/friend-search-query.dto';
import { FriendSuggestionsQueryDto } from './dto/friend-suggestions-query.dto';
import { MentionSuggestionsQueryDto } from './dto/mention-suggestions-query.dto';
import { UpdateNearbyLocationDto } from './dto/update-nearby-location.dto';
import { Friendship } from './entities/friendship.entity';
import { FriendshipStatus } from './enums/friendship-status.enum';
import { foldVietnameseSlug } from '../hashtags/utils/social-text.util';
import { FriendSuggestionRankingService } from './services/friend-suggestion-ranking.service';

@Injectable()
export class FriendsService {
  private readonly logger = new Logger(FriendsService.name);

  constructor(
    @InjectRepository(Friendship)
    private readonly friendshipRepository: Repository<Friendship>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly notificationsService: NotificationsService,
    private readonly realtimeGateway: RealtimeGateway,
    @Optional()
    private readonly rankingService?: FriendSuggestionRankingService,
    @Optional()
    private readonly userBlocksService?: UserBlocksService,
  ) {}

  /**
   * Lấy danh sách bạn bè đã chấp thuận của người dùng hiện tại (Bảo mật: Không trả email)
   */
  async getAcceptedFriends(
    currentUserId: string,
    excludeBlocked = false,
  ): Promise<FriendResponseDto[]> {
    const friendships = await this.friendshipRepository
      .createQueryBuilder('f')
      .where('f.status = :status', { status: FriendshipStatus.ACCEPTED })
      .andWhere('(f.userId = :uid OR f.friendId = :uid)', {
        uid: currentUserId,
      })
      .getMany();

    if (friendships.length === 0) {
      return [];
    }

    const friendIds = friendships.map((f) =>
      f.userId === currentUserId ? f.friendId : f.userId,
    );

    const [users, blockMap] = await Promise.all([
      this.userRepository.find({
        where: {
          id: In(friendIds),
          isActive: true,
        },
        select: [
          'id',
          'fullName',
          'avatarUrl',
          'workplace',
          'location',
          'isActive',
          'isOnline',
        ],
      }),
      this.userBlocksService
        ? this.userBlocksService.getBlockMapForPartners(
            currentUserId,
            friendIds,
          )
        : Promise.resolve(
            new Map<
              string,
              {
                isBlockedByMe: boolean;
                isBlockedByTarget: boolean;
                isAnyBlocked: boolean;
              }
            >(),
          ),
    ]);

    return users
      .filter((u) => {
        if (!excludeBlocked) return true;
        return !blockMap.get(u.id)?.isAnyBlocked;
      })
      .map((u) => {
        const block = blockMap.get(u.id);
        const isAnyBlocked = Boolean(block?.isAnyBlocked);
        return {
          id: u.id,
          fullName: u.fullName,
          avatarUrl: u.avatarUrl ?? null,
          workplace: u.workplace ?? null,
          location: u.location ?? null,
          friendshipStatus: 'FRIEND',
          mutualFriendsCount: 0,
          isOnline: isAnyBlocked ? false : Boolean(u.isOnline),
          isBlockedByMe: Boolean(block?.isBlockedByMe),
          isBlockedByPartner: Boolean(block?.isBlockedByTarget),
        };
      });
  }

  /**
   * Lấy danh sách bạn bè đã chấp thuận có phân trang & tìm kiếm (phục vụ Infinite Scroll khi chia sẻ tin nhắn).
   */
  async getAcceptedFriendsPaginated(
    currentUserId: string,
    query: AcceptedFriendsQueryDto,
  ): Promise<{ items: FriendResponseDto[]; meta: PaginationMetaDto }> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(1, query.limit ?? 15));
    const keyword = query.search?.trim() ?? '';

    const friendships = await this.friendshipRepository
      .createQueryBuilder('f')
      .where('f.status = :status', { status: FriendshipStatus.ACCEPTED })
      .andWhere('(f.userId = :uid OR f.friendId = :uid)', {
        uid: currentUserId,
      })
      .getMany();

    if (friendships.length === 0) {
      return {
        items: [],
        meta: new PaginationMetaDto(page, limit, 0),
      };
    }

    let friendIds = [
      ...new Set(
        friendships.map((f) =>
          f.userId === currentUserId ? f.friendId : f.userId,
        ),
      ),
    ];

    const blockMap = this.userBlocksService
      ? await this.userBlocksService.getBlockMapForPartners(
          currentUserId,
          friendIds,
        )
      : new Map<
          string,
          {
            isBlockedByMe: boolean;
            isBlockedByTarget: boolean;
            isAnyBlocked: boolean;
          }
        >();

    if (query.excludeBlocked) {
      friendIds = friendIds.filter((id) => !blockMap.get(id)?.isAnyBlocked);
      if (friendIds.length === 0) {
        return {
          items: [],
          meta: new PaginationMetaDto(page, limit, 0),
        };
      }
    }

    const qb = this.userRepository
      .createQueryBuilder('u')
      .select([
        'u.id',
        'u.fullName',
        'u.avatarUrl',
        'u.workplace',
        'u.location',
        'u.isOnline',
      ])
      .where('u.id IN (:...friendIds)', { friendIds })
      .andWhere('u.isActive = true');

    if (keyword) {
      qb.andWhere('u.fullName ILIKE :keyword', { keyword: `%${keyword}%` });
    }

    const totalItems = await qb.getCount();
    const users = await qb
      .orderBy('u.isOnline', 'DESC')
      .addOrderBy('u.fullName', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    const items: FriendResponseDto[] = users.map((u) => {
      const block = blockMap.get(u.id);
      const isAnyBlocked = Boolean(block?.isAnyBlocked);
      return {
        id: u.id,
        fullName: u.fullName,
        avatarUrl: u.avatarUrl ?? null,
        workplace: u.workplace ?? null,
        location: u.location ?? null,
        friendshipStatus: 'FRIEND',
        mutualFriendsCount: 0,
        isOnline: isAnyBlocked ? false : Boolean(u.isOnline),
        isBlockedByMe: Boolean(block?.isBlockedByMe),
        isBlockedByPartner: Boolean(block?.isBlockedByTarget),
      };
    });

    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  /**
   * Gợi ý thành viên để @mention trong bài viết/bình luận:
   * ưu tiên bạn bè đã kết bạn, sau đó bổ sung thành viên CLIENT đang hoạt động
   * (theo từ khóa hoặc ngẫu nhiên nếu chưa gõ từ khóa), loại bỏ tài khoản khóa và bị chặn.
   */
  async getMentionSuggestions(
    currentUserId: string,
    query: MentionSuggestionsQueryDto,
  ): Promise<
    Array<{
      id: string;
      fullName: string;
      avatarUrl: string | null;
      isFriend: boolean;
    }>
  > {
    const safeLimit = Math.min(20, Math.max(1, query.limit ?? 8));
    const keyword = query.q?.trim() ?? '';
    const foldedKeyword = foldVietnameseSlug(keyword);

    const [relationships, tableBlockedIds] = await Promise.all([
      this.friendshipRepository.find({
        where: [{ userId: currentUserId }, { friendId: currentUserId }],
      }),
      this.userBlocksService
        ? this.userBlocksService.getAllBlockedRelationUserIds(currentUserId)
        : Promise.resolve<string[]>([]),
    ]);

    const acceptedFriendIds = new Set<string>();
    const blockedUserIds = new Set<string>(tableBlockedIds);

    for (const rel of relationships) {
      const otherId = rel.userId === currentUserId ? rel.friendId : rel.userId;
      if (rel.status === FriendshipStatus.BLOCKED) {
        blockedUserIds.add(otherId);
      } else if (
        rel.status === FriendshipStatus.ACCEPTED &&
        !blockedUserIds.has(otherId)
      ) {
        acceptedFriendIds.add(otherId);
      }
    }

    const friendSuggestions: Array<{
      id: string;
      fullName: string;
      avatarUrl: string | null;
      isFriend: boolean;
    }> = [];

    if (acceptedFriendIds.size > 0) {
      const friendUsers = await this.userRepository.find({
        select: { id: true, fullName: true, avatarUrl: true },
        where: {
          id: In([...acceptedFriendIds]),
          isActive: true,
          role: UserRole.CLIENT,
        },
        order: { fullName: 'ASC' },
      });

      const matchedFriends = foldedKeyword
        ? friendUsers.filter((user) =>
            foldVietnameseSlug(user.fullName).includes(foldedKeyword),
          )
        : friendUsers;

      for (const user of matchedFriends.slice(0, safeLimit)) {
        friendSuggestions.push({
          id: user.id,
          fullName: user.fullName,
          avatarUrl: user.avatarUrl ?? null,
          isFriend: true,
        });
      }
    }

    if (friendSuggestions.length >= safeLimit) {
      return friendSuggestions;
    }

    const remaining = safeLimit - friendSuggestions.length;
    const excludedIds = [
      currentUserId,
      ...acceptedFriendIds,
      ...blockedUserIds,
    ];

    const otherQb = this.userRepository
      .createQueryBuilder('u')
      .select(['u.id', 'u.fullName', 'u.avatarUrl'])
      .where('u.isActive = true')
      .andWhere('u.role = :clientRole', { clientRole: UserRole.CLIENT })
      .andWhere('u.id NOT IN (:...excludedIds)', { excludedIds });

    if (keyword) {
      otherQb
        .andWhere('u.fullName ILIKE :keyword', { keyword: `%${keyword}%` })
        .orderBy('u.fullName', 'ASC')
        .take(remaining);
    } else {
      otherQb.orderBy('RANDOM()').take(remaining);
    }

    const otherUsers = await otherQb.getMany();
    return [
      ...friendSuggestions,
      ...otherUsers.map((user) => ({
        id: user.id,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl ?? null,
        isFriend: false,
      })),
    ];
  }

  async searchMembers(
    currentUserId: string | undefined,
    query: FriendSearchQueryDto,
  ): Promise<{ items: FriendDiscoveryResponseDto[]; totalItems: number }> {
    const keyword = query.q.trim();
    if (!currentUserId) {
      const [users, totalItems] = await this.userRepository
        .createQueryBuilder('user')
        .where('user.isActive = true')
        .andWhere('user.role = :clientRole', { clientRole: UserRole.CLIENT })
        .andWhere('user.fullName ILIKE :keyword', { keyword: `%${keyword}%` })
        .orderBy('user.fullName', 'ASC')
        .skip((query.page - 1) * query.limit)
        .take(query.limit)
        .getManyAndCount();

      return {
        totalItems,
        items: users.map((user) =>
          Object.assign(this.toDiscoveryResponse(user, 'NONE', 0), {
            isOnline: false,
          }),
        ),
      };
    }

    const blockedIds = this.userBlocksService
      ? await this.userBlocksService.getAllBlockedRelationUserIds(currentUserId)
      : [];
    const usersQuery = this.userRepository
      .createQueryBuilder('user')
      .where('user.id != :currentUserId', { currentUserId })
      .andWhere('user.isActive = true')
      .andWhere('user.role = :clientRole', { clientRole: UserRole.CLIENT })
      .andWhere('user.fullName ILIKE :keyword', { keyword: `%${keyword}%` })
      .andWhere(
        `NOT EXISTS (
          SELECT 1 FROM friendships blocked
          WHERE blocked.status = :blockedStatus
            AND ((blocked.user_id = :currentUserId AND blocked.friend_id = user.id)
              OR (blocked.friend_id = :currentUserId AND blocked.user_id = user.id))
        )`,
        { blockedStatus: FriendshipStatus.BLOCKED },
      );

    if (blockedIds.length > 0) {
      usersQuery.andWhere('user.id NOT IN (:...blockedIds)', { blockedIds });
    }

    usersQuery
      .orderBy('user.fullName', 'ASC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const [users, totalItems] = await usersQuery.getManyAndCount();
    if (users.length === 0) return { items: [], totalItems };

    const candidateIds = users.map((user) => user.id);
    const relationships = await this.friendshipRepository
      .createQueryBuilder('friendship')
      .where(
        '((friendship.userId = :currentUserId AND friendship.friendId IN (:...candidateIds)) OR (friendship.friendId = :currentUserId AND friendship.userId IN (:...candidateIds)))',
        { currentUserId, candidateIds },
      )
      .getMany();
    const relationByUserId = new Map(
      relationships.map((relationship) => [
        relationship.userId === currentUserId
          ? relationship.friendId
          : relationship.userId,
        relationship,
      ]),
    );
    const mutualFriendsByUserId = await this.getMutualFriendsByUserId(
      currentUserId,
      candidateIds,
    );

    return {
      totalItems,
      items: users.map((user) =>
        this.toDiscoveryResponse(
          user,
          this.resolveRelationshipStatus(
            relationByUserId.get(user.id),
            currentUserId,
          ),
          mutualFriendsByUserId.get(user.id) ?? 0,
        ),
      ),
    };
  }

  /**
   * Gợi ý bạn bè đa tín hiệu (xung quanh, bạn chung Adamic-Adar, điểm chung hồ sơ/sở thích/nhóm chat)
   * kèm phân trang và cache snapshot Redis.
   */
  async getSuggestionsPage(
    currentUserId: string,
    query: FriendSuggestionsQueryDto = {},
  ): Promise<FriendSuggestionsPageDto> {
    if (this.rankingService) {
      return this.rankingService.getSuggestions(currentUserId, query);
    }
    const fallbackItems = await this.getSuggestions(currentUserId);
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(24, Math.max(1, query.limit ?? 12));
    const start = (page - 1) * limit;
    const sliced = fallbackItems.slice(start, start + limit).map((item) => ({
      ...item,
      education: null,
      hometown: null,
      isOnline: false,
      distanceKm: null,
      matchScore: item.mutualFriendsCount,
      reasons:
        item.mutualFriendsCount > 0
          ? [
              {
                type: 'MUTUAL_FRIENDS' as const,
                label: `${item.mutualFriendsCount} bạn chung`,
              },
            ]
          : [],
      sharedTopics: [],
      mutualFriendPreviews: [],
    }));
    return {
      items: sliced,
      meta: new PaginationMetaDto(page, limit, fallbackItems.length),
      viewerContext: {
        hasNearbyLocation: false,
        isNearbyDiscoverable: false,
        locationLabel: null,
        geoCitySlug: null,
        radiusKm: query.radiusKm ?? 25,
        geoUpdatedAt: null,
      },
    };
  }

  async updateNearbyLocation(
    currentUserId: string,
    dto: UpdateNearbyLocationDto,
  ): Promise<{ isNearbyDiscoverable: boolean; updatedAt: string }> {
    if (!this.rankingService) {
      throw new BadRequestException(
        'Dịch vụ định vị gợi ý bạn bè hiện chưa sẵn sàng',
      );
    }
    return this.rankingService.updateNearbyLocation(currentUserId, dto);
  }

  async clearNearbyLocation(
    currentUserId: string,
  ): Promise<{ isNearbyDiscoverable: boolean }> {
    if (!this.rankingService) {
      return { isNearbyDiscoverable: false };
    }
    return this.rankingService.clearNearbyLocation(currentUserId);
  }

  async dismissSuggestion(
    currentUserId: string,
    targetUserId: string,
  ): Promise<{ dismissed: boolean }> {
    if (!this.rankingService) {
      return { dismissed: true };
    }
    return this.rankingService.dismissSuggestion(currentUserId, targetUserId);
  }

  async restoreDismissedSuggestion(
    currentUserId: string,
    targetUserId: string,
  ): Promise<{ restored: boolean }> {
    if (!this.rankingService) {
      return { restored: true };
    }
    return this.rankingService.restoreDismissedSuggestion(
      currentUserId,
      targetUserId,
    );
  }

  /**
   * Đề xuất thành viên chưa có quan hệ với người dùng hiện tại.
   * Ưu tiên người có nhiều bạn chung, sau đó là các thành viên Lyora khác.
   */
  async getSuggestions(
    currentUserId: string,
  ): Promise<FriendDiscoveryResponseDto[]> {
    const [currentRelationships, blockedUserIds] = await Promise.all([
      this.friendshipRepository
        .createQueryBuilder('friendship')
        .where(
          '(friendship.userId = :currentUserId OR friendship.friendId = :currentUserId)',
          { currentUserId },
        )
        .getMany(),
      this.userBlocksService
        ? this.userBlocksService.getAllBlockedRelationUserIds(currentUserId)
        : Promise.resolve<string[]>([]),
    ]);

    const excludedUserIds = new Set<string>([currentUserId, ...blockedUserIds]);
    const acceptedFriendIds = new Set<string>();
    for (const relationship of currentRelationships) {
      const otherUserId =
        relationship.userId === currentUserId
          ? relationship.friendId
          : relationship.userId;
      excludedUserIds.add(otherUserId);
      if (relationship.status === FriendshipStatus.ACCEPTED) {
        acceptedFriendIds.add(otherUserId);
      }
    }

    const mutualFriendsByUserId = new Map<string, number>();
    if (acceptedFriendIds.size > 0) {
      const friendRelationships = await this.friendshipRepository
        .createQueryBuilder('friendship')
        .where('friendship.status = :status', {
          status: FriendshipStatus.ACCEPTED,
        })
        .andWhere(
          '(friendship.userId IN (:...friendIds) OR friendship.friendId IN (:...friendIds))',
          { friendIds: [...acceptedFriendIds] },
        )
        .getMany();

      for (const relationship of friendRelationships) {
        const otherUserId = acceptedFriendIds.has(relationship.userId)
          ? relationship.friendId
          : relationship.userId;
        if (
          otherUserId !== currentUserId &&
          !acceptedFriendIds.has(otherUserId) &&
          !excludedUserIds.has(otherUserId)
        ) {
          mutualFriendsByUserId.set(
            otherUserId,
            (mutualFriendsByUserId.get(otherUserId) ?? 0) + 1,
          );
        }
      }
    }

    const users = await this.userRepository.find({
      where: { isActive: true, role: UserRole.CLIENT },
      select: ['id', 'fullName', 'avatarUrl', 'workplace', 'location'],
    });

    return users
      .filter((user) => !excludedUserIds.has(user.id))
      .map((user) =>
        this.toDiscoveryResponse(
          user,
          'NONE',
          mutualFriendsByUserId.get(user.id) ?? 0,
        ),
      )
      .sort(
        (first, second) =>
          second.mutualFriendsCount - first.mutualFriendsCount ||
          first.fullName.localeCompare(second.fullName, 'vi'),
      )
      .slice(0, 12);
  }

  async getReceivedRequests(
    currentUserId: string,
  ): Promise<FriendDiscoveryResponseDto[]> {
    const [requests, blockedIds] = await Promise.all([
      this.friendshipRepository.find({
        where: { friendId: currentUserId, status: FriendshipStatus.PENDING },
        order: { createdAt: 'DESC' },
      }),
      this.userBlocksService
        ? this.userBlocksService.getAllBlockedRelationUserIds(currentUserId)
        : Promise.resolve<string[]>([]),
    ]);
    const blockedSet = new Set(blockedIds);
    const eligibleRequests = requests.filter((r) => !blockedSet.has(r.userId));
    if (eligibleRequests.length === 0) return [];

    const requesters = await this.userRepository.find({
      where: {
        id: In(eligibleRequests.map((request) => request.userId)),
        isActive: true,
      },
    });
    const requesterById = new Map(requesters.map((user) => [user.id, user]));
    return eligibleRequests.flatMap((request) => {
      const requester = requesterById.get(request.userId);
      return requester
        ? [this.toDiscoveryResponse(requester, 'REQUEST_RECEIVED')]
        : [];
    });
  }

  async getSentRequests(
    currentUserId: string,
  ): Promise<FriendDiscoveryResponseDto[]> {
    const [requests, blockedIds] = await Promise.all([
      this.friendshipRepository.find({
        where: { userId: currentUserId, status: FriendshipStatus.PENDING },
        order: { createdAt: 'DESC' },
      }),
      this.userBlocksService
        ? this.userBlocksService.getAllBlockedRelationUserIds(currentUserId)
        : Promise.resolve<string[]>([]),
    ]);
    const blockedSet = new Set(blockedIds);
    const eligibleRequests = requests.filter(
      (r) => !blockedSet.has(r.friendId),
    );
    if (eligibleRequests.length === 0) return [];

    const recipients = await this.userRepository.find({
      where: {
        id: In(eligibleRequests.map((request) => request.friendId)),
        isActive: true,
      },
    });
    const recipientById = new Map(recipients.map((user) => [user.id, user]));
    return eligibleRequests.flatMap((request) => {
      const recipient = recipientById.get(request.friendId);
      return recipient
        ? [this.toDiscoveryResponse(recipient, 'REQUEST_SENT')]
        : [];
    });
  }

  async sendRequest(
    currentUserId: string,
    targetUserId: string,
  ): Promise<void> {
    await this.assertEligibleTarget(currentUserId, targetUserId);
    if (
      this.userBlocksService &&
      (await this.userBlocksService.isAnyBlockedBetween(
        currentUserId,
        targetUserId,
      ))
    ) {
      throw new ForbiddenException(
        'Không thể gửi lời mời kết bạn cho người dùng này',
      );
    }
    const existing = await this.findRelationship(currentUserId, targetUserId);
    if (existing) {
      if (existing.status === FriendshipStatus.PENDING) {
        throw new ConflictException(
          existing.userId === currentUserId
            ? 'Bạn đã gửi lời mời kết bạn cho người này'
            : 'Người này đã gửi lời mời kết bạn cho bạn',
        );
      }
      if (existing.status === FriendshipStatus.ACCEPTED) {
        throw new ConflictException('Hai người đã là bạn bè');
      }
      throw new ConflictException(
        'Không thể gửi lời mời kết bạn cho người này',
      );
    }
    await this.friendshipRepository.save(
      this.friendshipRepository.create({
        userId: currentUserId,
        friendId: targetUserId,
        status: FriendshipStatus.PENDING,
      }),
    );
    await this.publishNotification('gửi lời mời kết bạn', async () => {
      const sender = await this.getActiveUser(currentUserId);
      await this.notificationsService.createFriendRequest(
        targetUserId,
        sender.fullName,
        currentUserId,
      );
    });
    await this.rankingService?.invalidateCacheForUsers([
      currentUserId,
      targetUserId,
    ]);
    this.emitFriendshipUpdate(
      currentUserId,
      targetUserId,
      'REQUEST_SENT',
      'REQUEST_RECEIVED',
    );
  }

  async acceptRequest(
    currentUserId: string,
    requesterId: string,
  ): Promise<void> {
    if (
      this.userBlocksService &&
      (await this.userBlocksService.isAnyBlockedBetween(
        currentUserId,
        requesterId,
      ))
    ) {
      throw new ForbiddenException(
        'Không thể chấp nhận lời mời kết bạn do có trạng thái chặn giữa hai tài khoản',
      );
    }
    const request = await this.friendshipRepository.findOne({
      where: {
        userId: requesterId,
        friendId: currentUserId,
        status: FriendshipStatus.PENDING,
      },
    });
    if (!request) {
      throw new NotFoundException('Không tìm thấy lời mời kết bạn đang chờ');
    }
    request.status = FriendshipStatus.ACCEPTED;
    await this.friendshipRepository.save(request);
    await this.publishNotification('chấp nhận lời mời kết bạn', async () => {
      const accepter = await this.getActiveUser(currentUserId);
      await this.notificationsService.createFriendRequestAccepted(
        requesterId,
        accepter.fullName,
        currentUserId,
      );
    });
    await this.rankingService?.invalidateCacheForUsers([
      currentUserId,
      requesterId,
    ]);
    this.emitFriendshipUpdate(currentUserId, requesterId, 'FRIEND', 'FRIEND');
  }

  async removeRequest(
    currentUserId: string,
    targetUserId: string,
  ): Promise<void> {
    const request = await this.findRelationship(currentUserId, targetUserId);
    if (!request || request.status !== FriendshipStatus.PENDING) {
      throw new NotFoundException('Không tìm thấy lời mời kết bạn đang chờ');
    }
    await this.friendshipRepository.remove(request);
    await this.rankingService?.invalidateCacheForUsers([
      currentUserId,
      targetUserId,
    ]);
    this.emitFriendshipUpdate(currentUserId, targetUserId, 'NONE', 'NONE');
  }

  async unfriend(currentUserId: string, targetUserId: string): Promise<void> {
    const relationship = await this.findRelationship(
      currentUserId,
      targetUserId,
    );
    if (!relationship || relationship.status !== FriendshipStatus.ACCEPTED) {
      throw new NotFoundException('Hai người chưa là bạn bè');
    }
    await this.friendshipRepository.remove(relationship);
    await this.rankingService?.invalidateCacheForUsers([
      currentUserId,
      targetUserId,
    ]);
    this.emitFriendshipUpdate(currentUserId, targetUserId, 'NONE', 'NONE');
  }

  /**
   * Kiểm tra xem 2 người dùng có quan hệ bạn bè hợp lệ không
   */
  async areFriends(userAId: string, userBId: string): Promise<boolean> {
    if (userAId === userBId) {
      return false;
    }

    const count = await this.friendshipRepository
      .createQueryBuilder('f')
      .where('f.status = :status', { status: FriendshipStatus.ACCEPTED })
      .andWhere(
        '((f.userId = :a AND f.friendId = :b) OR (f.userId = :b AND f.friendId = :a))',
        { a: userAId, b: userBId },
      )
      .getCount();

    return count > 0;
  }

  /**
   * Xác thực toàn bộ danh sách thành viên đều là bạn bè của người dùng hiện tại
   */
  async validateAllAreFriends(
    currentUserId: string,
    targetUserIds: string[],
  ): Promise<void> {
    const uniqueTargets = [
      ...new Set(targetUserIds.filter((id) => id !== currentUserId)),
    ];
    if (uniqueTargets.length === 0) {
      throw new BadRequestException('Danh sách thành viên không được để trống');
    }

    // Kiểm tra tất cả users có tồn tại và đang active
    const activeUsers = await this.userRepository.find({
      where: {
        id: In(uniqueTargets),
        isActive: true,
      },
      select: ['id'],
    });

    if (activeUsers.length !== uniqueTargets.length) {
      throw new BadRequestException(
        'Một hoặc nhiều người dùng không tồn tại hoặc tài khoản đã bị khóa',
      );
    }

    // Kiểm tra quan hệ bạn bè ACCEPTED giữa currentUserId và từng target
    const friendships = await this.friendshipRepository
      .createQueryBuilder('f')
      .where('f.status = :status', { status: FriendshipStatus.ACCEPTED })
      .andWhere(
        '((f.userId = :uid AND f.friendId IN (:...targets)) OR (f.friendId = :uid AND f.userId IN (:...targets)))',
        { uid: currentUserId, targets: uniqueTargets },
      )
      .getMany();

    const friendSet = new Set<string>();
    for (const f of friendships) {
      if (f.userId === currentUserId) friendSet.add(f.friendId);
      if (f.friendId === currentUserId) friendSet.add(f.userId);
    }

    for (const targetId of uniqueTargets) {
      if (!friendSet.has(targetId)) {
        throw new BadRequestException(
          `Người dùng ${targetId} không nằm trong danh sách bạn bè đã chấp thuận của bạn`,
        );
      }
    }
  }

  private async assertEligibleTarget(
    currentUserId: string,
    targetUserId: string,
  ): Promise<void> {
    if (currentUserId === targetUserId) {
      throw new BadRequestException(
        'Bạn không thể gửi lời mời kết bạn cho chính mình',
      );
    }
    const target = await this.userRepository.findOne({
      where: { id: targetUserId, isActive: true },
      select: ['id', 'role'],
    });
    if (!target || target.role !== UserRole.CLIENT) {
      throw new NotFoundException('Không tìm thấy thành viên để kết bạn');
    }
  }

  private async getActiveUser(userId: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id: userId, isActive: true },
      select: ['id', 'fullName'],
    });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng hiện tại');
    }
    return user;
  }

  private async publishNotification(
    action: string,
    publish: () => Promise<void>,
  ): Promise<void> {
    try {
      await publish();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Không thể tạo thông báo khi ${action}; thao tác bạn bè vẫn hoàn tất: ${reason}`,
      );
    }
  }

  private async findRelationship(
    currentUserId: string,
    targetUserId: string,
  ): Promise<Friendship | null> {
    return this.friendshipRepository
      .createQueryBuilder('friendship')
      .where(
        '((friendship.userId = :currentUserId AND friendship.friendId = :targetUserId) OR (friendship.userId = :targetUserId AND friendship.friendId = :currentUserId))',
        { currentUserId, targetUserId },
      )
      .getOne();
  }

  private async getMutualFriendsByUserId(
    currentUserId: string,
    candidateIds: string[],
  ): Promise<Map<string, number>> {
    if (candidateIds.length === 0) return new Map();

    const currentFriendships = await this.friendshipRepository
      .createQueryBuilder('friendship')
      .where('friendship.status = :status', {
        status: FriendshipStatus.ACCEPTED,
      })
      .andWhere(
        '(friendship.userId = :currentUserId OR friendship.friendId = :currentUserId)',
        { currentUserId },
      )
      .getMany();
    const currentFriendIds = new Set(
      currentFriendships.map((friendship) =>
        friendship.userId === currentUserId
          ? friendship.friendId
          : friendship.userId,
      ),
    );
    if (currentFriendIds.size === 0) return new Map();

    const candidateIdSet = new Set(candidateIds);
    const friendRelationships = await this.friendshipRepository
      .createQueryBuilder('friendship')
      .where('friendship.status = :status', {
        status: FriendshipStatus.ACCEPTED,
      })
      .andWhere(
        '(friendship.userId IN (:...friendIds) OR friendship.friendId IN (:...friendIds))',
        { friendIds: [...currentFriendIds] },
      )
      .getMany();
    const mutualFriendsByUserId = new Map<string, number>();
    for (const relationship of friendRelationships) {
      const otherUserId = currentFriendIds.has(relationship.userId)
        ? relationship.friendId
        : relationship.userId;
      if (candidateIdSet.has(otherUserId)) {
        mutualFriendsByUserId.set(
          otherUserId,
          (mutualFriendsByUserId.get(otherUserId) ?? 0) + 1,
        );
      }
    }
    return mutualFriendsByUserId;
  }

  private emitFriendshipUpdate(
    firstUserId: string,
    secondUserId: string,
    firstStatus: FriendRelationshipStatus,
    secondStatus: FriendRelationshipStatus,
  ): void {
    this.realtimeGateway.emitToUser(firstUserId, 'friendship.updated', {
      userId: secondUserId,
      friendshipStatus: firstStatus,
    });
    this.realtimeGateway.emitToUser(secondUserId, 'friendship.updated', {
      userId: firstUserId,
      friendshipStatus: secondStatus,
    });
  }

  private toDiscoveryResponse(
    user: User,
    friendshipStatus: FriendRelationshipStatus,
    mutualFriendsCount = 0,
  ): FriendDiscoveryResponseDto {
    return {
      id: user.id,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl ?? null,
      workplace: user.workplace ?? null,
      location: user.location ?? null,
      friendshipStatus,
      mutualFriendsCount,
    };
  }

  private resolveRelationshipStatus(
    relationship: Friendship | undefined,
    currentUserId: string,
  ): FriendRelationshipStatus {
    if (!relationship) return 'NONE';
    if (relationship.status === FriendshipStatus.ACCEPTED) return 'FRIEND';
    if (relationship.status === FriendshipStatus.PENDING) {
      return relationship.userId === currentUserId
        ? 'REQUEST_SENT'
        : 'REQUEST_RECEIVED';
    }
    return 'NONE';
  }
}
