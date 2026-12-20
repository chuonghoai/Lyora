import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { notificationsService } from "../services/notifications.service";
import type {
  AppNotification,
  NotificationsListQueryParams,
  PaginatedNotificationsResponse,
} from "../types/notification.types";
import { notificationsKeys } from "./notifications.keys";

export function upsertNotification(
  queryClient: QueryClient,
  notification: AppNotification,
): void {
  queryClient.setQueryData<AppNotification[]>(
    notificationsKeys.mine(),
    (current) => {
      const remaining = (current ?? []).filter(
        (item) => item.id !== notification.id,
      );
      return [notification, ...remaining].slice(0, 30);
    },
  );
}

export function applyNotificationReadUpdate(
  queryClient: QueryClient,
  payload: { notificationId?: string; isRead?: boolean; allRead?: boolean },
): void {
  const previousMine = queryClient.getQueryData<AppNotification[]>(
    notificationsKeys.mine(),
  );
  const targetInMine = payload.notificationId
    ? previousMine?.find((item) => item.id === payload.notificationId)
    : undefined;

  queryClient.setQueryData<AppNotification[]>(
    notificationsKeys.mine(),
    (current) =>
      current?.map((notification) => {
        if (payload.allRead) return { ...notification, isRead: true };
        if (payload.notificationId === notification.id && payload.isRead) {
          return { ...notification, isRead: true };
        }
        return notification;
      }),
  );

  queryClient.setQueriesData<PaginatedNotificationsResponse>(
    { queryKey: notificationsKeys.lists() },
    (current) => {
      if (!current || !Array.isArray(current.items) || !current.meta) {
        return current;
      }

      if (payload.allRead) {
        return {
          ...current,
          items: current.items.map((item) =>
            item.isRead ? item : { ...item, isRead: true },
          ),
          meta: {
            ...current.meta,
            unreadCount: 0,
          },
        };
      }

      if (payload.notificationId && payload.isRead) {
        const targetInList = current.items.find(
          (item) => item.id === payload.notificationId,
        );
        const didMarkUnread = targetInList
          ? !targetInList.isRead
          : Boolean(targetInMine && !targetInMine.isRead);

        if (!targetInList && !didMarkUnread) {
          return current;
        }

        return {
          ...current,
          items: targetInList
            ? current.items.map((item) =>
                item.id === payload.notificationId
                  ? { ...item, isRead: true }
                  : item,
              )
            : current.items,
          meta: didMarkUnread
            ? {
                ...current.meta,
                unreadCount: Math.max(0, current.meta.unreadCount - 1),
              }
            : current.meta,
        };
      }

      return current;
    },
  );
}

export function useNotificationsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: notificationsKeys.mine(),
    queryFn: () => notificationsService.getMine(),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
  });
}

export function useNotificationsListQuery(
  params: NotificationsListQueryParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: notificationsKeys.list(params),
    queryFn: () => notificationsService.getPaginated(params),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    enabled: options?.enabled ?? true,
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsService.markRead(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: notificationsKeys.all });
      const previousMine = queryClient.getQueryData<AppNotification[]>(
        notificationsKeys.mine(),
      );
      const previousLists =
        queryClient.getQueriesData<PaginatedNotificationsResponse>({
          queryKey: notificationsKeys.lists(),
        });
      applyNotificationReadUpdate(queryClient, {
        notificationId: id,
        isRead: true,
      });
      return { previousMine, previousLists };
    },
    onError: (_error, _id, context) => {
      if (context?.previousMine) {
        queryClient.setQueryData(
          notificationsKeys.mine(),
          context.previousMine,
        );
      }
      if (context?.previousLists) {
        for (const [queryKey, data] of context.previousLists) {
          queryClient.setQueryData(queryKey, data);
        }
      }
    },
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: notificationsKeys.all }),
  });
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => notificationsService.markAllRead(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: notificationsKeys.all });
      const previousMine = queryClient.getQueryData<AppNotification[]>(
        notificationsKeys.mine(),
      );
      const previousLists =
        queryClient.getQueriesData<PaginatedNotificationsResponse>({
          queryKey: notificationsKeys.lists(),
        });
      applyNotificationReadUpdate(queryClient, { allRead: true });
      return { previousMine, previousLists };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousMine) {
        queryClient.setQueryData(
          notificationsKeys.mine(),
          context.previousMine,
        );
      }
      if (context?.previousLists) {
        for (const [queryKey, data] of context.previousLists) {
          queryClient.setQueryData(queryKey, data);
        }
      }
    },
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: notificationsKeys.all }),
  });
}
