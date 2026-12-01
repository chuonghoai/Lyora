import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  applyNotificationReadUpdate,
  notificationsKeys,
  upsertNotification,
  type AppNotification,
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
});
