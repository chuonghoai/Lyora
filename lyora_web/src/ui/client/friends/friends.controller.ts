import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore } from '@/core';
import { MAX_BLOCKED_USERS_LIMIT, useBlockedUsersQuery } from '@/features/blocks';
import {
  DEFAULT_NEARBY_RADIUS_KM,
  parseSuggestionModeParam,
  useAcceptFriendRequestMutation,
  useAcceptedFriendsQuery,
  useClearNearbyLocationMutation,
  useDismissFriendSuggestionMutation,
  useFriendSearchQuery,
  useInfiniteFriendSuggestionsQuery,
  useReceivedFriendRequestsQuery,
  useRefreshFriendSuggestionsMutation,
  useRemoveFriendRequestMutation,
  useRestoreFriendSuggestionMutation,
  useSendFriendRequestMutation,
  useSentFriendRequestsQuery,
  useUnfriendMutation,
  useUpdateNearbyLocationMutation,
  type FriendSuggestionItem,
  type FriendSuggestionMode,
  type FriendSuggestionsViewerContext,
  type NearbyRadiusOption,
} from '@/features/friends';
import { getClientProfilePath, ROUTES } from '@/routes/paths';
import { useBlockUserFlowController } from '@/ui/shared/useBlockUserFlowController';

export type FriendsSectionKey =
  | 'suggestions'
  | 'friends'
  | 'sent'
  | 'received'
  | 'blocked';

function parseFriendsSectionParam(value: string | null): FriendsSectionKey {
  if (
    value === 'friends' ||
    value === 'sent' ||
    value === 'received' ||
    value === 'blocked'
  ) {
    return value;
  }
  return 'suggestions';
}

const SUGGESTIONS_PAGE_SIZE = 12;

function getErrorMessage(error: unknown): string {
  return isApiError(error)
    ? error.message
    : 'Không thể hoàn tất thao tác. Vui lòng thử lại.';
}

export function useFriendsController() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const [searchText, setSearchText] = useState('');
  const activeSection = useMemo<FriendsSectionKey>(
    () => parseFriendsSectionParam(searchParams.get('section')),
    [searchParams],
  );
  const suggestionMode = useMemo<FriendSuggestionMode>(
    () => parseSuggestionModeParam(searchParams.get('tab')),
    [searchParams],
  );
  const [radiusKm, setRadiusKm] = useState<NearbyRadiusOption>(
    DEFAULT_NEARBY_RADIUS_KM,
  );
  const [isRequestingGeolocation, setIsRequestingGeolocation] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [lastDismissed, setLastDismissed] = useState<{
    id: string;
    fullName: string;
  } | null>(null);
  const [unfriendTarget, setUnfriendTarget] = useState<{
    id: string;
    fullName: string;
  } | null>(null);

  const deferredSearchText = useDeferredValue(searchText);
  const searchQuery = useFriendSearchQuery(deferredSearchText);
  const acceptedFriendsQuery = useAcceptedFriendsQuery();
  const suggestionsQuery = useInfiniteFriendSuggestionsQuery({
    mode: suggestionMode,
    radiusKm,
    limit: SUGGESTIONS_PAGE_SIZE,
  });
  const receivedRequestsQuery = useReceivedFriendRequestsQuery();
  const sentRequestsQuery = useSentFriendRequestsQuery();
  const blockedUsersQuery = useBlockedUsersQuery({ page: 1, limit: MAX_BLOCKED_USERS_LIMIT });

  const sendRequestMutation = useSendFriendRequestMutation();
  const acceptRequestMutation = useAcceptFriendRequestMutation();
  const removeRequestMutation = useRemoveFriendRequestMutation();
  const unfriendMutation = useUnfriendMutation();
  const refreshSuggestionsMutation = useRefreshFriendSuggestionsMutation();
  const dismissSuggestionMutation = useDismissFriendSuggestionMutation();
  const restoreSuggestionMutation = useRestoreFriendSuggestionMutation();
  const updateNearbyLocationMutation = useUpdateNearbyLocationMutation();
  const clearNearbyLocationMutation = useClearNearbyLocationMutation();
  const blockFlow = useBlockUserFlowController();

  const suggestions = useMemo<FriendSuggestionItem[]>(() => {
    const pages = suggestionsQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const list: FriendSuggestionItem[] = [];
    for (const page of pages) {
      for (const item of page.items) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          list.push(item);
        }
      }
    }
    return list;
  }, [suggestionsQuery.data]);

  const totalSuggestions =
    suggestionsQuery.data?.pages[0]?.meta?.totalItems ?? suggestions.length;

  const viewerContext: FriendSuggestionsViewerContext =
    suggestionsQuery.data?.pages[0]?.viewerContext ?? {
      hasNearbyLocation: false,
      isNearbyDiscoverable: false,
      locationLabel: currentUser?.location ?? null,
      geoCitySlug: null,
      radiusKm,
      geoUpdatedAt: null,
    };

  const isMutating =
    sendRequestMutation.isPending ||
    acceptRequestMutation.isPending ||
    removeRequestMutation.isPending ||
    unfriendMutation.isPending ||
    dismissSuggestionMutation.isPending ||
    restoreSuggestionMutation.isPending;

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchText(event.target.value);
  };

  const handleClearSearch = () => setSearchText('');

  const handleSelectSuggestionMode = (mode: FriendSuggestionMode) => {
    setLocationNotice(null);
    const nextParams = new URLSearchParams(searchParams);
    if (mode === 'ALL') {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', mode.toLowerCase());
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleSelectSection = (section: FriendsSectionKey) => {
    const nextParams = new URLSearchParams(searchParams);
    if (section === 'suggestions') {
      nextParams.delete('section');
    } else {
      nextParams.set('section', section);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleChangeRadius = (nextRadius: NearbyRadiusOption) => {
    setRadiusKm(nextRadius);
  };

  const handleOpenProfile = (userId: string) => {
    navigate(getClientProfilePath(userId, currentUser?.id));
  };

  const handleOpenMyProfile = () => {
    navigate(ROUTES.CLIENT.PROFILE);
  };

  const handleRefreshSuggestions = async () => {
    if (refreshSuggestionsMutation.isPending) return;
    try {
      await refreshSuggestionsMutation.mutateAsync({
        mode: suggestionMode,
        radiusKm,
        limit: SUGGESTIONS_PAGE_SIZE,
      });
      toast.info('Đã làm mới danh sách gợi ý kết bạn.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleLoadMoreSuggestions = () => {
    if (
      suggestionsQuery.hasNextPage &&
      !suggestionsQuery.isFetchingNextPage
    ) {
      void suggestionsQuery.fetchNextPage();
    }
  };

  const handleRetrySuggestions = () => {
    void suggestionsQuery.refetch();
  };

  const handleEnableNearbyLocation = () => {
    setLocationNotice(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const msg =
        'Trình duyệt không hỗ trợ định vị. Hệ thống sẽ lọc theo Khu vực hiện tại trong hồ sơ của bạn.';
      setLocationNotice(msg);
      toast.warning(msg);
      return;
    }

    setIsRequestingGeolocation(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!isMountedRef.current) return;
        void (async () => {
          try {
            await updateNearbyLocationMutation.mutateAsync({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              enabled: true,
            });
            if (!isMountedRef.current) return;
            setLocationNotice(null);
            toast.success(
              'Đã cập nhật vị trí gần đúng (~1 km) để tìm thành viên quanh bạn.',
            );
          } catch (error) {
            if (isMountedRef.current) {
              toast.error(getErrorMessage(error));
            }
          } finally {
            if (isMountedRef.current) {
              setIsRequestingGeolocation(false);
            }
          }
        })();
      },
      (geoError) => {
        if (!isMountedRef.current) return;
        setIsRequestingGeolocation(false);
        const message =
          geoError.code === geoError.PERMISSION_DENIED
            ? 'Bạn đã từ chối quyền vị trí. Lyora sẽ gợi ý theo Khu vực hiện tại trong hồ sơ của bạn.'
            : geoError.code === geoError.TIMEOUT
              ? 'Không lấy được vị trí kịp lúc. Bạn có thể thử lại hoặc dùng lọc theo khu vực hồ sơ.'
              : 'Không thể xác định vị trí lúc này. Hệ thống vẫn gợi ý theo khu vực trong hồ sơ của bạn.';
        setLocationNotice(message);
        toast.info(message);
      },
      {
        enableHighAccuracy: false,
        timeout: 10_000,
        maximumAge: 300_000,
      },
    );
  };

  const handleDisableNearbyLocation = async () => {
    try {
      await clearNearbyLocationMutation.mutateAsync();
      setLocationNotice(null);
      toast.info('Đã tắt và xóa vị trí gần đúng của bạn.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleDismissSuggestion = async (userId: string, fullName: string) => {
    try {
      await dismissSuggestionMutation.mutateAsync(userId);
      setLastDismissed({ id: userId, fullName });
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleUndoDismissSuggestion = async () => {
    if (!lastDismissed) return;
    const { id, fullName } = lastDismissed;
    try {
      await restoreSuggestionMutation.mutateAsync(id);
      setLastDismissed(null);
      toast.info(`Đã khôi phục gợi ý ${fullName}.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleCloseUndoBanner = () => {
    setLastDismissed(null);
  };

  const handleNavigateBlockedUsers = () => {
    navigate(ROUTES.CLIENT.BLOCKED_USERS);
  };

  const handleSendRequest = async (userId: string, fullName: string) => {
    try {
      await sendRequestMutation.mutateAsync(userId);
      toast.success(`Đã gửi lời mời kết bạn đến ${fullName}.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleAcceptRequest = async (userId: string, fullName: string) => {
    try {
      await acceptRequestMutation.mutateAsync(userId);
      toast.success(`Bạn và ${fullName} hiện là bạn bè.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleRemoveRequest = async (
    userId: string,
    fullName: string,
    isIncoming: boolean,
  ) => {
    try {
      await removeRequestMutation.mutateAsync(userId);
      toast.info(
        isIncoming
          ? `Đã từ chối lời mời của ${fullName}.`
          : `Đã hủy lời mời đến ${fullName}.`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleRequestUnfriend = (userId: string, fullName: string) => {
    setUnfriendTarget({ id: userId, fullName });
  };

  const handleCancelUnfriend = () => {
    if (unfriendMutation.isPending) return;
    setUnfriendTarget(null);
  };

  const handleConfirmUnfriend = async () => {
    if (!unfriendTarget) return;
    const { id, fullName } = unfriendTarget;
    try {
      await unfriendMutation.mutateAsync(id);
      setUnfriendTarget(null);
      toast.info(`Đã hủy kết bạn với ${fullName}.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleRetryFriends = () => {
    void acceptedFriendsQuery.refetch();
  };

  const handleRetryRequests = () => {
    void receivedRequestsQuery.refetch();
  };

  const handleRetrySentRequests = () => {
    void sentRequestsQuery.refetch();
  };

  const handleRetryBlockedUsers = () => {
    void blockedUsersQuery.refetch();
  };

  const handleRetrySearch = () => {
    void searchQuery.refetch();
  };

  return {
    searchText,
    activeSection,
    suggestionMode,
    radiusKm,
    viewerContext,
    locationNotice,
    lastDismissed,
    results: searchQuery.data?.items ?? [],
    totalResults: searchQuery.data?.totalItems ?? 0,
    acceptedFriends: acceptedFriendsQuery.data ?? [],
    suggestions,
    totalSuggestions,
    hasMoreSuggestions: Boolean(suggestionsQuery.hasNextPage),
    isFetchingMoreSuggestions: suggestionsQuery.isFetchingNextPage,
    receivedRequests: receivedRequestsQuery.data ?? [],
    sentRequests: sentRequestsQuery.data ?? [],
    blockedUsers: blockedUsersQuery.data?.items ?? [],
    isLoadingFriends: acceptedFriendsQuery.isLoading,
    friendsError: acceptedFriendsQuery.error,
    isLoadingRequests: receivedRequestsQuery.isLoading,
    requestsError: receivedRequestsQuery.error,
    isLoadingSentRequests: sentRequestsQuery.isLoading,
    sentRequestsError: sentRequestsQuery.error,
    isLoadingBlockedUsers: blockedUsersQuery.isLoading,
    blockedUsersError: blockedUsersQuery.error,
    isSearching: searchQuery.isFetching,
    searchError: searchQuery.error,
    suggestionsError: suggestionsQuery.error,
    isLoadingSuggestions: suggestionsQuery.isLoading,
    isRefreshingSuggestions:
      refreshSuggestionsMutation.isPending ||
      (suggestionsQuery.isFetching &&
        !suggestionsQuery.isLoading &&
        !suggestionsQuery.isFetchingNextPage),
    isUpdatingLocation:
      isRequestingGeolocation || updateNearbyLocationMutation.isPending,
    isClearingLocation: clearNearbyLocationMutation.isPending,
    isRestoringDismissed: restoreSuggestionMutation.isPending,
    isMutating,
    isUnfriending: unfriendMutation.isPending,
    unfriendTarget,
    blockFlow,
    handleSearchChange,
    handleClearSearch,
    handleSelectSuggestionMode,
    handleSelectSection,
    handleChangeRadius,
    handleOpenProfile,
    handleOpenMyProfile,
    handleNavigateBlockedUsers,
    handleRefreshSuggestions,
    handleLoadMoreSuggestions,
    handleRetrySuggestions,
    handleEnableNearbyLocation,
    handleDisableNearbyLocation,
    handleDismissSuggestion,
    handleUndoDismissSuggestion,
    handleCloseUndoBanner,
    handleSendRequest,
    handleAcceptRequest,
    handleRemoveRequest,
    handleRequestUnfriend,
    handleCancelUnfriend,
    handleConfirmUnfriend,
    handleRetryFriends,
    handleRetryRequests,
    handleRetrySentRequests,
    handleRetryBlockedUsers,
    handleRetrySearch,
  };
}

export type FriendsController = ReturnType<typeof useFriendsController>;
