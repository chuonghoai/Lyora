import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isApiError, toast } from '@/core';
import {
  createSupportRequestSchema,
  supportService,
  useClientSupportRequestDetailQuery,
  useClientSupportRequestsQuery,
  useCreateSupportRequestMutation,
  useSupportCacheActions,
  type SupportRequestCategory,
  type SupportRequestStatus,
} from '@/features/support';
import {
  exceedsSizeLimit,
  getContentLimits,
  getFileSizeLimitMessage,
} from '@/features/system';

export interface PendingSupportMediaFile {
  id: string;
  file: File;
  previewUrl: string;
  type: 'IMAGE' | 'VIDEO';
}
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
  const [pendingMedia, setPendingMedia] = useState<PendingSupportMediaFile[]>([]);
  const pendingMediaRef = useRef<PendingSupportMediaFile[]>([]);
  const isSubmittingRef = useRef(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);

  useEffect(() => {
    pendingMediaRef.current = pendingMedia;
  }, [pendingMedia]);

  useEffect(() => {
    return () => {
      pendingMediaRef.current.forEach((item) => {
        if (item.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
      pendingMediaRef.current = [];
    };
  }, []);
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
    setPendingMedia((prev) => {
      prev.forEach((item) => {
        if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
      });
      pendingMediaRef.current = [];
      return [];
    });
    setFormErrors({});
  };

  const handlePickMediaFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const maxFiles = getContentLimits().messageMaxFiles ?? 10;
    const files = Array.from(fileList);
    const next: PendingSupportMediaFile[] = [];
    for (const file of files) {
      if (pendingMedia.length + next.length >= maxFiles) {
        toast.warning(`Tối đa ${maxFiles} ảnh/video cho mỗi yêu cầu hỗ trợ.`);
        break;
      }
      if (exceedsSizeLimit(file, 'messageMaxFileSizeMb')) {
        toast.error(getFileSizeLimitMessage(file.name, 'messageMaxFileSizeMb'));
        continue;
      }
      const mime = file.type.toLowerCase();
      const isImage = mime.startsWith('image/');
      const isVideo = ['video/mp4', 'video/webm', 'video/quicktime'].includes(mime);
      if (!isImage && !isVideo) {
        toast.error(`Tệp "${file.name}" không phải ảnh hoặc video được hỗ trợ.`);
        continue;
      }
      next.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        type: isImage ? 'IMAGE' : 'VIDEO',
      });
    }
    if (next.length > 0) {
      setPendingMedia((prev) => [...prev, ...next]);
    }
  };

  const handleRemovePendingMedia = (id: string) => {
    setPendingMedia((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleOpenCreateModal = () => {
    resetCreateForm();
    setIsCreateModalOpen(true);
  };

  const handleCloseCreateModal = () => {
    if (isSubmittingRef.current || createRequestMutation.isPending || isUploadingMedia) {
      return;
    }
    resetCreateForm();
    setIsCreateModalOpen(false);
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
    if (isSubmittingRef.current || createRequestMutation.isPending || isUploadingMedia) {
      return;
    }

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

    isSubmittingRef.current = true;
    try {
      let uploadedAttachments = undefined;
      if (pendingMedia.length > 0) {
        setIsUploadingMedia(true);
        uploadedAttachments = await supportService.uploadSupportMedia(
          pendingMedia.map((item) => item.file),
        );
      }
      const created = await createRequestMutation.mutateAsync({
        ...parsed.data,
        ...(uploadedAttachments ? { attachments: uploadedAttachments } : {}),
      });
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
    } finally {
      isSubmittingRef.current = false;
      setIsUploadingMedia(false);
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
    pendingMedia,
    formErrors,
    isSubmittingRequest: createRequestMutation.isPending || isUploadingMedia,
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
    handlePickMediaFiles,
    handleRemovePendingMedia,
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
