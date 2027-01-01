import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  isApiError,
  useAuthStore,
  useClickOutside,
  useDebounce,
  toast,
  webSocketService,
} from '@/core';
import { useLogoutMutation } from '@/features/auth';
import {
  applyNotificationReadUpdate,
  resolveAdminNotificationRoute,
  upsertNotification,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsListQuery,
  useNotificationsQuery,
  type AppNotification,
  type NotificationReadStatusFilter,
} from '@/features/notifications';
import { notificationsKeys } from '@/features/notifications/hooks/notifications.keys';
import { postKeys } from '@/features/posts';
import {
  normalizePendingCount,
  reportKeys,
  useAdminReportPendingCountQuery,
} from '@/features/reports';
import {
  supportKeys,
  useAdminSupportPendingCountQuery,
} from '@/features/support';
import { ROUTES } from '@/routes/paths';
import { useGlobalMessageUnreadRealtime } from '@/ui/shared/useGlobalMessageUnreadRealtime';
import { useSyncContentLimits } from '@/features/system';
import { useSessionRevokedRealtime } from '@/ui/shared/useSessionRevokedRealtime';
import { filterAdminNavItems, type AdminNavItem } from './adminNav';

function getRealtimeNotification(event: unknown): AppNotification | null {
  if (
    !event ||
    typeof event !== 'object' ||
    !('payload' in event) ||
    !event.payload ||
    typeof event.payload !== 'object'
  ) {
    return null;
  }
  const payload = event.payload;
  if (
    !('id' in payload) ||
    !('actorId' in payload) ||
    !('type' in payload) ||
    !('title' in payload) ||
    !('description' in payload) ||
    !('isRead' in payload) ||
    !('createdAt' in payload) ||
    typeof payload.id !== 'string' ||
    typeof payload.actorId !== 'string' ||
    typeof payload.type !== 'string' ||
    typeof payload.title !== 'string' ||
    typeof payload.description !== 'string' ||
    typeof payload.isRead !== 'boolean' ||
    typeof payload.createdAt !== 'string'
  ) {
    return null;
  }
  return payload as AppNotification;
}

function getRealtimeReadUpdate(
  event: unknown,
): { notificationId?: string; isRead?: boolean; allRead?: boolean } | null {
  if (
    !event ||
    typeof event !== 'object' ||
    !('payload' in event) ||
    !event.payload ||
    typeof event.payload !== 'object'
  ) {
    return null;
  }
  const payload = event.payload;
  if ('allRead' in payload && payload.allRead === true) {
    return { allRead: true };
  }
  if (
    'notificationId' in payload &&
    'isRead' in payload &&
    typeof payload.notificationId === 'string' &&
    payload.isRead === true
  ) {
    return { notificationId: payload.notificationId, isRead: true };
  }
  return null;
}

export function useAdminLayoutController() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const appTitle = import.meta.env.VITE_APP_TITLE || 'Lyora';

  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const logoutMutation = useLogoutMutation();
  const isLoggingOutRef = useRef(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const notificationsQuery = useNotificationsQuery();
  const supportPendingCountQuery = useAdminSupportPendingCountQuery({
    enabled: isAuthenticated,
  });
  const moderationPendingQuery = useAdminReportPendingCountQuery({
    enabled: isAuthenticated,
  });
  const { unreadSummary: unreadMessageSummary } =
    useGlobalMessageUnreadRealtime();
  const markNotificationReadMutation = useMarkNotificationReadMutation();
  const markAllReadMutation = useMarkAllNotificationsReadMutation();

  // Header local feature finder
  const [headerSearchQuery, setHeaderSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  // Header Notifications popover
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  // All Notifications Modal
  const [isAllNotificationsModalOpen, setIsAllNotificationsModalOpen] =
    useState(false);
  const [allNotificationsSearch, setAllNotificationsSearch] = useState('');
  const [allNotificationsStatus, setAllNotificationsStatus] =
    useState<NotificationReadStatusFilter>('ALL');
  const [allNotificationsPage, setAllNotificationsPage] = useState(1);
  const debouncedAllNotificationsSearch = useDebounce(
    allNotificationsSearch,
    250,
  );

  useEffect(() => {
    setAllNotificationsPage(1);
  }, [debouncedAllNotificationsSearch, allNotificationsStatus]);

  const allNotificationsQuery = useNotificationsListQuery(
    {
      page: allNotificationsPage,
      limit: 15,
      search: debouncedAllNotificationsSearch.trim() || undefined,
      status: allNotificationsStatus,
    },
    { enabled: isAllNotificationsModalOpen },
  );

  // Sidebar collapse & mobile drawer
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  useClickOutside(searchContainerRef, () => setIsSearchOpen(false));
  useClickOutside(notificationsRef, () => setIsNotificationsOpen(false));

  const notifications = useMemo(
    () => notificationsQuery.data ?? [],
    [notificationsQuery.data],
  );
  const unreadNotificationsCount = useMemo(
    () => notifications.filter((item) => !item.isRead).length,
    [notifications],
  );
  const pendingSupportCount = supportPendingCountQuery.data?.pendingCount ?? 0;

  const allNotifications = useMemo(
    () => allNotificationsQuery.data?.items ?? [],
    [allNotificationsQuery.data?.items],
  );
  const allNotificationsTotal = allNotificationsQuery.data?.meta?.total ?? 0;
  const allNotificationsTotalPages = Math.max(
    1,
    allNotificationsQuery.data?.meta?.totalPages ?? 1,
  );
  const allNotificationsUnreadCount =
    allNotificationsQuery.data?.meta?.unreadCount ?? unreadNotificationsCount;

  const searchResults = useMemo(
    () => filterAdminNavItems(headerSearchQuery),
    [headerSearchQuery],
  );

  // Đóng các menu/drawer khi chuyển route
  useEffect(() => {
    setIsMobileSidebarOpen(false);
    setIsSearchOpen(false);
    setIsNotificationsOpen(false);
    setIsAllNotificationsModalOpen(false);
  }, [location.pathname, location.search]);

  // Đóng nhanh các overlay bằng phím Escape
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSearchOpen(false);
        setIsNotificationsOpen(false);
        setIsMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useSessionRevokedRealtime();
  useSyncContentLimits(isAuthenticated);

  // Đồng bộ thông báo realtime qua Socket.IO cho Quản trị viên
  useEffect(() => {
    if (!isAuthenticated) {
      webSocketService.disconnect();
      return;
    }

    webSocketService.connect();
    const unsubscribeCreated = webSocketService.subscribe(
      'notification.created',
      (event) => {
        const realtimeNotification = getRealtimeNotification(event);
        if (realtimeNotification) {
          upsertNotification(queryClient, realtimeNotification);
          if (
            realtimeNotification.type === 'REPORT_SUBMITTED' ||
            realtimeNotification.type === 'ACCOUNT_APPEAL_SUBMITTED'
          ) {
            toast.info(realtimeNotification.description, {
              title: realtimeNotification.title,
            });
          }
        }
        void queryClient.invalidateQueries({ queryKey: notificationsKeys.all });
        void queryClient.invalidateQueries({ queryKey: postKeys.adminAppeals() });
        void queryClient.invalidateQueries({
          queryKey: postKeys.adminModerationReviewsRoot(),
        });
        void queryClient.invalidateQueries({ queryKey: postKeys.adminStats() });
        void queryClient.invalidateQueries({ queryKey: postKeys.adminLists() });
        void queryClient.invalidateQueries({ queryKey: supportKeys.all });
      },
    );
    const unsubscribeModeration = webSocketService.subscribe(
      'moderation.pending.updated',
      (event) => {
        const payload =
          event && typeof event === 'object' && 'payload' in event
            ? event.payload
            : null;
        queryClient.setQueryData(
          reportKeys.adminPendingCount(),
          normalizePendingCount(payload),
        );
        // Làm mới danh sách & thống kê trên trang "Báo cáo & Kiểm duyệt" nếu đang mở.
        void queryClient.invalidateQueries({
          queryKey: reportKeys.admin(),
          predicate: (query) => query.queryKey[2] !== 'pending-count',
        });
      },
    );
    const unsubscribeUpdated = webSocketService.subscribe(
      'notification.updated',
      (event) => {
        const update = getRealtimeReadUpdate(event);
        if (update) {
          applyNotificationReadUpdate(queryClient, update);
        }
        void queryClient.invalidateQueries({ queryKey: notificationsKeys.all });
      },
    );

    return () => {
      unsubscribeCreated();
      unsubscribeModeration();
      unsubscribeUpdated();
      webSocketService.disconnect();
    };
  }, [isAuthenticated, queryClient]);

  const handleLogout = () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    setIsLoggingOut(true);
    setIsNotificationsOpen(false);
    setIsSearchOpen(false);
    setIsMobileSidebarOpen(false);
    logoutMutation.logoutOptimistic();
    toast.clear();
    toast.success('Đăng xuất thành công.');
    navigate(ROUTES.AUTH.LOGIN, { replace: true, state: null });
  };

  const handleOpenSearch = () => {
    setIsSearchOpen(true);
  };

  const handleHeaderSearchChange = (value: string) => {
    setHeaderSearchQuery(value);
    setIsSearchOpen(true);
  };

  const handleSelectSearchItem = (item: AdminNavItem) => {
    if (!item.implemented) {
      return;
    }
    setIsSearchOpen(false);
    setHeaderSearchQuery('');
    navigate(item.path);
  };

  const handleHeaderSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const firstImplemented = searchResults.find((item) => item.implemented);
    if (firstImplemented) {
      handleSelectSearchItem(firstImplemented);
      return;
    }
    if (searchResults.length === 0) {
      toast.info('Không tìm thấy chức năng quản trị phù hợp.');
    }
  };

  const handleClearHeaderSearch = () => {
    setHeaderSearchQuery('');
    setIsSearchOpen(true);
  };

  const handleToggleSidebarCollapse = () => {
    setIsSidebarCollapsed((prev) => !prev);
  };

  const handleOpenMobileSidebar = () => {
    setIsMobileSidebarOpen(true);
  };

  const handleCloseMobileSidebar = () => {
    setIsMobileSidebarOpen(false);
  };

  const handleToggleNotifications = () => {
    setIsNotificationsOpen((prev) => !prev);
    setIsSearchOpen(false);
  };

  const handleSelectNotification = async (notification: AppNotification) => {
    if (!notification.isRead) {
      try {
        await markNotificationReadMutation.mutateAsync(notification.id);
      } catch {
        // Không chặn điều hướng nếu đánh dấu đọc thất bại tạm thời
      }
    }
    const route = resolveAdminNotificationRoute(notification);
    if (route.isSystemFixed || !route.targetPath) {
      return;
    }
    setIsNotificationsOpen(false);
    setIsAllNotificationsModalOpen(false);
    navigate(route.targetPath);
  };

  const handleMarkAllNotificationsRead = async () => {
    if (
      (unreadNotificationsCount === 0 && allNotificationsUnreadCount === 0) ||
      markAllReadMutation.isPending
    ) {
      return;
    }
    try {
      await markAllReadMutation.mutateAsync();
    } catch (error) {
      toast.error(
        isApiError(error)
          ? error.message
          : 'Không thể đánh dấu tất cả thông báo đã đọc. Vui lòng thử lại.',
      );
    }
  };

  const handleRetryNotifications = () => {
    void notificationsQuery.refetch();
  };

  const handleOpenAllNotificationsModal = () => {
    setIsNotificationsOpen(false);
    setIsSearchOpen(false);
    setIsAllNotificationsModalOpen(true);
  };

  const handleCloseAllNotificationsModal = () => {
    setIsAllNotificationsModalOpen(false);
  };

  const handleAllNotificationsSearchChange = (value: string) => {
    setAllNotificationsSearch(value);
  };

  const handleClearAllNotificationsSearch = () => {
    setAllNotificationsSearch('');
  };

  const handleAllNotificationsStatusChange = (
    status: NotificationReadStatusFilter,
  ) => {
    setAllNotificationsStatus(status);
  };

  const handleResetAllNotificationsFilters = () => {
    setAllNotificationsSearch('');
    setAllNotificationsStatus('ALL');
    setAllNotificationsPage(1);
  };

  const handleAllNotificationsPageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > allNotificationsTotalPages) return;
    setAllNotificationsPage(nextPage);
  };

  const handleRetryAllNotifications = () => {
    void allNotificationsQuery.refetch();
  };

  return {
    location,
    appTitle,
    user,
    isLoggingOut: isLoggingOut || logoutMutation.isPending,
    headerSearchQuery,
    isSearchOpen,
    searchResults,
    searchContainerRef,
    notifications,
    unreadNotificationsCount,
    pendingSupportCount,
    moderationPending: moderationPendingQuery.data,
    isNotificationsOpen,
    isLoadingNotifications: notificationsQuery.isLoading,
    isNotificationsError: notificationsQuery.isError,
    isMarkingAllNotificationsRead: markAllReadMutation.isPending,
    notificationsRef,
    isAllNotificationsModalOpen,
    allNotifications,
    allNotificationsTotal,
    allNotificationsTotalPages,
    allNotificationsUnreadCount,
    allNotificationsPage,
    allNotificationsSearch,
    allNotificationsStatus,
    unreadMessagesCount: unreadMessageSummary.total,
    isLoadingAllNotifications: allNotificationsQuery.isLoading,
    isFetchingAllNotifications: allNotificationsQuery.isFetching,
    isAllNotificationsError: allNotificationsQuery.isError,
    isSidebarCollapsed,
    isMobileSidebarOpen,
    handleLogout,
    handleOpenSearch,
    handleHeaderSearchChange,
    handleHeaderSearchSubmit,
    handleSelectSearchItem,
    handleClearHeaderSearch,
    handleToggleNotifications,
    handleSelectNotification,
    handleMarkAllNotificationsRead,
    handleRetryNotifications,
    handleOpenAllNotificationsModal,
    handleCloseAllNotificationsModal,
    handleAllNotificationsSearchChange,
    handleClearAllNotificationsSearch,
    handleAllNotificationsStatusChange,
    handleResetAllNotificationsFilters,
    handleAllNotificationsPageChange,
    handleRetryAllNotifications,
    handleToggleSidebarCollapse,
    handleOpenMobileSidebar,
    handleCloseMobileSidebar,
  };
}

export type AdminLayoutController = ReturnType<typeof useAdminLayoutController>;
