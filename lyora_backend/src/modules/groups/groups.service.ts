import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { randomUUID } from 'crypto';
import { Brackets, DataSource, In, IsNull, Not, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import { isAdminRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { UserBlocksService } from '../blocks/blocks.service';
import { NotificationType } from '../notifications/entities/notification.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { Post } from '../posts/entities/post.entity';
import type { PostResponse } from '../posts/interfaces/post-response.interface';
import { PostsService } from '../posts/posts.service';
import { CloudinaryService } from '../posts/services/cloudinary.service';
import {
  exceedsSizeMb,
  getContentLimits,
} from '../system-settings/utils/content-limits.util';
import {
  buildAvatarViolation,
  buildCoverViolation,
} from '../users/dto/flag-profile-media-violation.dto';
import { User } from '../users/entities/user.entity';
import {
  CreateGroupDto,
  GroupJoinQuestionDto,
  GroupRuleDto,
} from './dto/create-group.dto';
import { GroupMemberQueryDto } from './dto/group-member-query.dto';
import { GroupMyPostsQueryDto } from './dto/group-my-posts-query.dto';
import { GroupQueryDto } from './dto/group-query.dto';
import { InviteGroupMembersDto } from './dto/invite-group-members.dto';
import { JoinGroupDto } from './dto/join-group.dto';
import {
  RejectGroupPostDto,
  RejectJoinRequestDto,
} from './dto/reject-group-action.dto';
import { RespondGroupInvitationDto } from './dto/respond-group-invitation.dto';
import { UpdateGroupMemberRoleDto } from './dto/update-group-member-role.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { GroupMember } from './entities/group-member.entity';
import { Group } from './entities/group.entity';
import {
  GroupJoinPolicy,
  GroupMemberRole,
  GroupMemberStatus,
  GroupPostApprovalStatus,
  GroupPrivacy,
} from './enums/group.enums';
import type {
  GroupJoinAnswer,
  GroupJoinQuestion,
  GroupRule,
} from './interfaces/group-data.interface';
import type {
  GroupBulkActionResponse,
  GroupDetailResponse,
  GroupJoinRequestResponse,
  GroupMemberResponse,
  GroupMembershipSnapshotResponse,
  GroupMyPostsPayloadResponse,
  GroupSummaryResponse,
  GroupUserSummaryResponse,
  PaginatedGroupJoinRequestsResponse,
  PaginatedGroupMembersResponse,
  PaginatedGroupsResponse,
} from './interfaces/group-response.interface';

const MAX_PINNED_GROUP_POSTS = 3;
const ALLOWED_GROUP_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

function normalizeMime(mimetype: string): string {
  return mimetype.split(';')[0].trim().toLowerCase();
}

function summarizePostExcerpt(content: string): string {
  const normalized = content.replace(/\s+/g, ' ').trim();
  if (!normalized) return 'bài viết đính kèm phương tiện';
  if (normalized.length <= 80) return `"${normalized}"`;
  return `"${normalized.slice(0, 77)}..."`;
}

function mapUserSummary(
  user?: User | null,
  fallbackId?: string,
): GroupUserSummaryResponse {
  return {
    id: user?.id ?? fallbackId ?? '',
    fullName: user?.fullName ?? 'Người dùng Lyora',
    avatarUrl: user?.avatarUrl ?? null,
    avatarViolation: buildAvatarViolation(user ?? undefined),
  };
}

@Injectable()
export class GroupsService {
  private readonly logger = new Logger(GroupsService.name);

  constructor(
    @InjectRepository(Group)
    private readonly groupRepository: Repository<Group>,
    @InjectRepository(GroupMember)
    private readonly groupMemberRepository: Repository<GroupMember>,
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly notificationsService: NotificationsService,
    private readonly postsService: PostsService,
    private readonly cloudinaryService: CloudinaryService,
    @Optional()
    private readonly userBlocksService?: UserBlocksService,
  ) {}

  async uploadGroupImage(
    file: Express.Multer.File | undefined,
  ): Promise<{ url: string; publicId: string }> {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn tệp ảnh để tải lên');
    }
    const mimetype = normalizeMime(file.mimetype || '');
    if (!ALLOWED_GROUP_IMAGE_MIMES.has(mimetype)) {
      throw new BadRequestException(
        'Chỉ hỗ trợ tệp ảnh định dạng JPG, PNG hoặc WEBP',
      );
    }
    const maxSizeMb = getContentLimits().groupImageMaxSizeMb;
    if (exceedsSizeMb(file.size, maxSizeMb)) {
      throw new BadRequestException(`Dung lượng ảnh tối đa là ${maxSizeMb}MB`);
    }
    if (!this.cloudinaryService.isConfigured) {
      throw new ServiceUnavailableException(
        'Dịch vụ lưu trữ ảnh hiện chưa sẵn sàng. Vui lòng thử lại sau.',
      );
    }

    const uploaded = await this.cloudinaryService.uploadStream(
      { ...file, mimetype },
      'lyora/groups',
    );
    return {
      url: uploaded.url,
      publicId: uploaded.publicId,
    };
  }

  async create(
    currentUser: AuthenticatedUser,
    dto: CreateGroupDto,
  ): Promise<GroupDetailResponse> {
    const name = dto.name.trim();
    if (name.length < 3) {
      throw new BadRequestException('Tên hội nhóm tối thiểu 3 ký tự');
    }

    const joinPolicy = dto.joinPolicy ?? GroupJoinPolicy.OPEN;
    const joinQuestions = this.normalizeJoinQuestions(dto.joinQuestions);
    if (
      joinPolicy === GroupJoinPolicy.QUESTIONS_REQUIRED &&
      joinQuestions.length === 0
    ) {
      throw new BadRequestException(
        'Vui lòng thêm ít nhất 1 câu hỏi khi chọn chế độ trả lời câu hỏi xét duyệt',
      );
    }

    const rules = this.normalizeRules(dto.rules);

    const { savedGroup, ownerMembership } = await this.dataSource.transaction(
      async (manager) => {
        const groupRepo = manager.getRepository(Group);
        const memberRepo = manager.getRepository(GroupMember);

        const createdGroup = await groupRepo.save(
          groupRepo.create({
            name,
            description: dto.description?.trim() ?? '',
            avatarUrl: dto.avatarUrl ?? null,
            coverUrl: dto.coverUrl ?? null,
            privacy: dto.privacy ?? GroupPrivacy.PUBLIC,
            joinPolicy,
            requirePostApproval: Boolean(dto.requirePostApproval),
            joinQuestions,
            rules,
            creatorId: currentUser.id,
            membersCount: 1,
            postsCount: 0,
            isLocked: false,
          }),
        );

        const createdMember = await memberRepo.save(
          memberRepo.create({
            groupId: createdGroup.id,
            userId: currentUser.id,
            role: GroupMemberRole.OWNER,
            status: GroupMemberStatus.APPROVED,
            joinedAt: new Date(),
          }),
        );

        return { savedGroup: createdGroup, ownerMembership: createdMember };
      },
    );

    const reloadedGroup = await this.getGroupOrThrow(savedGroup.id);
    return this.mapGroupDetail(reloadedGroup, ownerMembership, 0, 0);
  }

  async findAll(
    currentUser: AuthenticatedUser | undefined,
    query: GroupQueryDto,
  ): Promise<PaginatedGroupsResponse> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const scope = query.scope ?? 'discover';
    const keyword = query.search?.trim();

    const qb = this.groupRepository
      .createQueryBuilder('grp')
      .leftJoinAndSelect('grp.creator', 'creator');

    if (scope === 'joined' || scope === 'managed' || scope === 'invited') {
      if (!currentUser) {
        throw new UnauthorizedException(
          'Vui lòng đăng nhập để xem danh sách hội nhóm cá nhân',
        );
      }

      if (scope === 'joined') {
        qb.innerJoin(
          GroupMember,
          'gm',
          'gm.groupId = grp.id AND gm.userId = :viewerId AND gm.status = :approvedStatus AND gm.deletedAt IS NULL',
          {
            viewerId: currentUser.id,
            approvedStatus: GroupMemberStatus.APPROVED,
          },
        );
      } else if (scope === 'managed') {
        qb.innerJoin(
          GroupMember,
          'gm',
          'gm.groupId = grp.id AND gm.userId = :viewerId AND gm.status = :approvedStatus AND gm.role IN (:...adminRoles) AND gm.deletedAt IS NULL',
          {
            viewerId: currentUser.id,
            approvedStatus: GroupMemberStatus.APPROVED,
            adminRoles: [GroupMemberRole.OWNER, GroupMemberRole.ADMIN],
          },
        );
      } else {
        qb.innerJoin(
          GroupMember,
          'gm',
          'gm.groupId = grp.id AND gm.userId = :viewerId AND gm.status = :invitedStatus AND gm.deletedAt IS NULL',
          {
            viewerId: currentUser.id,
            invitedStatus: GroupMemberStatus.INVITED,
          },
        ).andWhere('grp.isLocked = false');
      }
    } else {
      qb.andWhere('grp.isLocked = false');
    }

    if (query.privacy) {
      qb.andWhere('grp.privacy = :privacy', { privacy: query.privacy });
    }

    if (keyword) {
      const pattern = `%${keyword}%`;
      qb.andWhere(
        new Brackets((searchScope) => {
          searchScope
            .where('grp.name ILIKE :pattern', { pattern })
            .orWhere('grp.description ILIKE :pattern', { pattern });
        }),
      );
    }

    if (query.sortBy === 'recent') {
      qb.orderBy('grp.updatedAt', 'DESC').addOrderBy('grp.createdAt', 'DESC');
    } else {
      qb.orderBy('grp.membersCount', 'DESC').addOrderBy(
        'grp.createdAt',
        'DESC',
      );
    }

    const [groups, totalItems] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const items = await this.hydrateGroupSummaries(groups, currentUser?.id);
    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async findOne(
    currentUser: AuthenticatedUser | undefined,
    groupId: string,
  ): Promise<GroupDetailResponse> {
    const group = await this.getGroupOrThrow(groupId);
    if (!currentUser && group.isLocked) {
      throw new ForbiddenException('Hội nhóm này hiện đang bị tạm khóa.');
    }

    const membership = currentUser
      ? await this.groupMemberRepository.findOne({
          where: { groupId: group.id, userId: currentUser.id },
        })
      : null;

    const isGroupAdmin =
      membership?.status === GroupMemberStatus.APPROVED &&
      (membership.role === GroupMemberRole.OWNER ||
        membership.role === GroupMemberRole.ADMIN);
    const canViewAdminCounts = isGroupAdmin || isAdminRole(currentUser?.role);

    const [inviter, pendingRequestsCount, pendingPostsCount] =
      await Promise.all([
        membership?.invitedById
          ? this.userRepository.findOne({
              where: { id: membership.invitedById },
            })
          : Promise.resolve(null),
        canViewAdminCounts
          ? this.groupMemberRepository.count({
              where: { groupId: group.id, status: GroupMemberStatus.PENDING },
            })
          : Promise.resolve(undefined),
        canViewAdminCounts
          ? this.postRepository.count({
              where: {
                groupId: group.id,
                groupApprovalStatus: GroupPostApprovalStatus.PENDING,
              },
            })
          : Promise.resolve(undefined),
      ]);

    return this.mapGroupDetail(
      group,
      membership,
      pendingRequestsCount,
      pendingPostsCount,
      inviter,
    );
  }

  async update(
    currentUser: AuthenticatedUser,
    groupId: string,
    dto: UpdateGroupDto,
  ): Promise<GroupDetailResponse> {
    const { group, membership } = await this.assertGroupAdmin(
      currentUser,
      groupId,
    );
    this.assertGroupUnlocked(group, currentUser);

    if (dto.name !== undefined) {
      const trimmed = dto.name.trim();
      if (trimmed.length < 3) {
        throw new BadRequestException('Tên hội nhóm tối thiểu 3 ký tự');
      }
      group.name = trimmed;
    }
    if (dto.description !== undefined) {
      group.description = dto.description.trim();
    }
    if (dto.avatarUrl !== undefined) {
      group.avatarUrl = dto.avatarUrl ?? null;
      if (
        group.avatarViolationEvidenceUrl &&
        dto.avatarUrl !== group.avatarViolationEvidenceUrl
      ) {
        group.avatarViolationReason = null;
        group.avatarViolationFlaggedAt = null;
        group.avatarViolationFlaggedById = null;
        group.avatarViolationEvidenceUrl = null;
      }
    }
    if (dto.coverUrl !== undefined) {
      group.coverUrl = dto.coverUrl ?? null;
      if (
        group.coverViolationEvidenceUrl &&
        dto.coverUrl !== group.coverViolationEvidenceUrl
      ) {
        group.coverViolationReason = null;
        group.coverViolationFlaggedAt = null;
        group.coverViolationFlaggedById = null;
        group.coverViolationEvidenceUrl = null;
      }
    }
    if (dto.privacy !== undefined) {
      group.privacy = dto.privacy;
    }
    if (dto.requirePostApproval !== undefined) {
      group.requirePostApproval = dto.requirePostApproval;
    }
    if (dto.joinQuestions !== undefined) {
      group.joinQuestions = this.normalizeJoinQuestions(dto.joinQuestions);
    }
    if (dto.joinPolicy !== undefined) {
      group.joinPolicy = dto.joinPolicy;
    }
    if (
      group.joinPolicy === GroupJoinPolicy.QUESTIONS_REQUIRED &&
      (group.joinQuestions?.length ?? 0) === 0
    ) {
      throw new BadRequestException(
        'Vui lòng thêm ít nhất 1 câu hỏi khi chọn chế độ trả lời câu hỏi xét duyệt',
      );
    }
    if (dto.rules !== undefined) {
      group.rules = this.normalizeRules(dto.rules);
    }

    await this.groupRepository.save(group);
    const [pendingRequestsCount, pendingPostsCount] = await Promise.all([
      this.groupMemberRepository.count({
        where: { groupId: group.id, status: GroupMemberStatus.PENDING },
      }),
      this.postRepository.count({
        where: {
          groupId: group.id,
          groupApprovalStatus: GroupPostApprovalStatus.PENDING,
        },
      }),
    ]);

    const reloaded = await this.getGroupOrThrow(group.id);
    return this.mapGroupDetail(
      reloaded,
      membership,
      pendingRequestsCount,
      pendingPostsCount,
    );
  }

  async remove(currentUser: AuthenticatedUser, groupId: string): Promise<void> {
    const group = await this.getGroupOrThrow(groupId);
    if (!isAdminRole(currentUser.role)) {
      const membership = await this.groupMemberRepository.findOne({
        where: {
          groupId: group.id,
          userId: currentUser.id,
          status: GroupMemberStatus.APPROVED,
        },
      });
      if (!membership || membership.role !== GroupMemberRole.OWNER) {
        throw new ForbiddenException(
          'Chỉ quản trị viên chính mới có thể giải tán hội nhóm này',
        );
      }
    }

    await this.groupRepository.softDelete(group.id);
    await this.postsService.invalidateUserFeedSnapshot(currentUser.id);
  }

  async join(
    currentUser: AuthenticatedUser,
    groupId: string,
    dto: JoinGroupDto,
  ): Promise<GroupDetailResponse> {
    const group = await this.getGroupOrThrow(groupId);
    this.assertGroupUnlocked(group);

    const existing = await this.groupMemberRepository.findOne({
      where: { groupId: group.id, userId: currentUser.id },
    });

    if (existing?.status === GroupMemberStatus.APPROVED) {
      throw new ConflictException('Bạn đã là thành viên của hội nhóm này');
    }
    if (existing?.status === GroupMemberStatus.PENDING) {
      throw new ConflictException(
        'Bạn đã gửi yêu cầu gia nhập và đang chờ xét duyệt',
      );
    }

    let joinAnswers: GroupJoinAnswer[] | null = null;
    if (group.joinPolicy === GroupJoinPolicy.QUESTIONS_REQUIRED) {
      joinAnswers = this.validateAndBuildJoinAnswers(
        group.joinQuestions ?? [],
        dto.answers ?? [],
      );
    }

    const shouldAutoApprove =
      group.joinPolicy === GroupJoinPolicy.OPEN ||
      (existing?.status === GroupMemberStatus.INVITED &&
        (await this.wasInvitedByGroupAdmin(group.id, existing.invitedById)));

    await this.dataSource.transaction(async (manager) => {
      const memberRepo = manager.getRepository(GroupMember);
      const groupRepo = manager.getRepository(Group);

      if (shouldAutoApprove) {
        const nextMember = existing
          ? Object.assign(existing, {
              status: GroupMemberStatus.APPROVED,
              role: GroupMemberRole.MEMBER,
              joinAnswers,
              joinedAt: new Date(),
              reviewedAt: new Date(),
            })
          : memberRepo.create({
              groupId: group.id,
              userId: currentUser.id,
              role: GroupMemberRole.MEMBER,
              status: GroupMemberStatus.APPROVED,
              joinAnswers,
              joinedAt: new Date(),
            });
        const saved = await memberRepo.save(nextMember);
        await groupRepo.increment({ id: group.id }, 'membersCount', 1);
        return saved;
      }

      const pendingMember = existing
        ? Object.assign(existing, {
            status: GroupMemberStatus.PENDING,
            role: GroupMemberRole.MEMBER,
            joinAnswers,
          })
        : memberRepo.create({
            groupId: group.id,
            userId: currentUser.id,
            role: GroupMemberRole.MEMBER,
            status: GroupMemberStatus.PENDING,
            joinAnswers,
          });
      return memberRepo.save(pendingMember);
    });

    if (shouldAutoApprove) {
      await this.postsService.invalidateUserFeedSnapshot(currentUser.id);
    } else {
      await this.notifyGroupAdmins({
        group,
        actorId: currentUser.id,
        type: NotificationType.GROUP_JOIN_REQUEST,
        buildMessage: (actorName) => ({
          title: `${actorName} đã gửi yêu cầu gia nhập nhóm ${group.name}`,
          description:
            group.joinPolicy === GroupJoinPolicy.QUESTIONS_REQUIRED
              ? 'Thành viên đã trả lời câu hỏi xét duyệt. Mở tab Yêu cầu để xem và duyệt.'
              : 'Mở mục Yêu cầu gia nhập để phê duyệt hoặc từ chối.',
        }),
        targetPath: `/groups/${group.id}?tab=requests`,
      });
    }

    return this.findOne(currentUser, group.id);
  }

  async cancelJoinRequest(
    currentUser: AuthenticatedUser,
    groupId: string,
  ): Promise<void> {
    await this.getGroupOrThrow(groupId);
    const existing = await this.groupMemberRepository.findOne({
      where: {
        groupId,
        userId: currentUser.id,
        status: GroupMemberStatus.PENDING,
      },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy yêu cầu gia nhập đang chờ');
    }
    await this.groupMemberRepository.softDelete(existing.id);
  }

  async leave(currentUser: AuthenticatedUser, groupId: string): Promise<void> {
    const group = await this.getGroupOrThrow(groupId);
    const membership = await this.groupMemberRepository.findOne({
      where: {
        groupId: group.id,
        userId: currentUser.id,
        status: GroupMemberStatus.APPROVED,
      },
    });
    if (!membership) {
      throw new BadRequestException('Bạn chưa tham gia hội nhóm này');
    }

    if (membership.role === GroupMemberRole.OWNER) {
      const otherMembersCount = await this.groupMemberRepository.count({
        where: {
          groupId: group.id,
          status: GroupMemberStatus.APPROVED,
          userId: Not(currentUser.id),
        },
      });
      if (otherMembersCount > 0) {
        throw new BadRequestException(
          'Vui lòng chuyển quyền quản trị chính cho thành viên khác trước khi rời nhóm',
        );
      }

      await this.dataSource.transaction(async (manager) => {
        await manager.getRepository(GroupMember).softDelete(membership.id);
        await manager.getRepository(Group).softDelete(group.id);
      });
      await this.postsService.invalidateUserFeedSnapshot(currentUser.id);
      return;
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(GroupMember).softDelete(membership.id);
      await manager
        .getRepository(Group)
        .createQueryBuilder()
        .update(Group)
        .set({ membersCount: () => 'GREATEST("membersCount" - 1, 0)' })
        .where('id = :groupId', { groupId: group.id })
        .execute();
    });
    await this.postsService.invalidateUserFeedSnapshot(currentUser.id);
  }

  async getMembers(
    currentUser: AuthenticatedUser | undefined,
    groupId: string,
    query: GroupMemberQueryDto,
  ): Promise<PaginatedGroupMembersResponse> {
    const group = await this.getGroupOrThrow(groupId);
    if (!currentUser && group.isLocked) {
      throw new ForbiddenException('Hội nhóm này hiện đang bị tạm khóa.');
    }

    if (
      group.privacy === GroupPrivacy.PRIVATE &&
      !isAdminRole(currentUser?.role)
    ) {
      if (!currentUser) {
        throw new ForbiddenException(
          'Đây là nhóm riêng tư. Vui lòng tham gia nhóm để xem danh sách thành viên.',
        );
      }

      const viewerMembership = await this.groupMemberRepository.findOne({
        where: {
          groupId: group.id,
          userId: currentUser.id,
          status: GroupMemberStatus.APPROVED,
        },
      });
      if (!viewerMembership) {
        throw new ForbiddenException(
          'Đây là nhóm riêng tư. Vui lòng tham gia nhóm để xem danh sách thành viên.',
        );
      }
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const keyword = query.search?.trim();

    const qb = this.groupMemberRepository
      .createQueryBuilder('member')
      .leftJoinAndSelect('member.user', 'user')
      .where('member.groupId = :groupId', { groupId: group.id })
      .andWhere('member.status = :approvedStatus', {
        approvedStatus: GroupMemberStatus.APPROVED,
      });

    if (query.role) {
      qb.andWhere('member.role = :role', { role: query.role });
    }
    if (keyword) {
      const pattern = `%${keyword}%`;
      qb.andWhere('user.fullName ILIKE :pattern', { pattern });
    }

    qb.orderBy('member.role', 'ASC')
      .addOrderBy('member.joinedAt', 'ASC')
      .addOrderBy('member.createdAt', 'ASC');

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

  async getJoinRequests(
    currentUser: AuthenticatedUser,
    groupId: string,
    query: GroupMemberQueryDto,
  ): Promise<PaginatedGroupJoinRequestsResponse> {
    await this.assertGroupAdmin(currentUser, groupId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.groupMemberRepository
      .createQueryBuilder('member')
      .leftJoinAndSelect('member.user', 'user')
      .where('member.groupId = :groupId', { groupId })
      .andWhere('member.status = :pendingStatus', {
        pendingStatus: GroupMemberStatus.PENDING,
      });

    const keyword = query.search?.trim();
    if (keyword) {
      qb.andWhere('user.fullName ILIKE :pattern', { pattern: `%${keyword}%` });
    }

    const [requests, totalItems] = await qb
      .orderBy('member.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const items: GroupJoinRequestResponse[] = requests.map((req) => ({
      id: req.id,
      userId: req.userId,
      status: req.status,
      joinAnswers: req.joinAnswers ?? [],
      createdAt: req.createdAt.toISOString(),
      user: mapUserSummary(req.user, req.userId),
    }));

    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async approveJoinRequest(
    currentUser: AuthenticatedUser,
    groupId: string,
    memberId: string,
  ): Promise<GroupMemberResponse> {
    const { group } = await this.assertGroupAdmin(currentUser, groupId);
    this.assertGroupUnlocked(group, currentUser);

    if (!isUUID(memberId, '4')) {
      throw new NotFoundException('Không tìm thấy yêu cầu gia nhập');
    }

    const request = await this.groupMemberRepository.findOne({
      where: {
        id: memberId,
        groupId: group.id,
        status: GroupMemberStatus.PENDING,
      },
    });
    if (!request) {
      throw new NotFoundException('Không tìm thấy yêu cầu gia nhập đang chờ');
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const memberRepo = manager.getRepository(GroupMember);
      const groupRepo = manager.getRepository(Group);

      request.status = GroupMemberStatus.APPROVED;
      request.role = GroupMemberRole.MEMBER;
      request.joinedAt = new Date();
      request.reviewedById = currentUser.id;
      request.reviewedAt = new Date();
      const updated = await memberRepo.save(request);

      await groupRepo.increment({ id: group.id }, 'membersCount', 1);
      return updated;
    });

    await this.postsService.invalidateUserFeedSnapshot(request.userId);
    await this.sendDirectGroupNotice({
      recipientId: request.userId,
      actorId: currentUser.id,
      type: NotificationType.GROUP_JOIN_APPROVED,
      title: `Yêu cầu gia nhập nhóm ${group.name} đã được phê duyệt`,
      description:
        'Bạn hiện đã là thành viên chính thức và có thể đăng bài thảo luận.',
      targetPath: `/groups/${group.id}`,
    });

    return {
      id: saved.id,
      userId: saved.userId,
      role: saved.role,
      status: saved.status,
      joinedAt: saved.joinedAt ? saved.joinedAt.toISOString() : null,
      user: mapUserSummary(saved.user, saved.userId),
    };
  }

  async rejectJoinRequest(
    currentUser: AuthenticatedUser,
    groupId: string,
    memberId: string,
    dto?: RejectJoinRequestDto,
  ): Promise<void> {
    const { group } = await this.assertGroupAdmin(currentUser, groupId);
    if (!isUUID(memberId, '4')) {
      throw new NotFoundException('Không tìm thấy yêu cầu gia nhập');
    }

    const request = await this.groupMemberRepository.findOne({
      where: {
        id: memberId,
        groupId: group.id,
        status: GroupMemberStatus.PENDING,
      },
    });
    if (!request) {
      throw new NotFoundException('Không tìm thấy yêu cầu gia nhập đang chờ');
    }

    await this.groupMemberRepository.softDelete(request.id);

    const trimmedReason = dto?.reason?.trim();
    await this.sendDirectGroupNotice({
      recipientId: request.userId,
      actorId: currentUser.id,
      type: NotificationType.GROUP_JOIN_REJECTED,
      title: `Yêu cầu gia nhập nhóm ${group.name} chưa được chấp nhận`,
      description: trimmedReason
        ? `Lý do: ${trimmedReason}`
        : 'Quản trị viên nhóm đã từ chối yêu cầu gia nhập của bạn.',
      targetPath: `/groups/${group.id}`,
    });
  }

  async approveAllJoinRequests(
    currentUser: AuthenticatedUser,
    groupId: string,
  ): Promise<GroupBulkActionResponse> {
    const { group } = await this.assertGroupAdmin(currentUser, groupId);
    this.assertGroupUnlocked(group, currentUser);

    const pendingRequests = await this.groupMemberRepository.find({
      where: {
        groupId: group.id,
        status: GroupMemberStatus.PENDING,
      },
    });
    if (pendingRequests.length === 0) {
      return { processedCount: 0 };
    }

    const requestIds = pendingRequests.map((req) => req.id);
    const now = new Date();

    await this.dataSource.transaction(async (manager) => {
      const memberRepo = manager.getRepository(GroupMember);
      const groupRepo = manager.getRepository(Group);

      await memberRepo.update(
        { id: In(requestIds) },
        {
          status: GroupMemberStatus.APPROVED,
          role: GroupMemberRole.MEMBER,
          joinedAt: now,
          reviewedById: currentUser.id,
          reviewedAt: now,
        },
      );
      await groupRepo.increment(
        { id: group.id },
        'membersCount',
        pendingRequests.length,
      );
    });

    await Promise.all([
      ...pendingRequests.map((req) =>
        this.postsService.invalidateUserFeedSnapshot(req.userId),
      ),
      ...pendingRequests.map((req) =>
        this.sendDirectGroupNotice({
          recipientId: req.userId,
          actorId: currentUser.id,
          type: NotificationType.GROUP_JOIN_APPROVED,
          title: `Yêu cầu gia nhập nhóm ${group.name} đã được phê duyệt`,
          description:
            'Bạn hiện đã là thành viên chính thức và có thể đăng bài thảo luận.',
          targetPath: `/groups/${group.id}`,
        }),
      ),
    ]);

    return { processedCount: pendingRequests.length };
  }

  async rejectAllJoinRequests(
    currentUser: AuthenticatedUser,
    groupId: string,
    dto?: RejectJoinRequestDto,
  ): Promise<GroupBulkActionResponse> {
    const { group } = await this.assertGroupAdmin(currentUser, groupId);

    const pendingRequests = await this.groupMemberRepository.find({
      where: {
        groupId: group.id,
        status: GroupMemberStatus.PENDING,
      },
    });
    if (pendingRequests.length === 0) {
      return { processedCount: 0 };
    }

    const requestIds = pendingRequests.map((req) => req.id);
    await this.groupMemberRepository.softDelete(requestIds);

    const trimmedReason = dto?.reason?.trim();
    await Promise.all(
      pendingRequests.map((req) =>
        this.sendDirectGroupNotice({
          recipientId: req.userId,
          actorId: currentUser.id,
          type: NotificationType.GROUP_JOIN_REJECTED,
          title: `Yêu cầu gia nhập nhóm ${group.name} chưa được chấp nhận`,
          description: trimmedReason
            ? `Lý do: ${trimmedReason}`
            : 'Quản trị viên nhóm đã từ chối yêu cầu gia nhập của bạn.',
          targetPath: `/groups/${group.id}`,
        }),
      ),
    );

    return { processedCount: pendingRequests.length };
  }

  async updateMemberRole(
    currentUser: AuthenticatedUser,
    groupId: string,
    targetUserId: string,
    dto: UpdateGroupMemberRoleDto,
  ): Promise<GroupMemberResponse> {
    const group = await this.getGroupOrThrow(groupId);
    this.assertGroupUnlocked(group, currentUser);

    if (!isUUID(targetUserId, '4')) {
      throw new NotFoundException('Không tìm thấy thành viên trong nhóm');
    }

    const isSystemAdmin = isAdminRole(currentUser.role);
    const actorMembership = await this.groupMemberRepository.findOne({
      where: {
        groupId: group.id,
        userId: currentUser.id,
        status: GroupMemberStatus.APPROVED,
      },
    });
    if (
      !isSystemAdmin &&
      (!actorMembership || actorMembership.role !== GroupMemberRole.OWNER)
    ) {
      throw new ForbiddenException(
        'Chỉ quản trị viên chính mới có thể thay đổi vai trò thành viên',
      );
    }

    if (
      targetUserId === currentUser.id &&
      (!isSystemAdmin || actorMembership?.role === GroupMemberRole.OWNER)
    ) {
      throw new BadRequestException(
        'Không thể tự thay đổi vai trò quản trị viên chính của chính mình',
      );
    }

    const targetMembership = await this.groupMemberRepository.findOne({
      where: {
        groupId: group.id,
        userId: targetUserId,
        status: GroupMemberStatus.APPROVED,
      },
    });
    if (!targetMembership) {
      throw new NotFoundException('Không tìm thấy thành viên trong nhóm');
    }

    if (
      dto.role === GroupMemberRole.OWNER &&
      targetMembership.role === GroupMemberRole.OWNER
    ) {
      return {
        id: targetMembership.id,
        userId: targetMembership.userId,
        role: targetMembership.role,
        status: targetMembership.status,
        joinedAt: targetMembership.joinedAt
          ? targetMembership.joinedAt.toISOString()
          : null,
        user: mapUserSummary(targetMembership.user, targetMembership.userId),
      };
    }

    const targetUser = targetMembership.user;
    const saved = await this.dataSource.transaction(async (manager) => {
      const memberRepo = manager.getRepository(GroupMember);
      if (dto.role === GroupMemberRole.OWNER) {
        if (actorMembership?.role === GroupMemberRole.OWNER) {
          actorMembership.role = GroupMemberRole.ADMIN;
          await memberRepo.save(actorMembership);
        } else {
          const currentOwner = await memberRepo.findOne({
            where: {
              groupId: group.id,
              status: GroupMemberStatus.APPROVED,
              role: GroupMemberRole.OWNER,
            },
          });
          if (currentOwner && currentOwner.id !== targetMembership.id) {
            currentOwner.role = GroupMemberRole.ADMIN;
            await memberRepo.save(currentOwner);
          }
        }
      }
      targetMembership.role = dto.role;
      return memberRepo.save(targetMembership);
    });

    const roleLabel =
      dto.role === GroupMemberRole.OWNER
        ? 'Quản trị viên chính'
        : dto.role === GroupMemberRole.ADMIN
          ? 'Quản trị viên'
          : 'Thành viên';

    await this.sendDirectGroupNotice({
      recipientId: targetUserId,
      actorId: currentUser.id,
      type: NotificationType.GROUP_ROLE_UPDATED,
      title: `Vai trò của bạn trong nhóm ${group.name} đã được cập nhật`,
      description: `Bạn hiện giữ vai trò: ${roleLabel}.`,
      targetPath: `/groups/${group.id}`,
    });

    return {
      id: saved.id,
      userId: saved.userId,
      role: saved.role,
      status: saved.status,
      joinedAt: saved.joinedAt ? saved.joinedAt.toISOString() : null,
      user: mapUserSummary(saved.user ?? targetUser, saved.userId),
    };
  }

  async removeMember(
    currentUser: AuthenticatedUser,
    groupId: string,
    targetUserId: string,
  ): Promise<void> {
    const {
      group,
      membership: actorMembership,
      isSystemAdmin,
    } = await this.assertGroupAdmin(currentUser, groupId);
    if (!isUUID(targetUserId, '4')) {
      throw new NotFoundException('Không tìm thấy thành viên trong nhóm');
    }
    if (targetUserId === currentUser.id) {
      throw new BadRequestException(
        'Vui lòng dùng chức năng Rời nhóm để tự rời khỏi hội nhóm',
      );
    }

    const targetMembership = await this.groupMemberRepository.findOne({
      where: {
        groupId: group.id,
        userId: targetUserId,
        status: GroupMemberStatus.APPROVED,
      },
    });
    if (!targetMembership) {
      throw new NotFoundException('Không tìm thấy thành viên trong nhóm');
    }
    if (targetMembership.role === GroupMemberRole.OWNER) {
      throw new ForbiddenException(
        'Vui lòng chuyển quyền quản trị viên chính cho thành viên khác trước khi xóa khỏi nhóm',
      );
    }
    if (
      targetMembership.role === GroupMemberRole.ADMIN &&
      !isSystemAdmin &&
      actorMembership?.role !== GroupMemberRole.OWNER
    ) {
      throw new ForbiddenException(
        'Chỉ quản trị viên chính mới có quyền xóa quản trị viên khác',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(GroupMember).softDelete(targetMembership.id);
      await manager
        .getRepository(Group)
        .createQueryBuilder()
        .update(Group)
        .set({ membersCount: () => 'GREATEST("membersCount" - 1, 0)' })
        .where('id = :groupId', { groupId: group.id })
        .execute();
    });

    await this.postsService.invalidateUserFeedSnapshot(targetUserId);
    await this.sendDirectGroupNotice({
      recipientId: targetUserId,
      actorId: currentUser.id,
      type: NotificationType.GROUP_MEMBER_REMOVED,
      title: `Bạn đã được xóa khỏi nhóm ${group.name}`,
      description: 'Quản trị viên nhóm đã cập nhật danh sách thành viên.',
      targetPath: '/groups',
    });
  }

  async inviteFriends(
    currentUser: AuthenticatedUser,
    groupId: string,
    dto: InviteGroupMembersDto,
  ): Promise<{ invitedCount: number }> {
    const group = await this.getGroupOrThrow(groupId);
    this.assertGroupUnlocked(group);

    const actorMembership = await this.groupMemberRepository.findOne({
      where: {
        groupId: group.id,
        userId: currentUser.id,
        status: GroupMemberStatus.APPROVED,
      },
    });
    if (!actorMembership) {
      throw new ForbiddenException(
        'Bạn cần là thành viên của nhóm để mời người khác tham gia',
      );
    }

    const candidateIds = [...new Set(dto.userIds)].filter(
      (id) => id !== currentUser.id,
    );
    if (candidateIds.length === 0) {
      return { invitedCount: 0 };
    }

    const [validUsers, existingMemberships, actor, blockMap] =
      await Promise.all([
        this.userRepository.find({
          where: { id: In(candidateIds), isActive: true },
          select: { id: true, fullName: true },
        }),
        this.groupMemberRepository.find({
          where: { groupId: group.id, userId: In(candidateIds) },
          select: { userId: true, status: true },
        }),
        this.userRepository.findOne({
          where: { id: currentUser.id },
          select: { id: true, fullName: true },
        }),
        this.userBlocksService
          ? this.userBlocksService.getBlockMapForPartners(
              currentUser.id,
              candidateIds,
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

    const existingUserSet = new Set(existingMemberships.map((m) => m.userId));
    const toInvite = validUsers.filter(
      (u) => !existingUserSet.has(u.id) && !blockMap.get(u.id)?.isAnyBlocked,
    );
    if (toInvite.length === 0) {
      return { invitedCount: 0 };
    }

    await this.groupMemberRepository.save(
      toInvite.map((u) =>
        this.groupMemberRepository.create({
          groupId: group.id,
          userId: u.id,
          role: GroupMemberRole.MEMBER,
          status: GroupMemberStatus.INVITED,
          invitedById: currentUser.id,
        }),
      ),
    );

    const actorName = actor?.fullName?.trim() || 'Thành viên Lyora';
    await Promise.all(
      toInvite.map((u) =>
        this.sendDirectGroupNotice({
          recipientId: u.id,
          actorId: currentUser.id,
          type: NotificationType.GROUP_INVITATION,
          title: `${actorName} đã mời bạn tham gia nhóm ${group.name}`,
          description: 'Mở trang hội nhóm để chấp nhận hoặc từ chối lời mời.',
          targetPath: `/groups/${group.id}`,
        }),
      ),
    );

    return { invitedCount: toInvite.length };
  }

  async respondInvitation(
    currentUser: AuthenticatedUser,
    groupId: string,
    dto: RespondGroupInvitationDto,
  ): Promise<GroupDetailResponse | null> {
    const group = await this.getGroupOrThrow(groupId);
    const invitation = await this.groupMemberRepository.findOne({
      where: {
        groupId: group.id,
        userId: currentUser.id,
        status: GroupMemberStatus.INVITED,
      },
    });
    if (!invitation) {
      throw new NotFoundException('Không tìm thấy lời mời tham gia hội nhóm');
    }

    if (dto.action === 'DECLINE') {
      await this.groupMemberRepository.softDelete(invitation.id);
      return null;
    }

    this.assertGroupUnlocked(group);

    const invitedByAdmin = await this.wasInvitedByGroupAdmin(
      group.id,
      invitation.invitedById,
    );
    const approveImmediately =
      group.joinPolicy === GroupJoinPolicy.OPEN || invitedByAdmin;

    await this.dataSource.transaction(async (manager) => {
      const memberRepo = manager.getRepository(GroupMember);
      const groupRepo = manager.getRepository(Group);

      if (approveImmediately) {
        invitation.status = GroupMemberStatus.APPROVED;
        invitation.joinedAt = new Date();
        await memberRepo.save(invitation);
        await groupRepo.increment({ id: group.id }, 'membersCount', 1);
      } else {
        invitation.status = GroupMemberStatus.PENDING;
        await memberRepo.save(invitation);
      }
    });

    if (approveImmediately) {
      await this.postsService.invalidateUserFeedSnapshot(currentUser.id);
    } else {
      await this.notifyGroupAdmins({
        group,
        actorId: currentUser.id,
        type: NotificationType.GROUP_JOIN_REQUEST,
        buildMessage: (actorName) => ({
          title: `${actorName} đã xác nhận lời mời và chờ duyệt vào nhóm ${group.name}`,
          description: 'Mở tab Yêu cầu gia nhập để phê duyệt thành viên.',
        }),
        targetPath: `/groups/${group.id}?tab=requests`,
      });
    }

    return this.findOne(currentUser, group.id);
  }

  async getPendingPosts(
    currentUser: AuthenticatedUser,
    groupId: string,
    query: GroupMemberQueryDto,
  ): Promise<{ items: PostResponse[]; meta: PaginationMetaDto }> {
    await this.assertGroupAdmin(currentUser, groupId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const [posts, totalItems] = await this.postRepository.findAndCount({
      where: {
        groupId,
        groupApprovalStatus: GroupPostApprovalStatus.PENDING,
      },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const items = await this.postsService.hydratePostsForViewer(
      posts,
      currentUser,
    );
    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async approvePost(
    currentUser: AuthenticatedUser,
    groupId: string,
    postId: string,
  ): Promise<PostResponse> {
    const { group } = await this.assertGroupAdmin(currentUser, groupId);
    this.assertGroupUnlocked(group, currentUser);

    if (!isUUID(postId, '4')) {
      throw new NotFoundException('Không tìm thấy bài viết chờ duyệt');
    }

    const post = await this.postRepository.findOne({
      where: {
        id: postId,
        groupId: group.id,
        groupApprovalStatus: GroupPostApprovalStatus.PENDING,
      },
    });
    if (!post) {
      throw new NotFoundException('Không tìm thấy bài viết đang chờ duyệt');
    }

    await this.dataSource.transaction(async (manager) => {
      const postRepo = manager.getRepository(Post);
      const groupRepo = manager.getRepository(Group);

      await postRepo.update(post.id, {
        groupApprovalStatus: GroupPostApprovalStatus.APPROVED,
        groupReviewedById: currentUser.id,
        groupReviewedAt: new Date(),
        groupRejectionReason: null,
      });
      await groupRepo.increment({ id: group.id }, 'postsCount', 1);
    });

    await this.postsService.invalidateUserFeedSnapshot(post.authorId);

    if (post.authorId !== currentUser.id) {
      await this.sendDirectGroupNotice({
        recipientId: post.authorId,
        actorId: currentUser.id,
        type: NotificationType.GROUP_POST_APPROVED,
        title: `Bài viết của bạn trong nhóm ${group.name} đã được duyệt`,
        description: `Nội dung: ${summarizePostExcerpt(post.content)}`,
        targetPath: `/groups/${group.id}`,
      });
    }

    const refreshed = await this.postRepository.findOne({
      where: { id: post.id },
    });
    const [response] = await this.postsService.hydratePostsForViewer(
      refreshed ? [refreshed] : [post],
      currentUser,
    );
    return response;
  }

  async rejectPost(
    currentUser: AuthenticatedUser,
    groupId: string,
    postId: string,
    dto: RejectGroupPostDto,
  ): Promise<void> {
    const { group } = await this.assertGroupAdmin(currentUser, groupId);

    if (!isUUID(postId, '4')) {
      throw new NotFoundException('Không tìm thấy bài viết chờ duyệt');
    }

    const post = await this.postRepository.findOne({
      where: {
        id: postId,
        groupId: group.id,
        groupApprovalStatus: GroupPostApprovalStatus.PENDING,
      },
    });
    if (!post) {
      throw new NotFoundException('Không tìm thấy bài viết đang chờ duyệt');
    }

    const reason = dto.reason.trim();
    await this.dataSource.transaction(async (manager) => {
      const postRepo = manager.getRepository(Post);
      await postRepo.update(post.id, {
        groupApprovalStatus: GroupPostApprovalStatus.REJECTED,
        groupRejectionReason: reason,
        groupReviewedById: currentUser.id,
        groupReviewedAt: new Date(),
      });
    });

    await this.postsService.invalidateUserFeedSnapshot(post.authorId);

    if (post.authorId !== currentUser.id) {
      await this.sendDirectGroupNotice({
        recipientId: post.authorId,
        actorId: currentUser.id,
        type: NotificationType.GROUP_POST_REJECTED,
        title: `Bài viết của bạn trong nhóm ${group.name} đã bị từ chối`,
        description: `Lý do: ${reason}`,
        targetPath: `/post/${post.id}`,
      });
    }
  }

  async approveAllPendingPosts(
    currentUser: AuthenticatedUser,
    groupId: string,
  ): Promise<GroupBulkActionResponse> {
    const { group } = await this.assertGroupAdmin(currentUser, groupId);
    this.assertGroupUnlocked(group, currentUser);

    const pendingPosts = await this.postRepository.find({
      where: {
        groupId: group.id,
        groupApprovalStatus: GroupPostApprovalStatus.PENDING,
      },
    });
    if (pendingPosts.length === 0) {
      return { processedCount: 0 };
    }

    const postIds = pendingPosts.map((post) => post.id);
    const now = new Date();

    await this.dataSource.transaction(async (manager) => {
      const postRepo = manager.getRepository(Post);
      const groupRepo = manager.getRepository(Group);

      await postRepo.update(
        { id: In(postIds) },
        {
          groupApprovalStatus: GroupPostApprovalStatus.APPROVED,
          groupReviewedById: currentUser.id,
          groupReviewedAt: now,
          groupRejectionReason: null,
        },
      );
      await groupRepo.increment(
        { id: group.id },
        'postsCount',
        pendingPosts.length,
      );
    });

    const uniqueAuthors = [...new Set(pendingPosts.map((p) => p.authorId))];
    await Promise.all([
      ...uniqueAuthors.map((authorId) =>
        this.postsService.invalidateUserFeedSnapshot(authorId),
      ),
      ...pendingPosts
        .filter((post) => post.authorId !== currentUser.id)
        .map((post) =>
          this.sendDirectGroupNotice({
            recipientId: post.authorId,
            actorId: currentUser.id,
            type: NotificationType.GROUP_POST_APPROVED,
            title: `Bài viết của bạn trong nhóm ${group.name} đã được duyệt`,
            description: `Nội dung: ${summarizePostExcerpt(post.content)}`,
            targetPath: `/groups/${group.id}`,
          }),
        ),
    ]);

    return { processedCount: pendingPosts.length };
  }

  async rejectAllPendingPosts(
    currentUser: AuthenticatedUser,
    groupId: string,
    dto: RejectGroupPostDto,
  ): Promise<GroupBulkActionResponse> {
    const { group } = await this.assertGroupAdmin(currentUser, groupId);

    const pendingPosts = await this.postRepository.find({
      where: {
        groupId: group.id,
        groupApprovalStatus: GroupPostApprovalStatus.PENDING,
      },
    });
    if (pendingPosts.length === 0) {
      return { processedCount: 0 };
    }

    const postIds = pendingPosts.map((post) => post.id);
    const reason = dto.reason.trim();
    const now = new Date();

    await this.dataSource.transaction(async (manager) => {
      const postRepo = manager.getRepository(Post);
      await postRepo.update(
        { id: In(postIds) },
        {
          groupApprovalStatus: GroupPostApprovalStatus.REJECTED,
          groupRejectionReason: reason,
          groupReviewedById: currentUser.id,
          groupReviewedAt: now,
        },
      );
    });

    const uniqueAuthors = [...new Set(pendingPosts.map((p) => p.authorId))];
    await Promise.all([
      ...uniqueAuthors.map((authorId) =>
        this.postsService.invalidateUserFeedSnapshot(authorId),
      ),
      ...pendingPosts
        .filter((post) => post.authorId !== currentUser.id)
        .map((post) =>
          this.sendDirectGroupNotice({
            recipientId: post.authorId,
            actorId: currentUser.id,
            type: NotificationType.GROUP_POST_REJECTED,
            title: `Bài viết của bạn trong nhóm ${group.name} đã bị từ chối`,
            description: `Lý do: ${reason}`,
            targetPath: `/post/${post.id}`,
          }),
        ),
    ]);

    return { processedCount: pendingPosts.length };
  }

  async getMyPosts(
    currentUser: AuthenticatedUser,
    groupId: string,
    query: GroupMyPostsQueryDto,
  ): Promise<GroupMyPostsPayloadResponse> {
    const group = await this.getGroupOrThrow(groupId);
    const membership = await this.groupMemberRepository.findOne({
      where: {
        groupId: group.id,
        userId: currentUser.id,
        status: GroupMemberStatus.APPROVED,
      },
    });
    if (!membership) {
      throw new ForbiddenException(
        'Bạn cần là thành viên của hội nhóm để xem thông tin cá nhân trong nhóm',
      );
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const status = query.status ?? 'published';

    const listQb = this.postRepository
      .createQueryBuilder('post')
      .leftJoinAndSelect('post.author', 'author')
      .where('post.groupId = :groupId', { groupId: group.id })
      .andWhere('post.authorId = :authorId', { authorId: currentUser.id });

    if (status === 'rejected') {
      listQb
        .andWhere('post.groupApprovalStatus = :rejectedStatus', {
          rejectedStatus: GroupPostApprovalStatus.REJECTED,
        })
        .orderBy('post.groupReviewedAt', 'DESC', 'NULLS LAST')
        .addOrderBy('post.createdAt', 'DESC');
    } else {
      listQb
        .andWhere('post.groupApprovalStatus IN (:...publishedStatuses)', {
          publishedStatuses: [
            GroupPostApprovalStatus.APPROVED,
            GroupPostApprovalStatus.PENDING,
          ],
        })
        .orderBy('post.createdAt', 'DESC');
    }

    const [[posts, totalItems], publishedCount, pendingCount, rejectedCount] =
      await Promise.all([
        listQb
          .skip((page - 1) * limit)
          .take(limit)
          .getManyAndCount(),
        this.postRepository.count({
          where: {
            groupId: group.id,
            authorId: currentUser.id,
            groupApprovalStatus: GroupPostApprovalStatus.APPROVED,
          },
        }),
        this.postRepository.count({
          where: {
            groupId: group.id,
            authorId: currentUser.id,
            groupApprovalStatus: GroupPostApprovalStatus.PENDING,
          },
        }),
        this.postRepository.count({
          where: {
            groupId: group.id,
            authorId: currentUser.id,
            groupApprovalStatus: GroupPostApprovalStatus.REJECTED,
          },
        }),
      ]);

    const items = await this.postsService.hydratePostsForViewer(
      posts,
      currentUser,
    );

    const joinedAtDate = membership.joinedAt ?? membership.createdAt ?? null;
    return {
      posts: items,
      pagination: new PaginationMetaDto(page, limit, totalItems),
      summary: {
        joinedAt: joinedAtDate ? joinedAtDate.toISOString() : null,
        role: membership.role,
        publishedCount,
        pendingCount,
        rejectedCount,
      },
    };
  }

  async pinPost(
    currentUser: AuthenticatedUser,
    groupId: string,
    postId: string,
  ): Promise<PostResponse> {
    const { group } = await this.assertGroupAdmin(currentUser, groupId);
    this.assertGroupUnlocked(group, currentUser);

    if (!isUUID(postId, '4')) {
      throw new NotFoundException('Không tìm thấy bài viết trong nhóm');
    }

    const post = await this.postRepository.findOne({
      where: {
        id: postId,
        groupId: group.id,
        groupApprovalStatus: GroupPostApprovalStatus.APPROVED,
      },
    });
    if (!post) {
      throw new NotFoundException(
        'Chỉ có thể ghim bài viết đã được duyệt trong nhóm',
      );
    }

    if (!post.groupPinnedAt) {
      const pinnedCount = await this.postRepository.count({
        where: {
          groupId: group.id,
          groupApprovalStatus: GroupPostApprovalStatus.APPROVED,
          groupPinnedAt: Not(IsNull()),
        },
      });
      if (pinnedCount >= MAX_PINNED_GROUP_POSTS) {
        throw new BadRequestException(
          `Mỗi hội nhóm chỉ có thể ghim tối đa ${MAX_PINNED_GROUP_POSTS} bài viết`,
        );
      }

      post.groupPinnedAt = new Date();
      await this.postRepository.save(post);
    }

    const [response] = await this.postsService.hydratePostsForViewer(
      [post],
      currentUser,
    );
    return response;
  }

  async unpinPost(
    currentUser: AuthenticatedUser,
    groupId: string,
    postId: string,
  ): Promise<PostResponse> {
    await this.assertGroupAdmin(currentUser, groupId);
    if (!isUUID(postId, '4')) {
      throw new NotFoundException('Không tìm thấy bài viết trong nhóm');
    }

    const post = await this.postRepository.findOne({
      where: { id: postId, groupId },
    });
    if (!post) {
      throw new NotFoundException('Không tìm thấy bài viết trong nhóm');
    }

    post.groupPinnedAt = null;
    await this.postRepository.save(post);
    const [response] = await this.postsService.hydratePostsForViewer(
      [post],
      currentUser,
    );
    return response;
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

  private assertGroupUnlocked(
    group: Group,
    currentUser?: AuthenticatedUser,
  ): void {
    if (isAdminRole(currentUser?.role)) {
      return;
    }
    if (group.isLocked) {
      throw new ForbiddenException(
        group.lockedReason
          ? `Hội nhóm đang bị tạm khóa (${group.lockedReason})`
          : 'Hội nhóm hiện đang bị tạm khóa bởi quản trị viên hệ thống',
      );
    }
  }

  private async assertGroupAdmin(
    currentUser: AuthenticatedUser,
    groupId: string,
  ): Promise<{
    group: Group;
    membership: GroupMember | null;
    isSystemAdmin: boolean;
  }> {
    const group = await this.getGroupOrThrow(groupId);
    const membership = await this.groupMemberRepository.findOne({
      where: {
        groupId: group.id,
        userId: currentUser.id,
        status: GroupMemberStatus.APPROVED,
      },
    });
    if (isAdminRole(currentUser.role)) {
      return {
        group,
        membership: membership ?? null,
        isSystemAdmin: true,
      };
    }
    if (
      !membership ||
      (membership.role !== GroupMemberRole.OWNER &&
        membership.role !== GroupMemberRole.ADMIN)
    ) {
      throw new ForbiddenException(
        'Chỉ quản trị viên của hội nhóm mới có quyền thực hiện thao tác này',
      );
    }
    return { group, membership, isSystemAdmin: false };
  }

  private async wasInvitedByGroupAdmin(
    groupId: string,
    invitedById?: string | null,
  ): Promise<boolean> {
    if (!invitedById) return false;
    const inviter = await this.groupMemberRepository.findOne({
      where: {
        groupId,
        userId: invitedById,
        status: GroupMemberStatus.APPROVED,
      },
    });
    return Boolean(
      inviter &&
      (inviter.role === GroupMemberRole.OWNER ||
        inviter.role === GroupMemberRole.ADMIN),
    );
  }

  private normalizeJoinQuestions(
    raw?: GroupJoinQuestionDto[],
  ): GroupJoinQuestion[] {
    if (!raw || raw.length === 0) return [];
    return raw
      .map((item) => ({
        id: item.id?.trim() || randomUUID(),
        question: item.question.trim(),
        required: item.required ?? true,
      }))
      .filter((item) => item.question.length >= 3)
      .slice(0, 3);
  }

  private normalizeRules(raw?: GroupRuleDto[]): GroupRule[] {
    if (!raw || raw.length === 0) return [];
    return raw
      .map((item) => ({
        id: item.id?.trim() || randomUUID(),
        title: item.title.trim(),
        description: item.description?.trim() ?? '',
      }))
      .filter((item) => item.title.length >= 2)
      .slice(0, 5);
  }

  private validateAndBuildJoinAnswers(
    questions: GroupJoinQuestion[],
    rawAnswers: Array<{ questionId: string; answer: string }>,
  ): GroupJoinAnswer[] {
    const answerByQuestionId = new Map(
      rawAnswers.map((item) => [item.questionId, item.answer.trim()]),
    );
    const result: GroupJoinAnswer[] = [];

    for (const q of questions) {
      const answer = answerByQuestionId.get(q.id) ?? '';
      if (q.required && answer.length === 0) {
        throw new BadRequestException(
          `Vui lòng trả lời câu hỏi bắt buộc: "${q.question}"`,
        );
      }
      if (answer.length > 0) {
        result.push({
          questionId: q.id,
          question: q.question,
          answer,
        });
      }
    }
    return result;
  }

  private async hydrateGroupSummaries(
    groups: Group[],
    viewerId?: string,
  ): Promise<GroupSummaryResponse[]> {
    if (groups.length === 0) return [];
    if (!viewerId) {
      return groups.map((group) => this.mapGroupSummary(group, null));
    }
    const groupIds = groups.map((g) => g.id);
    const memberships = await this.groupMemberRepository.find({
      where: { groupId: In(groupIds), userId: viewerId },
    });
    const membershipByGroupId = new Map(memberships.map((m) => [m.groupId, m]));

    const inviterIds = [
      ...new Set(
        memberships
          .map((m) => m.invitedById)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const inviters =
      inviterIds.length > 0
        ? await this.userRepository.find({ where: { id: In(inviterIds) } })
        : [];
    const inviterMap = new Map(inviters.map((u) => [u.id, u]));

    const adminGroupIds = memberships
      .filter(
        (m) =>
          m.status === GroupMemberStatus.APPROVED &&
          (m.role === GroupMemberRole.OWNER ||
            m.role === GroupMemberRole.ADMIN),
      )
      .map((m) => m.groupId);

    const [pendingReqRows, pendingPostRows] =
      adminGroupIds.length > 0
        ? await Promise.all([
            this.groupMemberRepository
              .createQueryBuilder('gm')
              .select('gm."groupId"', 'groupId')
              .addSelect('COUNT(gm.id)', 'count')
              .where('gm."groupId" IN (:...adminGroupIds)', { adminGroupIds })
              .andWhere('gm.status = :pendingStatus', {
                pendingStatus: GroupMemberStatus.PENDING,
              })
              .groupBy('gm."groupId"')
              .getRawMany<{ groupId: string; count: string }>(),
            this.postRepository
              .createQueryBuilder('post')
              .select('post."groupId"', 'groupId')
              .addSelect('COUNT(post.id)', 'count')
              .where('post."groupId" IN (:...adminGroupIds)', { adminGroupIds })
              .andWhere('post."groupApprovalStatus" = :pendingStatus', {
                pendingStatus: GroupPostApprovalStatus.PENDING,
              })
              .groupBy('post."groupId"')
              .getRawMany<{ groupId: string; count: string }>(),
          ])
        : [[], []];

    const pendingReqMap = new Map(
      pendingReqRows.map((r) => [r.groupId, Number(r.count) || 0]),
    );
    const pendingPostMap = new Map(
      pendingPostRows.map((r) => [r.groupId, Number(r.count) || 0]),
    );

    return groups.map((group) => {
      const mem = membershipByGroupId.get(group.id) ?? null;
      const isAdmin =
        mem?.status === GroupMemberStatus.APPROVED &&
        (mem.role === GroupMemberRole.OWNER ||
          mem.role === GroupMemberRole.ADMIN);
      const inviter = mem?.invitedById
        ? (inviterMap.get(mem.invitedById) ?? null)
        : null;
      return this.mapGroupSummary(
        group,
        mem,
        isAdmin ? (pendingReqMap.get(group.id) ?? 0) : undefined,
        isAdmin ? (pendingPostMap.get(group.id) ?? 0) : undefined,
        inviter,
      );
    });
  }

  private mapMembershipSnapshot(
    membership: GroupMember | null,
    inviter?: User | null,
  ): GroupMembershipSnapshotResponse | null {
    if (!membership) return null;
    return {
      id: membership.id,
      role: membership.role,
      status: membership.status,
      joinedAt: membership.joinedAt ? membership.joinedAt.toISOString() : null,
      invitedBy: membership.invitedById
        ? mapUserSummary(inviter, membership.invitedById)
        : null,
    };
  }

  private mapGroupSummary(
    group: Group,
    membership: GroupMember | null,
    pendingRequestsCount?: number,
    pendingPostsCount?: number,
    inviter?: User | null,
  ): GroupSummaryResponse {
    return {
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
      isLocked: group.isLocked,
      lockedReason: group.lockedReason ?? null,
      isViolationFlagged: Boolean(group.isViolationFlagged),
      violationReason: group.violationReason ?? null,
      violationFlaggedAt: group.violationFlaggedAt
        ? group.violationFlaggedAt.toISOString()
        : null,
      avatarViolation: buildAvatarViolation(group),
      coverViolation: buildCoverViolation(group),
      creator: mapUserSummary(group.creator, group.creatorId),
      myMembership: this.mapMembershipSnapshot(membership, inviter),
      ...(pendingRequestsCount !== undefined ? { pendingRequestsCount } : {}),
      ...(pendingPostsCount !== undefined ? { pendingPostsCount } : {}),
      createdAt: group.createdAt.toISOString(),
      updatedAt: group.updatedAt.toISOString(),
    };
  }

  private mapGroupDetail(
    group: Group,
    membership: GroupMember | null,
    pendingRequestsCount?: number,
    pendingPostsCount?: number,
    inviter?: User | null,
  ): GroupDetailResponse {
    return {
      ...this.mapGroupSummary(
        group,
        membership,
        pendingRequestsCount,
        pendingPostsCount,
        inviter,
      ),
      joinQuestions: group.joinQuestions ?? [],
      rules: group.rules ?? [],
    };
  }

  private async notifyGroupAdmins(params: {
    group: Group;
    actorId: string;
    type:
      NotificationType.GROUP_JOIN_REQUEST | NotificationType.GROUP_POST_PENDING;
    buildMessage: (actorName: string) => { title: string; description: string };
    targetPath: string;
  }): Promise<void> {
    const [admins, actor] = await Promise.all([
      this.groupMemberRepository.find({
        select: { userId: true },
        where: {
          groupId: params.group.id,
          status: GroupMemberStatus.APPROVED,
          role: In([GroupMemberRole.OWNER, GroupMemberRole.ADMIN]),
        },
      }),
      this.userRepository.findOne({
        select: { id: true, fullName: true },
        where: { id: params.actorId },
      }),
    ]);

    const recipients = [
      ...new Set(
        admins.map((a) => a.userId).filter((uid) => uid !== params.actorId),
      ),
    ];
    if (recipients.length === 0) return;

    const actorName = actor?.fullName?.trim() || 'Người dùng Lyora';
    const { title, description } = params.buildMessage(actorName);
    await Promise.all(
      recipients.map((recipientId) =>
        this.sendDirectGroupNotice({
          recipientId,
          actorId: params.actorId,
          type: params.type,
          title,
          description,
          targetPath: params.targetPath,
        }),
      ),
    );
  }

  private async sendDirectGroupNotice(params: {
    recipientId: string;
    actorId: string;
    type:
      | NotificationType.GROUP_JOIN_REQUEST
      | NotificationType.GROUP_JOIN_APPROVED
      | NotificationType.GROUP_JOIN_REJECTED
      | NotificationType.GROUP_INVITATION
      | NotificationType.GROUP_POST_PENDING
      | NotificationType.GROUP_POST_APPROVED
      | NotificationType.GROUP_POST_REJECTED
      | NotificationType.GROUP_ROLE_UPDATED
      | NotificationType.GROUP_MEMBER_REMOVED;
    title: string;
    description: string;
    targetPath: string;
  }): Promise<void> {
    try {
      await this.notificationsService.createGroupNotice(params);
    } catch (err) {
      this.logger.warn(
        `Không thể gửi thông báo hội nhóm (${params.type}): ${(err as Error).message}`,
      );
    }
  }
}
