import {
  notificationsRepository,
  NotificationsRepository,
} from "../repositories/notifications.repository";
import type {
  AppNotification,
  NotificationsListQueryParams,
  PaginatedNotificationsResponse,
} from "../types/notification.types";

export class NotificationsService {
  private readonly repository: NotificationsRepository;

  constructor(repository: NotificationsRepository = notificationsRepository) {
    this.repository = repository;
  }

  async getMine(): Promise<AppNotification[]> {
    return (await this.repository.getMine()).data;
  }

  async getPaginated(
    params: NotificationsListQueryParams = {},
  ): Promise<PaginatedNotificationsResponse> {
    const response = await this.repository.getPaginated(params);
    const items = Array.isArray(response.data) ? response.data : [];
    const rawMeta = response.meta;
    const page = rawMeta?.page ?? params.page ?? 1;
    const limit = rawMeta?.limit ?? params.limit ?? 20;
    const total = rawMeta?.total ?? rawMeta?.totalItems ?? items.length;
    const totalPages = Math.max(
      1,
      rawMeta?.totalPages ?? Math.ceil(total / Math.max(1, limit)),
    );
    const unreadCount =
      rawMeta?.unreadCount ?? items.filter((item) => !item.isRead).length;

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

  async markRead(id: string): Promise<void> {
    await this.repository.markRead(id);
  }

  async markAllRead(): Promise<void> {
    await this.repository.markAllRead();
  }
}

export const notificationsService = new NotificationsService();
