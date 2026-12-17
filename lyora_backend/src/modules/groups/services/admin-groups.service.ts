import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { randomUUID } from 'crypto';
import { Brackets, In, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { NotificationType } from '../../notifications/entities/notification.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import { Post } from '../../posts/entities/post.entity';
import { PostModerationStatus } from '../../posts/enums/post.enums';
import type { PostResponse } from '../../posts/interfaces/post-response.interface';
import { PostsService } from '../../posts/posts.service';
import {
  buildAvatarViolation,
  buildCoverViolation,
} from '../../users/dto/flag-profile-media-violation.dto';
import { User } from '../../users/entities/user.entity';
import {
  AdminGroupReasonDto,
  AdminUpdateGroupSettingsDto,
} from '../dto/admin-group-moderation.dto';
import {
  AdminGroupPostsQueryDto,
  AdminGroupQueryDto,
} from '../dto/admin-group-query.dto';
import { GroupMemberQueryDto } from '../dto/group-member-query.dto';
import { GroupMember } from '../entities/group-member.entity';
import { Group } from '../entities/group.entity';
import {
  GroupJoinPolicy,
  GroupMemberRole,
  GroupMemberStatus,
  GroupPostApprovalStatus,
  GroupPrivacy,
} from '../enums/group.enums';
import type {
  AdminGroupDetailResponse,
  AdminGroupItemResponse,
  AdminGroupStatisticsResponse,
  GroupMemberResponse,
  GroupUserSummaryResponse,
  PaginatedAdminGroupsResponse,
  PaginatedGroupMembersResponse,
} from '../interfaces/group-response.interface';

function mapUserSummary(
  user?: User | null,
  fallbackId?: string,
): GroupUserSummaryResponse {
  return {
    id: user?.id ?? fallbackId ?? '',
    fullName: user?.fullName ?? 'Người dùng Lyora',
    email: user?.email,
    avatarUrl: user?.avatarUrl ?? null,
    avatarViolation: buildAvatarViolation(user ?? undefined),
  };
}

@Injectable()
export class AdminGroupsService {
  private readonly logger = new Logger(AdminGroupsService.name);

  constructor(
    @InjectRepository(Group)
    private readonly groupRepository: Repository<Group>,
    @InjectRepository(GroupMember)
    private readonly groupMemberRepository: Repository<GroupMember>,
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly notificationsService: NotificationsService,
    private readonly postsService: PostsService,
  ) {}

  async getStatistics(): Promise<AdminGroupStatisticsResponse> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      groupStatsRaw,
      totalMembers,
      totalGroupPosts,
      pendingGroupPostsCount,
    ] = await Promise.all([
      this.groupRepository
        .createQueryBuilder('grp')
        .select('COUNT(grp.id)', 'totalGroups')
        .addSelect(
          `SUM(CASE WHEN grp."isLocked" = false THEN 1 ELSE 0 END)`,
          'activeGroups',
        )
        .addSelect(
          `SUM(CASE WHEN grp."isLocked" = true THEN 1 ELSE 0 END)`,
          'lockedGroups',
        )
        .addSelect(
          `SUM(CASE WHEN grp."isViolationFlagged" = true THEN 1 ELSE 0 END)`,
          'flaggedGroups',
        )
        .addSelect(
          `SUM(CASE WHEN grp.privacy = :publicPrivacy THEN 1 ELSE 0 END)`,
          'publicGroups',
        )
        .addSelect(
          `SUM(CASE WHEN grp.privacy = :privatePrivacy THEN 1 ELSE 0 END)`,
          'privateGroups',
        )
        .addSelect(
          `SUM(CASE WHEN grp."requirePostApproval" = true THEN 1 ELSE 0 END)`,
          'moderationEnabledGroups',
        )
        .addSelect(
          `SUM(CASE WHEN grp."createdAt" >= :startOfMonth THEN 1 ELSE 0 END)`,
          'groupsCreatedThisMonth',
        )
        .setParameters({
          publicPrivacy: GroupPrivacy.PUBLIC,
          privatePrivacy: GroupPrivacy.PRIVATE,
          startOfMonth,
        })
        .getRawOne<Record<string, string | number | undefined>>(),
      this.groupMemberRepository.count({
        where: { status: GroupMemberStatus.APPROVED },
      }),
      this.postRepository
        .createQueryBuilder('post')
        .innerJoin(
          Group,
          'grp',
          'grp.id = post."groupId" AND grp."deletedAt" IS NULL',
        )
        .where('post."groupId" IS NOT NULL')
        .getCount(),
      this.postRepository
        .createQueryBuilder('post')
        .innerJoin(
          Group,
          'grp',
          'grp.id = post."groupId" AND grp."deletedAt" IS NULL',
        )
        .where('post."groupId" IS NOT NULL')
        .andWhere('post."groupApprovalStatus" = :pendingStatus', {
          pendingStatus: GroupPostApprovalStatus.PENDING,
        })
        .getCount(),
    ]);

    const toInt = (val: string | number | undefined): number =>
      typeof val === 'number' ? val : parseInt(val ?? '0', 10) || 0;

    return {
      totalGroups: toInt(groupStatsRaw?.totalGroups),
      activeGroups: toInt(groupStatsRaw?.activeGroups),
      lockedGroups: toInt(groupStatsRaw?.lockedGroups),
      flaggedGroups: toInt(groupStatsRaw?.flaggedGroups),
      publicGroups: toInt(groupStatsRaw?.publicGroups),
      privateGroups: toInt(groupStatsRaw?.privateGroups),
      moderationEnabledGroups: toInt(groupStatsRaw?.moderationEnabledGroups),
      totalMembers,
      totalGroupPosts,
      pendingGroupPostsCount,
      groupsCreatedThisMonth: toInt(groupStatsRaw?.groupsCreatedThisMonth),
    };
  }

  async findAllPaginated(
    query: AdminGroupQueryDto,
  ): Promise<PaginatedAdminGroupsResponse> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const qb = this.groupRepository
      .createQueryBuilder('grp')
      .leftJoinAndSelect('grp.creator', 'creator');

    if (query.privacy) {
      qb.andWhere('grp.privacy = :privacy', { privacy: query.privacy });
    }
    if (query.joinPolicy) {
      qb.andWhere('grp.joinPolicy = :joinPolicy', {
        joinPolicy: query.joinPolicy,
      });
    }
    if (query.status === 'ACTIVE') {
      qb.andWhere('grp.isLocked = false');
    } else if (query.status === 'LOCKED') {
      qb.andWhere('grp.isLocked = true');
    } else if (query.status === 'VIOLATED') {
      qb.andWhere('grp.isViolationFlagged = true');
    }
    if (query.requirePostApproval === 'true') {
      qb.andWhere('grp.requirePostApproval = true');
    } else if (query.requirePostApproval === 'false') {
      qb.andWhere('grp.requirePostApproval = false');
    }

    const keyword = query.search?.trim();
    if (keyword) {
      const pattern = `%${keyword}%`;
      qb.andWhere(
        new Brackets((searchScope) => {
          searchScope
            .where('grp.name ILIKE :pattern', { pattern })
            .orWhere('grp.description ILIKE :pattern', { pattern })
            .orWhere('creator.fullName ILIKE :pattern', { pattern })
            .orWhere('creator.email ILIKE :pattern', { pattern });
        }),
      );
    }

    const [groups, totalItems] = await qb
      .orderBy('grp.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const items = await this.mapToAdminItems(groups);
    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async findOneDetail(groupId: string): Promise<AdminGroupDetailResponse> {
    const group = await this.getGroupOrThrow(groupId);
    const [mapped] = await this.mapToAdminItems([group]);
    return {
      ...mapped,
      joinQuestions: group.joinQuestions ?? [],
      rules: group.rules ?? [],
    };
  }

  async getGroupMembers(
    groupId: string,
    query: GroupMemberQueryDto,
  ): Promise<PaginatedGroupMembersResponse> {
    await this.getGroupOrThrow(groupId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.groupMemberRepository
      .createQueryBuilder('member')
      .leftJoinAndSelect('member.user', 'user')
      .where('member.groupId = :groupId', { groupId })
      .andWhere('member.status = :approvedStatus', {
        approvedStatus: GroupMemberStatus.APPROVED,
      });

    if (query.role) {
      qb.andWhere('member.role = :role', { role: query.role });
    }
    const keyword = query.search?.trim();
    if (keyword) {
      const pattern = `%${keyword}%`;
      qb.andWhere(
        new Brackets((s) => {
          s.where('user.fullName ILIKE :pattern', { pattern }).orWhere(
            'user.email ILIKE :pattern',
            { pattern },
          );
        }),
      );
    }

    qb.orderBy('member.role', 'ASC').addOrderBy('member.joinedAt', 'ASC');

    const [members, totalItems] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const items: GroupMemberResponse[] = members.map((member) => ({
      id: member.id,
      userId: member.userId,
      role: member.role,
      status: member.status,
      joinedAt: member.joinedAt ? member.joinedAt.toISOString() : null,
      user: mapUserSummary(member.user, member.userId),
    }));

    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async getGroupPosts(
    adminUser: AuthenticatedUser,
    groupId: string,
    query: AdminGroupPostsQueryDto,
  ): Promise<{ items: PostResponse[]; meta: PaginationMetaDto }> {
    await this.getGroupOrThrow(groupId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const qb = this.postRepository
      .createQueryBuilder('post')
      .leftJoinAndSelect('post.author', 'author')
      .where('post.groupId = :groupId', { groupId })
      .andWhere('post.groupApprovalStatus = :approvedStatus', {
        approvedStatus: GroupPostApprovalStatus.APPROVED,
      });

    if (query.filter === 'ACTIVE') {
      qb.andWhere('post.moderationStatus = :activeModerationStatus', {
        activeModerationStatus: PostModerationStatus.ACTIVE,
      });
    } else if (query.filter === 'HIDDEN') {
      qb.andWhere('post.moderationStatus = :hiddenModerationStatus', {
        hiddenModerationStatus: PostModerationStatus.HIDDEN,
      });
    } else if (query.filter === 'VIOLATED') {
      qb.andWhere('post.isViolationFlagged = true');
    } else if (query.filter === 'PINNED') {
      qb.andWhere('post.groupPinnedAt IS NOT NULL');
    }

    const keyword = query.search?.trim();
    if (keyword) {
      const pattern = `%${keyword}%`;
      qb.andWhere(
        new Brackets((s) => {
          s.where('post.content ILIKE :pattern', { pattern }).orWhere(
            'author.fullName ILIKE :pattern',
            { pattern },
          );
        }),
      );
    }

    const [posts, totalItems] = await qb
      .orderBy('post.groupPinnedAt', 'DESC', 'NULLS LAST')
      .addOrderBy('post.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const items = await this.postsService.hydratePostsForViewer(
      posts,
      adminUser,
    );
    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async lockGroup(
    adminUser: AuthenticatedUser,
    groupId: string,
    dto: AdminGroupReasonDto,
  ): Promise<AdminGroupDetailResponse> {
    const group = await this.getGroupOrThrow(groupId);
    const reason = dto.reason.trim();
    group.isLocked = true;
    group.lockedReason = reason;
    group.lockedAt = new Date();
    group.lockedById = adminUser.id;
    await this.groupRepository.save(group);

    await this.notifyGroupManagers({
      group,
      actorId: adminUser.id,
      type: NotificationType.GROUP_LOCKED,
      title: `Hội nhóm ${group.name} đã bị tạm khóa`,
      description: `Lý do: ${reason}`,
      targetPath: `/groups/${group.id}`,
    });

    return this.findOneDetail(group.id);
  }

  async unlockGroup(
    adminUser: AuthenticatedUser,
    groupId: string,
  ): Promise<AdminGroupDetailResponse> {
    const group = await this.getGroupOrThrow(groupId);
    group.isLocked = false;
    group.lockedReason = null;
    group.lockedAt = null;
    group.lockedById = null;
    await this.groupRepository.save(group);

    await this.notifyGroupManagers({
      group,
      actorId: adminUser.id,
      type: NotificationType.GROUP_UNLOCKED,
      title: `Hội nhóm ${group.name} đã được mở khóa`,
      description:
        'Quản trị viên hệ thống đã khôi phục hoạt động bình thường cho nhóm.',
      targetPath: `/groups/${group.id}`,
    });

    return this.findOneDetail(group.id);
  }

  async flagGroupViolation(
    adminUser: AuthenticatedUser,
    groupId: string,
    dto: AdminGroupReasonDto,
  ): Promise<AdminGroupDetailResponse> {
    const group = await this.getGroupOrThrow(groupId);
    const reason = dto.reason.trim();
    group.isViolationFlagged = true;
    group.violationReason = reason;
    group.violationFlaggedAt = new Date();
    group.violationFlaggedById = adminUser.id;
    await this.groupRepository.save(group);

    await this.notifyGroupManagers({
      group,
      actorId: adminUser.id,
      type: NotificationType.GROUP_VIOLATION_FLAGGED,
      title: `Hội nhóm ${group.name} bị đánh dấu vi phạm`,
      description: `Hội nhóm đã bị Quản trị viên đánh dấu vi phạm tiêu chuẩn cộng đồng. Lý do: ${reason}`,
      targetPath: `/groups/${group.id}`,
    });

    return this.findOneDetail(group.id);
  }

  async clearGroupViolation(
    groupId: string,
  ): Promise<AdminGroupDetailResponse> {
    const group = await this.getGroupOrThrow(groupId);
    group.isViolationFlagged = false;
    group.violationReason = null;
    group.violationFlaggedAt = null;
    group.violationFlaggedById = null;
    await this.groupRepository.save(group);
    return this.findOneDetail(group.id);
  }

  async flagAvatarViolation(
    adminUser: AuthenticatedUser,
    groupId: string,
    dto: AdminGroupReasonDto,
  ): Promise<AdminGroupDetailResponse> {
    const group = await this.getGroupOrThrow(groupId);
    if (!group.avatarUrl?.trim()) {
      throw new BadRequestException(
        'Hội nhóm hiện chưa có ảnh đại diện để đánh dấu vi phạm',
      );
    }

    const reason = dto.reason.trim();
    group.avatarViolationReason = reason;
    group.avatarViolationFlaggedAt = new Date();
    group.avatarViolationFlaggedById = adminUser.id;
    group.avatarViolationEvidenceUrl = group.avatarUrl;
    await this.groupRepository.save(group);

    await this.notifyGroupManagers({
      group,
      actorId: adminUser.id,
      type: NotificationType.GROUP_AVATAR_VIOLATION_FLAGGED,
      title: `Ảnh đại diện nhóm ${group.name} bị đánh dấu vi phạm`,
      description: `Ảnh đại diện hiện tại của hội nhóm đã bị Quản trị viên đánh dấu vi phạm tiêu chuẩn cộng đồng. Lý do: ${reason}`,
      targetPath: `/groups/${group.id}`,
    });

    return this.findOneDetail(group.id);
  }

  async clearAvatarViolation(
    groupId: string,
  ): Promise<AdminGroupDetailResponse> {
    const group = await this.getGroupOrThrow(groupId);
    group.avatarViolationReason = null;
    group.avatarViolationFlaggedAt = null;
    group.avatarViolationFlaggedById = null;
    group.avatarViolationEvidenceUrl = null;
    await this.groupRepository.save(group);
    return this.findOneDetail(group.id);
  }

  async flagCoverViolation(
    adminUser: AuthenticatedUser,
    groupId: string,
    dto: AdminGroupReasonDto,
  ): Promise<AdminGroupDetailResponse> {
    const group = await this.getGroupOrThrow(groupId);
    if (!group.coverUrl?.trim()) {
      throw new BadRequestException(
        'Hội nhóm hiện chưa có ảnh bìa để đánh dấu vi phạm',
      );
    }

    const reason = dto.reason.trim();
    group.coverViolationReason = reason;
    group.coverViolationFlaggedAt = new Date();
    group.coverViolationFlaggedById = adminUser.id;
    group.coverViolationEvidenceUrl = group.coverUrl;
    await this.groupRepository.save(group);

    await this.notifyGroupManagers({
      group,
      actorId: adminUser.id,
      type: NotificationType.GROUP_COVER_VIOLATION_FLAGGED,
      title: `Ảnh bìa nhóm ${group.name} bị đánh dấu vi phạm`,
      description: `Ảnh bìa hiện tại của hội nhóm đã bị Quản trị viên đánh dấu vi phạm tiêu chuẩn cộng đồng. Lý do: ${reason}`,
      targetPath: `/groups/${group.id}`,
    });

    return this.findOneDetail(group.id);
  }

  async clearCoverViolation(
    groupId: string,
  ): Promise<AdminGroupDetailResponse> {
    const group = await this.getGroupOrThrow(groupId);
    group.coverViolationReason = null;
    group.coverViolationFlaggedAt = null;
    group.coverViolationFlaggedById = null;
    group.coverViolationEvidenceUrl = null;
    await this.groupRepository.save(group);
    return this.findOneDetail(group.id);
  }

  async updateGroupSettings(
    groupId: string,
    dto: AdminUpdateGroupSettingsDto,
  ): Promise<AdminGroupDetailResponse> {
    const group = await this.getGroupOrThrow(groupId);
    if (dto.privacy !== undefined) {
      group.privacy = dto.privacy;
    }
    if (dto.requirePostApproval !== undefined) {
      group.requirePostApproval = dto.requirePostApproval;
    }
    if (dto.joinQuestions !== undefined) {
      group.joinQuestions = dto.joinQuestions
        .map((q) => ({
          id: q.id?.trim() || randomUUID(),
          question: q.question.trim(),
          required: q.required ?? true,
        }))
        .filter((q) => q.question.length >= 3)
        .slice(0, 3);
    }
    if (dto.joinPolicy !== undefined) {
      group.joinPolicy = dto.joinPolicy;
    }
    if (
      group.joinPolicy === GroupJoinPolicy.QUESTIONS_REQUIRED &&
      (group.joinQuestions?.length ?? 0) === 0
    ) {
      throw new BadRequestException(
        'Vui lòng thêm ít nhất 1 câu hỏi khi bật chế độ trả lời câu hỏi xét duyệt',
      );
    }

    await this.groupRepository.save(group);
    return this.findOneDetail(group.id);
  }

  async removeGroup(
    adminUser: AuthenticatedUser,
    groupId: string,
    dto: AdminGroupReasonDto,
  ): Promise<void> {
    const group = await this.getGroupOrThrow(groupId);
    const reason = dto.reason.trim();

    await this.notifyGroupManagers({
      group,
      actorId: adminUser.id,
      type: NotificationType.GROUP_REMOVED,
      title: `Hội nhóm ${group.name} đã bị giải tán bởi quản trị viên hệ thống`,
      description: `Lý do: ${reason}`,
      targetPath: '/groups',
    });

    await this.groupRepository.softDelete(group.id);
    await this.postsService.invalidateUserFeedSnapshot(adminUser.id);
  }

  private async getGroupOrThrow(groupId: string): Promise<Group> {
    if (!isUUID(groupId, '4')) {
      throw new NotFoundException('Không tìm thấy hội nhóm');
    }
    const group = await this.groupRepository.findOne({
      where: { id: groupId },
    });
    if (!group) {
      throw new NotFoundException('Không tìm thấy hội nhóm');
    }
    return group;
  }

  private async mapToAdminItems(
    groups: Group[],
  ): Promise<AdminGroupItemResponse[]> {
    if (groups.length === 0) return [];
    const groupIds = groups.map((g) => g.id);
    const lockedByIds = [
      ...new Set(
        groups
          .map((g) => g.lockedById)
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    const [pendingReqRows, pendingPostRows, lockActors] = await Promise.all([
      this.groupMemberRepository
        .createQueryBuilder('gm')
        .select('gm."groupId"', 'groupId')
        .addSelect('COUNT(gm.id)', 'count')
        .where('gm."groupId" IN (:...groupIds)', { groupIds })
        .andWhere('gm.status = :pendingStatus', {
          pendingStatus: GroupMemberStatus.PENDING,
        })
        .groupBy('gm."groupId"')
        .getRawMany<{ groupId: string; count: string }>(),
      this.postRepository
        .createQueryBuilder('post')
        .select('post."groupId"', 'groupId')
        .addSelect('COUNT(post.id)', 'count')
        .where('post."groupId" IN (:...groupIds)', { groupIds })
        .andWhere('post."groupApprovalStatus" = :pendingStatus', {
          pendingStatus: GroupPostApprovalStatus.PENDING,
        })
        .groupBy('post."groupId"')
        .getRawMany<{ groupId: string; count: string }>(),
      lockedByIds.length > 0
        ? this.userRepository.find({ where: { id: In(lockedByIds) } })
        : Promise.resolve([]),
    ]);

    const pendingReqMap = new Map(
      pendingReqRows.map((r) => [r.groupId, Number(r.count) || 0]),
    );
    const pendingPostMap = new Map(
      pendingPostRows.map((r) => [r.groupId, Number(r.count) || 0]),
    );
    const lockActorMap = new Map(lockActors.map((u) => [u.id, u]));

    return groups.map((group) => ({
      id: group.id,
      name: group.name,
      description: group.description,
      avatarUrl: group.avatarUrl ?? null,
      coverUrl: group.coverUrl ?? null,
      privacy: group.privacy,
      joinPolicy: group.joinPolicy,
      requirePostApproval: group.requirePostApproval,
      membersCount: group.membersCount,
      postsCount: group.postsCount,
      pendingRequestsCount: pendingReqMap.get(group.id) ?? 0,
      pendingPostsCount: pendingPostMap.get(group.id) ?? 0,
      isLocked: group.isLocked,
      lockedReason: group.lockedReason ?? null,
      lockedAt: group.lockedAt ? group.lockedAt.toISOString() : null,
      lockedBy: group.lockedById
        ? mapUserSummary(
            lockActorMap.get(group.lockedById) ?? null,
            group.lockedById,
          )
        : null,
      isViolationFlagged: Boolean(group.isViolationFlagged),
      violationReason: group.violationReason ?? null,
      violationFlaggedAt: group.violationFlaggedAt
        ? group.violationFlaggedAt.toISOString()
        : null,
      avatarViolation: buildAvatarViolation(group),
      coverViolation: buildCoverViolation(group),
      creator: mapUserSummary(group.creator, group.creatorId),
      createdAt: group.createdAt.toISOString(),
      updatedAt: group.updatedAt.toISOString(),
    }));
  }

  private async notifyGroupManagers(params: {
    group: Group;
    actorId: string;
    type:
      | NotificationType.GROUP_LOCKED
      | NotificationType.GROUP_UNLOCKED
      | NotificationType.GROUP_REMOVED
      | NotificationType.GROUP_VIOLATION_FLAGGED
      | NotificationType.GROUP_AVATAR_VIOLATION_FLAGGED
      | NotificationType.GROUP_COVER_VIOLATION_FLAGGED;
    title: string;
    description: string;
    targetPath: string;
  }): Promise<void> {
    const admins = await this.groupMemberRepository.find({
      select: { userId: true },
      where: {
        groupId: params.group.id,
        status: GroupMemberStatus.APPROVED,
        role: In([GroupMemberRole.OWNER, GroupMemberRole.ADMIN]),
      },
    });
    const recipients = [
      ...new Set([params.group.creatorId, ...admins.map((a) => a.userId)]),
    ].filter((uid) => uid !== params.actorId);

    if (recipients.length === 0) return;

    await Promise.all(
      recipients.map((recipientId) =>
        this.notificationsService
          .createGroupNotice({
            recipientId,
            actorId: params.actorId,
            type: params.type,
            title: params.title,
            description: params.description,
            targetPath: params.targetPath,
          })
          .catch((err) => {
            this.logger.warn(
              `Không thể gửi thông báo quản trị hội nhóm: ${(err as Error).message}`,
            );
          }),
      ),
    );
  }
}
