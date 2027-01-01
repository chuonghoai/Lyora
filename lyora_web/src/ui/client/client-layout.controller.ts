import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  isApiError,
  isTokenExpiringSoon,
  localStorageService,
  toast,
  TokenStorage,
  useAuthStore,
  useClickOutside,
  useDebounce,
  webSocketService,
} from "@/core";
import { useHashtagSuggestionsQuery } from "@/features/hashtags";
import { invalidateQueriesOnBlockChange } from "@/features/blocks";
import { useLogoutMutation, useRefreshSessionMutation } from "@/features/auth";
import {
  friendsService,
  useAcceptedFriendsQuery,
  useAcceptFriendRequestMutation,
  useFriendSearchQuery,
  updateFriendSearchStatus,
  updateFriendSuggestionStatus,
} from "@/features/friends";
import {
  applyNotificationReadUpdate,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
  upsertNotification,
  type AppNotification,
} from "@/features/notifications";
import { friendsKeys } from "@/features/friends/hooks/friends.keys";
import { notificationsKeys } from "@/features/notifications/hooks/notifications.keys";
import { groupKeys } from "@/features/groups/hooks/group.keys";
import { postKeys, type PostsFeedFilter } from "@/features/posts";
import { supportKeys } from "@/features/support";
import {
  reportKeys,
  useViolationWarningUnreadCountQuery,
} from "@/features/reports";
import {
  getClientHashtagPath,
  getClientProfilePath,
  isClientProfilePathname,
  ROUTES,
} from "@/routes/paths";
import { subscribeVideoPipReturn } from "./videos/video-pip-session";
import { useGlobalMessageUnreadRealtime } from "@/ui/shared/useGlobalMessageUnreadRealtime";
import { useSyncContentLimits } from "@/features/system";
import { useSessionRevokedRealtime } from "@/ui/shared/useSessionRevokedRealtime";

export type AccountMenuPanel = "main" | "accessibility" | "settings" | "help";
export type FontScalePreference = "normal" | "large";

export interface ClientNotificationItem {
  id: string;
  title: string;
  description: string;
  timeLabel: string;
  isRead: boolean;
  targetPath?: string | null;
  targetTab?: PostsFeedFilter;
  targetRoute?: "profile" | "friends";
  actorName?: string;
  actorAvatarUrl?: string | null;
  friendRequestUserId?: string;
}

const ACCESSIBILITY_STORAGE_KEY = "lyora_ui_preferences";
const SEARCH_HISTORY_STORAGE_KEY = "lyora_search_history";

interface UiAccessibilityPrefs {
  fontScale: FontScalePreference;
  reduceMotion: boolean;
}

function loadAccessibilityPrefs(): UiAccessibilityPrefs {
  const saved = localStorageService.getItem<UiAccessibilityPrefs>(
    ACCESSIBILITY_STORAGE_KEY,
  );
  return {
    fontScale: saved?.fontScale === "large" ? "large" : "normal",
    reduceMotion: Boolean(saved?.reduceMotion),
  };
}

function formatNotificationTime(createdAt: string): string {
  const timestamp = new Date(createdAt).getTime();
  if (Number.isNaN(timestamp)) return "";
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1_000));
  if (elapsedSeconds < 60) return "Vừa xong";
  const minutes = Math.floor(elapsedSeconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.floor(hours / 24)} ngày trước`;
}

function getRealtimeNotification(event: unknown): AppNotification | null {
  if (
    !event ||
    typeof event !== "object" ||
    !("payload" in event) ||
    !event.payload ||
    typeof event.payload !== "object"
  ) {
    return null;
  }
  const payload = event.payload;
  if (
    !("id" in payload) ||
    !("actorId" in payload) ||
    !("type" in payload) ||
    !("title" in payload) ||
    !("description" in payload) ||
    !("isRead" in payload) ||
    !("createdAt" in payload) ||
    typeof payload.id !== "string" ||
    typeof payload.actorId !== "string" ||
    typeof payload.type !== "string" ||
    typeof payload.title !== "string" ||
    typeof payload.description !== "string" ||
    typeof payload.isRead !== "boolean" ||
    typeof payload.createdAt !== "string"
  ) {
    return null;
  }
  return payload as AppNotification;
}

function getRealtimeReadUpdate(
  event: unknown,
): { notificationId?: string; isRead?: boolean; allRead?: boolean } | null {
  if (
    !event ||
    typeof event !== "object" ||
    !("payload" in event) ||
    !event.payload ||
    typeof event.payload !== "object"
  ) {
    return null;
  }
  const payload = event.payload;
  if ("allRead" in payload && payload.allRead === true) return { allRead: true };
  if (
    "notificationId" in payload &&
    "isRead" in payload &&
    typeof payload.notificationId === "string" &&
    payload.isRead === true
  ) {
    return { notificationId: payload.notificationId, isRead: true };
  }
  return null;
}

export function useClientLayoutController() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const appTitle = import.meta.env.VITE_APP_TITLE || "Lyora";

  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const logoutMutation = useLogoutMutation();
  const isLoggingOutRef = useRef(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const refreshSessionMutation = useRefreshSessionMutation();

  const [searchQuery, setSearchQuery] = useState(
    () => searchParams.get("q") ?? "",
  );
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    const raw = localStorageService.getItem<unknown>(SEARCH_HISTORY_STORAGE_KEY);
    return Array.isArray(raw)
      ? raw.filter((item): item is string => typeof item === "string")
      : [];
  });
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [accountMenuPanel, setAccountMenuPanel] =
    useState<AccountMenuPanel>("main");
  const [securityModalTab, setSecurityModalTab] = useState<
    "password" | "sessions" | null
  >(null);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [acceptingRequesterId, setAcceptingRequesterId] = useState<
    string | null
  >(null);

  const [fontScale, setFontScale] = useState<FontScalePreference>(
    () => loadAccessibilityPrefs().fontScale,
  );
  const [reduceMotion, setReduceMotion] = useState<boolean>(
    () => loadAccessibilityPrefs().reduceMotion,
  );

  const accountMenuRef = useRef<HTMLDivElement>(null);
  const notificationRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const hasAttemptedMountRefreshRef = useRef(false);

  useClickOutside(accountMenuRef, () => {
    setIsAccountMenuOpen(false);
    setAccountMenuPanel("main");
  });
  useClickOutside(notificationRef, () => setIsNotificationOpen(false));
  useClickOutside(searchRef, () => setIsSearchOpen(false));

  const acceptedFriendsQuery = useAcceptedFriendsQuery({
    enabled: isAuthenticated,
  });
  const discoveryQuery = useFriendSearchQuery(isSearchOpen ? searchQuery : "");
  const debouncedHeaderHashtagQuery = useDebounce(
    searchQuery.trim().replace(/^#+/, ""),
    220,
  );
  const hashtagSuggestionsQuery = useHashtagSuggestionsQuery(
    debouncedHeaderHashtagQuery,
    5,
    {
      enabled:
        isSearchOpen &&
        searchQuery.trim().length >= 2 &&
        debouncedHeaderHashtagQuery.length >= 1,
    },
  );
  const { unreadSummary } = useGlobalMessageUnreadRealtime();
  const receivedRequestsQuery = useQuery({
    queryKey: friendsKeys.receivedRequests(),
    queryFn: () => friendsService.getReceivedRequests(),
    enabled: isAuthenticated,
    staleTime: 30_000,
  });
  const acceptFriendRequestMutation = useAcceptFriendRequestMutation();
  const notificationsQuery = useNotificationsQuery({
    enabled: isAuthenticated,
  });
  const warningUnreadCountQuery = useViolationWarningUnreadCountQuery({
    enabled: isAuthenticated && user?.role === "CLIENT",
  });
  const markNotificationReadMutation = useMarkNotificationReadMutation();
  const markAllNotificationsReadMutation =
    useMarkAllNotificationsReadMutation();

  const activeTab: PostsFeedFilter = "all";

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!isAuthenticated) {
      document.documentElement.style.fontSize = "";
      document.documentElement.classList.remove("motion-reduce");
      return;
    }
    document.documentElement.style.fontSize =
      fontScale === "large" ? "17.5px" : "";
    document.documentElement.classList.toggle("motion-reduce", reduceMotion);
    localStorageService.setItem(ACCESSIBILITY_STORAGE_KEY, {
      fontScale,
      reduceMotion,
    });
  }, [fontScale, isAuthenticated, reduceMotion]);

  const triggerRefreshSession = refreshSessionMutation.mutate;
  useEffect(() => {
    if (!isAuthenticated) {
      hasAttemptedMountRefreshRef.current = false;
      return;
    }
    if (hasAttemptedMountRefreshRef.current) {
      return;
    }

    const runMountRefreshIfNeeded = () => {
      if (hasAttemptedMountRefreshRef.current) {
        return;
      }
      hasAttemptedMountRefreshRef.current = true;
      if (isTokenExpiringSoon(TokenStorage.getAccessToken(), 15 * 60 * 1000)) {
        triggerRefreshSession();
      }
    };

    if (
      typeof document !== "undefined" &&
      (document as Document & { prerendering?: boolean }).prerendering === true
    ) {
      document.addEventListener("prerenderingchange", runMountRefreshIfNeeded, {
        once: true,
      });
      return () => {
        document.removeEventListener(
          "prerenderingchange",
          runMountRefreshIfNeeded,
        );
      };
    }

    runMountRefreshIfNeeded();
  }, [isAuthenticated, triggerRefreshSession]);

  // Socket only invalidates cache; REST remains the persistent source on initial load/reconnect.
  useSessionRevokedRealtime();
  useSyncContentLimits(isAuthenticated);

  useEffect(() => {
    if (!isAuthenticated) {
      webSocketService.disconnect();
      return;
    }
    webSocketService.connect();
    const refreshFriendLists = () => {
      void queryClient.invalidateQueries({ queryKey: friendsKeys.accepted() });
      void queryClient.invalidateQueries({ queryKey: friendsKeys.suggestions() });
      void queryClient.invalidateQueries({
        queryKey: friendsKeys.receivedRequests(),
      });
      void queryClient.invalidateQueries({
        queryKey: ["users", "profile-page"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["users", "friends-directory"],
      });
    };
    const unsubscribeNotification = webSocketService.subscribe(
      "notification.created",
      (event) => {
        const realtimeNotification = getRealtimeNotification(event);
        if (realtimeNotification) {
          upsertNotification(queryClient, realtimeNotification);
        } else {
          void queryClient.invalidateQueries({ queryKey: notificationsKeys.all });
        }
        const notificationType =
          event &&
          typeof event === "object" &&
          "payload" in event &&
          event.payload &&
          typeof event.payload === "object" &&
          "type" in event.payload &&
          typeof event.payload.type === "string"
            ? event.payload.type
            : null;
        const notificationTitle =
          event &&
          typeof event === "object" &&
          "payload" in event &&
          event.payload &&
          typeof event.payload === "object" &&
          "title" in event.payload &&
          typeof event.payload.title === "string"
            ? event.payload.title
            : null;

        const notificationTargetPath =
          event &&
          typeof event === "object" &&
          "payload" in event &&
          event.payload &&
          typeof event.payload === "object" &&
          "targetPath" in event.payload &&
          typeof event.payload.targetPath === "string"
            ? event.payload.targetPath
            : null;

        if (
          !notificationType ||
          notificationType === "FRIEND_REQUEST" ||
          notificationType === "FRIEND_REQUEST_ACCEPTED"
        ) {
          refreshFriendLists();
        }
        if (
          notificationType === "POST_REACTED" ||
          notificationType === "POST_COMMENTED" ||
          notificationType === "COMMENT_REPLIED" ||
          notificationType === "COMMENT_REACTED" ||
          notificationType === "POST_SHARED"
        ) {
          void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
          void queryClient.invalidateQueries({ queryKey: postKeys.details() });
          void queryClient.invalidateQueries({
            queryKey: [...postKeys.all, "comment-reactions"],
          });
          void queryClient.invalidateQueries({
            queryKey: [...postKeys.all, "shares"],
          });
          const matchedPostId = notificationTargetPath?.match(
            /^\/posts?\/([^/?#]+)/,
          )?.[1];
          if (matchedPostId) {
            void queryClient.invalidateQueries({
              queryKey: postKeys.comments(matchedPostId),
            });
            void queryClient.invalidateQueries({
              queryKey: postKeys.reactionsForPost(matchedPostId),
            });
          } else {
            void queryClient.invalidateQueries({
              queryKey: [...postKeys.all, "comments"],
            });
            void queryClient.invalidateQueries({
              queryKey: [...postKeys.all, "reactions"],
            });
          }
        }
        if (
          notificationType === "POST_HIDDEN" ||
          notificationType === "POST_RESTORED" ||
          notificationType === "POST_REMOVED" ||
          notificationType === "COMMENT_REMOVED" ||
          notificationType === "POST_APPEAL_REJECTED" ||
          notificationType === "POST_AI_REVIEW_APPROVED" ||
          notificationType === "POST_AI_REVIEW_REJECTED" ||
          notificationType === "POST_VIOLATION_FLAGGED" ||
          notificationType === "POST_REACTED" ||
          notificationType === "POST_COMMENTED" ||
          notificationType === "POST_SHARED"
        ) {
          void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
          void queryClient.invalidateQueries({ queryKey: postKeys.details() });
        }
        if (notificationType?.startsWith("SUPPORT_")) {
          void queryClient.invalidateQueries({ queryKey: supportKeys.all });
        }
        if (notificationType?.startsWith("GROUP_")) {
          void queryClient.invalidateQueries({ queryKey: groupKeys.all });
          void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
          void queryClient.invalidateQueries({ queryKey: postKeys.details() });
        }
        if (notificationType === "POST_VIOLATION_FLAGGED") {
          toast.error(
            notificationTitle ?? "Một bài viết của bạn vừa bị đánh dấu vi phạm.",
          );
        }
        if (
          notificationType === "AVATAR_VIOLATION_FLAGGED" ||
          notificationType === "COVER_VIOLATION_FLAGGED"
        ) {
          void queryClient.invalidateQueries({
            queryKey: ["users", "profile-page"],
          });
          void queryClient.invalidateQueries({
            queryKey: ["users", "profile"],
          });
          void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
          void queryClient.invalidateQueries({ queryKey: postKeys.details() });
          triggerRefreshSession();
          toast.error(
            notificationTitle ?? "Hồ sơ của bạn vừa nhận được cảnh báo vi phạm mới.",
          );
        }
      },
    );
    const unsubscribeNotificationUpdated = webSocketService.subscribe(
      "notification.updated",
      (event) => {
        const update = getRealtimeReadUpdate(event);
        if (update) {
          applyNotificationReadUpdate(queryClient, update);
        } else {
          void queryClient.invalidateQueries({ queryKey: notificationsKeys.all });
        }
      },
    );
    const unsubscribeFriendship = webSocketService.subscribe(
      "friendship.updated",
      (event) => {
        if (
          event &&
          typeof event === "object" &&
          "payload" in event &&
          event.payload &&
          typeof event.payload === "object" &&
          "userId" in event.payload &&
          "friendshipStatus" in event.payload &&
          typeof event.payload.userId === "string" &&
          typeof event.payload.friendshipStatus === "string"
        ) {
          const friendshipStatus = event.payload.friendshipStatus;
          if (
            friendshipStatus === "NONE" ||
            friendshipStatus === "FRIEND" ||
            friendshipStatus === "REQUEST_SENT" ||
            friendshipStatus === "REQUEST_RECEIVED"
          ) {
            updateFriendSearchStatus(
              queryClient,
              event.payload.userId,
              friendshipStatus,
            );
            updateFriendSuggestionStatus(
              queryClient,
              event.payload.userId,
              friendshipStatus,
            );
          }
        }
        refreshFriendLists();
      },
    );
    const unsubscribeWarning = webSocketService.subscribe(
      "violation.warning.created",
      () => {
        void queryClient.invalidateQueries({ queryKey: reportKeys.warnings() });
        void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
        void queryClient.invalidateQueries({ queryKey: postKeys.details() });
      },
    );
    const unsubscribeBlockUpdated = webSocketService.subscribe(
      "user.block.updated",
      () => {
        invalidateQueriesOnBlockChange(queryClient);
      },
    );
    return () => {
      unsubscribeNotification();
      unsubscribeNotificationUpdated();
      unsubscribeFriendship();
      unsubscribeBlockUpdated();
      unsubscribeWarning();
      webSocketService.disconnect();
    };
  }, [isAuthenticated, queryClient]);

  // Chỉ đồng bộ ô tìm kiếm với URL khi đang xem trang kết quả tìm kiếm.
  useEffect(() => {
    const urlSearch =
      location.pathname === ROUTES.CLIENT.SEARCH
        ? (searchParams.get("q") ?? "")
        : "";
    setSearchQuery((prev) => (prev === urlSearch ? prev : urlSearch));
  }, [location.pathname, searchParams]);

  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsAccountMenuOpen(false);
        setAccountMenuPanel("main");
        setIsNotificationOpen(false);
        setIsSearchOpen(false);
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, []);

  const handleLogout = () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    setIsLoggingOut(true);
    setIsAccountMenuOpen(false);
    setAccountMenuPanel("main");
    setIsNotificationOpen(false);
    setIsSearchOpen(false);
    logoutMutation.logoutOptimistic();
    toast.clear();
    toast.success("Đăng xuất thành công.");
    navigate(ROUTES.AUTH.LOGIN, { replace: true, state: null });
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setIsSearchOpen(true);
  };

  const handleClearSearch = () => {
    setSearchQuery("");
  };

  const saveRecentSearch = (query: string) => {
    const normalized = query.trim();
    if (normalized.length < 2) return;
    setRecentSearches((previous) => {
      const safePrev = Array.isArray(previous)
        ? previous.filter((item): item is string => typeof item === "string")
        : [];
      const next = [
        normalized,
        ...safePrev.filter(
          (item) => item.toLowerCase() !== normalized.toLowerCase(),
        ),
      ].slice(0, 6);
      localStorageService.setItem(SEARCH_HISTORY_STORAGE_KEY, next);
      return next;
    });
  };

  const handleRunSearch = () => {
    const normalized = searchQuery.trim();
    if (normalized.length < 2) return;
    saveRecentSearch(normalized);
    setIsSearchOpen(false);
    navigate(`${ROUTES.CLIENT.SEARCH}?q=${encodeURIComponent(normalized)}`);
  };

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    handleRunSearch();
  };

  const handleOpenSearch = () => setIsSearchOpen(true);
  const handleSelectRecentSearch = (query: string) => {
    setSearchQuery(query);
    saveRecentSearch(query);
    setIsSearchOpen(false);
    navigate(`${ROUTES.CLIENT.SEARCH}?q=${encodeURIComponent(query)}`);
  };
  const handleRemoveRecentSearch = (query: string) => {
    setRecentSearches((previous) => {
      const safePrev = Array.isArray(previous)
        ? previous.filter((item): item is string => typeof item === "string")
        : [];
      const next = safePrev.filter((item) => item !== query);
      localStorageService.setItem(SEARCH_HISTORY_STORAGE_KEY, next);
      return next;
    });
  };
  const handleSelectSearchUser = (userId: string) => {
    saveRecentSearch(searchQuery);
    setIsSearchOpen(false);
    navigate(getClientProfilePath(userId, user?.id));
  };
  const handleSelectSearchHashtag = (tagName: string) => {
    saveRecentSearch(`#${tagName}`);
    setIsSearchOpen(false);
    navigate(getClientHashtagPath(tagName));
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const friendSuggestions = (acceptedFriendsQuery.data ?? [])
    .filter((friend) =>
      normalizedSearch
        ? friend.fullName.toLowerCase().includes(normalizedSearch)
        : true,
    )
    .slice(0, 4);
  const friendIds = new Set(friendSuggestions.map((friend) => friend.id));
  const otherSuggestions = (discoveryQuery.data?.items ?? [])
    .filter((person) => !friendIds.has(person.id))
    .slice(0, 4);

  const handleSelectTab = (tab: PostsFeedFilter) => {
    if (tab === "all") {
      navigate(ROUTES.CLIENT.ROOT);
    } else {
      navigate(`${ROUTES.CLIENT.ROOT}?tab=${encodeURIComponent(tab)}`);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleOpenComposer = () => {
    navigate(`${ROUTES.CLIENT.ROOT}?compose=1`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleAccountMenu = () => {
    setIsNotificationOpen(false);
    setIsAccountMenuOpen((prev) => {
      if (prev) {
        setAccountMenuPanel("main");
      }
      return !prev;
    });
  };

  const handleNavigateAccountPanel = (panel: AccountMenuPanel) => {
    setAccountMenuPanel(panel);
  };

  const isMessagesRoute = location.pathname === ROUTES.CLIENT.MESSAGES;
  const isSupportRoute = location.pathname === ROUTES.CLIENT.SUPPORT;
  const isFriendsRoute = location.pathname === ROUTES.CLIENT.FRIENDS;
  const isBlockedUsersRoute = location.pathname === ROUTES.CLIENT.BLOCKED_USERS;
  const isGroupsRoute =
    location.pathname === ROUTES.CLIENT.GROUPS ||
    location.pathname.startsWith(`${ROUTES.CLIENT.GROUPS}/`);
  const isGroupDetailRoute = location.pathname.startsWith(
    `${ROUTES.CLIENT.GROUPS}/`,
  );
  const isVideosRoute = location.pathname === ROUTES.CLIENT.VIDEOS;
  const isSearchRoute = location.pathname === ROUTES.CLIENT.SEARCH;
  const isHomeRoute = location.pathname === ROUTES.CLIENT.ROOT;
  const isProfileRoute = isClientProfilePathname(location.pathname);

  const handleOpenSecurityModal = (tab: "password" | "sessions") => {
    setIsAccountMenuOpen(false);
    setAccountMenuPanel("main");
    setSecurityModalTab(tab);
  };

  const handleCloseSecurityModal = () => {
    setSecurityModalTab(null);
  };

  const handleNavigateLogin = () => {
    navigate(ROUTES.AUTH.LOGIN, { state: { from: location } });
  };

  const handleNavigateRegister = () => {
    navigate(ROUTES.AUTH.REGISTER, { state: { from: location } });
  };

  const handleNavigateSearch = () => {
    if (location.pathname !== ROUTES.CLIENT.SEARCH) {
      navigate(ROUTES.CLIENT.SEARCH);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    return subscribeVideoPipReturn(({ postId }) => {
      setIsAccountMenuOpen(false);
      setAccountMenuPanel("main");
      setIsNotificationOpen(false);
      const targetUrl = `${ROUTES.CLIENT.VIDEOS}?post=${encodeURIComponent(postId)}`;
      if (location.pathname !== ROUTES.CLIENT.VIDEOS) {
        navigate(targetUrl);
      }
      window.focus();
    });
  }, [location.pathname, navigate]);

  const handleOpenProfile = () => {
    setIsAccountMenuOpen(false);
    setAccountMenuPanel("main");
    setIsNotificationOpen(false);
    const targetPath = getClientProfilePath(user?.id);
    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigateMessages = () => {
    setIsAccountMenuOpen(false);
    setAccountMenuPanel("main");
    setIsNotificationOpen(false);
    if (location.pathname !== ROUTES.CLIENT.MESSAGES) {
      navigate(ROUTES.CLIENT.MESSAGES);
    }
  };

  const handleNavigateSupport = () => {
    setIsAccountMenuOpen(false);
    setAccountMenuPanel("main");
    setIsNotificationOpen(false);
    if (location.pathname !== ROUTES.CLIENT.SUPPORT) {
      navigate(ROUTES.CLIENT.SUPPORT);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigateFriends = () => {
    setIsAccountMenuOpen(false);
    setAccountMenuPanel("main");
    setIsNotificationOpen(false);
    if (location.pathname !== ROUTES.CLIENT.FRIENDS) {
      navigate(ROUTES.CLIENT.FRIENDS);
    }
  };

  const handleNavigateBlockedUsers = () => {
    setIsAccountMenuOpen(false);
    setAccountMenuPanel("main");
    setIsNotificationOpen(false);
    if (location.pathname !== ROUTES.CLIENT.BLOCKED_USERS) {
      navigate(ROUTES.CLIENT.BLOCKED_USERS);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigateWarnings = () => {
    setIsAccountMenuOpen(false);
    setAccountMenuPanel("main");
    setIsNotificationOpen(false);
    if (location.pathname !== ROUTES.CLIENT.WARNINGS) {
      navigate(ROUTES.CLIENT.WARNINGS);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigateGroups = () => {
    setIsAccountMenuOpen(false);
    setAccountMenuPanel("main");
    setIsNotificationOpen(false);
    if (location.pathname !== ROUTES.CLIENT.GROUPS) {
      navigate(ROUTES.CLIENT.GROUPS);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigateVideos = () => {
    setIsAccountMenuOpen(false);
    setAccountMenuPanel("main");
    setIsNotificationOpen(false);
    if (location.pathname !== ROUTES.CLIENT.VIDEOS) {
      navigate(ROUTES.CLIENT.VIDEOS);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSelectFontScale = (scale: FontScalePreference) => {
    setFontScale(scale);
    toast.info(
      scale === "large"
        ? "Đã bật cỡ chữ lớn dễ đọc."
        : "Đã khôi phục cỡ chữ mặc định.",
    );
  };

  const handleToggleReduceMotion = () => {
    setReduceMotion((prev) => {
      const next = !prev;
      toast.info(
        next
          ? "Đã bật chế độ giảm hiệu ứng chuyển động."
          : "Đã bật lại chuyển động tiêu chuẩn.",
      );
      return next;
    });
  };

  const handleManualRefreshSession = () => {
    refreshSessionMutation.mutate(true, {
      onSuccess: (session) => {
        if (session) {
          toast.success("Đã làm mới phiên đăng nhập an toàn.");
        }
      },
    });
  };

  const handleToggleNotifications = () => {
    setIsAccountMenuOpen(false);
    setAccountMenuPanel("main");
    setIsNotificationOpen((prev) => !prev);
  };

  const handleCloseNotifications = () => {
    setIsNotificationOpen(false);
  };

  const receivedRequestById = new Map(
    (receivedRequestsQuery.data ?? []).map((request) => [request.id, request]),
  );
  const notifications: ClientNotificationItem[] = (
    notificationsQuery.data ?? []
  ).map((notification) => {
    const requester = receivedRequestById.get(notification.actorId);
    const actor = notification.actor ?? requester ?? null;
    const isFriendRequest =
      notification.type === "FRIEND_REQUEST" && Boolean(requester);
    return {
      id: notification.id,
      title: notification.title,
      description: notification.description,
      timeLabel: formatNotificationTime(notification.createdAt),
      isRead: notification.isRead,
      targetPath: notification.targetPath,
      targetRoute:
        notification.targetPath === ROUTES.CLIENT.FRIENDS
          ? "friends"
          : notification.targetPath === ROUTES.CLIENT.PROFILE
            ? "profile"
            : undefined,
      actorName: actor?.fullName,
      actorAvatarUrl: actor?.avatarUrl ?? null,
      friendRequestUserId: isFriendRequest ? actor?.id : undefined,
    };
  });

  const handleMarkNotificationRead = (notificationId: string) => {
    const notification = notifications.find(
      (item) => item.id === notificationId,
    );
    if (!notification || notification.isRead) return;
    markNotificationReadMutation.mutate(notificationId);
  };

  const handleSelectNotification = (item: ClientNotificationItem) => {
    handleMarkNotificationRead(item.id);
    handleCloseNotifications();

    const rawPath = item.targetPath?.trim();
    if (
      rawPath === ROUTES.CLIENT.MESSAGES ||
      rawPath?.startsWith(`${ROUTES.CLIENT.MESSAGES}?`) ||
      rawPath?.startsWith(`${ROUTES.CLIENT.MESSAGES}/`)
    ) {
      navigate(rawPath);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (
      rawPath === ROUTES.CLIENT.SUPPORT ||
      rawPath?.startsWith(`${ROUTES.CLIENT.SUPPORT}?`) ||
      rawPath?.startsWith(`${ROUTES.CLIENT.SUPPORT}/`)
    ) {
      navigate(rawPath);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (
      rawPath === ROUTES.CLIENT.WARNINGS ||
      rawPath?.startsWith(`${ROUTES.CLIENT.WARNINGS}?`)
    ) {
      navigate(rawPath);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (rawPath?.startsWith("/post/")) {
      navigate(rawPath);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (rawPath?.startsWith("/posts/")) {
      const normalized = rawPath.replace(/^\/posts\//, "/post/").split("?")[0];
      navigate(normalized);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (
      rawPath === ROUTES.CLIENT.GROUPS ||
      rawPath?.startsWith(`${ROUTES.CLIENT.GROUPS}?`) ||
      rawPath?.startsWith(`${ROUTES.CLIENT.GROUPS}/`)
    ) {
      navigate(rawPath);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (rawPath === ROUTES.CLIENT.FRIENDS || item.targetRoute === "friends") {
      handleNavigateFriends();
      return;
    }
    if (rawPath === ROUTES.CLIENT.PROFILE || item.targetRoute === "profile") {
      handleOpenProfile();
      return;
    }
    if (item.targetTab) {
      handleSelectTab(item.targetTab);
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    if (!notifications.some((item) => !item.isRead)) return;
    try {
      await markAllNotificationsReadMutation.mutateAsync();
      toast.info("Đã đánh dấu tất cả thông báo là đã đọc.");
    } catch (error) {
      toast.error(
        isApiError(error)
          ? error.message
          : "Không thể cập nhật trạng thái thông báo.",
      );
    }
  };

  const handleRetryNotifications = () => {
    void notificationsQuery.refetch();
  };

  const handleRetrySearchSuggestions = () => {
    void discoveryQuery.refetch();
  };

  const handleAcceptFriendRequestFromNotification = async (
    requesterId: string,
    notificationId: string,
    requesterName: string,
  ) => {
    setAcceptingRequesterId(requesterId);
    try {
      await acceptFriendRequestMutation.mutateAsync(requesterId);
      handleMarkNotificationRead(notificationId);
      toast.success(`Bạn và ${requesterName} hiện là bạn bè.`);
    } catch (error) {
      toast.error(
        isApiError(error)
          ? error.message
          : "Không thể chấp nhận lời mời kết bạn.",
      );
    } finally {
      setAcceptingRequesterId(null);
    }
  };

  const unreadNotificationsCount = notifications.filter(
    (item) => !item.isRead,
  ).length;

  return {
    location,
    appTitle,
    user,
    isAuthenticated,
    isLoggingOut: isLoggingOut || logoutMutation.isPending,
    isRefreshingSession: refreshSessionMutation.isPending,
    searchQuery,
    isSearchOpen,
    recentSearches,
    friendSuggestions,
    otherSuggestions,
    hashtagSuggestions: hashtagSuggestionsQuery.data ?? [],
    isSearchingSuggestions:
      discoveryQuery.isFetching || hashtagSuggestionsQuery.isFetching,
    isSearchSuggestionsError: discoveryQuery.isError,
    activeTab,
    isMessagesRoute,
    isSupportRoute,
    isFriendsRoute,
    isBlockedUsersRoute,
    isWarningsRoute: location.pathname === ROUTES.CLIENT.WARNINGS,
    unreadWarningsCount: warningUnreadCountQuery.data ?? 0,
    isGroupsRoute,
    isGroupDetailRoute,
    isVideosRoute,
    isSearchRoute,
    isHomeRoute,
    isProfileRoute,
    isAccountMenuOpen,
    accountMenuPanel,
    securityModalTab,
    fontScale,
    reduceMotion,
    isNotificationOpen,
    notifications,
    isLoadingNotifications: notificationsQuery.isLoading,
    isNotificationsError: notificationsQuery.isError,
    isMarkingAllNotificationsRead: markAllNotificationsReadMutation.isPending,
    acceptingRequesterId,
    isAcceptingFriendRequest: acceptFriendRequestMutation.isPending,
    unreadNotificationsCount,
    unreadMessagesCount: unreadSummary.total,
    accountMenuRef,
    notificationRef,
    searchRef,
    handleLogout,
    handleSearchChange,
    handleClearSearch,
    handleSearchSubmit,
    handleRunSearch,
    handleOpenSearch,
    handleSelectRecentSearch,
    handleRemoveRecentSearch,
    handleSelectSearchUser,
    handleSelectSearchHashtag,
    handleRetrySearchSuggestions,
    handleSelectTab,
    handleOpenComposer,
    handleToggleAccountMenu,
    handleNavigateAccountPanel,
    handleOpenSecurityModal,
    handleCloseSecurityModal,
    handleNavigateLogin,
    handleNavigateRegister,
    handleNavigateSearch,
    handleNavigateMessages,
    handleNavigateSupport,
    handleNavigateFriends,
    handleNavigateBlockedUsers,
    handleNavigateWarnings,
    handleNavigateGroups,
    handleNavigateVideos,
    handleOpenProfile,
    handleSelectFontScale,
    handleToggleReduceMotion,
    handleManualRefreshSession,
    handleToggleNotifications,
    handleCloseNotifications,
    handleRetryNotifications,
    handleSelectNotification,
    handleMarkNotificationRead,
    handleMarkAllNotificationsRead,
    handleAcceptFriendRequestFromNotification,
  };
}

export type ClientLayoutController = ReturnType<
  typeof useClientLayoutController
>;
