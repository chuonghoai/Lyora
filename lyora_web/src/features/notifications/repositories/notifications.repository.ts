import { apiClient, CORE_CONSTANTS, type ApiResponse } from "@/core";
import type {
  AppNotification,
  NotificationsListMeta,
  NotificationsListQueryParams,
} from "../types/notification.types";

export type PaginatedNotificationsApiResponse = Omit<
  ApiResponse<AppNotification[]>,
  "meta"
> & {
  meta?: (NotificationsListMeta & { totalItems?: number }) | null;
};

export class NotificationsRepository {
  getMine(): Promise<ApiResponse<AppNotification[]>> {
    return apiClient.get<
      ApiResponse<AppNotification[]>,
      ApiResponse<AppNotification[]>
    >(CORE_CONSTANTS.API_ENDPOINTS.NOTIFICATIONS);
  }

  getPaginated(
    params: NotificationsListQueryParams = {},
  ): Promise<PaginatedNotificationsApiResponse> {
    const cleanParams: NotificationsListQueryParams = {};
    if (params.page !== undefined) cleanParams.page = params.page;
    if (params.limit !== undefined) cleanParams.limit = params.limit;
    const trimmedSearch = params.search?.trim();
    if (trimmedSearch) cleanParams.search = trimmedSearch;
    if (params.status && params.status !== "ALL") cleanParams.status = params.status;

    return apiClient.get<
      PaginatedNotificationsApiResponse,
      PaginatedNotificationsApiResponse
    >(`${CORE_CONSTANTS.API_ENDPOINTS.NOTIFICATIONS}/all`, {
      params: cleanParams,
    });
  }

  markRead(id: string): Promise<ApiResponse<void>> {
    return apiClient.patch<ApiResponse<void>, ApiResponse<void>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.NOTIFICATIONS}/${encodeURIComponent(id)}/read`,
    );
  }

  markAllRead(): Promise<ApiResponse<void>> {
    return apiClient.patch<ApiResponse<void>, ApiResponse<void>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.NOTIFICATIONS}/read-all`,
    );
  }
}

export const notificationsRepository = new NotificationsRepository();
