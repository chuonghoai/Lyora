import { useState } from 'react';
import { isApiError, toast, useDebounce } from '@/core';
import {
  useAdminGroupDetailQuery,
  useAdminGroupMembersQuery,
  useAdminGroupPostsQuery,
  useAdminGroupStatisticsQuery,
  useAdminGroupsQuery,
  useLockAdminGroupMutation,
  useRemoveAdminGroupMutation,
  useUnlockAdminGroupMutation,
  useUpdateAdminGroupSettingsMutation,
  type AdminGroupItem,
  type AdminGroupStatusFilter,
  type AdminUpdateGroupSettingsPayload,
  type GroupJoinPolicy,
  type GroupPrivacy,
} from '@/features/groups';
import { useRemoveAdminPostMutation } from '@/features/posts';

export type AdminGroupDetailTab = 'overview' | 'members' | 'posts';
export type AdminGroupActionMode = 'lock' | 'remove';

function getErrorMessage(error: unknown): string {
  return isApiError(error)
    ? error.message
    : error instanceof Error && error.message
      ? error.message
      : 'Không thể thực hiện thao tác quản trị. Vui lòng thử lại.';
}

export function useAdminGroupsController() {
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

  const [detailGroupId, setDetailGroupId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<AdminGroupDetailTab>('overview');
  const [detailMembersPage, setDetailMembersPage] = useState(1);
  const [detailPostsPage, setDetailPostsPage] = useState(1);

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

  const detailQuery = useAdminGroupDetailQuery(detailGroupId);
  const detailMembersQuery = useAdminGroupMembersQuery(
    detailGroupId,
    { page: detailMembersPage, limit: 10 },
    { enabled: Boolean(detailGroupId) && detailTab === 'members' },
  );
  const detailPostsQuery = useAdminGroupPostsQuery(
    detailGroupId,
    { page: detailPostsPage, limit: 8 },
    { enabled: Boolean(detailGroupId) && detailTab === 'posts' },
  );

  const lockMutation = useLockAdminGroupMutation();
  const unlockMutation = useUnlockAdminGroupMutation();
  const updateSettingsMutation = useUpdateAdminGroupSettingsMutation();
  const removeMutation = useRemoveAdminGroupMutation();
  const removePostMutation = useRemoveAdminPostMutation();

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
    if (detailGroupId) {
      void detailQuery.refetch();
    }
  };

  const handleOpenDetail = (groupId: string) => {
    setDetailGroupId(groupId);
    setDetailTab('overview');
    setDetailMembersPage(1);
    setDetailPostsPage(1);
  };

  const handleCloseDetail = () => {
    setDetailGroupId(null);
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
      } else {
        await removeMutation.mutateAsync({
          groupId: actionModal.group.id,
          reason,
        });
        toast.success(`Đã giải tán hội nhóm "${actionModal.group.name}".`);
        if (detailGroupId === actionModal.group.id) {
          setDetailGroupId(null);
        }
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

  const handleUpdateGroupSettings = async (
    groupId: string,
    payload: AdminUpdateGroupSettingsPayload,
  ) => {
    try {
      await updateSettingsMutation.mutateAsync({ groupId, payload });
      toast.success('Đã cập nhật cấu hình hội nhóm.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleRemoveGroupPost = async (postId: string) => {
    try {
      await removePostMutation.mutateAsync({
        postId,
        reason: 'Gỡ bỏ bởi quản trị viên hệ thống khi rà soát hội nhóm',
      });
      toast.success('Đã gỡ bài viết khỏi hội nhóm.');
      void detailPostsQuery.refetch();
      void detailQuery.refetch();
      void statsQuery.refetch();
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

    detailGroupId,
    detailTab,
    detailGroup: detailQuery.data ?? null,
    isLoadingDetail: detailQuery.isLoading,
    detailMembersPage,
    detailMembers: detailMembersQuery.data?.items ?? [],
    detailMembersMeta: detailMembersQuery.data?.meta,
    isLoadingDetailMembers: detailMembersQuery.isLoading,
    detailPostsPage,
    detailPosts: detailPostsQuery.data?.items ?? [],
    detailPostsMeta: detailPostsQuery.data?.meta,
    isLoadingDetailPosts: detailPostsQuery.isLoading,

    actionModal,
    unlockTarget,
    isSubmittingAction: lockMutation.isPending || removeMutation.isPending,
    isUnlocking: unlockMutation.isPending,
    isUpdatingSettings: updateSettingsMutation.isPending,
    isRemovingPost: removePostMutation.isPending,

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
    handleCloseDetail,
    handleChangeDetailTab: setDetailTab,
    handleChangeDetailMembersPage: setDetailMembersPage,
    handleChangeDetailPostsPage: setDetailPostsPage,
    handleOpenActionModal,
    handleCloseActionModal,
    handleConfirmActionModal,
    handleOpenUnlockConfirm: setUnlockTarget,
    handleCloseUnlockConfirm: () => setUnlockTarget(null),
    handleConfirmUnlock,
    handleUpdateGroupSettings,
    handleRemoveGroupPost,
  };
}

export type AdminGroupsController = ReturnType<typeof useAdminGroupsController>;
