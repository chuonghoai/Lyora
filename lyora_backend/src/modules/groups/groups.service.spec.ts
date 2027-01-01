import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { NotificationType } from '../notifications/entities/notification.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { Post } from '../posts/entities/post.entity';
import { PostsService } from '../posts/posts.service';
import { CloudinaryService } from '../posts/services/cloudinary.service';
import { User } from '../users/entities/user.entity';
import { GroupMember } from './entities/group-member.entity';
import { Group } from './entities/group.entity';
import {
  GroupJoinPolicy,
  GroupMemberRole,
  GroupMemberStatus,
  GroupPostApprovalStatus,
  GroupPrivacy,
} from './enums/group.enums';
import { GroupsService } from './groups.service';

describe('GroupsService', () => {
  let service: GroupsService;
  let groupRepo: jest.Mocked<Partial<Repository<Group>>>;
  let memberRepo: jest.Mocked<Partial<Repository<GroupMember>>>;
  let postRepo: jest.Mocked<Partial<Repository<Post>>>;
  let userRepo: jest.Mocked<Partial<Repository<User>>>;
  let notificationsService: jest.Mocked<Partial<NotificationsService>>;
  let postsService: jest.Mocked<Partial<PostsService>>;
  let cloudinaryService: jest.Mocked<Partial<CloudinaryService>>;
  let dataSource: DataSource;

  const ownerUser: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'owner@lyora.vn',
    role: UserRole.CLIENT,
  };
  const memberUser: AuthenticatedUser = {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'member@lyora.vn',
    role: UserRole.CLIENT,
  };
  const systemAdminUser: AuthenticatedUser = {
    id: '99999999-9999-4999-8999-999999999999',
    email: 'sysadmin@lyora.vn',
    role: UserRole.ADMIN,
  };

  const groupId = '33333333-3333-4333-8333-333333333333';
  const requestId = '44444444-4444-4444-8444-444444444444';
  const postId = '55555555-5555-4555-8555-555555555555';

  const makeGroup = (overrides: Partial<Group> = {}): Group => ({
    id: groupId,
    name: 'Nhóm Yêu Công Nghệ',
    description: 'Chia sẻ kiến thức',
    avatarUrl: null,
    coverUrl: null,
    privacy: GroupPrivacy.PUBLIC,
    joinPolicy: GroupJoinPolicy.OPEN,
    requirePostApproval: false,
    joinQuestions: [],
    rules: [],
    creatorId: ownerUser.id,
    creator: {
      id: ownerUser.id,
      fullName: 'Chủ Nhóm',
      avatarUrl: null,
    } as User,
    membersCount: 1,
    postsCount: 0,
    isLocked: false,
    lockedReason: null,
    isViolationFlagged: false,
    violationReason: null,
    violationFlaggedAt: null,
    violationFlaggedById: null,
    avatarViolationReason: null,
    avatarViolationFlaggedAt: null,
    avatarViolationFlaggedById: null,
    avatarViolationEvidenceUrl: null,
    coverViolationReason: null,
    coverViolationFlaggedAt: null,
    coverViolationFlaggedById: null,
    coverViolationEvidenceUrl: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    updatedAt: new Date('2026-12-01T10:00:00Z'),
    ...overrides,
  });

  beforeEach(() => {
    groupRepo = {
      create: jest.fn((data) => data as Group),
      save: jest.fn((data) => Promise.resolve(data as Group)),
      findOne: jest.fn(),
      increment: jest.fn().mockResolvedValue(undefined),
      softDelete: jest.fn().mockResolvedValue(undefined),
    };
    memberRepo = {
      create: jest.fn((data) => data as GroupMember),
      save: jest.fn((data) => Promise.resolve(data as GroupMember)),
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      update: jest.fn().mockResolvedValue(undefined),
      softDelete: jest.fn().mockResolvedValue(undefined),
    };
    postRepo = {
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      update: jest.fn().mockResolvedValue(undefined),
      softDelete: jest.fn().mockResolvedValue(undefined),
    };
    userRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: memberUser.id,
        fullName: 'Thành Viên',
        avatarUrl: null,
      }),
      find: jest.fn().mockResolvedValue([]),
    };
    notificationsService = {
      createGroupNotice: jest.fn().mockResolvedValue(undefined),
    };
    postsService = {
      hydratePostsForViewer: jest.fn((posts) =>
        Promise.resolve(posts.map((p) => ({ id: p.id }) as never)),
      ),
      invalidateUserFeedSnapshot: jest.fn().mockResolvedValue(undefined),
    };
    cloudinaryService = {
      isConfigured: true,
      uploadStream: jest.fn(),
    };

    const manager = {
      getRepository: jest.fn((entity) => {
        if (entity === Group) return groupRepo;
        if (entity === GroupMember) return memberRepo;
        if (entity === Post) return postRepo;
        return userRepo;
      }),
    };
    dataSource = {
      transaction: jest.fn(async (cb: (m: unknown) => Promise<unknown>) =>
        cb(manager),
      ),
    } as unknown as DataSource;

    service = new GroupsService(
      groupRepo as Repository<Group>,
      memberRepo as Repository<GroupMember>,
      postRepo as Repository<Post>,
      userRepo as Repository<User>,
      dataSource,
      notificationsService as NotificationsService,
      postsService as PostsService,
      cloudinaryService as CloudinaryService,
    );
  });

  it('throws when QUESTIONS_REQUIRED group has no questions', async () => {
    await expect(
      service.create(ownerUser, {
        name: 'Nhóm Mới',
        joinPolicy: GroupJoinPolicy.QUESTIONS_REQUIRED,
        joinQuestions: [],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates group and assigns creator as OWNER', async () => {
    const created = makeGroup({
      joinPolicy: GroupJoinPolicy.APPROVAL_REQUIRED,
    });
    groupRepo.save = jest.fn().mockResolvedValue(created);
    groupRepo.findOne = jest.fn().mockResolvedValue(created);
    memberRepo.save = jest.fn().mockResolvedValue({
      id: requestId,
      groupId,
      userId: ownerUser.id,
      role: GroupMemberRole.OWNER,
      status: GroupMemberStatus.APPROVED,
      joinedAt: new Date(),
    });

    const result = await service.create(ownerUser, {
      name: 'Nhóm Yêu Công Nghệ',
      joinPolicy: GroupJoinPolicy.APPROVAL_REQUIRED,
      requirePostApproval: true,
    });

    expect(result.myMembership?.role).toBe(GroupMemberRole.OWNER);
    expect(result.myMembership?.status).toBe(GroupMemberStatus.APPROVED);
  });

  it('auto-approves join when policy is OPEN', async () => {
    const openGroup = makeGroup({ joinPolicy: GroupJoinPolicy.OPEN });
    groupRepo.findOne = jest.fn().mockResolvedValue(openGroup);
    memberRepo.findOne = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: requestId,
        groupId,
        userId: memberUser.id,
        role: GroupMemberRole.MEMBER,
        status: GroupMemberStatus.APPROVED,
        joinedAt: new Date(),
      });

    const res = await service.join(memberUser, groupId, {});
    expect(groupRepo.increment).toHaveBeenCalledWith(
      { id: groupId },
      'membersCount',
      1,
    );
    expect(postsService.invalidateUserFeedSnapshot).toHaveBeenCalledWith(
      memberUser.id,
    );
    expect(res.myMembership?.status).toBe(GroupMemberStatus.APPROVED);
  });

  it('validates required join questions when policy is QUESTIONS_REQUIRED', async () => {
    const qGroup = makeGroup({
      joinPolicy: GroupJoinPolicy.QUESTIONS_REQUIRED,
      joinQuestions: [
        { id: 'q-1', question: 'Bạn thích chủ đề gì?', required: true },
      ],
    });
    groupRepo.findOne = jest.fn().mockResolvedValue(qGroup);
    memberRepo.findOne = jest.fn().mockResolvedValue(null);

    await expect(service.join(memberUser, groupId, {})).rejects.toThrow(
      BadRequestException,
    );

    memberRepo.find = jest
      .fn()
      .mockResolvedValue([{ userId: ownerUser.id } as GroupMember]);
    await service.join(memberUser, groupId, {
      answers: [{ questionId: 'q-1', answer: 'Thiết kế hệ thống' }],
    });

    expect(memberRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: GroupMemberStatus.PENDING,
        joinAnswers: [
          {
            questionId: 'q-1',
            question: 'Bạn thích chủ đề gì?',
            answer: 'Thiết kế hệ thống',
          },
        ],
      }),
    );
    expect(notificationsService.createGroupNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: ownerUser.id,
        type: NotificationType.GROUP_JOIN_REQUEST,
      }),
    );
  });

  it('rejects join when group is locked', async () => {
    groupRepo.findOne = jest
      .fn()
      .mockResolvedValue(
        makeGroup({ isLocked: true, lockedReason: 'Vi phạm quy định' }),
      );
    await expect(service.join(memberUser, groupId, {})).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('forbids regular member from approving pending posts', async () => {
    groupRepo.findOne = jest.fn().mockResolvedValue(makeGroup());
    memberRepo.findOne = jest.fn().mockResolvedValue({
      id: requestId,
      groupId,
      userId: memberUser.id,
      role: GroupMemberRole.MEMBER,
      status: GroupMemberStatus.APPROVED,
    });

    await expect(
      service.approvePost(memberUser, groupId, postId),
    ).rejects.toThrow(ForbiddenException);
  });

  it('approves pending post, increments postsCount, and notifies author', async () => {
    const grp = makeGroup({ requirePostApproval: true });
    const pendingPost = {
      id: postId,
      groupId,
      authorId: memberUser.id,
      content: 'Bài chia sẻ kỹ thuật',
      groupApprovalStatus: GroupPostApprovalStatus.PENDING,
    } as Post;

    groupRepo.findOne = jest.fn().mockResolvedValue(grp);
    memberRepo.findOne = jest.fn().mockResolvedValue({
      id: requestId,
      groupId,
      userId: ownerUser.id,
      role: GroupMemberRole.OWNER,
      status: GroupMemberStatus.APPROVED,
    });
    postRepo.findOne = jest.fn().mockResolvedValue(pendingPost);

    await service.approvePost(ownerUser, groupId, postId);

    expect(postRepo.update).toHaveBeenCalledWith(
      postId,
      expect.objectContaining({
        groupApprovalStatus: GroupPostApprovalStatus.APPROVED,
      }),
    );
    expect(groupRepo.increment).toHaveBeenCalledWith(
      { id: groupId },
      'postsCount',
      1,
    );
    expect(notificationsService.createGroupNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberUser.id,
        type: NotificationType.GROUP_POST_APPROVED,
      }),
    );
  });

  it('rejects pending post with reason, keeps post in DB (no softDelete), and notifies author linking to post detail', async () => {
    const grp = makeGroup({ requirePostApproval: true });
    const pendingPost = {
      id: postId,
      groupId,
      authorId: memberUser.id,
      content: 'Bài viết không đúng chủ đề',
      groupApprovalStatus: GroupPostApprovalStatus.PENDING,
    } as Post;

    groupRepo.findOne = jest.fn().mockResolvedValue(grp);
    memberRepo.findOne = jest.fn().mockResolvedValue({
      id: requestId,
      groupId,
      userId: ownerUser.id,
      role: GroupMemberRole.OWNER,
      status: GroupMemberStatus.APPROVED,
    });
    postRepo.findOne = jest.fn().mockResolvedValue(pendingPost);

    await service.rejectPost(ownerUser, groupId, postId, {
      reason: 'Nội dung quảng cáo sai quy định nhóm',
    });

    expect(postRepo.update).toHaveBeenCalledWith(
      postId,
      expect.objectContaining({
        groupApprovalStatus: GroupPostApprovalStatus.REJECTED,
        groupRejectionReason: 'Nội dung quảng cáo sai quy định nhóm',
      }),
    );
    expect(postRepo.softDelete).not.toHaveBeenCalled();
    expect(postsService.invalidateUserFeedSnapshot).toHaveBeenCalledWith(
      memberUser.id,
    );
    expect(notificationsService.createGroupNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberUser.id,
        type: NotificationType.GROUP_POST_REJECTED,
        description: 'Lý do: Nội dung quảng cáo sai quy định nhóm',
        targetPath: `/post/${postId}`,
      }),
    );
  });

  it.each([
    {
      scope: 'joined' as const,
      expectedCondition:
        'gm.groupId = grp.id AND gm.userId = :viewerId AND gm.status = :approvedStatus AND gm.deletedAt IS NULL',
    },
    {
      scope: 'managed' as const,
      expectedCondition:
        'gm.groupId = grp.id AND gm.userId = :viewerId AND gm.status = :approvedStatus AND gm.role IN (:...adminRoles) AND gm.deletedAt IS NULL',
    },
    {
      scope: 'invited' as const,
      expectedCondition:
        'gm.groupId = grp.id AND gm.userId = :viewerId AND gm.status = :invitedStatus AND gm.deletedAt IS NULL',
    },
  ])(
    'uses lowercase gm alias and unquoted property paths in findAll for scope=$scope',
    async ({ scope, expectedCondition }) => {
      const qb = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      };
      groupRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);

      const res = await service.findAll(ownerUser, {
        page: 1,
        limit: 30,
        scope,
      });

      expect(res.items).toEqual([]);
      expect(qb.innerJoin).toHaveBeenCalledWith(
        GroupMember,
        'gm',
        expectedCondition,
        expect.objectContaining({ viewerId: ownerUser.id }),
      );
      if (scope === 'invited') {
        expect(qb.andWhere).toHaveBeenCalledWith('grp.isLocked = false');
      }
      expect(qb.orderBy).toHaveBeenCalledWith('grp.membersCount', 'DESC');
      expect(qb.addOrderBy).toHaveBeenCalledWith('grp.createdAt', 'DESC');
    },
  );

  it('uses updatedAt and createdAt DESC ordering with limit 5 when sortBy=recent for scope=managed', async () => {
    const qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    groupRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);

    const res = await service.findAll(ownerUser, {
      page: 1,
      limit: 5,
      scope: 'managed',
      sortBy: 'recent',
    });

    expect(res.items).toEqual([]);
    expect(qb.innerJoin).toHaveBeenCalledWith(
      GroupMember,
      'gm',
      'gm.groupId = grp.id AND gm.userId = :viewerId AND gm.status = :approvedStatus AND gm.role IN (:...adminRoles) AND gm.deletedAt IS NULL',
      expect.objectContaining({
        viewerId: ownerUser.id,
        adminRoles: [GroupMemberRole.OWNER, GroupMemberRole.ADMIN],
      }),
    );
    expect(qb.orderBy).toHaveBeenCalledWith('grp.updatedAt', 'DESC');
    expect(qb.addOrderBy).toHaveBeenCalledWith('grp.createdAt', 'DESC');
    expect(qb.take).toHaveBeenCalledWith(5);
  });

  it('uses unquoted grp.isLocked filter in findAll for scope=discover', async () => {
    const qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    groupRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);

    await service.findAll(ownerUser, { page: 1, limit: 12, scope: 'discover' });

    expect(qb.innerJoin).not.toHaveBeenCalled();
    expect(qb.andWhere).toHaveBeenCalledWith('grp.isLocked = false');
  });

  it('uses unquoted TypeORM property paths in getMembers and getJoinRequests ordering', async () => {
    const grp = makeGroup({ privacy: GroupPrivacy.PUBLIC });
    groupRepo.findOne = jest.fn().mockResolvedValue(grp);
    memberRepo.findOne = jest.fn().mockResolvedValue({
      id: requestId,
      groupId,
      userId: ownerUser.id,
      role: GroupMemberRole.OWNER,
      status: GroupMemberStatus.APPROVED,
    });

    const createMemberQb = () => ({
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    });

    const membersQb = createMemberQb();
    const requestsQb = createMemberQb();
    memberRepo.createQueryBuilder = jest
      .fn()
      .mockReturnValueOnce(membersQb)
      .mockReturnValueOnce(requestsQb);

    await service.getMembers(ownerUser, groupId, { page: 1, limit: 20 });
    expect(membersQb.where).toHaveBeenCalledWith('member.groupId = :groupId', {
      groupId,
    });
    expect(membersQb.addSelect).not.toHaveBeenCalled();
    expect(membersQb.orderBy).toHaveBeenCalledWith('member.role', 'ASC');
    expect(membersQb.addOrderBy).toHaveBeenCalledWith('member.joinedAt', 'ASC');
    expect(membersQb.addOrderBy).toHaveBeenCalledWith(
      'member.createdAt',
      'ASC',
    );

    await service.getJoinRequests(ownerUser, groupId, { page: 1, limit: 20 });
    expect(requestsQb.where).toHaveBeenCalledWith('member.groupId = :groupId', {
      groupId,
    });
    expect(requestsQb.orderBy).toHaveBeenCalledWith('member.createdAt', 'DESC');
  });

  it('approves and rejects all pending join requests in bulk', async () => {
    const grp = makeGroup();
    const pendingReqs = [
      { id: requestId, groupId, userId: memberUser.id },
      {
        id: '66666666-6666-4666-8666-666666666666',
        groupId,
        userId: '77777777-7777-4777-8777-777777777777',
      },
    ] as GroupMember[];

    groupRepo.findOne = jest.fn().mockResolvedValue(grp);
    memberRepo.findOne = jest.fn().mockResolvedValue({
      id: 'owner-mem',
      groupId,
      userId: ownerUser.id,
      role: GroupMemberRole.OWNER,
      status: GroupMemberStatus.APPROVED,
    });
    memberRepo.find = jest.fn().mockResolvedValue(pendingReqs);

    const approvedRes = await service.approveAllJoinRequests(
      ownerUser,
      groupId,
    );
    expect(approvedRes).toEqual({ processedCount: 2 });
    expect(memberRepo.update).toHaveBeenCalled();
    expect(groupRepo.increment).toHaveBeenCalledWith(
      { id: groupId },
      'membersCount',
      2,
    );

    const rejectedRes = await service.rejectAllJoinRequests(ownerUser, groupId);
    expect(rejectedRes).toEqual({ processedCount: 2 });
    expect(memberRepo.softDelete).toHaveBeenCalledWith([
      requestId,
      '66666666-6666-4666-8666-666666666666',
    ]);
  });

  it('approves and rejects all pending posts in bulk without deleting rejected posts', async () => {
    const grp = makeGroup({ requirePostApproval: true });
    const pendingPosts = [
      { id: postId, groupId, authorId: memberUser.id, content: 'Bài 1' },
      {
        id: '88888888-8888-4888-8888-888888888888',
        groupId,
        authorId: memberUser.id,
        content: 'Bài 2',
      },
    ] as Post[];

    groupRepo.findOne = jest.fn().mockResolvedValue(grp);
    memberRepo.findOne = jest.fn().mockResolvedValue({
      id: 'owner-mem',
      groupId,
      userId: ownerUser.id,
      role: GroupMemberRole.OWNER,
      status: GroupMemberStatus.APPROVED,
    });
    postRepo.find = jest.fn().mockResolvedValue(pendingPosts);

    const approvedRes = await service.approveAllPendingPosts(
      ownerUser,
      groupId,
    );
    expect(approvedRes).toEqual({ processedCount: 2 });
    expect(groupRepo.increment).toHaveBeenCalledWith(
      { id: groupId },
      'postsCount',
      2,
    );

    const rejectedRes = await service.rejectAllPendingPosts(
      ownerUser,
      groupId,
      {
        reason: 'Không phù hợp với chủ đề tuần này',
      },
    );
    expect(rejectedRes).toEqual({ processedCount: 2 });
    expect(postRepo.softDelete).not.toHaveBeenCalled();
    expect(notificationsService.createGroupNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberUser.id,
        type: NotificationType.GROUP_POST_REJECTED,
        targetPath: `/post/${postId}`,
      }),
    );
  });

  it('returns member summary, joinedAt, and rejected posts in getMyPosts', async () => {
    const grp = makeGroup();
    const joinedAt = new Date('2026-12-02T08:00:00Z');
    groupRepo.findOne = jest.fn().mockResolvedValue(grp);
    memberRepo.findOne = jest.fn().mockResolvedValue({
      id: requestId,
      groupId,
      userId: memberUser.id,
      role: GroupMemberRole.MEMBER,
      status: GroupMemberStatus.APPROVED,
      joinedAt,
      createdAt: joinedAt,
    });

    const postsQb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest
        .fn()
        .mockResolvedValue([
          [{ id: postId, groupId, authorId: memberUser.id }],
          1,
        ]),
    };
    postRepo.createQueryBuilder = jest.fn().mockReturnValue(postsQb);
    postRepo.count = jest
      .fn()
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2);

    const result = await service.getMyPosts(memberUser, groupId, {
      page: 1,
      limit: 10,
      status: 'rejected',
    });

    expect(result.posts).toHaveLength(1);
    expect(result.summary).toEqual({
      joinedAt: joinedAt.toISOString(),
      role: GroupMemberRole.MEMBER,
      publishedCount: 3,
      pendingCount: 1,
      rejectedCount: 2,
    });
    expect(postsQb.andWhere).toHaveBeenCalledWith(
      'post.groupApprovalStatus = :rejectedStatus',
      { rejectedStatus: GroupPostApprovalStatus.REJECTED },
    );
  });

  it('allows system ADMIN without membership to manage locked group (update, approveJoinRequest, approvePost, pinPost)', async () => {
    const lockedGroup = makeGroup({
      isLocked: true,
      lockedReason: 'Đang rà soát nội dung',
      requirePostApproval: true,
    });
    groupRepo.findOne = jest.fn().mockResolvedValue(lockedGroup);
    groupRepo.save = jest.fn((g) => Promise.resolve(g as Group));

    // No membership for system admin
    memberRepo.findOne = jest
      .fn()
      // update -> assertGroupAdmin
      .mockResolvedValueOnce(null)
      // approveJoinRequest -> assertGroupAdmin
      .mockResolvedValueOnce(null)
      // approveJoinRequest -> find pending request
      .mockResolvedValueOnce({
        id: requestId,
        groupId,
        userId: memberUser.id,
        role: GroupMemberRole.MEMBER,
        status: GroupMemberStatus.PENDING,
        user: {
          id: memberUser.id,
          fullName: 'Thành Viên',
          avatarUrl: null,
        } as User,
      })
      // approvePost -> assertGroupAdmin
      .mockResolvedValueOnce(null)
      // pinPost -> assertGroupAdmin
      .mockResolvedValueOnce(null);

    const updated = await service.update(systemAdminUser, groupId, {
      name: 'Tên Nhóm Đã Cập Nhật',
    });
    expect(updated.name).toBe('Tên Nhóm Đã Cập Nhật');

    const approvedMember = await service.approveJoinRequest(
      systemAdminUser,
      groupId,
      requestId,
    );
    expect(approvedMember.status).toBe(GroupMemberStatus.APPROVED);

    postRepo.findOne = jest
      .fn()
      .mockResolvedValueOnce({
        id: postId,
        groupId,
        authorId: memberUser.id,
        content: 'Bài chờ duyệt',
        groupApprovalStatus: GroupPostApprovalStatus.PENDING,
      })
      .mockResolvedValueOnce({
        id: postId,
        groupId,
        authorId: memberUser.id,
        content: 'Bài chờ duyệt',
        groupApprovalStatus: GroupPostApprovalStatus.APPROVED,
      })
      .mockResolvedValueOnce({
        id: postId,
        groupId,
        authorId: memberUser.id,
        content: 'Bài đã duyệt',
        groupApprovalStatus: GroupPostApprovalStatus.APPROVED,
        groupPinnedAt: null,
      });

    const approvedPost = await service.approvePost(
      systemAdminUser,
      groupId,
      postId,
    );
    expect(approvedPost.id).toBe(postId);

    postRepo.count = jest.fn().mockResolvedValue(0);
    const savePinnedPost = jest.fn((p: Post) => Promise.resolve(p));
    postRepo.save = savePinnedPost;
    const pinnedPost = await service.pinPost(systemAdminUser, groupId, postId);
    expect(pinnedPost.id).toBe(postId);
    expect(savePinnedPost).toHaveBeenCalledTimes(1);
    expect(savePinnedPost.mock.calls[0][0].groupPinnedAt).toBeInstanceOf(Date);
  });

  it('allows system ADMIN without membership to remove group ADMIN and transfer OWNER even when locked', async () => {
    const lockedGroup = makeGroup({ isLocked: true });
    const groupAdminId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const currentOwnerMembership = {
      id: 'owner-mem-id',
      groupId,
      userId: ownerUser.id,
      role: GroupMemberRole.OWNER,
      status: GroupMemberStatus.APPROVED,
      user: { id: ownerUser.id, fullName: 'Chủ Nhóm', avatarUrl: null } as User,
    } as GroupMember;
    const targetAdminMembership = {
      id: 'admin-mem-id',
      groupId,
      userId: groupAdminId,
      role: GroupMemberRole.ADMIN,
      status: GroupMemberStatus.APPROVED,
      joinedAt: new Date('2026-12-01T10:00:00Z'),
      user: {
        id: groupAdminId,
        fullName: 'Quản Trị Viên Nhóm',
        avatarUrl: null,
      } as User,
    } as GroupMember;

    groupRepo.findOne = jest.fn().mockResolvedValue(lockedGroup);
    const updateExecute = jest.fn().mockResolvedValue(undefined);
    groupRepo.createQueryBuilder = jest.fn().mockReturnValue({
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: updateExecute,
    });

    // removeMember on group ADMIN succeeds for system ADMIN
    memberRepo.findOne = jest
      .fn()
      .mockResolvedValueOnce(null) // actorMembership in assertGroupAdmin
      .mockResolvedValueOnce(targetAdminMembership);

    await service.removeMember(systemAdminUser, groupId, groupAdminId);
    expect(memberRepo.softDelete).toHaveBeenCalledWith('admin-mem-id');
    expect(updateExecute).toHaveBeenCalled();

    // removeMember on OWNER still rejected
    memberRepo.findOne = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(currentOwnerMembership);
    await expect(
      service.removeMember(systemAdminUser, groupId, ownerUser.id),
    ).rejects.toThrow(ForbiddenException);

    // updateMemberRole transferring OWNER without membership demotes current OWNER
    memberRepo.findOne = jest
      .fn()
      .mockResolvedValueOnce(null) // actorMembership
      .mockResolvedValueOnce(targetAdminMembership) // targetMembership
      .mockResolvedValueOnce(currentOwnerMembership); // currentOwner inside transaction

    const transferred = await service.updateMemberRole(
      systemAdminUser,
      groupId,
      groupAdminId,
      { role: GroupMemberRole.OWNER },
    );
    expect(transferred.role).toBe(GroupMemberRole.OWNER);
    expect(currentOwnerMembership.role).toBe(GroupMemberRole.ADMIN);
    expect(memberRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'owner-mem-id',
        role: GroupMemberRole.ADMIN,
      }),
    );

    // No-op when target is already OWNER
    memberRepo.save = jest.fn();
    memberRepo.findOne = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        ...targetAdminMembership,
        role: GroupMemberRole.OWNER,
      });
    const noopResult = await service.updateMemberRole(
      systemAdminUser,
      groupId,
      groupAdminId,
      { role: GroupMemberRole.OWNER },
    );
    expect(noopResult.role).toBe(GroupMemberRole.OWNER);
    expect(memberRepo.save).not.toHaveBeenCalled();
  });

  it('rejects regular non-member CLIENT on management operations', async () => {
    const grp = makeGroup();
    groupRepo.findOne = jest.fn().mockResolvedValue(grp);
    memberRepo.findOne = jest.fn().mockResolvedValue(null);

    await expect(
      service.update(memberUser, groupId, { name: 'Đổi tên trái phép' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.approveJoinRequest(memberUser, groupId, requestId),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.approvePost(memberUser, groupId, postId),
    ).rejects.toThrow(ForbiddenException);
    await expect(service.pinPost(memberUser, groupId, postId)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.removeMember(memberUser, groupId, ownerUser.id),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.updateMemberRole(memberUser, groupId, ownerUser.id, {
        role: GroupMemberRole.ADMIN,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('auto-clears avatarViolation and coverViolation when media URL changes on update', async () => {
    const oldAvatar = 'https://res.cloudinary.com/demo/image/upload/old-av.jpg';
    const newAvatar = 'https://res.cloudinary.com/demo/image/upload/new-av.jpg';
    const oldCover = 'https://res.cloudinary.com/demo/image/upload/old-cv.jpg';
    const flaggedAt = new Date('2026-12-10T00:00:00Z');

    const grp = makeGroup({
      avatarUrl: oldAvatar,
      coverUrl: oldCover,
      avatarViolationReason: 'Ảnh đại diện vi phạm',
      avatarViolationFlaggedAt: flaggedAt,
      avatarViolationFlaggedById: systemAdminUser.id,
      avatarViolationEvidenceUrl: oldAvatar,
      coverViolationReason: 'Ảnh bìa vi phạm',
      coverViolationFlaggedAt: flaggedAt,
      coverViolationFlaggedById: systemAdminUser.id,
      coverViolationEvidenceUrl: oldCover,
    });

    groupRepo.findOne = jest.fn().mockResolvedValue(grp);
    groupRepo.save = jest.fn((g) => Promise.resolve(g as Group));
    memberRepo.findOne = jest.fn().mockResolvedValue({
      id: requestId,
      groupId,
      userId: ownerUser.id,
      role: GroupMemberRole.OWNER,
      status: GroupMemberStatus.APPROVED,
    });

    // Updating with same avatarUrl keeps avatarViolation, changing coverUrl to null clears coverViolation
    const res1 = await service.update(ownerUser, groupId, {
      avatarUrl: oldAvatar,
      coverUrl: null,
    });
    expect(res1.avatarViolation).not.toBeNull();
    expect(res1.coverViolation).toBeNull();
    expect(grp.coverViolationEvidenceUrl).toBeNull();

    // Changing avatarUrl to new URL clears avatarViolation
    const res2 = await service.update(ownerUser, groupId, {
      avatarUrl: newAvatar,
    });
    expect(res2.avatarViolation).toBeNull();
    expect(grp.avatarViolationReason).toBeNull();
    expect(grp.avatarViolationEvidenceUrl).toBeNull();
  });

  it('findAll rejects guest when scope requires authentication', async () => {
    const qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    groupRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);

    await expect(
      service.findAll(undefined, { scope: 'joined' }),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      service.findAll(undefined, { scope: 'managed' }),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      service.findAll(undefined, { scope: 'invited' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('findAll allows guest on discover scope with myMembership null', async () => {
    const grp = makeGroup();
    const qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[grp], 1]),
    };
    groupRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);

    const res = await service.findAll(undefined, { scope: 'discover' });

    expect(res.items).toHaveLength(1);
    expect(res.items[0].myMembership).toBeNull();
    expect(memberRepo.find).not.toHaveBeenCalled();
  });

  it('findOne allows guest on unlocked PUBLIC group and blocks locked group', async () => {
    groupRepo.findOne = jest.fn().mockResolvedValue(makeGroup());

    const detail = await service.findOne(undefined, groupId);
    expect(detail.id).toBe(groupId);
    expect(detail.myMembership).toBeNull();
    expect(detail.pendingRequestsCount).toBeUndefined();
    expect(memberRepo.findOne).not.toHaveBeenCalled();

    groupRepo.findOne = jest
      .fn()
      .mockResolvedValue(makeGroup({ isLocked: true }));
    await expect(service.findOne(undefined, groupId)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('getMembers allows guest on unlocked PUBLIC group and blocks PRIVATE or locked group', async () => {
    groupRepo.findOne = jest
      .fn()
      .mockResolvedValue(makeGroup({ privacy: GroupPrivacy.PRIVATE }));
    await expect(service.getMembers(undefined, groupId, {})).rejects.toThrow(
      ForbiddenException,
    );

    groupRepo.findOne = jest
      .fn()
      .mockResolvedValue(makeGroup({ isLocked: true }));
    await expect(service.getMembers(undefined, groupId, {})).rejects.toThrow(
      ForbiddenException,
    );

    groupRepo.findOne = jest.fn().mockResolvedValue(makeGroup());
    const memberQb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([
        [
          {
            id: requestId,
            userId: ownerUser.id,
            role: GroupMemberRole.OWNER,
            status: GroupMemberStatus.APPROVED,
            joinedAt: new Date('2026-12-01T10:00:00Z'),
            user: {
              id: ownerUser.id,
              fullName: 'Chủ Nhóm',
              avatarUrl: null,
            },
          },
        ],
        1,
      ]),
    };
    memberRepo.createQueryBuilder = jest.fn().mockReturnValue(memberQb);

    const res = await service.getMembers(undefined, groupId, {});
    expect(res.items).toHaveLength(1);
    expect(res.items[0].userId).toBe(ownerUser.id);
    expect(memberRepo.findOne).not.toHaveBeenCalled();
  });
});
