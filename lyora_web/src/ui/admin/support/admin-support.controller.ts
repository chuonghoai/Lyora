import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore, useDebounce } from '@/core';
import {
  getSupportRequestStatusLabel,
  useAcceptSupportRequestMutation,
  useAddSupportCollaboratorMutation,
  useAdminSupportPendingCountQuery,
  useAdminSupportRequestDetailQuery,
  useAdminSupportRequestsQuery,
  useAdminSupportSearchAdminsQuery,
  useRemoveSupportCollaboratorMutation,
  useSupportCacheActions,
  useUpdateSupportRequestStatusMutation,
  type AdminSupportRequestsScope,
  type SupportConversationMember,
  type SupportRequestCategory,
  type SupportRequestStatus,
  type SupportUserSummary,
} from '@/features/support';
import { ROUTES } from '@/routes/paths';

export type AdminSupportPickerMode = 'ADD_COLLABORATOR' | 'ADMIN_DIRECT' | null;

const ADMIN_SUPPORT_PAGE_SIZE = 10;

export function useAdminSupportController() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);
  const {
    invalidateAdminSupport,
    prefetchAdminRequestDetail,
    prefetchAdminConversationDetail,
  } = useSupportCacheActions();

  const tabParam = searchParams.get('tab');
  const paramRequestId = searchParams.get('requestId')?.trim() || null;
  const paramConversationId = searchParams.get('conversationId')?.trim() || null;

  // Redirect legacy ?tab=conversations or ?conversationId=... URLs to /admin/messages
  useEffect(() => {
    if (tabParam === 'conversations' || (paramConversationId && !paramRequestId)) {
      const target = paramConversationId
        ? `${ROUTES.ADMIN.MESSAGES}?conversationId=${encodeURIComponent(paramConversationId)}`
        : ROUTES.ADMIN.MESSAGES;
      navigate(target, { replace: true });
    }
  }, [tabParam, paramConversationId, paramRequestId, navigate]);

  // Request Filters & Pagination
  const [requestScope, setRequestScope] =
    useState<AdminSupportRequestsScope>('ALL');
  const [requestStatusFilter, setRequestStatusFilter] = useState<
    SupportRequestStatus | 'ALL'
  >('ALL');
  const [requestCategoryFilter, setRequestCategoryFilter] = useState<
    SupportRequestCategory | 'ALL'
  >('ALL');
  const [requestSearchQuery, setRequestSearchQuery] = useState('');
  const debouncedRequestSearch = useDebounce(requestSearchQuery, 300);
  const [requestPage, setRequestPage] = useState(1);

  // Admin Search Picker Modal (ADD_COLLABORATOR)
  const [pickerMode, setPickerMode] = useState<AdminSupportPickerMode>(null);
  const [pickerConversationId, setPickerConversationId] = useState<
    string | null
  >(null);
  const [pickerSearchQuery, setPickerSearchQuery] = useState('');
  const debouncedPickerSearch = useDebounce(pickerSearchQuery, 250);
  const [pickingAdminId, setPickingAdminId] = useState<string | null>(null);
  const [pendingRemoveMember, setPendingRemoveMember] =
    useState<SupportConversationMember | null>(null);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  useEffect(() => {
    setRequestPage(1);
  }, [
    requestScope,
    requestStatusFilter,
    requestCategoryFilter,
    debouncedRequestSearch,
  ]);

  // Queries
  const pendingCountQuery = useAdminSupportPendingCountQuery();

  const requestsQuery = useAdminSupportRequestsQuery({
    page: requestPage,
    limit: ADMIN_SUPPORT_PAGE_SIZE,
    scope: requestScope,
    status: requestStatusFilter,
    category: requestCategoryFilter,
    search: debouncedRequestSearch.trim() || undefined,
  });

  const requestDetailQuery = useAdminSupportRequestDetailQuery(paramRequestId, {
    enabled: Boolean(paramRequestId),
  });

  const searchAdminsQuery = useAdminSupportSearchAdminsQuery(
    {
      search: debouncedPickerSearch.trim() || undefined,
      excludeConversationId: pickerConversationId ?? undefined,
      limit: 20,
    },
    { enabled: Boolean(pickerMode) },
  );

  // Mutations
  const acceptRequestMutation = useAcceptSupportRequestMutation();
  const updateStatusMutation = useUpdateSupportRequestStatusMutation();
  const addCollaboratorMutation = useAddSupportCollaboratorMutation();
  const removeCollaboratorMutation = useRemoveSupportCollaboratorMutation();

  const searchableAdmins = useMemo(() => {
    return searchAdminsQuery.data ?? [];
  }, [searchAdminsQuery.data]);

  const handleSelectRequest = useCallback(
    (requestId: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('tab');
          next.delete('conversationId');
          next.set('requestId', requestId);
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handleOpenConversationMessages = useCallback(
    (conversationId: string) => {
      navigate(
        `${ROUTES.ADMIN.MESSAGES}?tab=client&conversationId=${encodeURIComponent(conversationId)}`,
      );
    },
    [navigate],
  );

  const handleNavigateMessagesPage = useCallback(() => {
    navigate(ROUTES.ADMIN.MESSAGES);
  }, [navigate]);

  // Request Filter Handlers
  const handleSelectRequestStatus = (status: SupportRequestStatus | 'ALL') => {
    setRequestStatusFilter(status);
  };

  const handleToggleMyRequests = () => {
    setRequestScope((prev) => (prev === 'MINE' ? 'ALL' : 'MINE'));
  };

  const handleSelectRequestScope = (scope: AdminSupportRequestsScope) => {
    setRequestScope(scope);
  };

  const handleSelectRequestCategory = (
    category: SupportRequestCategory | 'ALL',
  ) => {
    setRequestCategoryFilter(category);
  };

  const handleRequestSearchChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setRequestSearchQuery(e.target.value);
  };

  const handleClearRequestSearch = () => {
    setRequestSearchQuery('');
  };

  const handleResetRequestFilters = () => {
    setRequestScope('ALL');
    setRequestStatusFilter('ALL');
    setRequestCategoryFilter('ALL');
    setRequestSearchQuery('');
    setRequestPage(1);
  };

  const handleRequestPageChange = (nextPage: number) => {
    const totalPages = requestsQuery.data?.meta.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages) return;
    setRequestPage(nextPage);
  };

  // Actions
  const handleRefreshAll = async () => {
    if (isManualRefreshing) return;
    setIsManualRefreshing(true);
    try {
      await invalidateAdminSupport();
    } finally {
      setIsManualRefreshing(false);
    }
  };

  const handlePrefetchRequest = useCallback(
    (id: string) => {
      void prefetchAdminRequestDetail(id);
    },
    [prefetchAdminRequestDetail],
  );

  const handlePrefetchConversation = useCallback(
    (id: string) => {
      void prefetchAdminConversationDetail(id);
    },
    [prefetchAdminConversationDetail],
  );

  const handleAcceptRequest = async (requestId: string) => {
    if (acceptRequestMutation.isPending) return;
    try {
      const updated = await acceptRequestMutation.mutateAsync(requestId);
      toast.success('Đã tiếp nhận yêu cầu hỗ trợ và sẵn sàng nhắn tin với người dùng.');
      handleSelectRequest(updated.id);
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể tiếp nhận yêu cầu hỗ trợ lúc này.',
      );
    }
  };

  const handleUpdateRequestStatus = async (
    requestId: string,
    status: SupportRequestStatus,
  ) => {
    if (updateStatusMutation.isPending) return;
    try {
      await updateStatusMutation.mutateAsync({ requestId, status });
      toast.success(
        `Đã chuyển trạng thái yêu cầu sang "${getSupportRequestStatusLabel(status)}".`,
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể cập nhật trạng thái yêu cầu lúc này.',
      );
    }
  };

  // Picker Modal Handlers
  const handleOpenAddCollaboratorModal = (conversationId: string) => {
    setPickerMode('ADD_COLLABORATOR');
    setPickerConversationId(conversationId);
    setPickerSearchQuery('');
    setPickingAdminId(null);
  };

  const handleClosePickerModal = useCallback(() => {
    if (addCollaboratorMutation.isPending) return;
    setPickerMode(null);
    setPickerConversationId(null);
    setPickerSearchQuery('');
    setPickingAdminId(null);
  }, [addCollaboratorMutation.isPending]);

  const handlePickerSearchChange = (value: string) => {
    setPickerSearchQuery(value);
  };

  const handleClearPickerSearch = () => {
    setPickerSearchQuery('');
  };

  const handleConfirmPickAdmin = async (admin: SupportUserSummary) => {
    if (
      pickerMode !== 'ADD_COLLABORATOR' ||
      !pickerConversationId ||
      addCollaboratorMutation.isPending
    ) {
      return;
    }

    setPickingAdminId(admin.id);
    try {
      await addCollaboratorMutation.mutateAsync({
        conversationId: pickerConversationId,
        adminId: admin.id,
      });
      toast.success(`Đã thêm ${admin.fullName} vào yêu cầu hỗ trợ.`);
      setPickerMode(null);
      setPickerConversationId(null);
      setPickerSearchQuery('');
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể thêm quản trị viên đã chọn.',
      );
    } finally {
      setPickingAdminId(null);
    }
  };

  const handleRequestRemoveCollaborator = (member: SupportConversationMember) => {
    setPendingRemoveMember(member);
  };

  const handleCancelRemoveCollaborator = useCallback(() => {
    if (removeCollaboratorMutation.isPending) return;
    setPendingRemoveMember(null);
  }, [removeCollaboratorMutation.isPending]);

  const handleConfirmRemoveCollaborator = async () => {
    const selectedRequest = requestDetailQuery.data;
    if (
      !pendingRemoveMember ||
      !selectedRequest?.conversationId ||
      removeCollaboratorMutation.isPending
    ) {
      return;
    }

    try {
      await removeCollaboratorMutation.mutateAsync({
        conversationId: selectedRequest.conversationId,
        adminId: pendingRemoveMember.userId,
      });
      toast.success(
        `Đã xóa ${pendingRemoveMember.user?.fullName || 'quản trị viên'} khỏi danh sách hỗ trợ.`,
      );
      setPendingRemoveMember(null);
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể xóa quản trị viên khỏi yêu cầu hỗ trợ.',
      );
    }
  };

  const stats = pendingCountQuery.data?.stats ?? {
    total: 0,
    pending: 0,
    inProgress: 0,
    resolved: 0,
    closed: 0,
    assignedToMe: 0,
  };

  const requests = requestsQuery.data?.items ?? [];
  const requestsMeta = requestsQuery.data?.meta ?? {
    page: requestPage,
    limit: ADMIN_SUPPORT_PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };

  const selectedRequest = requestDetailQuery.data ?? null;
  const isPrimaryAdminOfSelectedRequest = Boolean(
    selectedRequest &&
      currentUser?.id &&
      selectedRequest.primaryAdminId === currentUser.id,
  );
  const canManageSelectedRequest = useMemo(() => {
    if (!selectedRequest || !currentUser?.id) return false;
    if (selectedRequest.primaryAdminId === currentUser.id) return true;
    return selectedRequest.members.some(
      (m) => m.isActive && m.userId === currentUser.id,
    );
  }, [selectedRequest, currentUser?.id]);

  return {
    currentUserId: currentUser?.id ?? null,
    stats,
    isStatsLoading: pendingCountQuery.isLoading,
    isStatsError: pendingCountQuery.isError,
    isManualRefreshing,

    // Requests
    requestScope,
    requestStatusFilter,
    requestCategoryFilter,
    requestSearchQuery,
    hasActiveRequestFilters:
      requestScope !== 'ALL' ||
      requestStatusFilter !== 'ALL' ||
      requestCategoryFilter !== 'ALL' ||
      requestSearchQuery.trim().length > 0,
    requests,
    requestsMeta,
    isRequestsLoading: requestsQuery.isLoading,
    isRequestsFetching: requestsQuery.isFetching,
    isRequestsError: requestsQuery.isError,
    selectedRequestId: paramRequestId,
    selectedRequest,
    isPrimaryAdminOfSelectedRequest,
    canManageSelectedRequest,
    isRequestDetailLoading: requestDetailQuery.isLoading,
    isRequestDetailError: requestDetailQuery.isError,
    isAcceptingRequest: acceptRequestMutation.isPending,
    isUpdatingRequestStatus: updateStatusMutation.isPending,

    // Picker Modal
    pickerMode,
    pickerSearchQuery,
    searchableAdmins,
    isSearchingAdmins: searchAdminsQuery.isLoading,
    isSearchAdminsError: searchAdminsQuery.isError,
    pickingAdminId,
    isSubmittingPicker: addCollaboratorMutation.isPending,

    // Remove collaborator dialog
    pendingRemoveMember,
    isRemovingCollaborator: removeCollaboratorMutation.isPending,

    // Handlers
    handleSelectRequest,
    handleOpenConversationMessages,
    handleNavigateMessagesPage,
    handleSelectRequestStatus,
    handleToggleMyRequests,
    handleSelectRequestScope,
    handleSelectRequestCategory,
    handleRequestSearchChange,
    handleClearRequestSearch,
    handleResetRequestFilters,
    handleRequestPageChange,
    handleRetryRequests: () => void requestsQuery.refetch(),
    handleRetryRequestDetail: () => void requestDetailQuery.refetch(),
    handleRefreshAll,
    handlePrefetchRequest,
    handlePrefetchConversation,
    handleAcceptRequest,
    handleUpdateRequestStatus,
    handleOpenAddCollaboratorModal,
    handleClosePickerModal,
    handlePickerSearchChange,
    handleClearPickerSearch,
    handleRetrySearchAdmins: () => void searchAdminsQuery.refetch(),
    handleConfirmPickAdmin,
    handleRequestRemoveCollaborator,
    handleCancelRemoveCollaborator,
    handleConfirmRemoveCollaborator,
  };
}

export type AdminSupportController = ReturnType<
  typeof useAdminSupportController
>;
