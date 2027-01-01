import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { isUUID } from 'class-validator';
import { Brackets, In, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import {
  REDIS_KEYS,
  REDIS_TTL,
} from '../../common/constants/redis-keys.constant';
import { isAdminRole, UserRole } from '../../common/enums/role.enum';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RedisService } from '../../redis/redis.service';
import { UserBlocksService } from '../blocks/blocks.service';
import { FollowsService } from '../follows/follows.service';
import { Friendship } from '../friends/entities/friendship.entity';
import { FriendshipStatus } from '../friends/enums/friendship-status.enum';
import {
  computeProfileInterestHash,
  hasTaggableProfileContent,
  resolveCitySlug,
} from '../friends/utils/vn-location.util';
import { NotificationType } from '../notifications/entities/notification.entity';
import { NotificationsService } from '../notifications/notifications.service';
import {
  RealtimeGateway,
  type SessionTerminationReason,
} from '../realtime/realtime.gateway';
import {
  AdminUserDetailResponseDto,
  AdminUsersSummaryCountsDto,
} from './dto/admin-user-detail-response.dto';
import { AdminOnlineStatusResponseDto } from './dto/admin-online-status-query.dto';
import { AdminUsersQueryDto } from './dto/admin-users-query.dto';
import { CreateUserDto } from './dto/create-user.dto';
import {
  buildAvatarViolation,
  buildCoverViolation,
  FlagProfileMediaViolationDto,
} from './dto/flag-profile-media-violation.dto';
import { LockUserDto } from './dto/lock-user.dto';
import {
  ProfileBlockStatusDto,
  ProfileFriendPreviewDto,
  PublicProfileFriendshipStatus,
  PublicProfileResponseDto,
} from './dto/public-profile-response.dto';
import { UserStatisticsDto } from './dto/user-statistics.dto';
import { User, UserProfileInterestStatus } from './entities/user.entity';

const BCRYPT_SALT_ROUNDS = 10;
const FRIENDS_PREVIEW_LIMIT = 6;

export interface UpdateProfilePayload {
  fullName?: string;
  phoneNumber?: string | null;
  bio?: string | null;
  location?: string | null;
  hometown?: string | null;
  workplace?: string | null;
  education?: string | null;
  website?: string | null;
  avatarUrl?: string | null;
  coverUrl?: string | null;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @Optional()
    @InjectRepository(Friendship)
    private readonly friendshipRepository?: Repository<Friendship>,
    @Optional()
    private readonly redisService?: RedisService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
    @Optional()
    private readonly userBlocksService?: UserBlocksService,
    @Optional()
    private readonly realtimeGateway?: RealtimeGateway,
    @Optional()
    private readonly followsService?: FollowsService,
  ) {}

  async setOnlineStatus(userId: string, isOnline: boolean): Promise<void> {
    await this.userRepository.update(userId, { isOnline });
  }

  async findByEmail(
    email: string,
    includePassword: boolean = false,
  ): Promise<User | null> {
    const normalizedEmail = email.trim().toLowerCase();
    if (includePassword) {
      return this.userRepository
        .createQueryBuilder('user')
        .addSelect('user.passwordHash')
        .where('user.email = :email', { email: normalizedEmail })
        .getOne();
    }
    return this.userRepository.findOne({
      where: { email: normalizedEmail },
    });
  }

  async findById(id: string, includePassword: boolean = false): Promise<User> {
    const user = includePassword
      ? await this.userRepository
          .createQueryBuilder('user')
          .addSelect('user.passwordHash')
          .where('user.id = :id', { id })
          .getOne()
      : await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Không tìm thấy thông tin người dùng');
    }
    return user;
  }

  async createUser(
    dto: CreateUserDto,
    currentUser?: AuthenticatedUser,
  ): Promise<User> {
    const targetRole = dto.role ?? UserRole.CLIENT;
    if (targetRole === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Không thể tạo tài khoản Quản trị viên tối cao qua API',
      );
    }
    if (
      targetRole === UserRole.ADMIN &&
      currentUser?.role !== UserRole.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Chỉ Quản trị viên tối cao mới có quyền tạo tài khoản Quản trị viên',
      );
    }

    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.findByEmail(normalizedEmail);
    if (existing) {
      throw new ConflictException('Email này đã được đăng ký trong hệ thống');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);
    const user = this.userRepository.create({
      email: normalizedEmail,
      passwordHash,
      fullName: dto.fullName.trim(),
      role: targetRole,
      isActive: true,
    });

    const saved = await this.userRepository.save(user);
    return this.findById(saved.id);
  }

  async updatePassword(userId: string, newPassword: string): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Không tìm thấy thông tin người dùng');
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
    await this.userRepository.update(userId, { passwordHash });
  }

  async updateProfile(
    userId: string,
    payload: UpdateProfilePayload,
  ): Promise<User> {
    const user = await this.findById(userId);

    if (payload.fullName !== undefined) {
      const trimmedName = payload.fullName.trim();
      if (trimmedName) {
        user.fullName = trimmedName;
      }
    }

    const optionalFields: Array<keyof Omit<UpdateProfilePayload, 'fullName'>> =
      [
        'phoneNumber',
        'bio',
        'location',
        'hometown',
        'workplace',
        'education',
        'website',
        'avatarUrl',
        'coverUrl',
      ];

    for (const field of optionalFields) {
      const value = payload[field];
      if (value !== undefined) {
        user[field] = value?.trim() || null;
      }
    }

    // Tự động gỡ cờ vi phạm khi người dùng thay đổi hoặc gỡ ảnh đã bị đánh dấu
    if (
      payload.avatarUrl !== undefined &&
      user.avatarUrl !== user.avatarViolationEvidenceUrl
    ) {
      user.avatarViolationReason = null;
      user.avatarViolationFlaggedAt = null;
      user.avatarViolationFlaggedById = null;
      user.avatarViolationEvidenceUrl = null;
    }

    if (
      payload.coverUrl !== undefined &&
      user.coverUrl !== user.coverViolationEvidenceUrl
    ) {
      user.coverViolationReason = null;
      user.coverViolationFlaggedAt = null;
      user.coverViolationFlaggedById = null;
      user.coverViolationEvidenceUrl = null;
    }

    const profileSignalChanged =
      payload.location !== undefined ||
      payload.hometown !== undefined ||
      payload.workplace !== undefined ||
      payload.education !== undefined ||
      payload.bio !== undefined;

    if (payload.location !== undefined) {
      user.geoCitySlug = resolveCitySlug(user.location);
    }

    if (
      payload.bio !== undefined ||
      payload.workplace !== undefined ||
      payload.education !== undefined
    ) {
      const nextHash = computeProfileInterestHash({
        bio: user.bio,
        workplace: user.workplace,
        education: user.education,
      });
      if (nextHash !== user.profileInterestHash) {
        user.profileInterestHash = nextHash;
        user.profileInterestAttempts = 0;
        if (hasTaggableProfileContent(user)) {
          user.profileInterestStatus = UserProfileInterestStatus.PENDING;
        } else {
          user.profileInterestStatus = UserProfileInterestStatus.SKIPPED;
          user.profileInterestTopics = [];
          user.profileOrgTags = [];
        }
      }
    }

    await this.userRepository.save(user);

    if (profileSignalChanged && typeof this.redisService?.set === 'function') {
      await this.redisService.set(
        REDIS_KEYS.friendSuggestionsInvalidatedAt(userId),
        String(Date.now()),
        REDIS_TTL.FRIEND_SUGGESTIONS_INVALIDATION_SECONDS,
      );
    }

    return this.findById(userId);
  }

  async getPublicProfile(
    currentUser: AuthenticatedUser | undefined,
    targetIdOrMe: string,
  ): Promise<PublicProfileResponseDto> {
    if (targetIdOrMe === 'me' && !currentUser) {
      throw new UnauthorizedException(
        'Vui lòng đăng nhập để xem hồ sơ cá nhân',
      );
    }

    const resolvedId =
      targetIdOrMe === 'me' && currentUser
        ? currentUser.id
        : targetIdOrMe.trim();

    if (!isUUID(resolvedId)) {
      throw new NotFoundException('Không tìm thấy thông tin người dùng');
    }

    const targetUser = await this.userRepository.findOne({
      where: { id: resolvedId },
    });

    if (!targetUser) {
      throw new NotFoundException('Không tìm thấy thông tin người dùng');
    }

    if (!currentUser) {
      if (!targetUser.isActive) {
        throw new NotFoundException('Không tìm thấy thông tin người dùng');
      }

      const [guestFriends, followCounts] = await Promise.all([
        this.buildGuestProfileFriendsSummary(targetUser.id),
        this.followsService
          ? this.followsService.getFollowCounts(targetUser.id)
          : Promise.resolve({ followersCount: 0, followingCount: 0 }),
      ]);

      return {
        id: targetUser.id,
        email: null,
        fullName: targetUser.fullName,
        role: targetUser.role,
        phoneNumber: null,
        bio: targetUser.bio ?? null,
        location: targetUser.location ?? null,
        hometown: targetUser.hometown ?? null,
        workplace: targetUser.workplace ?? null,
        education: targetUser.education ?? null,
        website: targetUser.website ?? null,
        avatarUrl: targetUser.avatarUrl ?? null,
        coverUrl: targetUser.coverUrl ?? null,
        avatarViolation: buildAvatarViolation(targetUser),
        coverViolation: buildCoverViolation(targetUser),
        isActive: targetUser.isActive,
        isOnline: false,
        createdAt: targetUser.createdAt,
        friendshipStatus: 'NONE',
        blockStatus: {
          isBlockedByMe: false,
          isBlockedByTarget: false,
        },
        friendsCount: guestFriends.friendsCount,
        followersCount: followCounts.followersCount,
        followingCount: followCounts.followingCount,
        isFollowing: false,
        mutualFriendsCount: 0,
        friendsPreview: guestFriends.friendsPreview,
      };
    }

    const isSelf = targetUser.id === currentUser.id;
    const viewerIsAdmin = isAdminRole(currentUser.role);
    if (!isSelf && !targetUser.isActive && !viewerIsAdmin) {
      throw new NotFoundException('Không tìm thấy thông tin người dùng');
    }

    let blockStatus: ProfileBlockStatusDto = {
      isBlockedByMe: false,
      isBlockedByTarget: false,
    };

    if (!isSelf && !viewerIsAdmin && this.userBlocksService) {
      const resolvedBlock = await this.userBlocksService.getBlockStatus(
        currentUser.id,
        targetUser.id,
      );
      blockStatus = {
        isBlockedByMe: resolvedBlock.isBlockedByMe,
        isBlockedByTarget: resolvedBlock.isBlockedByTarget,
      };
      // Quyền chủ động thuộc về người chặn: người bị chặn (B) không thể xem hồ sơ của người chặn (A)
      if (blockStatus.isBlockedByTarget && !blockStatus.isBlockedByMe) {
        throw new NotFoundException('Không tìm thấy thông tin người dùng');
      }
    }

    const [relationship, followStatus] = await Promise.all([
      this.buildProfileRelationshipSummary(
        currentUser.id,
        targetUser.id,
        isSelf,
        blockStatus.isBlockedByMe,
      ),
      this.followsService
        ? this.followsService.getFollowStatus(
            isSelf ? undefined : currentUser.id,
            targetUser.id,
          )
        : Promise.resolve({
            isFollowing: false,
            followersCount: 0,
            followingCount: 0,
          }),
    ]);

    const isAnyBlocked =
      blockStatus.isBlockedByMe || blockStatus.isBlockedByTarget;

    return {
      id: targetUser.id,
      // Bảo mật: chỉ chủ tài khoản mới nhận email & số điện thoại cá nhân
      email: isSelf ? targetUser.email : null,
      fullName: targetUser.fullName,
      role: targetUser.role,
      phoneNumber: isSelf ? (targetUser.phoneNumber ?? null) : null,
      bio: blockStatus.isBlockedByMe ? null : (targetUser.bio ?? null),
      location: blockStatus.isBlockedByMe
        ? null
        : (targetUser.location ?? null),
      hometown: blockStatus.isBlockedByMe
        ? null
        : (targetUser.hometown ?? null),
      workplace: blockStatus.isBlockedByMe
        ? null
        : (targetUser.workplace ?? null),
      education: blockStatus.isBlockedByMe
        ? null
        : (targetUser.education ?? null),
      website: blockStatus.isBlockedByMe ? null : (targetUser.website ?? null),
      avatarUrl: targetUser.avatarUrl ?? null,
      coverUrl: blockStatus.isBlockedByMe
        ? null
        : (targetUser.coverUrl ?? null),
      avatarViolation: buildAvatarViolation(targetUser),
      coverViolation: blockStatus.isBlockedByMe
        ? null
        : buildCoverViolation(targetUser),
      isActive: targetUser.isActive,
      isOnline: isAnyBlocked ? false : Boolean(targetUser.isOnline),
      createdAt: targetUser.createdAt,
      friendshipStatus: relationship.friendshipStatus,
      blockStatus,
      friendsCount: relationship.friendsCount,
      followersCount: followStatus.followersCount,
      followingCount: followStatus.followingCount,
      isFollowing: isAnyBlocked ? false : followStatus.isFollowing,
      mutualFriendsCount: relationship.mutualFriendsCount,
      friendsPreview: relationship.friendsPreview,
    };
  }

  private async buildGuestProfileFriendsSummary(targetUserId: string): Promise<{
    friendsCount: number;
    friendsPreview: ProfileFriendPreviewDto[];
  }> {
    if (!this.friendshipRepository) {
      return { friendsCount: 0, friendsPreview: [] };
    }

    const acceptedRelations = await this.friendshipRepository
      .createQueryBuilder('f')
      .where('f.status = :status', { status: FriendshipStatus.ACCEPTED })
      .andWhere('(f.userId = :target OR f.friendId = :target)', {
        target: targetUserId,
      })
      .getMany();

    const targetFriendIds = this.extractPartnerIds(
      acceptedRelations,
      targetUserId,
    );
    if (targetFriendIds.length === 0) {
      return { friendsCount: 0, friendsPreview: [] };
    }

    const activeFriends = await this.userRepository.find({
      where: { id: In(targetFriendIds), isActive: true },
      select: [
        'id',
        'fullName',
        'avatarUrl',
        'avatarViolationReason',
        'avatarViolationFlaggedAt',
        'avatarViolationEvidenceUrl',
        'workplace',
        'bio',
        'location',
      ],
    });

    const previewUsers = activeFriends.slice(0, FRIENDS_PREVIEW_LIMIT);
    const friendsPreview: ProfileFriendPreviewDto[] = previewUsers.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl ?? null,
      avatarViolation: buildAvatarViolation(u),
      headline: u.workplace || u.bio || null,
      location: u.location ?? null,
      mutualFriendsCount: 0,
      friendshipStatus: 'NONE',
      isOnline: false,
    }));

    return {
      friendsCount: activeFriends.length,
      friendsPreview,
    };
  }

  private async buildProfileRelationshipSummary(
    viewerId: string,
    targetUserId: string,
    isSelf: boolean,
    isBlockedByMe = false,
  ): Promise<{
    friendshipStatus: PublicProfileFriendshipStatus;
    friendsCount: number;
    mutualFriendsCount: number;
    friendsPreview: ProfileFriendPreviewDto[];
  }> {
    if (!this.friendshipRepository) {
      return {
        friendshipStatus: isSelf ? 'SELF' : 'NONE',
        friendsCount: 0,
        mutualFriendsCount: 0,
        friendsPreview: [],
      };
    }

    let friendshipStatus: PublicProfileFriendshipStatus = isSelf
      ? 'SELF'
      : 'NONE';

    if (!isSelf) {
      const directRelation = await this.friendshipRepository
        .createQueryBuilder('f')
        .where(
          '((f.userId = :viewer AND f.friendId = :target) OR (f.userId = :target AND f.friendId = :viewer))',
          { viewer: viewerId, target: targetUserId },
        )
        .getOne();

      if (directRelation) {
        if (directRelation.status === FriendshipStatus.BLOCKED) {
          throw new NotFoundException('Không tìm thấy thông tin người dùng');
        }
        friendshipStatus = this.mapRelationToStatus(directRelation, viewerId);
      }
    }

    // Khi người xem đã chặn đối phương: vẫn trả khung hồ sơ cơ bản + friendshipStatus nhưng ẩn danh sách bạn bè
    if (isBlockedByMe) {
      return {
        friendshipStatus,
        friendsCount: 0,
        mutualFriendsCount: 0,
        friendsPreview: [],
      };
    }

    const userIdsToInspect = isSelf ? [targetUserId] : [targetUserId, viewerId];
    const acceptedRelations = await this.friendshipRepository
      .createQueryBuilder('f')
      .where('f.status = :status', { status: FriendshipStatus.ACCEPTED })
      .andWhere('(f.userId IN (:...ids) OR f.friendId IN (:...ids))', {
        ids: userIdsToInspect,
      })
      .getMany();

    const targetFriendIds = this.extractPartnerIds(
      acceptedRelations,
      targetUserId,
    );
    const viewerFriendSet = new Set(
      isSelf
        ? targetFriendIds
        : this.extractPartnerIds(acceptedRelations, viewerId),
    );

    if (targetFriendIds.length === 0) {
      return {
        friendshipStatus,
        friendsCount: 0,
        mutualFriendsCount: 0,
        friendsPreview: [],
      };
    }

    const activeFriends = await this.userRepository.find({
      where: { id: In(targetFriendIds), isActive: true },
      select: [
        'id',
        'fullName',
        'avatarUrl',
        'avatarViolationReason',
        'avatarViolationFlaggedAt',
        'avatarViolationEvidenceUrl',
        'workplace',
        'bio',
        'location',
        'isOnline',
      ],
    });

    const activeFriendIdSet = new Set(activeFriends.map((u) => u.id));
    const mutualFriendsCount = isSelf
      ? 0
      : [...activeFriendIdSet].filter((id) => viewerFriendSet.has(id)).length;

    const previewUsers = activeFriends.slice(0, FRIENDS_PREVIEW_LIMIT);
    const previewIds = previewUsers.map((u) => u.id);

    const { statusByPartnerId, mutualCountByPartnerId } =
      await this.resolvePreviewFriendMetadata(
        viewerId,
        viewerFriendSet,
        previewIds,
      );

    const friendsPreview: ProfileFriendPreviewDto[] = previewUsers.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl ?? null,
      avatarViolation: buildAvatarViolation(u),
      headline: u.workplace || u.bio || null,
      location: u.location ?? null,
      mutualFriendsCount: mutualCountByPartnerId.get(u.id) ?? 0,
      friendshipStatus: statusByPartnerId.get(u.id) ?? 'NONE',
      isOnline: Boolean(u.isOnline),
    }));

    return {
      friendshipStatus,
      friendsCount: activeFriends.length,
      mutualFriendsCount,
      friendsPreview,
    };
  }

  private async resolvePreviewFriendMetadata(
    viewerId: string,
    viewerFriendSet: Set<string>,
    previewIds: string[],
  ): Promise<{
    statusByPartnerId: Map<
      string,
      Exclude<PublicProfileFriendshipStatus, 'SELF'>
    >;
    mutualCountByPartnerId: Map<string, number>;
  }> {
    const statusByPartnerId = new Map<
      string,
      Exclude<PublicProfileFriendshipStatus, 'SELF'>
    >();
    const mutualCountByPartnerId = new Map<string, number>();

    if (!this.friendshipRepository || previewIds.length === 0) {
      return { statusByPartnerId, mutualCountByPartnerId };
    }

    // 1 truy vấn cho trạng thái trực tiếp giữa viewer và từng người trong danh sách preview
    const viewerRelations = await this.friendshipRepository
      .createQueryBuilder('f')
      .where(
        '((f.userId = :viewer AND f.friendId IN (:...ids)) OR (f.friendId = :viewer AND f.userId IN (:...ids)))',
        { viewer: viewerId, ids: previewIds },
      )
      .getMany();

    for (const rel of viewerRelations) {
      const partnerId = rel.userId === viewerId ? rel.friendId : rel.userId;
      statusByPartnerId.set(partnerId, this.mapRelationToStatus(rel, viewerId));
    }

    // 1 truy vấn cho danh sách bạn chung của nhóm preview
    const previewFriendEdges = await this.friendshipRepository
      .createQueryBuilder('f')
      .where('f.status = :status', { status: FriendshipStatus.ACCEPTED })
      .andWhere('(f.userId IN (:...ids) OR f.friendId IN (:...ids))', {
        ids: previewIds,
      })
      .getMany();

    const previewSet = new Set(previewIds);
    const friendSetsByPreview = new Map<string, Set<string>>();
    for (const id of previewIds) {
      friendSetsByPreview.set(id, new Set<string>());
    }

    for (const edge of previewFriendEdges) {
      if (previewSet.has(edge.userId)) {
        friendSetsByPreview.get(edge.userId)?.add(edge.friendId);
      }
      if (previewSet.has(edge.friendId)) {
        friendSetsByPreview.get(edge.friendId)?.add(edge.userId);
      }
    }

    for (const previewId of previewIds) {
      const partners = friendSetsByPreview.get(previewId) ?? new Set<string>();
      let mutual = 0;
      for (const candidateId of partners) {
        if (candidateId !== viewerId && viewerFriendSet.has(candidateId)) {
          mutual++;
        }
      }
      mutualCountByPartnerId.set(previewId, mutual);
    }

    return { statusByPartnerId, mutualCountByPartnerId };
  }

  private extractPartnerIds(
    friendships: Friendship[],
    ownerId: string,
  ): string[] {
    const partnerIds = new Set<string>();
    for (const f of friendships) {
      if (f.userId === ownerId) {
        partnerIds.add(f.friendId);
      } else if (f.friendId === ownerId) {
        partnerIds.add(f.userId);
      }
    }
    return [...partnerIds];
  }

  private mapRelationToStatus(
    friendship: Friendship,
    viewerId: string,
  ): Exclude<PublicProfileFriendshipStatus, 'SELF'> {
    if (friendship.status === FriendshipStatus.ACCEPTED) {
      return 'FRIEND';
    }
    if (friendship.status === FriendshipStatus.PENDING) {
      return friendship.userId === viewerId
        ? 'REQUEST_SENT'
        : 'REQUEST_RECEIVED';
    }
    return 'NONE';
  }

  async getAdminUserProfile(
    currentUser: AuthenticatedUser,
    targetId: string,
  ): Promise<AdminUserDetailResponseDto> {
    const resolvedId = targetId.trim();
    if (!isUUID(resolvedId)) {
      throw new NotFoundException('Không tìm thấy thông tin người dùng');
    }

    const targetUser = await this.userRepository.findOne({
      where: { id: resolvedId },
    });
    if (!targetUser) {
      throw new NotFoundException('Không tìm thấy thông tin người dùng');
    }

    const relationship = await this.buildProfileRelationshipSummary(
      currentUser.id,
      targetUser.id,
      true,
    );

    return {
      id: targetUser.id,
      email: targetUser.email,
      fullName: targetUser.fullName,
      role: targetUser.role,
      phoneNumber: targetUser.phoneNumber ?? null,
      bio: targetUser.bio ?? null,
      location: targetUser.location ?? null,
      hometown: targetUser.hometown ?? null,
      workplace: targetUser.workplace ?? null,
      education: targetUser.education ?? null,
      website: targetUser.website ?? null,
      avatarUrl: targetUser.avatarUrl ?? null,
      coverUrl: targetUser.coverUrl ?? null,
      avatarViolation: buildAvatarViolation(targetUser),
      coverViolation: buildCoverViolation(targetUser),
      isActive: targetUser.isActive,
      isOnline: Boolean(targetUser.isOnline),
      lockReason: targetUser.lockReason ?? null,
      lockedAt: targetUser.lockedAt ?? null,
      createdAt: targetUser.createdAt,
      friendsCount: relationship.friendsCount,
      friendsPreview: relationship.friendsPreview,
    };
  }

  private assertCanManageTargetUser(
    actor: AuthenticatedUser,
    target: User,
    actionLabel: string,
  ): void {
    if (target.role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        `Không thể ${actionLabel} tài khoản Quản trị viên tối cao`,
      );
    }
    if (target.role === UserRole.ADMIN && actor.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        `Chỉ Quản trị viên tối cao mới có quyền ${actionLabel} tài khoản Quản trị viên`,
      );
    }
  }

  async lockUser(
    adminUser: AuthenticatedUser,
    targetId: string,
    dto: LockUserDto,
  ): Promise<User> {
    if (targetId === adminUser.id) {
      throw new BadRequestException(
        'Bạn không thể tự khóa tài khoản của chính mình',
      );
    }

    const target = await this.findById(targetId);
    this.assertCanManageTargetUser(adminUser, target, 'khóa');

    target.isActive = false;
    target.isOnline = false;
    target.lockReason = dto.reason.trim();
    target.lockedAt = new Date();

    const saved = await this.userRepository.save(target);
    await this.terminateAllSessions(target.id, 'ACCOUNT_LOCKED');
    return saved;
  }

  /** Thu hồi mọi phiên và buộc các thiết bị đang mở đăng xuất ngay. */
  private async terminateAllSessions(
    userId: string,
    reason: SessionTerminationReason,
  ): Promise<void> {
    const revokedIds = await this.redisService?.revokeAllUserSessions(userId);
    if (revokedIds?.length) {
      this.realtimeGateway?.terminateSessions(revokedIds, reason);
    }
  }

  async unlockUser(
    adminUser: AuthenticatedUser,
    targetId: string,
  ): Promise<User> {
    if (targetId === adminUser.id) {
      throw new BadRequestException(
        'Bạn không thể tự mở khóa tài khoản của chính mình',
      );
    }

    const target = await this.findById(targetId);
    this.assertCanManageTargetUser(adminUser, target, 'mở khóa');

    target.isActive = true;
    target.lockReason = null;
    target.lockedAt = null;
    return this.userRepository.save(target);
  }

  async deleteUser(
    adminUser: AuthenticatedUser,
    targetId: string,
  ): Promise<{ deleted: true; id: string }> {
    if (targetId === adminUser.id) {
      throw new BadRequestException(
        'Bạn không thể tự xóa tài khoản của chính mình',
      );
    }

    const target = await this.findById(targetId);
    this.assertCanManageTargetUser(adminUser, target, 'xóa');

    target.isActive = false;
    target.isOnline = false;
    await this.userRepository.save(target);
    await this.userRepository.softDelete(target.id);
    await this.terminateAllSessions(target.id, 'ACCOUNT_DELETED');
    return { deleted: true, id: target.id };
  }

  async flagAvatarViolation(
    adminUser: AuthenticatedUser,
    targetId: string,
    dto: FlagProfileMediaViolationDto,
  ): Promise<AdminUserDetailResponseDto> {
    if (targetId === adminUser.id) {
      throw new BadRequestException(
        'Bạn không thể tự đánh dấu vi phạm ảnh đại diện của chính mình',
      );
    }

    const target = await this.findById(targetId);
    this.assertCanManageTargetUser(
      adminUser,
      target,
      'đánh dấu vi phạm ảnh đại diện của',
    );
    if (!target.avatarUrl?.trim()) {
      throw new BadRequestException(
        'Người dùng hiện chưa có ảnh đại diện để đánh dấu vi phạm',
      );
    }

    const reason = dto.reason.trim();
    target.avatarViolationReason = reason;
    target.avatarViolationFlaggedAt = new Date();
    target.avatarViolationFlaggedById = adminUser.id;
    target.avatarViolationEvidenceUrl = target.avatarUrl;

    await this.userRepository.save(target);

    if (target.id !== adminUser.id) {
      await this.notificationsService?.createModerationNotice({
        recipientId: target.id,
        actorId: adminUser.id,
        type: NotificationType.AVATAR_VIOLATION_FLAGGED,
        title: 'Ảnh đại diện của bạn bị đánh dấu vi phạm',
        description: `Ảnh đại diện hiện tại của bạn đã bị Quản trị viên đánh dấu vi phạm tiêu chuẩn cộng đồng. Lý do: ${reason}`,
        targetPath: '/me',
      });
    }

    return this.getAdminUserProfile(adminUser, target.id);
  }

  async clearAvatarViolation(
    adminUser: AuthenticatedUser,
    targetId: string,
  ): Promise<AdminUserDetailResponseDto> {
    if (targetId === adminUser.id) {
      throw new BadRequestException(
        'Bạn không thể tự gỡ đánh dấu vi phạm ảnh đại diện của chính mình',
      );
    }

    const target = await this.findById(targetId);
    this.assertCanManageTargetUser(
      adminUser,
      target,
      'gỡ đánh dấu vi phạm ảnh đại diện của',
    );
    target.avatarViolationReason = null;
    target.avatarViolationFlaggedAt = null;
    target.avatarViolationFlaggedById = null;
    target.avatarViolationEvidenceUrl = null;
    await this.userRepository.save(target);
    return this.getAdminUserProfile(adminUser, target.id);
  }

  async flagCoverViolation(
    adminUser: AuthenticatedUser,
    targetId: string,
    dto: FlagProfileMediaViolationDto,
  ): Promise<AdminUserDetailResponseDto> {
    if (targetId === adminUser.id) {
      throw new BadRequestException(
        'Bạn không thể tự đánh dấu vi phạm ảnh bìa của chính mình',
      );
    }

    const target = await this.findById(targetId);
    this.assertCanManageTargetUser(
      adminUser,
      target,
      'đánh dấu vi phạm ảnh bìa của',
    );
    if (!target.coverUrl?.trim()) {
      throw new BadRequestException(
        'Người dùng hiện chưa có ảnh bìa để đánh dấu vi phạm',
      );
    }

    const reason = dto.reason.trim();
    target.coverViolationReason = reason;
    target.coverViolationFlaggedAt = new Date();
    target.coverViolationFlaggedById = adminUser.id;
    target.coverViolationEvidenceUrl = target.coverUrl;

    await this.userRepository.save(target);

    if (target.id !== adminUser.id) {
      await this.notificationsService?.createModerationNotice({
        recipientId: target.id,
        actorId: adminUser.id,
        type: NotificationType.COVER_VIOLATION_FLAGGED,
        title: 'Ảnh bìa của bạn bị đánh dấu vi phạm',
        description: `Ảnh bìa hiện tại của bạn đã bị Quản trị viên đánh dấu vi phạm tiêu chuẩn cộng đồng. Lý do: ${reason}`,
        targetPath: '/me',
      });
    }

    return this.getAdminUserProfile(adminUser, target.id);
  }

  async clearCoverViolation(
    adminUser: AuthenticatedUser,
    targetId: string,
  ): Promise<AdminUserDetailResponseDto> {
    if (targetId === adminUser.id) {
      throw new BadRequestException(
        'Bạn không thể tự gỡ đánh dấu vi phạm ảnh bìa của chính mình',
      );
    }

    const target = await this.findById(targetId);
    this.assertCanManageTargetUser(
      adminUser,
      target,
      'gỡ đánh dấu vi phạm ảnh bìa của',
    );
    target.coverViolationReason = null;
    target.coverViolationFlaggedAt = null;
    target.coverViolationFlaggedById = null;
    target.coverViolationEvidenceUrl = null;
    await this.userRepository.save(target);
    return this.getAdminUserProfile(adminUser, target.id);
  }

  async findAllPaginated(query: AdminUsersQueryDto): Promise<{
    items: User[];
    meta: PaginationMetaDto;
    summary: AdminUsersSummaryCountsDto;
  }> {
    const {
      page = 1,
      limit = 10,
      search,
      role = 'ALL',
      status = 'ALL',
      online = 'ALL',
      sortBy = 'createdAt',
      sortOrder = 'DESC',
    } = query;

    const qb = this.userRepository.createQueryBuilder('user');

    if (
      role === UserRole.CLIENT ||
      role === UserRole.ADMIN ||
      role === UserRole.SUPER_ADMIN
    ) {
      qb.andWhere('user.role = :roleFilter', { roleFilter: role });
    }

    if (status === 'ACTIVE') {
      qb.andWhere('user.isActive = true');
    } else if (status === 'LOCKED') {
      qb.andWhere('user.isActive = false');
    }

    if (online === 'ONLINE') {
      qb.andWhere('user.isOnline = true');
    } else if (online === 'OFFLINE') {
      qb.andWhere('user.isOnline = false');
    }

    const keyword = search?.trim();
    if (keyword) {
      qb.andWhere(
        new Brackets((searchQb) => {
          searchQb
            .where('user.fullName ILIKE :search', { search: `%${keyword}%` })
            .orWhere('user.email ILIKE :search', { search: `%${keyword}%` });
        }),
      );
    }

    // Luôn ưu tiên tài khoản đang hoạt động lên trước; tài khoản bị khóa xuống cuối
    qb.orderBy('user.isActive', 'DESC');

    const safeOrder = sortOrder === 'ASC' ? 'ASC' : 'DESC';
    if (sortBy === 'fullName') {
      qb.addOrderBy('user.fullName', safeOrder);
    } else if (sortBy === 'isOnline') {
      qb.addOrderBy('user.isOnline', safeOrder);
    } else {
      qb.addOrderBy('user.createdAt', safeOrder);
    }

    if (sortBy !== 'createdAt') {
      qb.addOrderBy('user.createdAt', 'DESC');
    }

    qb.skip((page - 1) * limit).take(limit);

    const summaryQb = this.userRepository
      .createQueryBuilder('user')
      .select('COUNT(*)', 'allCount')
      .addSelect(
        'COUNT(*) FILTER (WHERE user.role = :clientRole)',
        'clientCount',
      )
      .addSelect('COUNT(*) FILTER (WHERE user.role = :adminRole)', 'adminCount')
      .addSelect(
        'COUNT(*) FILTER (WHERE user.role = :superAdminRole)',
        'superAdminCount',
      )
      .addSelect('COUNT(*) FILTER (WHERE user.isActive = true)', 'activeCount')
      .addSelect('COUNT(*) FILTER (WHERE user.isActive = false)', 'lockedCount')
      .addSelect('COUNT(*) FILTER (WHERE user.isOnline = true)', 'onlineCount')
      .setParameters({
        clientRole: UserRole.CLIENT,
        adminRole: UserRole.ADMIN,
        superAdminRole: UserRole.SUPER_ADMIN,
      });

    const [[items, totalItems], rawSummary] = await Promise.all([
      qb.getManyAndCount(),
      summaryQb.getRawOne<Record<string, string | number | null>>(),
    ]);

    const meta = new PaginationMetaDto(page, limit, totalItems);
    const summary: AdminUsersSummaryCountsDto = {
      all: Number(rawSummary?.allCount ?? 0),
      client: Number(rawSummary?.clientCount ?? 0),
      admin: Number(rawSummary?.adminCount ?? 0),
      superAdmin: Number(rawSummary?.superAdminCount ?? 0),
      active: Number(rawSummary?.activeCount ?? 0),
      locked: Number(rawSummary?.lockedCount ?? 0),
      online: Number(rawSummary?.onlineCount ?? 0),
    };

    return { items, meta, summary };
  }

  async getStatistics(roleFilter?: UserRole): Promise<UserStatisticsDto> {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    // Gộp toàn bộ số đếm vào 1 truy vấn SQL duy nhất để tránh tranh chấp pg-pool
    const rawCounts = await this.userRepository
      .createQueryBuilder('user')
      .select('COUNT(*)', 'totalUsers')
      .addSelect(
        'COUNT(*) FILTER (WHERE user.role = :clientRole)',
        'clientCount',
      )
      .addSelect('COUNT(*) FILTER (WHERE user.role = :adminRole)', 'adminCount')
      .addSelect(
        'COUNT(*) FILTER (WHERE user.role = :superAdminRole)',
        'superAdminCount',
      )
      .addSelect('COUNT(*) FILTER (WHERE user.isActive = true)', 'activeCount')
      .addSelect(
        'COUNT(*) FILTER (WHERE user.isActive = false)',
        'inactiveCount',
      )
      .addSelect(
        'COUNT(*) FILTER (WHERE user.createdAt >= :todayStart)',
        'newUsersToday',
      )
      .addSelect(
        'COUNT(*) FILTER (WHERE user.createdAt >= :monthStart)',
        'newUsersThisMonth',
      )
      .setParameters({
        clientRole: UserRole.CLIENT,
        adminRole: UserRole.ADMIN,
        superAdminRole: UserRole.SUPER_ADMIN,
        todayStart,
        monthStart,
      })
      .getRawOne<Record<string, string | number | null>>();

    const recentUsers = await this.userRepository.find({
      where: roleFilter ? { role: roleFilter } : undefined,
      order: { createdAt: 'DESC' },
      take: 4,
    });

    return {
      totalUsers: Number(rawCounts?.totalUsers ?? 0),
      clientCount: Number(rawCounts?.clientCount ?? 0),
      adminCount: Number(rawCounts?.adminCount ?? 0),
      superAdminCount: Number(rawCounts?.superAdminCount ?? 0),
      activeCount: Number(rawCounts?.activeCount ?? 0),
      inactiveCount: Number(rawCounts?.inactiveCount ?? 0),
      newUsersToday: Number(rawCounts?.newUsersToday ?? 0),
      newUsersThisMonth: Number(rawCounts?.newUsersThisMonth ?? 0),
      recentUsers,
    };
  }

  async getOnlineStatuses(
    rawIds?: string,
  ): Promise<AdminOnlineStatusResponseDto> {
    const validIds = [
      ...new Set(
        (rawIds ?? '')
          .split(',')
          .map((item) => item.trim())
          .filter((item) => isUUID(item)),
      ),
    ].slice(0, 100);

    const [matchedUsers, onlineCount] = await Promise.all([
      validIds.length > 0
        ? this.userRepository.find({
            select: { id: true, isOnline: true, isActive: true },
            where: { id: In(validIds) },
          })
        : Promise.resolve([]),
      this.userRepository.count({ where: { isOnline: true, isActive: true } }),
    ]);

    const statuses: Record<string, boolean> = {};
    for (const user of matchedUsers) {
      statuses[user.id] = Boolean(user.isOnline && user.isActive);
    }

    return {
      statuses,
      onlineCount,
      checkedAt: new Date().toISOString(),
    };
  }
}
