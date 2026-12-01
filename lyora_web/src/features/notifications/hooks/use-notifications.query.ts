import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { notificationsService } from "../services/notifications.service";
import type { AppNotification } from "../types/notification.types";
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
}

export function useNotificationsQuery() {
  return useQuery({
    queryKey: notificationsKeys.mine(),
    queryFn: () => notificationsService.getMine(),
    staleTime: 5_000,
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsService.markRead(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: notificationsKeys.mine() });
      const previous = queryClient.getQueryData<AppNotification[]>(
        notificationsKeys.mine(),
      );
      applyNotificationReadUpdate(queryClient, { notificationId: id, isRead: true });
      return { previous };
    },
    onError: (_error, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(notificationsKeys.mine(), context.previous);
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
      await queryClient.cancelQueries({ queryKey: notificationsKeys.mine() });
      const previous = queryClient.getQueryData<AppNotification[]>(
        notificationsKeys.mine(),
      );
      applyNotificationReadUpdate(queryClient, { allRead: true });
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(notificationsKeys.mine(), context.previous);
      }
    },
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: notificationsKeys.all }),
  });
}
