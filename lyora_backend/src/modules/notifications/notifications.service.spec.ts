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
});
