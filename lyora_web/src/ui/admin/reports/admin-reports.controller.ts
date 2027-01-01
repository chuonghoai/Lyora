import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { isApiError, toast } from '@/core';
import {
  useAdminAccountAppealsQuery,
  useAdminReportCaseQuery,
  useAdminReportCasesQuery,
  useAdminReportStatisticsQuery,
  useApproveAccountAppealMutation,
  useRejectAccountAppealMutation,
  useResolveReportCaseMutation,
  type AccountAppealStatus,
  type AdminAccountAppeal,
  type AdminReportCase,
  type ReportReason,
  type ReportStatus,
  type ReportTargetType,
  type ResolveReportAction,
} from '@/features/reports';

export type AdminReportsTab = 'posts' | 'users' | 'account-appeals';

const PAGE_SIZE = 10;

function parseTab(value: string | null): AdminReportsTab {
  if (value === 'users' || value === 'account-appeals') return value;
  return 'posts';
}

function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function useAdminReportsController() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseTab(searchParams.get('tab'));

  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput.trim());
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReportStatus>('PENDING');
  const [reasonFilter, setReasonFilter] = useState<'ALL' | ReportReason>('ALL');
  const [appealStatusFilter, setAppealStatusFilter] = useState<'ALL' | AccountAppealStatus>(
    'PENDING',
  );
  const [page, setPage] = useState(1);

  const targetType: ReportTargetType = activeTab === 'users' ? 'USER' : 'POST';
  const isAppealsTab = activeTab === 'account-appeals';

  useEffect(() => {
    setPage(1);
  }, [activeTab, search, statusFilter, reasonFilter, appealStatusFilter]);

  const statisticsQuery = useAdminReportStatisticsQuery();
  const casesQuery = useAdminReportCasesQuery({
    page,
    limit: PAGE_SIZE,
    targetType,
    status: statusFilter,
    reason: reasonFilter === 'ALL' ? undefined : reasonFilter,
    search: search || undefined,
  });
  const appealsQuery = useAdminAccountAppealsQuery({
    page,
    limit: PAGE_SIZE,
    status: appealStatusFilter,
    search: search || undefined,
  });

  // ----- Chi tiết + xử lý một vụ báo cáo -----
  const [selectedCase, setSelectedCase] = useState<{
    targetType: ReportTargetType;
    targetId: string;
  } | null>(null);
  const caseDetailQuery = useAdminReportCaseQuery(selectedCase);
  const resolveMutation = useResolveReportCaseMutation();

  const handleOpenCase = (item: AdminReportCase) => {
    setSelectedCase({ targetType: item.targetType, targetId: item.targetId });
  };
  const handleCloseCase = () => setSelectedCase(null);

  const handleResolveCase = async (input: {
    action: ResolveReportAction;
    note: string;
    lockOwner: boolean;
  }): Promise<boolean> => {
    if (!selectedCase) return false;
    try {
      await resolveMutation.mutateAsync({
        targetType: selectedCase.targetType,
        targetId: selectedCase.targetId,
        action: input.action,
        note: input.note,
        lockOwner: input.lockOwner,
      });
      toast.success(
        input.action === 'DISMISS'
          ? 'Đã đánh dấu không vi phạm và thông báo cho người báo cáo.'
          : 'Đã xử lý vi phạm và gửi thông báo cho các bên liên quan.',
      );
      return true;
    } catch (err) {
      toast.error(isApiError(err) ? err.message : 'Không thể xử lý báo cáo, vui lòng thử lại.');
      return false;
    }
  };

  // ----- Khiếu nại tài khoản -----
  const [appealAction, setAppealAction] = useState<{
    type: 'approve' | 'reject';
    appeal: AdminAccountAppeal;
  } | null>(null);
  const approveMutation = useApproveAccountAppealMutation();
  const rejectMutation = useRejectAccountAppealMutation();

  const handleSubmitAppealAction = async (note: string): Promise<boolean> => {
    if (!appealAction) return false;
    try {
      if (appealAction.type === 'approve') {
        await approveMutation.mutateAsync({ id: appealAction.appeal.id, note });
        toast.success(`Đã mở khóa tài khoản ${appealAction.appeal.user.fullName}.`);
      } else {
        await rejectMutation.mutateAsync({ id: appealAction.appeal.id, note });
        toast.success('Đã từ chối khiếu nại. Người dùng sẽ thấy lý do khi đăng nhập.');
      }
      setAppealAction(null);
      return true;
    } catch (err) {
      toast.error(isApiError(err) ? err.message : 'Không thể xử lý khiếu nại, vui lòng thử lại.');
      return false;
    }
  };

  const handleSelectTab = (tab: AdminReportsTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'posts') next.delete('tab');
    else next.set('tab', tab);
    setSearchParams(next, { replace: true });
    setSearchInput('');
    setReasonFilter('ALL');
  };

  const handleRefresh = () => {
    void statisticsQuery.refetch();
    if (isAppealsTab) void appealsQuery.refetch();
    else void casesQuery.refetch();
  };

  const hasActiveFilters = isAppealsTab
    ? appealStatusFilter !== 'PENDING' || Boolean(searchInput)
    : statusFilter !== 'PENDING' || reasonFilter !== 'ALL' || Boolean(searchInput);

  const handleResetFilters = () => {
    setSearchInput('');
    setStatusFilter('PENDING');
    setReasonFilter('ALL');
    setAppealStatusFilter('PENDING');
  };

  const activeMeta = isAppealsTab ? appealsQuery.data?.meta : casesQuery.data?.meta;

  return {
    activeTab,
    targetType,
    isAppealsTab,
    statistics: statisticsQuery.data ?? null,
    // bộ lọc
    searchInput,
    setSearchInput,
    statusFilter,
    setStatusFilter,
    reasonFilter,
    setReasonFilter,
    appealStatusFilter,
    setAppealStatusFilter,
    hasActiveFilters,
    handleResetFilters,
    // danh sách
    cases: casesQuery.data?.items ?? [],
    isLoadingCases: casesQuery.isLoading,
    isCasesError: casesQuery.isError,
    appeals: appealsQuery.data?.items ?? [],
    isLoadingAppeals: appealsQuery.isLoading,
    isAppealsError: appealsQuery.isError,
    isFetching: casesQuery.isFetching || appealsQuery.isFetching,
    page,
    totalPages: activeMeta?.totalPages ?? 1,
    totalItems: activeMeta?.totalItems ?? 0,
    setPage,
    // vụ báo cáo
    selectedCase,
    caseDetail: caseDetailQuery.data ?? null,
    isLoadingCaseDetail: caseDetailQuery.isLoading,
    isCaseDetailError: caseDetailQuery.isError,
    isResolving: resolveMutation.isPending,
    handleOpenCase,
    handleCloseCase,
    handleResolveCase,
    // khiếu nại
    appealAction,
    setAppealAction,
    isSubmittingAppealAction: approveMutation.isPending || rejectMutation.isPending,
    handleSubmitAppealAction,
    // chung
    handleSelectTab,
    handleRefresh,
  };
}

export type AdminReportsController = ReturnType<typeof useAdminReportsController>;

