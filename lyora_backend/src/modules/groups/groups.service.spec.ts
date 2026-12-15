import { BadRequestException, ForbiddenException } from '@nestjs/common';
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
      softDelete: jest.fn().mockResolvedValue(undefined),
    };
    postRepo = {
      findOne: jest.fn(),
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

  it('rejects pending post with reason, soft-deletes it, and sends reason notification', async () => {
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
    expect(postRepo.softDelete).toHaveBeenCalledWith(postId);
    expect(notificationsService.createGroupNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: memberUser.id,
        type: NotificationType.GROUP_POST_REJECTED,
        description: 'Lý do: Nội dung quảng cáo sai quy định nhóm',
      }),
    );
  });
});
