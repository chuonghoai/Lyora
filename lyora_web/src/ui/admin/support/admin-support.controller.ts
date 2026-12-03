import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore, useDebounce } from '@/core';
import {
  getSupportRequestStatusLabel,
  useAcceptSupportRequestMutation,
  useAddSupportCollaboratorMutation,
  useAdminSupportConversationDetailQuery,
  useAdminSupportConversationsQuery,
  useAdminSupportPendingCountQuery,
  useAdminSupportRequestDetailQuery,
  useAdminSupportRequestsQuery,
  useAdminSupportSearchAdminsQuery,
  useCreateAdminDirectConversationMutation,
  useSupportCacheActions,
  useUpdateSupportRequestStatusMutation,
  type AdminSupportRequestsScope,
  type SupportConversationStatus,
  type SupportConversationType,
  type SupportRequestCategory,
  type SupportRequestStatus,
  type SupportUserSummary,
} from '@/features/support';

export type AdminSupportTab = 'requests' | 'conversations';
export type AdminSupportPickerMode = 'ADD_COLLABORATOR' | 'ADMIN_DIRECT' | null;

const ADMIN_SUPPORT_PAGE_SIZE = 10;

export function useAdminSupportController() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);
  const {
    invalidateAdminSupport,
    prefetchAdminRequestDetail,
    prefetchAdminConversationDetail,
    prefetchAdminConversations,
  } = useSupportCacheActions();

  const tabParam = searchParams.get('tab');
  const paramRequestId = searchParams.get('requestId')?.trim() || null;
  const paramConversationId = searchParams.get('conversationId')?.trim() || null;

  const activeTab: AdminSupportTab =
    tabParam === 'conversations'
      ? 'conversations'
      : tabParam === 'requests'
        ? 'requests'
        : paramConversationId && !paramRequestId
          ? 'conversations'
          : 'requests';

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

  // Conversation Filters & Pagination
  const [conversationTypeFilter, setConversationTypeFilter] = useState<
    SupportConversationType | 'ALL'
  >('ALL');
  const [conversationStatusFilter, setConversationStatusFilter] = useState<
    SupportConversationStatus | 'ALL'
  >('ALL');
  const [conversationSearchQuery, setConversationSearchQuery] = useState('');
  const debouncedConversationSearch = useDebounce(conversationSearchQuery, 300);
  const [conversationPage, setConversationPage] = useState(1);

  // Admin Search Picker Modal
  const [pickerMode, setPickerMode] = useState<AdminSupportPickerMode>(null);
  const [pickerConversationId, setPickerConversationId] = useState<
    string | null
  >(null);
  const [pickerSearchQuery, setPickerSearchQuery] = useState('');
  const debouncedPickerSearch = useDebounce(pickerSearchQuery, 250);
  const [pickingAdminId, setPickingAdminId] = useState<string | null>(null);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  useEffect(() => {
    setRequestPage(1);
  }, [
    requestScope,
    requestStatusFilter,
    requestCategoryFilter,
    debouncedRequestSearch,
  ]);

  useEffect(() => {
    setConversationPage(1);
  }, [
    conversationTypeFilter,
    conversationStatusFilter,
    debouncedConversationSearch,
  ]);

  // Queries
  const pendingCountQuery = useAdminSupportPendingCountQuery();

  const requestsQuery = useAdminSupportRequestsQuery(
    {
      page: requestPage,
      limit: ADMIN_SUPPORT_PAGE_SIZE,
      scope: requestScope,
      status: requestStatusFilter,
      category: requestCategoryFilter,
      search: debouncedRequestSearch.trim() || undefined,
    },
    { enabled: activeTab === 'requests' },
  );

  const requestDetailQuery = useAdminSupportRequestDetailQuery(paramRequestId, {
    enabled: activeTab === 'requests' && Boolean(paramRequestId),
  });

  const conversationsQuery = useAdminSupportConversationsQuery(
    {
      page: conversationPage,
      limit: ADMIN_SUPPORT_PAGE_SIZE,
      type: conversationTypeFilter,
      status: conversationStatusFilter,
      search: debouncedConversationSearch.trim() || undefined,
    },
    { enabled: activeTab === 'conversations' },
  );

  const conversationDetailQuery = useAdminSupportConversationDetailQuery(
    paramConversationId,
    {
      enabled: activeTab === 'conversations' && Boolean(paramConversationId),
    },
  );

  const searchAdminsQuery = useAdminSupportSearchAdminsQuery(
    {
      search: debouncedPickerSearch.trim() || undefined,
      excludeConversationId:
        pickerMode === 'ADD_COLLABORATOR'
          ? pickerConversationId ?? undefined
          : undefined,
      limit: 20,
    },
    { enabled: Boolean(pickerMode) },
  );

  // Mutations
  const acceptRequestMutation = useAcceptSupportRequestMutation();
  const updateStatusMutation = useUpdateSupportRequestStatusMutation();
  const addCollaboratorMutation = useAddSupportCollaboratorMutation();
  const createAdminDirectMutation = useCreateAdminDirectConversationMutation();

  const searchableAdmins = useMemo(() => {
    const raw = searchAdminsQuery.data ?? [];
    if (pickerMode === 'ADMIN_DIRECT' && currentUser?.id) {
      return raw.filter((admin) => admin.id !== currentUser.id);
    }
    return raw;
  }, [searchAdminsQuery.data, pickerMode, currentUser?.id]);

  // Tab & URL Selection Handlers
  const handleSelectTab = useCallback(
    (tab: AdminSupportTab) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', tab);
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handleSelectRequest = useCallback(
    (requestId: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', 'requests');
          next.set('requestId', requestId);
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handleSelectConversation = useCallback(
    (conversationId: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', 'conversations');
          next.set('conversationId', conversationId);
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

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

  // Conversation Filter Handlers
  const handleSelectConversationType = (
    type: SupportConversationType | 'ALL',
  ) => {
    setConversationTypeFilter(type);
  };

  const handleSelectConversationStatus = (
    status: SupportConversationStatus | 'ALL',
  ) => {
    setConversationStatusFilter(status);
  };

  const handleConversationSearchChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setConversationSearchQuery(e.target.value);
  };

  const handleClearConversationSearch = () => {
    setConversationSearchQuery('');
  };

  const handleResetConversationFilters = () => {
    setConversationTypeFilter('ALL');
    setConversationStatusFilter('ALL');
    setConversationSearchQuery('');
    setConversationPage(1);
  };

  const handleConversationPageChange = (nextPage: number) => {
    const totalPages = conversationsQuery.data?.meta.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages) return;
    setConversationPage(nextPage);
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

  const handlePrefetchConversationsTab = useCallback(() => {
    void prefetchAdminConversations({
      page: conversationPage,
      limit: ADMIN_SUPPORT_PAGE_SIZE,
      type: conversationTypeFilter,
      status: conversationStatusFilter,
      search: debouncedConversationSearch.trim() || undefined,
    });
  }, [
    prefetchAdminConversations,
    conversationPage,
    conversationTypeFilter,
    conversationStatusFilter,
    debouncedConversationSearch,
  ]);

  const handleAcceptRequest = async (requestId: string) => {
    if (acceptRequestMutation.isPending) return;
    try {
      const updated = await acceptRequestMutation.mutateAsync(requestId);
      toast.success('Đã tiếp nhận yêu cầu hỗ trợ và khởi tạo hội thoại.');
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

  const handleOpenAdminDirectModal = () => {
    setPickerMode('ADMIN_DIRECT');
    setPickerConversationId(null);
    setPickerSearchQuery('');
    setPickingAdminId(null);
  };

  const handleClosePickerModal = useCallback(() => {
    if (
      addCollaboratorMutation.isPending ||
      createAdminDirectMutation.isPending
    ) {
      return;
    }
    setPickerMode(null);
    setPickerConversationId(null);
    setPickerSearchQuery('');
    setPickingAdminId(null);
  }, [addCollaboratorMutation.isPending, createAdminDirectMutation.isPending]);

  const handlePickerSearchChange = (value: string) => {
    setPickerSearchQuery(value);
  };

  const handleClearPickerSearch = () => {
    setPickerSearchQuery('');
  };

  const handleConfirmPickAdmin = async (admin: SupportUserSummary) => {
    if (
      !pickerMode ||
      addCollaboratorMutation.isPending ||
      createAdminDirectMutation.isPending
    ) {
      return;
    }

    setPickingAdminId(admin.id);
    try {
      if (pickerMode === 'ADD_COLLABORATOR') {
        if (!pickerConversationId) return;
        await addCollaboratorMutation.mutateAsync({
          conversationId: pickerConversationId,
          adminId: admin.id,
        });
        toast.success(`Đã thêm ${admin.fullName} vào hội thoại hỗ trợ.`);
        setPickerMode(null);
        setPickerConversationId(null);
        setPickerSearchQuery('');
        return;
      }

      const conversation = await createAdminDirectMutation.mutateAsync({
        targetAdminId: admin.id,
      });
      toast.success(`Đã mở hội thoại nội bộ với ${admin.fullName}.`);
      setPickerMode(null);
      setPickerConversationId(null);
      setPickerSearchQuery('');
      handleSelectConversation(conversation.id);
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể thực hiện thao tác với quản trị viên đã chọn.',
      );
    } finally {
      setPickingAdminId(null);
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

  const conversations = conversationsQuery.data?.items ?? [];
  const conversationsMeta = conversationsQuery.data?.meta ?? {
    page: conversationPage,
    limit: ADMIN_SUPPORT_PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };

  const selectedRequest = requestDetailQuery.data ?? null;
  const canManageSelectedRequest = useMemo(() => {
    if (!selectedRequest || !currentUser?.id) return false;
    if (selectedRequest.primaryAdminId === currentUser.id) return true;
    return selectedRequest.members.some(
      (m) => m.isActive && m.userId === currentUser.id,
    );
  }, [selectedRequest, currentUser?.id]);

  const selectedConversation = conversationDetailQuery.data ?? null;

  return {
    currentUserId: currentUser?.id ?? null,
    activeTab,
    stats,
    isStatsLoading: pendingCountQuery.isLoading,
    isStatsError: pendingCountQuery.isError,
    isManualRefreshing,

    // Requests Tab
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
    canManageSelectedRequest,
    isRequestDetailLoading: requestDetailQuery.isLoading,
    isRequestDetailError: requestDetailQuery.isError,
    isAcceptingRequest: acceptRequestMutation.isPending,
    isUpdatingRequestStatus: updateStatusMutation.isPending,

    // Conversations Tab
    conversationTypeFilter,
    conversationStatusFilter,
    conversationSearchQuery,
    hasActiveConversationFilters:
      conversationTypeFilter !== 'ALL' ||
      conversationStatusFilter !== 'ALL' ||
      conversationSearchQuery.trim().length > 0,
    conversations,
    conversationsMeta,
    isConversationsLoading: conversationsQuery.isLoading,
    isConversationsFetching: conversationsQuery.isFetching,
    isConversationsError: conversationsQuery.isError,
    selectedConversationId: paramConversationId,
    selectedConversation,
    isConversationDetailLoading: conversationDetailQuery.isLoading,
    isConversationDetailError: conversationDetailQuery.isError,

    // Picker Modal
    pickerMode,
    pickerSearchQuery,
    searchableAdmins,
    isSearchingAdmins: searchAdminsQuery.isLoading,
    isSearchAdminsError: searchAdminsQuery.isError,
    pickingAdminId,
    isSubmittingPicker:
      addCollaboratorMutation.isPending || createAdminDirectMutation.isPending,

    // Handlers
    handleSelectTab,
    handleSelectRequest,
    handleSelectConversation,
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
    handleSelectConversationType,
    handleSelectConversationStatus,
    handleConversationSearchChange,
    handleClearConversationSearch,
    handleResetConversationFilters,
    handleConversationPageChange,
    handleRetryConversations: () => void conversationsQuery.refetch(),
    handleRetryConversationDetail: () => void conversationDetailQuery.refetch(),
    handleRefreshAll,
    handlePrefetchRequest,
    handlePrefetchConversation,
    handlePrefetchConversationsTab,
    handleAcceptRequest,
    handleUpdateRequestStatus,
    handleOpenAddCollaboratorModal,
    handleOpenAdminDirectModal,
    handleClosePickerModal,
    handlePickerSearchChange,
    handleClearPickerSearch,
    handleRetrySearchAdmins: () => void searchAdminsQuery.refetch(),
    handleConfirmPickAdmin,
  };
}

export type AdminSupportController = ReturnType<
  typeof useAdminSupportController
>;
