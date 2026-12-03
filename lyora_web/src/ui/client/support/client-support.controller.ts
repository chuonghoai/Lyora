import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { isApiError, toast } from '@/core';
import {
  createSupportRequestSchema,
  useClientSupportConversationDetailQuery,
  useClientSupportConversationsQuery,
  useClientSupportRequestDetailQuery,
  useClientSupportRequestsQuery,
  useCreateSupportRequestMutation,
  useSupportCacheActions,
  type SupportConversationStatus,
  type SupportRequestCategory,
  type SupportRequestStatus,
} from '@/features/support';

export type ClientSupportTab = 'requests' | 'conversations';
export type ClientSupportStatusFilter = 'ALL' | SupportRequestStatus;
export type ClientConversationStatusFilter = 'ALL' | SupportConversationStatus;

export interface CreateSupportRequestFormErrors {
  title?: string;
  category?: string;
  description?: string;
}

const PAGE_LIMIT = 10;

export function useClientSupportController() {
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab');
  const selectedRequestId = searchParams.get('requestId')?.trim() || null;
  const selectedConversationId =
    searchParams.get('conversationId')?.trim() || null;

  const activeTab: ClientSupportTab =
    rawTab === 'conversations'
      ? 'conversations'
      : rawTab === 'requests'
        ? 'requests'
        : selectedConversationId
          ? 'conversations'
          : 'requests';

  const [requestStatusFilter, setRequestStatusFilter] =
    useState<ClientSupportStatusFilter>('ALL');
  const [conversationStatusFilter, setConversationStatusFilter] =
    useState<ClientConversationStatusFilter>('ALL');
  const [requestsPage, setRequestsPage] = useState(1);
  const [conversationsPage, setConversationsPage] = useState(1);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] =
    useState<SupportRequestCategory>('ACCOUNT_SUPPORT');
  const [description, setDescription] = useState('');
  const [formErrors, setFormErrors] = useState<CreateSupportRequestFormErrors>(
    {},
  );

  const requestsQuery = useClientSupportRequestsQuery(
    {
      page: requestsPage,
      limit: PAGE_LIMIT,
      status: requestStatusFilter,
    },
    { enabled: activeTab === 'requests' },
  );

  const requestDetailQuery = useClientSupportRequestDetailQuery(
    selectedRequestId,
    { enabled: activeTab === 'requests' && Boolean(selectedRequestId) },
  );

  const conversationsQuery = useClientSupportConversationsQuery(
    {
      page: conversationsPage,
      limit: PAGE_LIMIT,
      status: conversationStatusFilter,
    },
    { enabled: activeTab === 'conversations' },
  );

  const targetConversationId =
    activeTab === 'conversations'
      ? selectedConversationId
      : (requestDetailQuery.data?.conversationId ?? null);

  const conversationDetailQuery = useClientSupportConversationDetailQuery(
    targetConversationId,
    { enabled: Boolean(targetConversationId) },
  );

  const createRequestMutation = useCreateSupportRequestMutation();
  const {
    prefetchClientRequestDetail,
    prefetchClientConversationDetail,
    prefetchClientConversations,
  } = useSupportCacheActions();

  const handlePrefetchRequest = (id: string) => {
    void prefetchClientRequestDetail(id);
    const matchedRequest = requestsQuery.data?.items.find(
      (item) => item.id === id,
    );
    if (matchedRequest?.conversationId) {
      void prefetchClientConversationDetail(matchedRequest.conversationId);
    }
  };

  const handlePrefetchConversation = (id: string) => {
    void prefetchClientConversationDetail(id);
  };

  const handlePrefetchConversationsTab = () => {
    void prefetchClientConversations({
      page: conversationsPage,
      limit: PAGE_LIMIT,
      status: conversationStatusFilter,
    });
  };

  const handleTabChange = (tab: ClientSupportTab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tab);
      if (tab === 'requests') {
        next.delete('conversationId');
      } else {
        next.delete('requestId');
      }
      return next;
    });
  };

  const handleSelectRequest = (requestId: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'requests');
      next.set('requestId', requestId);
      next.delete('conversationId');
      return next;
    });
  };

  const handleClearSelectedRequest = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('requestId');
      return next;
    });
  };

  const handleSelectConversation = (conversationId: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'conversations');
      next.set('conversationId', conversationId);
      next.delete('requestId');
      return next;
    });
  };

  const handleClearSelectedConversation = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('conversationId');
      return next;
    });
  };

  const handleRequestStatusFilterChange = (
    status: ClientSupportStatusFilter,
  ) => {
    setRequestStatusFilter(status);
    setRequestsPage(1);
  };

  const handleConversationStatusFilterChange = (
    status: ClientConversationStatusFilter,
  ) => {
    setConversationStatusFilter(status);
    setConversationsPage(1);
  };

  const handleRequestsPageChange = (nextPage: number) => {
    if (nextPage < 1) return;
    setRequestsPage(nextPage);
  };

  const handleConversationsPageChange = (nextPage: number) => {
    if (nextPage < 1) return;
    setConversationsPage(nextPage);
  };

  const resetCreateForm = () => {
    setTitle('');
    setCategory('ACCOUNT_SUPPORT');
    setDescription('');
    setFormErrors({});
  };

  const handleOpenCreateModal = () => {
    resetCreateForm();
    setIsCreateModalOpen(true);
  };

  const handleCloseCreateModal = () => {
    if (createRequestMutation.isPending) return;
    setIsCreateModalOpen(false);
    setFormErrors({});
  };

  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (formErrors.title) {
      setFormErrors((prev) => ({ ...prev, title: undefined }));
    }
  };

  const handleCategoryChange = (value: SupportRequestCategory) => {
    setCategory(value);
    if (formErrors.category) {
      setFormErrors((prev) => ({ ...prev, category: undefined }));
    }
  };

  const handleDescriptionChange = (value: string) => {
    setDescription(value);
    if (formErrors.description) {
      setFormErrors((prev) => ({ ...prev, description: undefined }));
    }
  };

  const handleSubmitCreateRequest = async (event: FormEvent) => {
    event.preventDefault();
    if (createRequestMutation.isPending) return;

    const parsed = createSupportRequestSchema.safeParse({
      title,
      category,
      description,
    });

    if (!parsed.success) {
      const nextErrors: CreateSupportRequestFormErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (
          (field === 'title' ||
            field === 'category' ||
            field === 'description') &&
          !nextErrors[field]
        ) {
          nextErrors[field] = issue.message;
        }
      }
      setFormErrors(nextErrors);
      return;
    }

    try {
      const created = await createRequestMutation.mutateAsync(parsed.data);
      toast.success('Đã gửi yêu cầu hỗ trợ. Quản trị viên sẽ sớm tiếp nhận.');
      resetCreateForm();
      setIsCreateModalOpen(false);
      setRequestStatusFilter('ALL');
      setRequestsPage(1);
      setSearchParams(() => {
        const next = new URLSearchParams();
        next.set('tab', 'requests');
        next.set('requestId', created.id);
        return next;
      });
    } catch (error) {
      toast.error(
        isApiError(error)
          ? error.message
          : 'Không thể gửi yêu cầu hỗ trợ. Vui lòng thử lại.',
      );
    }
  };

  return {
    activeTab,
    selectedRequestId,
    selectedConversationId,
    requestStatusFilter,
    conversationStatusFilter,
    requestsPage,
    conversationsPage,
    requests: requestsQuery.data?.items ?? [],
    requestsMeta: requestsQuery.data?.meta,
    isLoadingRequests: requestsQuery.isLoading,
    isFetchingRequests: requestsQuery.isFetching,
    isRequestsError: requestsQuery.isError,
    requestDetail: requestDetailQuery.data ?? null,
    isLoadingRequestDetail: requestDetailQuery.isLoading,
    isRequestDetailError: requestDetailQuery.isError,
    conversations: conversationsQuery.data?.items ?? [],
    conversationsMeta: conversationsQuery.data?.meta,
    isLoadingConversations: conversationsQuery.isLoading,
    isFetchingConversations: conversationsQuery.isFetching,
    isConversationsError: conversationsQuery.isError,
    conversationDetail: conversationDetailQuery.data ?? null,
    isLoadingConversationDetail: conversationDetailQuery.isLoading,
    isConversationDetailError: conversationDetailQuery.isError,
    isCreateModalOpen,
    title,
    category,
    description,
    formErrors,
    isSubmittingRequest: createRequestMutation.isPending,
    handleTabChange,
    handleSelectRequest,
    handleClearSelectedRequest,
    handleSelectConversation,
    handleClearSelectedConversation,
    handleRequestStatusFilterChange,
    handleConversationStatusFilterChange,
    handleRequestsPageChange,
    handleConversationsPageChange,
    handleOpenCreateModal,
    handleCloseCreateModal,
    handleTitleChange,
    handleCategoryChange,
    handleDescriptionChange,
    handleSubmitCreateRequest,
    handlePrefetchRequest,
    handlePrefetchConversation,
    handlePrefetchConversationsTab,
    retryRequests: () => void requestsQuery.refetch(),
    retryRequestDetail: () => void requestDetailQuery.refetch(),
    retryConversations: () => void conversationsQuery.refetch(),
    retryConversationDetail: () => void conversationDetailQuery.refetch(),
  };
}

export type ClientSupportController = ReturnType<
  typeof useClientSupportController
>;
