import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Notification, NotificationType } from './entities/notification.entity';
import { NotificationsQueryDto } from './dto/notifications-query.dto';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { User } from '../users/entities/user.entity';

export interface NotificationActor {
  id: string;
  fullName: string;
  avatarUrl: string | null;
}

export interface NotificationResponse extends Notification {
  actor: NotificationActor | null;
}

export interface NotificationListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  unreadCount: number;
}

export interface PaginatedNotificationsResponse {
  items: NotificationResponse[];
  meta: NotificationListMeta;
}

export interface CreateSystemNoticeParams {
  recipientId: string;
  actorId: string;
  title: string;
  description: string;
}

const NOTIFICATION_TYPE_SEARCH_KEYWORDS: Record<NotificationType, string> = {
  [NotificationType.SYSTEM_ANNOUNCEMENT]:
    'thong bao he thong co dinh bao tri cap nhat system announcement notice fixed maintenance update',
  [NotificationType.FRIEND_REQUEST]: 'loi moi ket ban ban be friend request',
  [NotificationType.FRIEND_REQUEST_ACCEPTED]:
    'chap nhan loi moi ket ban ban be friend request accepted',
  [NotificationType.POST_HIDDEN]:
    'bai viet bi an kiem duyet vi pham post hidden moderation',
  [NotificationType.POST_RESTORED]:
    'bai viet duoc khoi phuc khieu nai chap nhan post restored appeal approved',
  [NotificationType.POST_REMOVED]:
    'bai viet da bi xoa go bo kiem duyet post removed deleted moderation',
  [NotificationType.COMMENT_REMOVED]:
    'binh luan da bi xoa go bo kiem duyet comment removed deleted moderation',
  [NotificationType.POST_VIOLATION_FLAGGED]:
    'bai viet vi pham bao cao kiem duyet post violation flagged reported moderation',
  [NotificationType.AVATAR_VIOLATION_FLAGGED]:
    'anh dai dien avatar vi pham bao cao kiem duyet avatar violation flagged reported moderation',
  [NotificationType.COVER_VIOLATION_FLAGGED]:
    'anh bia cover vi pham bao cao kiem duyet cover violation flagged reported moderation',
  [NotificationType.POST_REACTED]:
    'bay to cam xuc thich bai viet tuong tac post reacted reaction like',
  [NotificationType.POST_COMMENTED]:
    'binh luan bai viet tuong tac post commented comment',
  [NotificationType.COMMENT_REPLIED]:
    'tra loi phan hoi binh luan comment replied reply',
  [NotificationType.COMMENT_REACTED]:
    'bay to cam xuc thich binh luan comment reacted reaction like',
  [NotificationType.POST_SHARED]: 'chia se bai viet bang tin post shared share',
  [NotificationType.POST_MENTIONED]:
    'nhac den ban trong bai viet mention tag post mentioned',
  [NotificationType.COMMENT_MENTIONED]:
    'nhac den ban trong binh luan mention tag comment mentioned',
  [NotificationType.POST_APPEAL_SUBMITTED]:
    'khieu nai bai viet gui khieu nai cho duyet post appeal submitted review',
  [NotificationType.POST_APPEAL_REJECTED]:
    'tu choi khieu nai bai viet giu nguyen an post appeal rejected denied',
  [NotificationType.POST_AI_REVIEW_SUBMITTED]:
    'bai viet ai chan gui admin cho duyet kiem duyet thu cong ai moderation review submitted pending',
  [NotificationType.POST_AI_REVIEW_APPROVED]:
    'bai viet da duoc admin duyet dang bai ai moderation review approved published',
  [NotificationType.POST_AI_REVIEW_REJECTED]:
    'bai viet khong duoc duyet tu choi ai moderation review rejected denied',
  [NotificationType.SUPPORT_REQUEST_CREATED]:
    'yeu cau ho tro moi tao phieu ho tro nguoi dung support request created ticket',
  [NotificationType.SUPPORT_REQUEST_ACCEPTED]:
    'yeu cau ho tro duoc tiep nhan quan tri vien support request accepted assigned',
  [NotificationType.SUPPORT_ADMIN_ADDED]:
    'them quan tri vien ho tro hoi thoai support admin added collaborator conversation',
  [NotificationType.SUPPORT_ADMIN_REMOVED]:
    'xoa go quan tri vien khoi hoi thoai ho tro support admin removed collaborator',
  [NotificationType.SUPPORT_ADMIN_ASSIGNED]:
    'duoc phan cong tham gia ho tro hoi thoai support admin assigned collaborator',
  [NotificationType.SUPPORT_OUTREACH_INITIATED]:
    'quan tri vien chu dong lien he trao doi khieu nai support outreach initiated appeal',
  [NotificationType.GROUP_JOIN_REQUEST]:
    'hoi nhom yeu cau gia nhap xin vao nhom cho duyet group join request',
  [NotificationType.GROUP_JOIN_APPROVED]:
    'hoi nhom chap nhan gia nhap duoc duyet vao nhom group join approved',
  [NotificationType.GROUP_JOIN_REJECTED]:
    'hoi nhom tu choi gia nhap khong duoc duyet group join rejected',
  [NotificationType.GROUP_INVITATION]:
    'loi moi tham gia hoi nhom cong dong group invitation',
  [NotificationType.GROUP_POST_PENDING]:
    'bai viet trong hoi nhom cho duyet kiem duyet group post pending',
  [NotificationType.GROUP_POST_APPROVED]:
    'bai viet trong hoi nhom da duoc duyet dang bai group post approved',
  [NotificationType.GROUP_POST_REJECTED]:
    'bai viet trong hoi nhom bi tu choi ly do xoa group post rejected',
  [NotificationType.GROUP_ROLE_UPDATED]:
    'cap nhat vai tro quan tri vien hoi nhom group role updated',
  [NotificationType.GROUP_MEMBER_REMOVED]:
    'bi xoa khoi hoi nhom cong dong group member removed',
  [NotificationType.GROUP_LOCKED]:
    'hoi nhom bi tam khoa quan tri vien group locked',
  [NotificationType.GROUP_UNLOCKED]:
    'hoi nhom duoc mo khoa hoat dong tro lai group unlocked',
  [NotificationType.GROUP_REMOVED]:
    'hoi nhom da bi giai tan xoa go group removed',
  [NotificationType.GROUP_VIOLATION_FLAGGED]:
    'hoi nhom vi pham bao cao kiem duyet group violation flagged reported moderation',
  [NotificationType.GROUP_AVATAR_VIOLATION_FLAGGED]:
    'anh dai dien hoi nhom avatar vi pham kiem duyet group avatar violation flagged moderation',
  [NotificationType.GROUP_COVER_VIOLATION_FLAGGED]:
    'anh bia hoi nhom cover vi pham kiem duyet group cover violation flagged moderation',
  [NotificationType.REPORT_RESOLVED]:
    'bao cao vi pham da duoc xu ly ket qua report resolved',
  [NotificationType.REPORT_DISMISSED]:
    'bao cao vi pham khong vi pham bo qua report dismissed',
  [NotificationType.ACCOUNT_WARNED]:
    'canh cao tai khoan vi pham tieu chuan cong dong account warned warning',
  [NotificationType.ACCOUNT_APPEAL_APPROVED]:
    'khieu nai tai khoan duoc chap nhan mo khoa account appeal approved unlocked',
  [NotificationType.REPORT_SUBMITTED]:
    'bao cao vi pham moi nguoi dung gui kiem duyet report submitted new',
  [NotificationType.ACCOUNT_APPEAL_SUBMITTED]:
    'khieu nai tai khoan bi khoa moi xin mo khoa account appeal submitted',
  [NotificationType.FOLLOWED_USER_POST]:
    'bai viet moi nguoi theo doi followed user post',
  [NotificationType.GROUP_CHAT_JOIN_REQUEST]:
    'yeu cau vao nhom tro chuyen phe duyet group chat join request',
  [NotificationType.GROUP_CHAT_BLOCKED_INVITE]:
    'nguoi chan moi vao nhom tro chuyen group chat blocked invite',
  [NotificationType.GROUP_CHAT_BLOCKED_MEMBER_ADDED]:
    'nguoi bi chan vao nhom tro chuyen group chat blocked member added',
};

function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface CreateModerationNoticeParams {
  recipientId: string;
  actorId: string;
  type:
    | NotificationType.POST_HIDDEN
    | NotificationType.POST_RESTORED
    | NotificationType.POST_REMOVED
    | NotificationType.COMMENT_REMOVED
    | NotificationType.POST_APPEAL_SUBMITTED
    | NotificationType.POST_APPEAL_REJECTED
    | NotificationType.POST_AI_REVIEW_SUBMITTED
    | NotificationType.POST_AI_REVIEW_APPROVED
    | NotificationType.POST_AI_REVIEW_REJECTED
    | NotificationType.POST_VIOLATION_FLAGGED
    | NotificationType.AVATAR_VIOLATION_FLAGGED
    | NotificationType.COVER_VIOLATION_FLAGGED
    | NotificationType.REPORT_RESOLVED
    | NotificationType.REPORT_DISMISSED
    | NotificationType.ACCOUNT_WARNED
    | NotificationType.ACCOUNT_APPEAL_APPROVED
    | NotificationType.REPORT_SUBMITTED
    | NotificationType.ACCOUNT_APPEAL_SUBMITTED;
  title: string;
  description: string;
  targetPath?: string | null;
}

export interface CreatePostInteractionNoticeParams {
  recipientId: string;
  actorId: string;
  type:
    | NotificationType.POST_REACTED
    | NotificationType.POST_COMMENTED
    | NotificationType.COMMENT_REPLIED
    | NotificationType.COMMENT_REACTED
    | NotificationType.POST_SHARED
    | NotificationType.POST_MENTIONED
    | NotificationType.COMMENT_MENTIONED;
  title: string;
  description: string;
  targetPath?: string | null;
}

export interface CreateSupportNoticeParams {
  recipientId: string;
  actorId: string;
  type:
    | NotificationType.SUPPORT_REQUEST_CREATED
    | NotificationType.SUPPORT_REQUEST_ACCEPTED
    | NotificationType.SUPPORT_ADMIN_ADDED
    | NotificationType.SUPPORT_ADMIN_REMOVED
    | NotificationType.SUPPORT_ADMIN_ASSIGNED
    | NotificationType.SUPPORT_OUTREACH_INITIATED;
  title: string;
  description: string;
  targetPath?: string | null;
}

export interface CreateGroupNoticeParams {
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
    | NotificationType.GROUP_MEMBER_REMOVED
    | NotificationType.GROUP_LOCKED
    | NotificationType.GROUP_UNLOCKED
    | NotificationType.GROUP_REMOVED
    | NotificationType.GROUP_VIOLATION_FLAGGED
    | NotificationType.GROUP_AVATAR_VIOLATION_FLAGGED
    | NotificationType.GROUP_COVER_VIOLATION_FLAGGED;
  title: string;
  description: string;
  targetPath?: string | null;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  async createFriendRequest(
    recipientId: string,
    actorName: string,
    actorId: string,
  ) {
    return this.createAndEmit({
      recipientId,
      actorId,
      type: NotificationType.FRIEND_REQUEST,
      title: `${actorName} đã gửi cho bạn lời mời kết bạn`,
      description: 'Mở mục Bạn bè để chấp nhận hoặc từ chối lời mời.',
      targetPath: '/friends',
    });
  }

  async createFriendRequestAccepted(
    recipientId: string,
    actorName: string,
    actorId: string,
  ) {
    return this.createAndEmit({
      recipientId,
      actorId,
      type: NotificationType.FRIEND_REQUEST_ACCEPTED,
      title: `${actorName} đã chấp nhận lời mời kết bạn`,
      description: 'Hai bạn hiện đã là bạn bè trên Lyora.',
      targetPath: '/friends',
    });
  }

  async createModerationNotice(params: CreateModerationNoticeParams) {
    return this.createAndEmit({
      recipientId: params.recipientId,
      actorId: params.actorId,
      type: params.type,
      title: params.title.slice(0, 255),
      description: params.description.slice(0, 500),
      targetPath: params.targetPath ?? '/me',
    });
  }

  async createPostInteractionNotice(
    params: CreatePostInteractionNoticeParams,
  ): Promise<Notification> {
    return this.createAndEmit({
      recipientId: params.recipientId,
      actorId: params.actorId,
      type: params.type,
      title: params.title.slice(0, 255),
      description: params.description.slice(0, 500),
      targetPath: params.targetPath ?? '/',
    });
  }

  async createSystemNotice(
    params: CreateSystemNoticeParams,
  ): Promise<NotificationResponse> {
    return this.createAndEmit({
      recipientId: params.recipientId,
      actorId: params.actorId,
      type: NotificationType.SYSTEM_ANNOUNCEMENT,
      title: params.title.slice(0, 255),
      description: params.description.slice(0, 500),
      targetPath: null,
    });
  }

  async createSupportNotice(
    params: CreateSupportNoticeParams,
  ): Promise<NotificationResponse> {
    return this.createAndEmit({
      recipientId: params.recipientId,
      actorId: params.actorId,
      type: params.type,
      title: params.title.slice(0, 255),
      description: params.description.slice(0, 500),
      targetPath: params.targetPath ?? null,
    });
  }

  async createGroupNotice(
    params: CreateGroupNoticeParams,
  ): Promise<NotificationResponse> {
    return this.createAndEmit({
      recipientId: params.recipientId,
      actorId: params.actorId,
      type: params.type,
      title: params.title.slice(0, 255),
      description: params.description.slice(0, 500),
      targetPath: params.targetPath ?? '/groups',
    });
  }

  async createNotice(params: {
    recipientId: string;
    actorId: string;
    type: NotificationType;
    title: string;
    description: string;
    targetPath?: string | null;
  }): Promise<NotificationResponse> {
    return this.createAndEmit({
      recipientId: params.recipientId,
      actorId: params.actorId,
      type: params.type,
      title: params.title.slice(0, 255),
      description: params.description.slice(0, 500),
      targetPath: params.targetPath ?? null,
    });
  }

  private async createAndEmit(params: {
    recipientId: string;
    actorId: string;
    type: NotificationType;
    title: string;
    description: string;
    targetPath: string | null;
  }): Promise<NotificationResponse> {
    const [notification, actors] = await Promise.all([
      this.notificationRepository.save(
        this.notificationRepository.create({
          recipientId: params.recipientId,
          actorId: params.actorId,
          type: params.type,
          title: params.title,
          description: params.description,
          targetPath: params.targetPath,
          isRead: false,
        }),
      ),
      this.userRepository.find({
        where: { id: In([params.actorId]) },
        select: ['id', 'fullName', 'avatarUrl'],
      }),
    ]);

    const actorEntity = actors.find((item) => item.id === params.actorId);
    const response: NotificationResponse = {
      ...notification,
      actor: actorEntity
        ? {
            id: actorEntity.id,
            fullName: actorEntity.fullName,
            avatarUrl: actorEntity.avatarUrl ?? null,
          }
        : null,
    };
    this.realtimeGateway.emitToUser(
      response.recipientId,
      'notification.created',
      response,
    );
    return response;
  }

  async findMine(recipientId: string): Promise<NotificationResponse[]> {
    const notifications = await this.notificationRepository.find({
      where: { recipientId },
      order: { createdAt: 'DESC' },
      take: 30,
    });
    return this.withActors(notifications);
  }

  async findMinePaginated(
    recipientId: string,
    query: NotificationsQueryDto,
  ): Promise<PaginatedNotificationsResponse> {
    const notifications = await this.notificationRepository.find({
      where: { recipientId },
      order: { createdAt: 'DESC' },
    });
    const hydrated = await this.withActors(notifications);
    const unreadCount = hydrated.filter((item) => !item.isRead).length;

    const status = query.status ?? 'ALL';
    const statusFiltered = hydrated.filter((item) => {
      if (status === 'UNREAD') return !item.isRead;
      if (status === 'READ') return item.isRead;
      return true;
    });

    const normalizedQuery = normalizeSearchText(query.search ?? '');
    const tokens = normalizedQuery ? normalizedQuery.split(' ') : [];
    const filtered =
      tokens.length === 0
        ? statusFiltered
        : statusFiltered.filter((item) => {
            const corpus = this.buildSearchCorpus(item);
            return tokens.every((token) => corpus.includes(token));
          });

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const startIndex = (page - 1) * limit;
    const items = filtered.slice(startIndex, startIndex + limit);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages,
        unreadCount,
      },
    };
  }

  private buildSearchCorpus(notification: NotificationResponse): string {
    return normalizeSearchText(
      [
        notification.title,
        notification.description,
        notification.actor?.fullName ?? '',
        notification.type.replace(/_/g, ' '),
        notification.targetPath ?? '',
        NOTIFICATION_TYPE_SEARCH_KEYWORDS[notification.type] ?? '',
      ].join(' '),
    );
  }

  async markRead(recipientId: string, notificationId: string): Promise<void> {
    const notification = await this.notificationRepository.findOne({
      where: { id: notificationId, recipientId },
    });
    if (!notification) throw new NotFoundException('Không tìm thấy thông báo');
    if (!notification.isRead) {
      await this.notificationRepository.update(notification.id, {
        isRead: true,
      });
      this.realtimeGateway.emitToUser(recipientId, 'notification.updated', {
        notificationId: notification.id,
        isRead: true,
      });
    }
  }

  async markAllRead(recipientId: string): Promise<void> {
    await this.notificationRepository.update(
      { recipientId, isRead: false },
      { isRead: true },
    );
    this.realtimeGateway.emitToUser(recipientId, 'notification.updated', {
      allRead: true,
    });
  }

  private async withActors(
    notifications: Notification[],
  ): Promise<NotificationResponse[]> {
    if (notifications.length === 0) return [];

    const actorIds = [...new Set(notifications.map((item) => item.actorId))];
    const actors = await this.userRepository.find({
      where: { id: In(actorIds) },
      select: ['id', 'fullName', 'avatarUrl'],
    });
    const actorById = new Map(
      actors.map((actor) => [
        actor.id,
        {
          id: actor.id,
          fullName: actor.fullName,
          avatarUrl: actor.avatarUrl ?? null,
        } satisfies NotificationActor,
      ]),
    );

    return notifications.map((notification) => ({
      ...notification,
      actor: actorById.get(notification.actorId) ?? null,
    }));
  }
}
