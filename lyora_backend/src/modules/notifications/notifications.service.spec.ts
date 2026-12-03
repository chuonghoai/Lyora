import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Notification, NotificationType } from './entities/notification.entity';
import { NotificationsService } from './notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { User } from '../users/entities/user.entity';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let notificationRepository: jest.Mocked<
    Pick<
      Repository<Notification>,
      'create' | 'save' | 'find' | 'findOne' | 'update'
    >
  >;
  let realtimeGateway: jest.Mocked<Pick<RealtimeGateway, 'emitToUser'>>;
  let userRepository: jest.Mocked<Pick<Repository<User>, 'find'>>;

  beforeEach(() => {
    notificationRepository = {
      create: jest.fn(
        (payload: Partial<Notification>) => payload as Notification,
      ),
      save: jest.fn(async (entity: Notification) =>
        Promise.resolve({
          ...entity,
          id: 'noti-1',
          createdAt: new Date('2026-11-28T14:20:00.000Z'),
          updatedAt: new Date('2026-11-28T14:20:00.000Z'),
        }),
      ),
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    realtimeGateway = {
      emitToUser: jest.fn(),
    };
    userRepository = {
      find: jest.fn().mockResolvedValue([]),
    };

    service = new NotificationsService(
      notificationRepository as unknown as Repository<Notification>,
      userRepository as unknown as Repository<User>,
      realtimeGateway as unknown as RealtimeGateway,
    );
  });

  it('lưu DB và phát notification.created qua Socket.IO cho lời mời kết bạn và chấp nhận kết bạn', async () => {
    userRepository.find.mockResolvedValue([
      {
        id: 'user-a',
        fullName: 'Nguyễn Văn A',
        avatarUrl: 'https://example.test/a.png',
      } as User,
    ]);
    const req = await service.createFriendRequest(
      'user-b',
      'Nguyễn Văn A',
      'user-a',
    );
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      'user-b',
      'notification.created',
      req,
    );
    expect(req.actor).toEqual({
      id: 'user-a',
      fullName: 'Nguyễn Văn A',
      avatarUrl: 'https://example.test/a.png',
    });

    const accepted = await service.createFriendRequestAccepted(
      'user-a',
      'Trần Thị B',
      'user-b',
    );
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      'user-a',
      'notification.created',
      accepted,
    );
  });

  it('lưu DB và phát notification.created qua Socket.IO cho thông báo kiểm duyệt & khiếu nại', async () => {
    const hiddenNotice = await service.createModerationNotice({
      recipientId: 'client-1',
      actorId: 'admin-1',
      type: NotificationType.POST_HIDDEN,
      title: 'Bài viết đã bị ẩn',
      description: 'Vi phạm quy tắc cộng đồng',
      targetPath: '/post/post-1',
    });

    expect(hiddenNotice.type).toBe(NotificationType.POST_HIDDEN);
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      'client-1',
      'notification.created',
      hiddenNotice,
    );

    const appealNotice = await service.createModerationNotice({
      recipientId: 'admin-1',
      actorId: 'client-1',
      type: NotificationType.POST_APPEAL_SUBMITTED,
      title: 'Có khiếu nại mới',
      description: 'Người dùng gửi khiếu nại bài viết',
      targetPath: '/admin/posts?tab=appeals',
    });

    expect(appealNotice.type).toBe(NotificationType.POST_APPEAL_SUBMITTED);
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      'admin-1',
      'notification.created',
      appealNotice,
    );
  });

  it('phát notification.updated qua Socket.IO khi đánh dấu đã đọc và đọc tất cả', async () => {
    (notificationRepository.findOne as jest.Mock).mockResolvedValueOnce(null);
    await expect(service.markRead('user-1', 'missing-id')).rejects.toThrow(
      NotFoundException,
    );

    (notificationRepository.findOne as jest.Mock).mockResolvedValueOnce({
      id: 'noti-1',
      recipientId: 'user-1',
      isRead: false,
    });
    await service.markRead('user-1', 'noti-1');
    expect(notificationRepository.update).toHaveBeenCalledWith('noti-1', {
      isRead: true,
    });
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      'user-1',
      'notification.updated',
      { notificationId: 'noti-1', isRead: true },
    );

    await service.markAllRead('user-1');
    expect(notificationRepository.update).toHaveBeenCalledWith(
      { recipientId: 'user-1', isRead: false },
      { isRead: true },
    );
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      'user-1',
      'notification.updated',
      { allRead: true },
    );
  });

  it('lưu DB và phát notification.created qua Socket.IO cho tương tác thích và bình luận bài viết', async () => {
    const reactNotice = await service.createPostInteractionNotice({
      recipientId: 'author-1',
      actorId: 'client-2',
      type: NotificationType.POST_REACTED,
      title: 'Minh Anh đã bày tỏ cảm xúc Yêu thích về bài viết của bạn',
      description: 'Bài viết: "Hôm nay trời đẹp"',
      targetPath: '/post/post-1',
    });
    expect(reactNotice.type).toBe(NotificationType.POST_REACTED);
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      'author-1',
      'notification.created',
      reactNotice,
    );

    const commentNotice = await service.createPostInteractionNotice({
      recipientId: 'author-1',
      actorId: 'client-2',
      type: NotificationType.POST_COMMENTED,
      title: 'Minh Anh đã bình luận vào bài viết của bạn',
      description: 'Nội dung: "Ảnh đẹp quá"',
      targetPath: '/post/post-1',
    });
    expect(commentNotice.type).toBe(NotificationType.POST_COMMENTED);

    const replyNotice = await service.createPostInteractionNotice({
      recipientId: 'commenter-1',
      actorId: 'client-3',
      type: NotificationType.COMMENT_REPLIED,
      title: 'Hoàng Nam đã trả lời bình luận của bạn',
      description: 'Nội dung: "Đồng ý luôn"',
      targetPath: '/post/post-1',
    });
    expect(replyNotice.type).toBe(NotificationType.COMMENT_REPLIED);

    const commentReactionNotice = await service.createPostInteractionNotice({
      recipientId: 'commenter-1',
      actorId: 'client-3',
      type: NotificationType.COMMENT_REACTED,
      title: 'Hoàng Nam đã bày tỏ cảm xúc Yêu thích về bình luận của bạn',
      description: 'Bình luận: "Đồng ý luôn"',
      targetPath: '/post/post-1',
    });
    expect(commentReactionNotice.type).toBe(NotificationType.COMMENT_REACTED);

    const shareNotice = await service.createPostInteractionNotice({
      recipientId: 'author-1',
      actorId: 'client-4',
      type: NotificationType.POST_SHARED,
      title: 'Thu Hà đã chia sẻ bài viết của bạn lên bảng tin',
      description: 'Nội dung: "Bài viết rất hữu ích"',
      targetPath: '/post/repost-1',
    });
    expect(shareNotice.type).toBe(NotificationType.POST_SHARED);
  });

  it('tạo thông báo hệ thống cố định với targetPath null và phát notification.created', async () => {
    userRepository.find.mockResolvedValue([
      {
        id: 'system-1',
        fullName: 'Hệ thống Lyora',
        avatarUrl: null,
      } as User,
    ]);

    const notice = await service.createSystemNotice({
      recipientId: 'admin-1',
      actorId: 'system-1',
      title: 'Bảo trì hệ thống định kỳ',
      description: 'Hệ thống sẽ nâng cấp lúc 02:00 ngày mai.',
    });

    expect(notice.type).toBe(NotificationType.SYSTEM_ANNOUNCEMENT);
    expect(notice.targetPath).toBeNull();
    expect(notificationRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: 'admin-1',
        actorId: 'system-1',
        type: NotificationType.SYSTEM_ANNOUNCEMENT,
        targetPath: null,
        isRead: false,
      }),
    );
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      'admin-1',
      'notification.created',
      notice,
    );
  });

  it('hỗ trợ phân trang, lọc trạng thái, đếm chưa đọc và tìm kiếm tiếng Việt không dấu lẫn tiếng Anh', async () => {
    const sampleNotifications = [
      {
        id: 'noti-1',
        recipientId: 'admin-1',
        actorId: 'client-1',
        type: NotificationType.POST_APPEAL_SUBMITTED,
        title: 'Có khiếu nại mới',
        description: 'Người dùng gửi khiếu nại bài viết đã bị ẩn',
        targetPath: '/admin/posts?tab=appeals',
        isRead: false,
        createdAt: new Date('2026-12-03T08:00:00.000Z'),
      },
      {
        id: 'noti-2',
        recipientId: 'admin-1',
        actorId: 'system-1',
        type: NotificationType.SYSTEM_ANNOUNCEMENT,
        title: 'Thông báo hệ thống: Nâng cấp máy chủ',
        description: 'Scheduled maintenance tonight for database indexing.',
        targetPath: null,
        isRead: true,
        createdAt: new Date('2026-12-03T07:00:00.000Z'),
      },
      {
        id: 'noti-3',
        recipientId: 'admin-1',
        actorId: 'client-2',
        type: NotificationType.POST_VIOLATION_FLAGGED,
        title: 'Phát hiện vi phạm bài viết',
        description: 'Nội dung chứa từ khóa nhạy cảm cần kiểm duyệt',
        targetPath: '/post/post-99',
        isRead: false,
        createdAt: new Date('2026-12-03T06:00:00.000Z'),
      },
    ] as Notification[];

    notificationRepository.find.mockResolvedValue(sampleNotifications);
    userRepository.find.mockResolvedValue([
      {
        id: 'client-1',
        fullName: 'Nguyễn Minh Anh',
        avatarUrl: null,
      } as User,
      {
        id: 'system-1',
        fullName: 'Đội ngũ Lyora',
        avatarUrl: null,
      } as User,
      {
        id: 'client-2',
        fullName: 'Trần Hoàng Nam',
        avatarUrl: null,
      } as User,
    ]);

    const page1 = await service.findMinePaginated('admin-1', {
      page: 1,
      limit: 2,
    });
    expect(page1.items.map((item) => item.id)).toEqual(['noti-1', 'noti-2']);
    expect(page1.meta).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
      unreadCount: 2,
    });

    const page2 = await service.findMinePaginated('admin-1', {
      page: 2,
      limit: 2,
    });
    expect(page2.items.map((item) => item.id)).toEqual(['noti-3']);

    const unreadOnly = await service.findMinePaginated('admin-1', {
      status: 'UNREAD',
    });
    expect(unreadOnly.items.map((item) => item.id)).toEqual([
      'noti-1',
      'noti-3',
    ]);
    expect(unreadOnly.meta.unreadCount).toBe(2);

    const readOnly = await service.findMinePaginated('admin-1', {
      status: 'READ',
    });
    expect(readOnly.items.map((item) => item.id)).toEqual(['noti-2']);
    expect(readOnly.meta.unreadCount).toBe(2);

    const viNoAccent = await service.findMinePaginated('admin-1', {
      search: 'khieu nai',
    });
    expect(viNoAccent.items.map((item) => item.id)).toEqual(['noti-1']);

    const englishKeyword = await service.findMinePaginated('admin-1', {
      search: 'appeal',
    });
    expect(englishKeyword.items.map((item) => item.id)).toEqual(['noti-1']);

    const englishSystem = await service.findMinePaginated('admin-1', {
      search: 'system maintenance',
    });
    expect(englishSystem.items.map((item) => item.id)).toEqual(['noti-2']);

    const actorSearch = await service.findMinePaginated('admin-1', {
      search: 'doi ngu lyora',
    });
    expect(actorSearch.items.map((item) => item.id)).toEqual(['noti-2']);

    const emptySearch = await service.findMinePaginated('admin-1', {
      search: 'khong ton tai',
    });
    expect(emptySearch.items).toEqual([]);
    expect(emptySearch.meta).toEqual({
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 1,
      unreadCount: 2,
    });
  });
});
