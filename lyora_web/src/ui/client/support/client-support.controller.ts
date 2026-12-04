import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isApiError, toast } from '@/core';
import {
  createSupportRequestSchema,
  useClientSupportRequestDetailQuery,
  useClientSupportRequestsQuery,
  useCreateSupportRequestMutation,
  useSupportCacheActions,
  type SupportRequestCategory,
  type SupportRequestStatus,
} from '@/features/support';
import { ROUTES } from '@/routes/paths';

export type ClientSupportStatusFilter = 'ALL' | SupportRequestStatus;

export interface CreateSupportRequestFormErrors {
  title?: string;
  category?: string;
  description?: string;
}

const PAGE_LIMIT = 10;

export function useClientSupportController() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab');
  const selectedRequestId = searchParams.get('requestId')?.trim() || null;
  const legacyConversationId =
    searchParams.get('conversationId')?.trim() || null;

  // Redirect legacy /support?tab=conversations or /support?conversationId=... to /messages?tab=support
  useEffect(() => {
    if (rawTab === 'conversations' || legacyConversationId) {
      const target = legacyConversationId
        ? `${ROUTES.CLIENT.MESSAGES}?tab=support&conversationId=${encodeURIComponent(legacyConversationId)}`
        : `${ROUTES.CLIENT.MESSAGES}?tab=support`;
      navigate(target, { replace: true });
    }
  }, [rawTab, legacyConversationId, navigate]);

  const [requestStatusFilter, setRequestStatusFilter] =
    useState<ClientSupportStatusFilter>('ALL');
  const [requestsPage, setRequestsPage] = useState(1);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] =
    useState<SupportRequestCategory>('ACCOUNT_SUPPORT');
  const [description, setDescription] = useState('');
  const [formErrors, setFormErrors] = useState<CreateSupportRequestFormErrors>(
    {},
  );

  const requestsQuery = useClientSupportRequestsQuery({
    page: requestsPage,
    limit: PAGE_LIMIT,
    status: requestStatusFilter,
  });

  const requestDetailQuery = useClientSupportRequestDetailQuery(
    selectedRequestId,
    { enabled: Boolean(selectedRequestId) },
  );

  const createRequestMutation = useCreateSupportRequestMutation();
  const { prefetchClientRequestDetail, prefetchClientConversationDetail } =
    useSupportCacheActions();

  const handlePrefetchRequest = (id: string) => {
    void prefetchClientRequestDetail(id);
    const matchedRequest = requestsQuery.data?.items.find(
      (item) => item.id === id,
    );
    if (matchedRequest?.conversationId) {
      void prefetchClientConversationDetail(matchedRequest.conversationId);
    }
  };

  const handlePrefetchConversation = (conversationId: string) => {
    void prefetchClientConversationDetail(conversationId);
  };

  const handleSelectRequest = (requestId: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('tab');
      next.delete('conversationId');
      next.set('requestId', requestId);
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

  const handleOpenSupportConversation = (conversationId: string) => {
    navigate(
      `${ROUTES.CLIENT.MESSAGES}?tab=support&conversationId=${encodeURIComponent(conversationId)}`,
    );
  };

  const handleOpenSupportMessagesTab = () => {
    navigate(`${ROUTES.CLIENT.MESSAGES}?tab=support`);
  };

  const handleRequestStatusFilterChange = (
    status: ClientSupportStatusFilter,
  ) => {
    setRequestStatusFilter(status);
    setRequestsPage(1);
  };

  const handleRequestsPageChange = (nextPage: number) => {
    if (nextPage < 1) return;
    setRequestsPage(nextPage);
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
    selectedRequestId,
    requestStatusFilter,
    requestsPage,
    requests: requestsQuery.data?.items ?? [],
    requestsMeta: requestsQuery.data?.meta,
    isLoadingRequests: requestsQuery.isLoading,
    isFetchingRequests: requestsQuery.isFetching,
    isRequestsError: requestsQuery.isError,
    requestDetail: requestDetailQuery.data ?? null,
    isLoadingRequestDetail: requestDetailQuery.isLoading,
    isRequestDetailError: requestDetailQuery.isError,
    isCreateModalOpen,
    title,
    category,
    description,
    formErrors,
    isSubmittingRequest: createRequestMutation.isPending,
    handleSelectRequest,
    handleClearSelectedRequest,
    handleOpenSupportConversation,
    handleOpenSupportMessagesTab,
    handleRequestStatusFilterChange,
    handleRequestsPageChange,
    handleOpenCreateModal,
    handleCloseCreateModal,
    handleTitleChange,
    handleCategoryChange,
    handleDescriptionChange,
    handleSubmitCreateRequest,
    handlePrefetchRequest,
    handlePrefetchConversation,
    retryRequests: () => void requestsQuery.refetch(),
    retryRequestDetail: () => void requestDetailQuery.refetch(),
  };
}

export type ClientSupportController = ReturnType<
  typeof useClientSupportController
>;
