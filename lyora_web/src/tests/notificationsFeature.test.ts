import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import {
  applyNotificationReadUpdate,
  getNotificationTypeLabel,
  matchesNotificationSearch,
  normalizeNotificationSearchText,
  notificationsKeys,
  NotificationsService,
  resolveAdminNotificationRoute,
  upsertNotification,
  type AppNotification,
  type NotificationsRepository,
  type PaginatedNotificationsApiResponse,
  type PaginatedNotificationsResponse,
} from "@/features/notifications";

function createNotification(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: "notification-1",
    actorId: "actor-1",
    type: "POST_REACTED",
    title: "Minh Anh đã bày tỏ cảm xúc về bài viết của bạn",
    description: "Bài viết: \"Chào cộng đồng Lyora\"",
    targetPath: "/post/post-1",
    isRead: false,
    createdAt: "2026-12-01T03:00:00.000Z",
    actor: {
      id: "actor-1",
      fullName: "Minh Anh",
      avatarUrl: "https://example.test/avatar.png",
    },
    ...overrides,
  };
}

describe("notification realtime cache", () => {
  it("đưa thông báo socket mới lên đầu và không tạo bản sao", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(notificationsKeys.mine(), [
      createNotification({ id: "notification-older" }),
    ]);

    upsertNotification(queryClient, createNotification());
    upsertNotification(
      queryClient,
      createNotification({ title: "Nội dung thông báo đã cập nhật" }),
    );

    expect(queryClient.getQueryData<AppNotification[]>(notificationsKeys.mine())).toEqual([
      createNotification({ title: "Nội dung thông báo đã cập nhật" }),
      createNotification({ id: "notification-older" }),
    ]);
  });

  it("đồng bộ trạng thái đã đọc cho một thông báo hoặc toàn bộ danh sách", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(notificationsKeys.mine(), [
      createNotification(),
      createNotification({ id: "notification-2" }),
    ]);

    applyNotificationReadUpdate(queryClient, {
      notificationId: "notification-2",
      isRead: true,
    });
    expect(
      queryClient.getQueryData<AppNotification[]>(notificationsKeys.mine())?.[1]
        .isRead,
    ).toBe(true);

    applyNotificationReadUpdate(queryClient, { allRead: true });
    expect(
      queryClient
        .getQueryData<AppNotification[]>(notificationsKeys.mine())
        ?.every((item) => item.isRead),
    ).toBe(true);
  });

  it("đồng bộ trạng thái đã đọc và unreadCount trên các cache danh sách phân trang", () => {
    const queryClient = new QueryClient();
    const listKeyPage1 = notificationsKeys.list({ page: 1, limit: 15, status: "ALL" });
    const listKeySearch = notificationsKeys.list({ page: 1, limit: 15, search: "minh" });

    queryClient.setQueryData(notificationsKeys.mine(), [
      createNotification({ id: "n-1", isRead: false }),
      createNotification({ id: "n-3", isRead: false }),
    ]);

    queryClient.setQueryData<PaginatedNotificationsResponse>(listKeyPage1, {
      items: [
        createNotification({ id: "n-1", isRead: false }),
        createNotification({ id: "n-2", isRead: true }),
      ],
      meta: {
        page: 1,
        limit: 15,
        total: 3,
        totalPages: 1,
        unreadCount: 2,
      },
    });

    queryClient.setQueryData<PaginatedNotificationsResponse>(listKeySearch, {
      items: [createNotification({ id: "n-1", isRead: false })],
      meta: {
        page: 1,
        limit: 15,
        total: 1,
        totalPages: 1,
        unreadCount: 2,
      },
    });

    // Đọc thông báo chưa đọc có trong danh sách
    applyNotificationReadUpdate(queryClient, { notificationId: "n-1", isRead: true });
    const page1AfterSingle = queryClient.getQueryData<PaginatedNotificationsResponse>(listKeyPage1);
    const searchAfterSingle = queryClient.getQueryData<PaginatedNotificationsResponse>(listKeySearch);
    expect(page1AfterSingle?.items[0].isRead).toBe(true);
    expect(page1AfterSingle?.meta.unreadCount).toBe(1);
    expect(searchAfterSingle?.items[0].isRead).toBe(true);
    expect(searchAfterSingle?.meta.unreadCount).toBe(1);

    // Đọc lại thông báo đã đọc trước đó -> không trừ trùng unreadCount
    applyNotificationReadUpdate(queryClient, { notificationId: "n-1", isRead: true });
    expect(
      queryClient.getQueryData<PaginatedNotificationsResponse>(listKeyPage1)?.meta.unreadCount,
    ).toBe(1);

    // Đọc thông báo ở trang khác (có trong mine) -> vẫn giảm unreadCount
    applyNotificationReadUpdate(queryClient, { notificationId: "n-3", isRead: true });
    expect(
      queryClient.getQueryData<PaginatedNotificationsResponse>(listKeyPage1)?.meta.unreadCount,
    ).toBe(0);

    // Đánh dấu tất cả đã đọc trên dữ liệu có unreadCount > 0
    queryClient.setQueryData<PaginatedNotificationsResponse>(listKeyPage1, {
      items: [
        createNotification({ id: "n-1", isRead: false }),
        createNotification({ id: "n-2", isRead: false }),
      ],
      meta: { page: 1, limit: 15, total: 2, totalPages: 1, unreadCount: 2 },
    });

    applyNotificationReadUpdate(queryClient, { allRead: true });
    const afterAllRead = queryClient.getQueryData<PaginatedNotificationsResponse>(listKeyPage1);
    expect(afterAllRead?.items.every((item) => item.isRead)).toBe(true);
    expect(afterAllRead?.meta.unreadCount).toBe(0);
  });
});

describe("notification search utilities", () => {
  it("chuẩn hóa chuỗi tiếng Việt bỏ dấu, chuyển đ/Đ thành d và gom khoảng trắng", () => {
    expect(normalizeNotificationSearchText("  Đăng   bài   Khiếu Nại ĐẶC BIỆT  ")).toBe(
      "dang bai khieu nai dac biet",
    );
    expect(normalizeNotificationSearchText("Đánh dấu đã đọc")).toBe("danh dau da doc");
  });

  it("trả về nhãn tiếng Việt phù hợp cho loại thông báo", () => {
    expect(getNotificationTypeLabel("SYSTEM_ANNOUNCEMENT")).toBe("Thông báo hệ thống");
    expect(getNotificationTypeLabel("POST_APPEAL_SUBMITTED")).toBe("Khiếu nại bài viết");
    expect(getNotificationTypeLabel("POST_AI_REVIEW_SUBMITTED")).toBe("Bài viết chờ duyệt AI");
    expect(getNotificationTypeLabel("POST_AI_REVIEW_APPROVED")).toBe("Bài viết đã được duyệt");
    expect(getNotificationTypeLabel("POST_AI_REVIEW_REJECTED")).toBe("Từ chối đăng bài viết");
  });

  it("tìm kiếm tiếng Việt có dấu, không dấu, tiếng Anh, tên người gửi và nhiều từ khóa", () => {
    const appealNotification = createNotification({
      type: "POST_APPEAL_SUBMITTED",
      title: "Nguyễn Văn Đạt đã gửi khiếu nại bài viết",
      description: "Appeal submitted for moderation review",
      targetPath: "/admin/posts?tab=appeals",
      actor: {
        id: "actor-9",
        fullName: "Nguyễn Văn Đạt",
        avatarUrl: null,
      },
    });

    // Tiếng Việt có dấu & không dấu
    expect(matchesNotificationSearch(appealNotification, "khiếu nại")).toBe(true);
    expect(matchesNotificationSearch(appealNotification, "khieu nai")).toBe(true);
    expect(matchesNotificationSearch(appealNotification, "van dat")).toBe(true);
    expect(matchesNotificationSearch(appealNotification, "Nguyễn Văn Đạt")).toBe(true);

    // Tiếng Anh theo nội dung và từ khóa loại thông báo
    expect(matchesNotificationSearch(appealNotification, "appeal")).toBe(true);
    expect(matchesNotificationSearch(appealNotification, "moderation review")).toBe(true);

    // Nhiều từ khóa kết hợp giữa tên người gửi + loại thông báo
    expect(matchesNotificationSearch(appealNotification, "dat appeal")).toBe(true);
    expect(matchesNotificationSearch(appealNotification, "dat khieu nai")).toBe(true);

    // Từ khóa không khớp
    expect(matchesNotificationSearch(appealNotification, "anh bia")).toBe(false);
    expect(matchesNotificationSearch(appealNotification, "")).toBe(true);
  });
});

describe("resolveAdminNotificationRoute", () => {
  it("đánh dấu cố định không điều hướng cho SYSTEM_ANNOUNCEMENT hoặc targetPath rỗng/null", () => {
    const systemAnnouncement = createNotification({
      type: "SYSTEM_ANNOUNCEMENT",
      targetPath: "/admin/posts",
    });
    expect(resolveAdminNotificationRoute(systemAnnouncement)).toEqual({
      targetPath: null,
      isSystemFixed: true,
      destinationLabel: null,
    });

    const nullTarget = createNotification({
      type: "POST_VIOLATION_FLAGGED",
      targetPath: null,
    });
    expect(resolveAdminNotificationRoute(nullTarget)).toEqual({
      targetPath: null,
      isSystemFixed: true,
      destinationLabel: null,
    });
  });

  it("chặn đường dẫn ngoài hoặc protocol-relative để phòng chống open-redirect", () => {
    expect(
      resolveAdminNotificationRoute(
        createNotification({ targetPath: "https://evil.example/admin" }),
      ),
    ).toEqual({
      targetPath: null,
      isSystemFixed: true,
      destinationLabel: null,
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({ targetPath: "//evil.example/phish" }),
      ),
    ).toEqual({
      targetPath: null,
      isSystemFixed: true,
      destinationLabel: null,
    });
  });

  it("giữ nguyên và gắn nhãn đúng cho các đường dẫn Admin tường minh", () => {
    expect(
      resolveAdminNotificationRoute(
        createNotification({
          type: "POST_APPEAL_SUBMITTED",
          targetPath: "/admin/posts?tab=appeals",
        }),
      ),
    ).toEqual({
      targetPath: "/admin/posts?tab=appeals",
      isSystemFixed: false,
      destinationLabel: "Khiếu nại bài viết",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({
          type: "POST_AI_REVIEW_SUBMITTED",
          targetPath: "/admin/posts?tab=ai-reviews",
        }),
      ),
    ).toEqual({
      targetPath: "/admin/posts?tab=ai-reviews",
      isSystemFixed: false,
      destinationLabel: "Chờ duyệt AI",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({ targetPath: "/admin/posts?postId=post-42" }),
      ),
    ).toEqual({
      targetPath: "/admin/posts?postId=post-42",
      isSystemFixed: false,
      destinationLabel: "Chi tiết bài viết",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({ targetPath: "/admin/posts" }),
      ),
    ).toEqual({
      targetPath: "/admin/posts",
      isSystemFixed: false,
      destinationLabel: "Quản lý bài viết",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({ targetPath: "/admin/users/user-7" }),
      ),
    ).toEqual({
      targetPath: "/admin/users/user-7",
      isSystemFixed: false,
      destinationLabel: "Hồ sơ người dùng",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({ targetPath: "/admin/users" }),
      ),
    ).toEqual({
      targetPath: "/admin/users",
      isSystemFixed: false,
      destinationLabel: "Quản lý người dùng",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({ targetPath: "/admin" }),
      ),
    ).toEqual({
      targetPath: "/admin",
      isSystemFixed: false,
      destinationLabel: "Bảng điều khiển",
    });
  });

  it("chuyển đổi đường dẫn kiểu Client sang đường dẫn Admin tương ứng", () => {
    expect(
      resolveAdminNotificationRoute(
        createNotification({ targetPath: "/post/post-99" }),
      ),
    ).toEqual({
      targetPath: "/admin/posts?postId=post-99",
      isSystemFixed: false,
      destinationLabel: "Chi tiết bài viết",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({ targetPath: "/posts/post-100" }),
      ),
    ).toEqual({
      targetPath: "/admin/posts?postId=post-100",
      isSystemFixed: false,
      destinationLabel: "Chi tiết bài viết",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({
          type: "POST_APPEAL_SUBMITTED",
          targetPath: "/appeals",
        }),
      ),
    ).toEqual({
      targetPath: "/admin/posts?tab=appeals",
      isSystemFixed: false,
      destinationLabel: "Khiếu nại bài viết",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({
          type: "AVATAR_VIOLATION_FLAGGED",
          actorId: "user-55",
          targetPath: "/me",
        }),
      ),
    ).toEqual({
      targetPath: "/admin/users/user-55",
      isSystemFixed: false,
      destinationLabel: "Hồ sơ người dùng",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({
          type: "FRIEND_REQUEST",
          actorId: "",
          targetPath: "/friends",
        }),
      ),
    ).toEqual({
      targetPath: "/admin/users",
      isSystemFixed: false,
      destinationLabel: "Quản lý người dùng",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({
          type: "POST_VIOLATION_FLAGGED",
          targetPath: "/feed",
        }),
      ),
    ).toEqual({
      targetPath: "/admin/posts",
      isSystemFixed: false,
      destinationLabel: "Quản lý bài viết",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({
          type: "POST_REACTED",
          targetPath: "/unknown-client-route",
        }),
      ),
    ).toEqual({
      targetPath: "/admin/posts",
      isSystemFixed: false,
      destinationLabel: "Quản lý bài viết",
    });

    expect(
      resolveAdminNotificationRoute(
        createNotification({
          type: "OTHER_FUTURE_TYPE" as AppNotification["type"],
          targetPath: "/explore",
        }),
      ),
    ).toEqual({
      targetPath: "/admin",
      isSystemFixed: false,
      destinationLabel: "Bảng điều khiển",
    });
  });
});

describe("NotificationsService.getPaginated", () => {
  it("giải nén chuẩn envelope từ TransformResponseInterceptor thành { items, meta }", async () => {
    const sampleItems = [
      createNotification({ id: "n-1", isRead: false }),
      createNotification({ id: "n-2", isRead: true }),
    ];
    const mockEnvelope: PaginatedNotificationsApiResponse = {
      success: true,
      message: "Lấy danh sách thông báo thành công",
      data: sampleItems,
      meta: {
        page: 2,
        limit: 15,
        total: 17,
        totalPages: 2,
        unreadCount: 5,
      },
    };
    const getPaginatedMock = vi.fn().mockResolvedValue(mockEnvelope);
    const service = new NotificationsService({
      getPaginated: getPaginatedMock,
    } as unknown as NotificationsRepository);

    const result = await service.getPaginated({ page: 2, limit: 15, status: "ALL" });

    expect(getPaginatedMock).toHaveBeenCalledWith({
      page: 2,
      limit: 15,
      status: "ALL",
    });
    expect(result).toEqual({
      items: sampleItems,
      meta: {
        page: 2,
        limit: 15,
        total: 17,
        totalPages: 2,
        unreadCount: 5,
      },
    });
  });

  it("tạo fallback meta an toàn khi response.meta bị thiếu hoặc null", async () => {
    const sampleItems = [
      createNotification({ id: "n-1", isRead: false }),
      createNotification({ id: "n-2", isRead: true }),
      createNotification({ id: "n-3", isRead: false }),
    ];
    const mockEnvelope: PaginatedNotificationsApiResponse = {
      success: true,
      data: sampleItems,
      meta: null,
    };
    const service = new NotificationsService({
      getPaginated: vi.fn().mockResolvedValue(mockEnvelope),
    } as unknown as NotificationsRepository);

    const result = await service.getPaginated({ page: 1, limit: 10 });

    expect(result).toEqual({
      items: sampleItems,
      meta: {
        page: 1,
        limit: 10,
        total: 3,
        totalPages: 1,
        unreadCount: 2,
      },
    });
  });

  it("bỏ qua an toàn trong applyNotificationReadUpdate nếu cache phân trang thiếu items hoặc meta", () => {
    const queryClient = new QueryClient();
    const malformedKey = notificationsKeys.list({ page: 1, limit: 15 });
    queryClient.setQueryData(malformedKey, { items: undefined, meta: undefined });

    expect(() =>
      applyNotificationReadUpdate(queryClient, {
        notificationId: "n-1",
        isRead: true,
      }),
    ).not.toThrow();

    expect(() =>
      applyNotificationReadUpdate(queryClient, { allRead: true }),
    ).not.toThrow();
  });
});
