import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isApiError, toast, useDebounce } from '@/core';
import {
  useAdminGroupStatisticsQuery,
  useAdminGroupsQuery,
  useFlagAdminGroupViolationMutation,
  useLockAdminGroupMutation,
  useRemoveAdminGroupMutation,
  useUnlockAdminGroupMutation,
  type AdminGroupItem,
  type AdminGroupStatusFilter,
  type GroupJoinPolicy,
  type GroupPrivacy,
} from '@/features/groups';
import { getAdminGroupDetailPath } from '@/routes/paths';
import type { AdminGroupActionMode } from './AdminGroupActionModal';

export type { AdminGroupActionMode };

function getErrorMessage(error: unknown): string {
  return isApiError(error)
    ? error.message
    : error instanceof Error && error.message
      ? error.message
      : 'Không thể thực hiện thao tác quản trị. Vui lòng thử lại.';
}

export function useAdminGroupsController() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 300);
  const [privacyFilter, setPrivacyFilter] = useState<'ALL' | GroupPrivacy>('ALL');
  const [statusFilter, setStatusFilter] = useState<AdminGroupStatusFilter>('ALL');
  const [joinPolicyFilter, setJoinPolicyFilter] = useState<'ALL' | GroupJoinPolicy>(
    'ALL',
  );
  const [moderationFilter, setModerationFilter] = useState<'ALL' | 'true' | 'false'>(
    'ALL',
  );

  const [actionModal, setActionModal] = useState<{
    mode: AdminGroupActionMode;
    group: AdminGroupItem;
  } | null>(null);
  const [unlockTarget, setUnlockTarget] = useState<AdminGroupItem | null>(null);

  const statsQuery = useAdminGroupStatisticsQuery();
  const listQuery = useAdminGroupsQuery({
    page,
    limit: 10,
    search: debouncedSearch,
    privacy: privacyFilter === 'ALL' ? undefined : privacyFilter,
    joinPolicy: joinPolicyFilter === 'ALL' ? undefined : joinPolicyFilter,
    status: statusFilter,
    requirePostApproval: moderationFilter === 'ALL' ? undefined : moderationFilter,
  });

  const lockMutation = useLockAdminGroupMutation();
  const unlockMutation = useUnlockAdminGroupMutation();
  const removeMutation = useRemoveAdminGroupMutation();
  const flagViolationMutation = useFlagAdminGroupViolationMutation();

  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    privacyFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    joinPolicyFilter !== 'ALL' ||
    moderationFilter !== 'ALL';

  const handleResetFilters = () => {
    setSearchInput('');
    setPrivacyFilter('ALL');
    setStatusFilter('ALL');
    setJoinPolicyFilter('ALL');
    setModerationFilter('ALL');
    setPage(1);
  };

  const handleRefresh = () => {
    void statsQuery.refetch();
    void listQuery.refetch();
  };

  const handleOpenDetail = (groupId: string) => {
    navigate(getAdminGroupDetailPath(groupId));
  };

  const handleOpenActionModal = (mode: AdminGroupActionMode, group: AdminGroupItem) => {
    setActionModal({ mode, group });
  };

  const handleCloseActionModal = () => {
    setActionModal(null);
  };

  const handleConfirmActionModal = async (reason: string) => {
    if (!actionModal) return;
    try {
      if (actionModal.mode === 'lock') {
        await lockMutation.mutateAsync({
          groupId: actionModal.group.id,
          reason,
        });
        toast.success(`Đã tạm khóa hội nhóm "${actionModal.group.name}".`);
      } else if (actionModal.mode === 'flag-group') {
        await flagViolationMutation.mutateAsync({
          groupId: actionModal.group.id,
          reason,
        });
        toast.success(`Đã đánh dấu vi phạm hội nhóm "${actionModal.group.name}".`);
      } else {
        await removeMutation.mutateAsync({
          groupId: actionModal.group.id,
          reason,
        });
        toast.success(`Đã giải tán hội nhóm "${actionModal.group.name}".`);
      }
      setActionModal(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleConfirmUnlock = async () => {
    if (!unlockTarget) return;
    try {
      await unlockMutation.mutateAsync(unlockTarget.id);
      toast.success(`Đã mở khóa hội nhóm "${unlockTarget.name}".`);
      setUnlockTarget(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return {
    page,
    searchInput,
    privacyFilter,
    statusFilter,
    joinPolicyFilter,
    moderationFilter,
    hasActiveFilters,

    stats: statsQuery.data ?? null,
    isLoadingStats: statsQuery.isLoading,
    groups: listQuery.data?.items ?? [],
    paginationMeta: listQuery.data?.meta ?? {
      page,
      limit: 10,
      totalItems: 0,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    },
    isLoadingList: listQuery.isLoading,
    isFetchingList: listQuery.isFetching,
    isListError: listQuery.isError,

    actionModal,
    unlockTarget,
    isSubmittingAction:
      lockMutation.isPending ||
      removeMutation.isPending ||
      flagViolationMutation.isPending,
    isUnlocking: unlockMutation.isPending,

    handleSearchChange: (value: string) => {
      setSearchInput(value);
      setPage(1);
    },
    handlePrivacyFilterChange: (value: 'ALL' | GroupPrivacy) => {
      setPrivacyFilter(value);
      setPage(1);
    },
    handleStatusFilterChange: (value: AdminGroupStatusFilter) => {
      setStatusFilter(value);
      setPage(1);
    },
    handleJoinPolicyFilterChange: (value: 'ALL' | GroupJoinPolicy) => {
      setJoinPolicyFilter(value);
      setPage(1);
    },
    handleModerationFilterChange: (value: 'ALL' | 'true' | 'false') => {
      setModerationFilter(value);
      setPage(1);
    },
    handleChangePage: setPage,
    handleResetFilters,
    handleRefresh,
    handleOpenDetail,
    handleOpenActionModal,
    handleCloseActionModal,
    handleConfirmActionModal,
    handleOpenUnlockConfirm: setUnlockTarget,
    handleCloseUnlockConfirm: () => setUnlockTarget(null),
    handleConfirmUnlock,
  };
}

export type AdminGroupsController = ReturnType<typeof useAdminGroupsController>;
