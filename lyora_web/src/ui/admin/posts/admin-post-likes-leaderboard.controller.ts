import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast, useDebounce } from '@/core';
import {
  useAdminTopLikedPostsQuery,
  type AdminPostStatusFilter,
  type AdminPostVisibilityFilter,
  type AdminTopLikedPostItem,
  type AdminTopLikedReactionFilter,
  type AdminTopLikedPostsSummary,
} from '@/features/posts';
import { ROUTES } from '@/routes/paths';

const PAGE_SIZE = 10;

function getCurrentVnMonth(): string {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return `${vn.getUTCFullYear()}-${String(vn.getUTCMonth() + 1).padStart(
    2,
    '0',
  )}`;
}

function isValidMonthKey(raw: string | null): raw is string {
  return Boolean(raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw));
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return getCurrentVnMonth();
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1 + delta;
  const shifted = new Date(Date.UTC(year, monthIdx, 1));
  return `${shifted.getUTCFullYear()}-${String(
    shifted.getUTCMonth() + 1,
  ).padStart(2, '0')}`;
}

export function formatLeaderboardMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  return `Tháng ${match[2]}/${match[1]}`;
}

export type LeaderboardBackSource = 'dashboard' | 'posts';

export function resolveLeaderboardBackTarget(
  fromParam: string | null,
  locationState: unknown,
): {
  source: LeaderboardBackSource;
  label: string;
  path: string;
} {
  const stateFrom =
    locationState &&
    typeof locationState === 'object' &&
    'from' in locationState &&
    typeof (locationState as { from?: unknown }).from === 'string'
      ? (locationState as { from: string }).from
      : null;

  const resolvedFrom = fromParam ?? stateFrom;
  const source: LeaderboardBackSource =
    resolvedFrom === 'posts' ? 'posts' : 'dashboard';

  return {
    source,
    label:
      source === 'posts'
        ? 'Quay lại quản lý bài viết'
        : 'Quay lại bảng điều khiển',
    path: source === 'posts' ? ROUTES.ADMIN.POSTS : ROUTES.ADMIN.DASHBOARD,
  };
}

export function useAdminPostLikesLeaderboardController() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentMonth = useMemo(() => getCurrentVnMonth(), []);

  const backTarget = useMemo(
    () =>
      resolveLeaderboardBackTarget(searchParams.get('from'), location.state),
    [searchParams, location.state],
  );

  const paramMonth = searchParams.get('month');
  const activeMonth =
    isValidMonthKey(paramMonth) && paramMonth <= currentMonth
      ? paramMonth
      : currentMonth;

  const [reactionType, setReactionType] =
    useState<AdminTopLikedReactionFilter>('ALL');
  const [visibility, setVisibility] =
    useState<AdminPostVisibilityFilter>('ALL');
  const [status, setStatus] = useState<AdminPostStatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 350);
  const [page, setPage] = useState(1);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [activeMonth, reactionType, visibility, status, debouncedSearch]);

  const queryParams = useMemo(
    () => ({
      page,
      limit: PAGE_SIZE,
      month: activeMonth,
      reactionType,
      visibility: visibility === 'ALL' ? undefined : visibility,
      status,
      search: debouncedSearch,
    }),
    [
      page,
      activeMonth,
      reactionType,
      visibility,
      status,
      debouncedSearch,
    ],
  );

  const leaderboardQuery = useAdminTopLikedPostsQuery(queryParams);

  const updateMonthParam = useCallback(
    (nextMonth: string) => {
      const clamped = nextMonth > currentMonth ? currentMonth : nextMonth;
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (clamped === currentMonth) {
          next.delete('month');
        } else {
          next.set('month', clamped);
        }
        return next;
      });
    },
    [currentMonth, setSearchParams],
  );

  const handlePreviousMonth = () => {
    updateMonthParam(shiftMonthKey(activeMonth, -1));
  };

  const handleNextMonth = () => {
    if (activeMonth >= currentMonth) return;
    updateMonthParam(shiftMonthKey(activeMonth, 1));
  };

  const handleMonthInputChange = (value: string) => {
    if (!isValidMonthKey(value)) return;
    updateMonthParam(value);
  };

  const handleRefresh = async () => {
    setIsManualRefreshing(true);
    try {
      const res = await leaderboardQuery.refetch();
      if (res.isError) {
        toast.error('Không thể làm mới bảng xếp hạng lượt thích.');
        return;
      }
      toast.success('Đã cập nhật bảng xếp hạng lượt thích mới nhất.');
    } catch {
      toast.error('Không thể làm mới bảng xếp hạng lượt thích.');
    } finally {
      setIsManualRefreshing(false);
    }
  };

  const handleResetFilters = () => {
    setReactionType('ALL');
    setVisibility('ALL');
    setStatus('ALL');
    setSearchQuery('');
    setPage(1);
    updateMonthParam(currentMonth);
  };

  const handleBackToDashboard = () => {
    navigate(ROUTES.ADMIN.DASHBOARD);
  };

  const handleNavigateBack = () => {
    navigate(backTarget.path);
  };

  const handleNavigatePosts = () => {
    navigate(ROUTES.ADMIN.POSTS);
  };

  const handleOpenPostDetail = (postId: string) => {
    navigate(`${ROUTES.ADMIN.POSTS}?postId=${encodeURIComponent(postId)}`);
  };

  const data = leaderboardQuery.data;
  const items: AdminTopLikedPostItem[] = data?.items ?? [];
  const summary: AdminTopLikedPostsSummary = data?.summary ?? {
    totalMonthlyReactions: 0,
    rankedPostsCount: 0,
  };
  const meta = data?.meta ?? {
    page,
    limit: PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: page > 1,
  };

  const hasActiveFilters =
    activeMonth !== currentMonth ||
    reactionType !== 'ALL' ||
    visibility !== 'ALL' ||
    status !== 'ALL' ||
    searchQuery.trim().length > 0;

  return {
    activeMonth,
    currentMonth,
    canGoNextMonth: activeMonth < currentMonth,
    monthLabel: formatLeaderboardMonthLabel(activeMonth),
    reactionType,
    visibility,
    status,
    searchQuery,
    page,
    items,
    summary,
    meta,
    hasActiveFilters,
    isInitialLoading: leaderboardQuery.isLoading && !data,
    isFetching: leaderboardQuery.isFetching,
    isError: leaderboardQuery.isError,
    isManualRefreshing,
    backSource: backTarget.source,
    backLabel: backTarget.label,
    setReactionType,
    setVisibility,
    setStatus,
    setSearchQuery,
    setPage,
    handlePreviousMonth,
    handleNextMonth,
    handleMonthInputChange,
    handleRefresh,
    handleResetFilters,
    handleBackToDashboard,
    handleNavigateBack,
    handleNavigatePosts,
    handleOpenPostDetail,
  };
}

export type AdminPostLikesLeaderboardController = ReturnType<
  typeof useAdminPostLikesLeaderboardController
>;
