import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDebounce } from '@/core';
import { useBlockedUsersQuery } from '@/features/blocks';
import { getClientProfilePath, ROUTES } from '@/routes/paths';
import { useBlockUserFlowController } from '@/ui/shared/useBlockUserFlowController';

const PAGE_LIMIT = 20;

export function useBlockedUsersController() {
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(searchText.trim(), 300);

  const blockedUsersQuery = useBlockedUsersQuery({
    page,
    limit: PAGE_LIMIT,
    search: debouncedSearch || undefined,
  });

  const blockFlow = useBlockUserFlowController({
    onUnblocked: () => {
      void blockedUsersQuery.refetch();
    },
  });

  const items = blockedUsersQuery.data?.items ?? [];
  const meta = blockedUsersQuery.data?.meta;

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchText(event.target.value);
    setPage(1);
  };

  const handleClearSearch = () => {
    setSearchText('');
    setPage(1);
  };

  const handlePrevPage = () => {
    setPage((prev) => Math.max(1, prev - 1));
  };

  const handleNextPage = () => {
    if (meta?.hasNextPage) {
      setPage((prev) => prev + 1);
    }
  };

  const handleOpenProfile = (userId: string) => {
    navigate(getClientProfilePath(userId));
  };

  const handleNavigateBackToFeed = () => {
    navigate(ROUTES.CLIENT.ROOT);
  };

  const handleNavigateToFriends = () => {
    navigate(ROUTES.CLIENT.FRIENDS);
  };

  const handleRetry = () => {
    void blockedUsersQuery.refetch();
  };

  return {
    blockFlow,
    searchText,
    items,
    totalItems: meta?.totalItems ?? items.length,
    page: meta?.page ?? page,
    totalPages: meta?.totalPages ?? 1,
    hasPrevPage: Boolean(meta?.hasPrevPage),
    hasNextPage: Boolean(meta?.hasNextPage),
    isLoading: blockedUsersQuery.isLoading,
    isFetching: blockedUsersQuery.isFetching,
    isError: blockedUsersQuery.isError,
    handleSearchChange,
    handleClearSearch,
    handlePrevPage,
    handleNextPage,
    handleOpenProfile,
    handleNavigateBackToFeed,
    handleNavigateToFriends,
    handleRetry,
  };
}

export type BlockedUsersController = ReturnType<
  typeof useBlockedUsersController
>;
