import type { NotificationsListQueryParams } from "../types/notification.types";

export const notificationsKeys = {
  all: ["notifications"] as const,
  mine: () => [...notificationsKeys.all, "mine"] as const,
  lists: () => [...notificationsKeys.all, "list"] as const,
  list: (params: NotificationsListQueryParams = {}) =>
    [...notificationsKeys.lists(), params] as const,
};
