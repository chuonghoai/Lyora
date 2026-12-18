import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isAdminRole, isApiError, toast, useAuthStore, useDebounce } from '@/core';
import {
  useAdminUsersOnlineStatusQuery,
  useAdminUsersQuery,
  useCreateAdminUserMutation,
  useDeleteUserMutation,
  type AdminUserOnlineFilter,
  type AdminUserRoleTab,
  type AdminUserSortBy,
  type AdminUserSortOrder,
  type AdminUserStatusFilter,
  type AdminUserSummaryItem,
  type CreateAdminUserPayload,
} from '@/features/user';
import { getAdminUserDetailPath, ROUTES } from '@/routes/paths';

export type AdminUserSortOption =
  | 'createdAt:DESC'
  | 'createdAt:ASC'
  | 'fullName:ASC'
  | 'isOnline:DESC';

const DEFAULT_PAGE_LIMIT = 10;

function parseSortOption(option: AdminUserSortOption): {
  sortBy: AdminUserSortBy;
  sortOrder: AdminUserSortOrder;
} {
  const [sortBy, sortOrder] = option.split(':') as [AdminUserSortBy, AdminUserSortOrder];
  return { sortBy, sortOrder };
}

export function useAdminUsersController() {
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);

  const [activeRoleTab, setActiveRoleTab] = useState<AdminUserRoleTab>('ALL');
  const [statusFilter, setStatusFilter] = useState<AdminUserStatusFilter>('ALL');
  const [onlineFilter, setOnlineFilter] = useState<AdminUserOnlineFilter>('ALL');
  const [sortOption, setSortOption] = useState<AdminUserSortOption>('createdAt:DESC');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createUserError, setCreateUserError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserSummaryItem | null>(null);

  const createUserMutation = useCreateAdminUserMutation();
  const deleteUserMutation = useDeleteUserMutation();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  const debouncedSearch = useDebounce(searchQuery.trim(), 350);
  const { sortBy, sortOrder } = parseSortOption(sortOption);

  const usersQuery = useAdminUsersQuery({
    page,
    limit: DEFAULT_PAGE_LIMIT,
    search: debouncedSearch || undefined,
    role: activeRoleTab,
    status: statusFilter,
    online: onlineFilter,
    sortBy,
    sortOrder,
  });

  const visibleUserIds = useMemo(
    () => (usersQuery.data?.items ?? []).map((item) => item.id),
    [usersQuery.data?.items],
  );
  const visibleIdsKey = visibleUserIds.join(',');

  const onlineStatusQuery = useAdminUsersOnlineStatusQuery(visibleUserIds, {
    enabled: !usersQuery.isPlaceholderData,
  });

  const lastRefreshedPageRef = useRef<number>(page);
  const refetchOnlineStatus = onlineStatusQuery.refetch;
  const isOnlineStatusFetching = onlineStatusQuery.isFetching;

  useEffect(() => {
    if (usersQuery.isPlaceholderData || !visibleIdsKey) return;
    if (lastRefreshedPageRef.current !== page) {
      lastRefreshedPageRef.current = page;
      if (!isOnlineStatusFetching) {
        void refetchOnlineStatus();
      }
    }
  }, [page, visibleIdsKey, usersQuery.isPlaceholderData, isOnlineStatusFetching, refetchOnlineStatus]);

  const handleSelectRoleTab = (role: AdminUserRoleTab) => {
    setActiveRoleTab(role);
    setPage(1);
  };

  const handleStatusFilterChange = (status: AdminUserStatusFilter) => {
    setStatusFilter(status);
    setPage(1);
  };

  const handleOnlineFilterChange = (online: AdminUserOnlineFilter) => {
    setOnlineFilter(online);
    setPage(1);
  };

  const handleSortOptionChange = (option: AdminUserSortOption) => {
    setSortOption(option);
    setPage(1);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setPage(1);
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setPage(1);
  };

  const handleResetFilters = () => {
    setActiveRoleTab('ALL');
    setStatusFilter('ALL');
    setOnlineFilter('ALL');
    setSortOption('createdAt:DESC');
    setSearchQuery('');
    setPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1) return;
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRefresh = async () => {
    try {
      const result = await usersQuery.refetch();
      if (result.isError) {
        toast.error('Không thể làm mới danh sách người dùng.');
        return;
      }
      if (visibleUserIds.length > 0) {
        void onlineStatusQuery.refetch();
      }
      toast.success('Đã cập nhật danh sách người dùng mới nhất.');
    } catch {
      toast.error('Không thể làm mới danh sách người dùng.');
    }
  };

  const handleOpenUserDetail = (userId: string) => {
    navigate(getAdminUserDetailPath(userId));
  };

  const handleMessageAdmin = (targetAdmin: AdminUserSummaryItem) => {
    if (
      !isAdminRole(targetAdmin.role) ||
      !targetAdmin.isActive ||
      targetAdmin.id === currentUser?.id
    ) {
      return;
    }
    navigate(
      `${ROUTES.ADMIN.MESSAGES}?tab=admin&draftAdminId=${encodeURIComponent(targetAdmin.id)}`,
      {
        state: {
          draftAdmin: {
            id: targetAdmin.id,
            fullName: targetAdmin.fullName,
            email: targetAdmin.email,
            avatarUrl: targetAdmin.avatarUrl ?? null,
            isOnline: targetAdmin.isOnline,
          },
        },
      },
    );
  };

  const handleOpenCreateModal = () => {
    setCreateUserError(null);
    setIsCreateModalOpen(true);
  };

  const handleCloseCreateModal = () => {
    if (createUserMutation.isPending) return;
    setCreateUserError(null);
    setIsCreateModalOpen(false);
  };

  const handleCreateUser = async (payload: CreateAdminUserPayload) => {
    setCreateUserError(null);
    try {
      const created = await createUserMutation.mutateAsync(payload);
      setIsCreateModalOpen(false);
      setPage(1);
      toast.success(`Đã tạo tài khoản ${created.fullName} (${created.email}).`);
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : 'Không thể tạo tài khoản mới lúc này. Vui lòng thử lại.';
      setCreateUserError(message);
    }
  };

  const canDeleteUser = (account: AdminUserSummaryItem): boolean =>
    Boolean(
      isSuperAdmin &&
        account.id !== currentUser?.id &&
        account.role !== 'SUPER_ADMIN',
    );

  const handleOpenDeleteConfirm = (account: AdminUserSummaryItem) => {
    if (!canDeleteUser(account) || deleteUserMutation.isPending) return;
    setDeleteTarget(account);
  };

  const handleCloseDeleteConfirm = () => {
    if (deleteUserMutation.isPending) return;
    setDeleteTarget(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteUserMutation.mutateAsync(deleteTarget.id);
      toast.success(`Đã xóa mềm và vô hiệu hóa tài khoản ${deleteTarget.fullName}.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể xóa tài khoản lúc này. Vui lòng thử lại.',
      );
    }
  };

  const data = usersQuery.data;
  const onlineStatusesMap = onlineStatusQuery.data?.statuses;

  const mergedItems = useMemo(() => {
    const baseItems = data?.items ?? [];
    if (!onlineStatusesMap) return baseItems;
    return baseItems.map((item) => {
      const polled = onlineStatusesMap[item.id];
      if (typeof polled !== 'boolean' || polled === item.isOnline) {
        return item;
      }
      return { ...item, isOnline: polled };
    });
  }, [data?.items, onlineStatusesMap]);

  const baseSummary = data?.summary ?? {
    all: 0,
    client: 0,
    admin: 0,
    superAdmin: 0,
    active: 0,
    locked: 0,
    online: 0,
  };

  const mergedSummary =
    typeof onlineStatusQuery.data?.onlineCount === 'number'
      ? { ...baseSummary, online: onlineStatusQuery.data.onlineCount }
      : baseSummary;

  const hasActiveFilter =
    activeRoleTab !== 'ALL' ||
    statusFilter !== 'ALL' ||
    onlineFilter !== 'ALL' ||
    Boolean(debouncedSearch);

  return {
    activeRoleTab,
    statusFilter,
    onlineFilter,
    sortOption,
    searchQuery,
    debouncedSearch,
    page,
    hasActiveFilter,
    items: mergedItems,
    meta: data?.meta ?? {
      page,
      limit: DEFAULT_PAGE_LIMIT,
      totalItems: 0,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    },
    summary: mergedSummary,
    isLoading: usersQuery.isLoading,
    isFetching: usersQuery.isFetching,
    isTransitioningData: usersQuery.isFetching && !usersQuery.isLoading,
    isRefreshingOnlineStatus: onlineStatusQuery.isFetching,
    lastOnlineCheckedAt: onlineStatusQuery.data?.checkedAt ?? null,
    isError: usersQuery.isError,
    currentUserId: currentUser?.id ?? null,
    isSuperAdmin,
    isCreateModalOpen,
    isCreatingUser: createUserMutation.isPending,
    createUserError,
    deleteTarget,
    isDeletingUser: deleteUserMutation.isPending,
    canDeleteUser,
    handleSelectRoleTab,
    handleStatusFilterChange,
    handleOnlineFilterChange,
    handleSortOptionChange,
    handleSearchChange,
    handleClearSearch,
    handleResetFilters,
    handlePageChange,
    handleRefresh,
    handleOpenUserDetail,
    handleMessageAdmin,
    handleOpenCreateModal,
    handleCloseCreateModal,
    handleCreateUser,
    handleOpenDeleteConfirm,
    handleCloseDeleteConfirm,
    handleConfirmDelete,
  };
}

export type AdminUsersController = ReturnType<typeof useAdminUsersController>;
