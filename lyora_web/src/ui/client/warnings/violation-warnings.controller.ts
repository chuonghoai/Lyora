import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isApiError, toast } from '@/core';
import {
  useMarkAllViolationWarningsReadMutation,
  useMarkViolationWarningReadMutation,
  useViolationWarningsQuery,
  useViolationWarningUnreadCountQuery,
  type ViolationWarningStatusFilter,
} from '@/features/reports';
import { getClientPostDetailPath, ROUTES } from '@/routes/paths';

const PAGE_LIMIT = 10;

export function useViolationWarningsController() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightedId = searchParams.get('id');
  const [status, setStatus] = useState<ViolationWarningStatusFilter>('ALL');
  const [page, setPage] = useState(1);

  const warningsQuery = useViolationWarningsQuery({ page, limit: PAGE_LIMIT, status });
  const unreadCountQuery = useViolationWarningUnreadCountQuery();
  const markReadMutation = useMarkViolationWarningReadMutation();
  const markAllReadMutation = useMarkAllViolationWarningsReadMutation();

  const items = warningsQuery.data?.items ?? [];
  const meta = warningsQuery.data?.meta;
  const unreadCount = unreadCountQuery.data ?? 0;

  // Mở từ thông báo (?id=...): tự đánh dấu cảnh cáo đó là đã đọc và cuộn tới.
  const autoReadRef = useRef<string | null>(null);
  useEffect(() => {
    if (!highlightedId || autoReadRef.current === highlightedId) return;
    const target = items.find((item) => item.id === highlightedId);
    if (!target) return;
    autoReadRef.current = highlightedId;
    window.setTimeout(() => {
      document
        .getElementById(`warning-${highlightedId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
    if (!target.isRead) {
      markReadMutation.mutate(target.id);
    }
  }, [highlightedId, items, markReadMutation]);

  const handleSelectStatus = (next: ViolationWarningStatusFilter) => {
    setStatus(next);
    setPage(1);
  };

  const handlePrevPage = () => setPage((prev) => Math.max(1, prev - 1));
  const handleNextPage = () => {
    if (meta?.hasNextPage) setPage((prev) => prev + 1);
  };

  const handleMarkRead = async (id: string) => {
    try {
      await markReadMutation.mutateAsync(id);
    } catch (err) {
      toast.error(isApiError(err) ? err.message : 'Không thể cập nhật trạng thái cảnh cáo.');
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markAllReadMutation.isPending) return;
    try {
      await markAllReadMutation.mutateAsync();
      toast.info('Đã đánh dấu tất cả cảnh cáo là đã đọc.');
    } catch (err) {
      toast.error(isApiError(err) ? err.message : 'Không thể cập nhật trạng thái cảnh cáo.');
    }
  };

  const handleOpenPost = (postId: string, warningId: string, isRead: boolean) => {
    if (!isRead) markReadMutation.mutate(warningId);
    navigate(getClientPostDetailPath(postId));
  };

  const handleNavigateBack = () => navigate(ROUTES.CLIENT.ROOT);
  const handleNavigateSupport = () => navigate(ROUTES.CLIENT.SUPPORT);
  const handleRetry = () => {
    void warningsQuery.refetch();
  };

  return {
    status,
    items,
    highlightedId,
    unreadCount,
    totalItems: meta?.totalItems ?? items.length,
    page: meta?.page ?? page,
    totalPages: meta?.totalPages ?? 1,
    hasPrevPage: Boolean(meta?.hasPrevPage),
    hasNextPage: Boolean(meta?.hasNextPage),
    isLoading: warningsQuery.isLoading,
    isFetching: warningsQuery.isFetching,
    isError: warningsQuery.isError,
    isMarkingRead: markReadMutation.isPending,
    isMarkingAllRead: markAllReadMutation.isPending,
    handleSelectStatus,
    handlePrevPage,
    handleNextPage,
    handleMarkRead,
    handleMarkAllRead,
    handleOpenPost,
    handleNavigateBack,
    handleNavigateSupport,
    handleRetry,
  };
}

export type ViolationWarningsController = ReturnType<typeof useViolationWarningsController>;
