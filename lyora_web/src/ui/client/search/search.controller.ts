import { useMemo } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { isApiError, toast, useAuthStore } from "@/core";
import {
  useAcceptFriendRequestMutation,
  useFriendSearchQuery,
  useRemoveFriendRequestMutation,
  useSendFriendRequestMutation,
} from "@/features/friends";
import { useGroupsQuery } from "@/features/groups";
import { useHashtagSuggestionsQuery } from "@/features/hashtags";
import { useInfinitePostsQuery } from "@/features/posts";
import { getClientGroupDetailPath, getClientHashtagPath, ROUTES } from "@/routes/paths";

export type SearchResultTab = "all" | "people" | "groups" | "posts" | "hashtags";

function getErrorMessage(error: unknown): string {
  return isApiError(error)
    ? error.message
    : "Không thể hoàn tất thao tác. Vui lòng thử lại.";
}

export function useSearchController() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);
  const isAuthenticated = Boolean(currentUser);
  const query = (searchParams.get("q") ?? "").trim();
  const isHashtagSearch = query.startsWith("#");
  const strippedHashtagQuery = isHashtagSearch
    ? query.replace(/^#+/, "").trim()
    : query;
  const tabParam = searchParams.get("tab");
  const activeTab: SearchResultTab =
    tabParam === "people" ||
    (tabParam === "groups" && isAuthenticated) ||
    tabParam === "posts" ||
    tabParam === "hashtags"
      ? tabParam
      : "all";
  const peopleQuery = useFriendSearchQuery(isHashtagSearch ? "" : query);
  const groupsQuery = useGroupsQuery(
    { scope: "discover", search: isHashtagSearch ? "" : query, limit: 8 },
    { enabled: isAuthenticated && !isHashtagSearch && query.length >= 2 },
  );
  const hashtagSuggestionsQuery = useHashtagSuggestionsQuery(
    strippedHashtagQuery,
    12,
    { enabled: strippedHashtagQuery.length >= 1 && query.length >= 2 },
  );
  const sendRequestMutation = useSendFriendRequestMutation();
  const acceptRequestMutation = useAcceptFriendRequestMutation();
  const removeRequestMutation = useRemoveFriendRequestMutation();
  const postsQuery = useInfinitePostsQuery(
    isHashtagSearch
      ? { hashtag: strippedHashtagQuery, limit: 10, filter: "all" }
      : { search: query, limit: 10, filter: "all" },
    {
      enabled: isHashtagSearch
        ? strippedHashtagQuery.length >= 1
        : query.length >= 2,
    },
  );

  const posts = useMemo(
    () => postsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [postsQuery.data],
  );

  const handleSelectTab = (tab: SearchResultTab) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (tab === "all") next.delete("tab");
      else next.set("tab", tab);
      return next;
    });
  };

  const requireAuth = (): boolean => {
    if (isAuthenticated) return true;
    toast.info("Vui lòng đăng nhập để tiếp tục.");
    navigate(ROUTES.AUTH.LOGIN, { state: { from: location } });
    return false;
  };

  const handleSendRequest = async (userId: string, fullName: string) => {
    if (!requireAuth()) return;
    try {
      await sendRequestMutation.mutateAsync(userId);
      toast.success(`Đã gửi lời mời kết bạn đến ${fullName}.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleAcceptRequest = async (userId: string, fullName: string) => {
    if (!requireAuth()) return;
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
    if (!requireAuth()) return;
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

  const handleRetryPeople = () => void peopleQuery.refetch();
  const handleRetryGroups = () => void groupsQuery.refetch();
  const handleRetryHashtags = () => void hashtagSuggestionsQuery.refetch();
  const handleRetryPosts = () => void postsQuery.refetch();
  const handleOpenHashtagPage = (tagName: string) => {
    navigate(getClientHashtagPath(tagName));
  };
  const handleOpenGroupPage = (groupId: string) => {
    navigate(getClientGroupDetailPath(groupId));
  };
  const handleLoadMorePosts = () => {
    if (postsQuery.hasNextPage && !postsQuery.isFetchingNextPage) {
      void postsQuery.fetchNextPage();
    }
  };
  const handleBackToFeed = () => navigate(ROUTES.CLIENT.ROOT);

  return {
    isAuthenticated,
    query,
    isHashtagSearch,
    strippedHashtagQuery,
    activeTab,
    people: peopleQuery.data?.items ?? [],
    groups: groupsQuery.data?.items ?? [],
    hashtags: hashtagSuggestionsQuery.data ?? [],
    posts,
    isLoadingPeople: peopleQuery.isFetching,
    isPeopleError: peopleQuery.isError,
    isLoadingGroups: groupsQuery.isFetching,
    isGroupsError: groupsQuery.isError,
    isLoadingHashtags: hashtagSuggestionsQuery.isFetching,
    isHashtagsError: hashtagSuggestionsQuery.isError,
    isLoadingPosts: postsQuery.isLoading,
    isPostsError: postsQuery.isError,
    hasNextPostsPage: Boolean(postsQuery.hasNextPage),
    isFetchingNextPosts: postsQuery.isFetchingNextPage,
    isActionPending: (userId: string) =>
      (sendRequestMutation.isPending && sendRequestMutation.variables === userId) ||
      (acceptRequestMutation.isPending && acceptRequestMutation.variables === userId) ||
      (removeRequestMutation.isPending && removeRequestMutation.variables === userId),
    handleSelectTab,
    handleSendRequest,
    handleAcceptRequest,
    handleRemoveRequest,
    handleRetryPeople,
    handleRetryGroups,
    handleRetryHashtags,
    handleRetryPosts,
    handleOpenHashtagPage,
    handleOpenGroupPage,
    handleLoadMorePosts,
    handleBackToFeed,
  };
}

export type SearchController = ReturnType<typeof useSearchController>;
