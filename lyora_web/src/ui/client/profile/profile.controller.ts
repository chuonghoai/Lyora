import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { isApiError, toast, useAuthStore, useClickOutside } from "@/core";
import {
  updateExtendedProfileSchema,
  useFollowUserMutation,
  useProfileMyActivityQuery,
  useProfilePageQuery,
  useUnfollowUserMutation,
  useUpdateExtendedProfileMutation,
  useUploadProfileImageMutation,
  type MyActivityItem,
  type MyActivityType,
  type ProfileFriendsFilter,
  type ProfileFriendSummary,
  type ProfileTabKey,
  type PublicUserProfile,
} from "@/features/user";
import {
  exceedsSizeLimit,
  formatSizeLimitHint,
  getContentLimits,
} from "@/features/system";
import { useCreateDirectConversationMutation } from "@/features/conversations";
import {
  useBookmarkPostMutation,
  useCreatePostAppealMutation,
  type Post,
} from "@/features/posts";
import {
  friendsKeys,
  friendsService,
  useAcceptFriendRequestMutation,
  useAcceptedFriendsQuery,
  useRemoveFriendRequestMutation,
  useSendFriendRequestMutation,
  useUnfriendMutation,
  type FriendDiscoveryItem,
} from "@/features/friends";
import {
  getClientPostDetailPath,
  getClientProfilePath,
  ROUTES,
} from "@/routes/paths";
import {
  usePostFeedController,
  type FriendContactItem,
} from "../home/post-feed.controller";
import type { VisibilityFilterOption } from "../home/home.controller";

export interface ProfileEditModalFormState {
  fullName: string;
  phoneNumber: string;
  bio: string;
  location: string;
  hometown: string;
  workplace: string;
  education: string;
  website: string;
  avatarUrl: string | null;
  coverUrl: string | null;
}

export interface UnfriendTargetState {
  id: string;
  fullName: string;
}


function buildEditFormState(
  profile?: PublicUserProfile | null,
): ProfileEditModalFormState {
  return {
    fullName: profile?.fullName ?? "",
    phoneNumber: profile?.phoneNumber ?? "",
    bio: profile?.bio ?? "",
    location: profile?.location ?? "",
    hometown: profile?.hometown ?? "",
    workplace: profile?.workplace ?? "",
    education: profile?.education ?? "",
    website: profile?.website ?? "",
    avatarUrl: profile?.avatarUrl ?? null,
    coverUrl: profile?.coverUrl ?? null,
  };
}

export function useProfileController() {
  const { userId } = useParams<{ userId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const currentUser = useAuthStore((s) => s.user);
  const isGuest = !currentUser;
  const isOwnRouteIntent = !userId || userId === "me";
  const canFetchProfile = !isGuest || !isOwnRouteIntent;

  const profileQuery = useProfilePageQuery(userId, {
    enabled: canFetchProfile,
  });
  const acceptedFriendsQuery = useAcceptedFriendsQuery({
    enabled: !isGuest,
  });

  const profileFromQuery = profileQuery.data ?? null;
  const isOwnProfile = Boolean(
    currentUser &&
      (profileFromQuery
        ? profileFromQuery.friendshipStatus === "SELF"
        : !userId || userId === "me" || userId === currentUser.id),
  );

  const receivedRequestsQuery = useQuery({
    queryKey: friendsKeys.receivedRequests(),
    queryFn: () => friendsService.getReceivedRequests(),
    enabled: Boolean(currentUser) && isOwnProfile,
    staleTime: 30_000,
  });

  const updateProfileMutation = useUpdateExtendedProfileMutation();
  const uploadProfileImageMutation = useUploadProfileImageMutation();
  const sendRequestMutation = useSendFriendRequestMutation();
  const removeRequestMutation = useRemoveFriendRequestMutation();
  const acceptRequestMutation = useAcceptFriendRequestMutation();
  const unfriendMutation = useUnfriendMutation();
  const followUserMutation = useFollowUserMutation();
  const unfollowUserMutation = useUnfollowUserMutation();
  const createDirectMutation = useCreateDirectConversationMutation();
  const createPostAppealMutation = useCreatePostAppealMutation();
  const bookmarkPostMutation = useBookmarkPostMutation();

  const tabParam = searchParams.get("tab");
  const rawActiveTab: ProfileTabKey =
    tabParam === "about" || tabParam === "friends" || tabParam === "activity"
      ? tabParam
      : "overview";
  const activeTab: ProfileTabKey =
    rawActiveTab === "activity" && !isOwnProfile ? "overview" : rawActiveTab;

  const [activityTab, setActivityTab] = useState<MyActivityType>("commented");
  const myActivityQuery = useProfileMyActivityQuery(activityTab, {
    enabled:
      Boolean(currentUser) && isOwnProfile && activeTab === "activity",
  });

  const [profileVisibilityFilter, setProfileVisibilityFilter] =
    useState<VisibilityFilterOption>("ALL");
  const [friendsFilter, setFriendsFilter] =
    useState<ProfileFriendsFilter>("ALL");
  const [friendSearchQuery, setFriendSearchQuery] = useState("");
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState<ProfileEditModalFormState>(() =>
    buildEditFormState(profileQuery.data),
  );
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [isFriendMenuOpen, setIsFriendMenuOpen] = useState(false);
  const [isProfileMoreMenuOpen, setIsProfileMoreMenuOpen] = useState(false);
  const [unfriendTarget, setUnfriendTarget] =
    useState<UnfriendTargetState | null>(null);
  const [appealTargetPost, setAppealTargetPost] = useState<Post | null>(null);

  const pendingAvatarFileRef = useRef<File | null>(null);
  const pendingCoverFileRef = useRef<File | null>(null);
  const previewBlobUrlsRef = useRef<Set<string>>(new Set());
  const friendMenuRef = useRef<HTMLDivElement>(null);
  const profileMoreMenuRef = useRef<HTMLDivElement>(null);
  useClickOutside(friendMenuRef, () => setIsFriendMenuOpen(false));
  useClickOutside(profileMoreMenuRef, () => setIsProfileMoreMenuOpen(false));

  const profile = useMemo(() => {
    if (!profileFromQuery || profileFromQuery.friendshipStatus === "SELF") {
      return profileFromQuery;
    }
    if (isGuest) {
      return profileFromQuery;
    }

    const isAcceptedFriend = (acceptedFriendsQuery.data ?? []).some(
      (friend) => friend.id === profileFromQuery.id,
    );
    return isAcceptedFriend
      ? { ...profileFromQuery, friendshipStatus: "FRIEND" as const }
      : profileFromQuery;
  }, [acceptedFriendsQuery.data, isGuest, profileFromQuery]);
  const isBlockedByMe = Boolean(
    !isGuest && !isOwnProfile && profile?.blockStatus?.isBlockedByMe,
  );
  const isBlockedByTarget = Boolean(
    !isGuest && !isOwnProfile && profile?.blockStatus?.isBlockedByTarget,
  );

  // Chuyển hướng khách truy cập /me về /login; chuyển /me của user đã đăng nhập về /{userId}
  useEffect(() => {
    if (isGuest && isOwnRouteIntent) {
      navigate(ROUTES.AUTH.LOGIN, { replace: true, state: { from: location } });
      return;
    }
    if (userId === "me" && currentUser?.id) {
      navigate(getClientProfilePath(currentUser.id), { replace: true });
    }
  }, [isGuest, isOwnRouteIntent, userId, currentUser?.id, navigate, location]);

  // Ẩn tab lịch sử tương tác khỏi URL khi xem hồ sơ người khác
  useEffect(() => {
    if (rawActiveTab === "activity" && !isOwnProfile && !profileQuery.isLoading) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("tab");
          return next;
        },
        { replace: true },
      );
    }
  }, [rawActiveTab, isOwnProfile, profileQuery.isLoading, setSearchParams]);

  const releasePendingMediaPreviews = () => {
    pendingAvatarFileRef.current = null;
    pendingCoverFileRef.current = null;
    previewBlobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewBlobUrlsRef.current.clear();
  };

  useEffect(() => {
    return () => {
      previewBlobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      previewBlobUrlsRef.current.clear();
    };
  }, []);

  // Reset bộ lọc & modal khi chuyển giữa các hồ sơ khác nhau
  useEffect(() => {
    setProfileVisibilityFilter("ALL");
    setFriendsFilter("ALL");
    setFriendSearchQuery("");
    setIsEditModalOpen(false);
    setIsFriendMenuOpen(false);
    setIsProfileMoreMenuOpen(false);
    setUnfriendTarget(null);
    setAppealTargetPost(null);
    releasePendingMediaPreviews();
  }, [userId]);

  useEffect(() => {
    setActivityTab("commented");
  }, [userId, isOwnProfile]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (unfriendTarget) {
        if (!unfriendMutation.isPending) {
          setUnfriendTarget(null);
        }
      } else if (isEditModalOpen) {
        if (
          !updateProfileMutation.isPending &&
          !uploadProfileImageMutation.isPending
        ) {
          releasePendingMediaPreviews();
          setIsEditModalOpen(false);
          setEditErrors({});
        }
      } else if (isFriendMenuOpen) {
        setIsFriendMenuOpen(false);
      } else if (isProfileMoreMenuOpen) {
        setIsProfileMoreMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    unfriendTarget,
    unfriendMutation.isPending,
    isEditModalOpen,
    updateProfileMutation.isPending,
    uploadProfileImageMutation.isPending,
    isFriendMenuOpen,
    isProfileMoreMenuOpen,
  ]);

  const toProfileFriendSummary = (
    friend: FriendDiscoveryItem,
  ): ProfileFriendSummary => ({
    id: friend.id,
    fullName: friend.fullName,
    avatarUrl: friend.avatarUrl,
    headline: friend.workplace,
    location: friend.location,
    mutualFriendsCount: friend.mutualFriendsCount,
    friendshipStatus: friend.friendshipStatus,
    isOnline: friend.isOnline ?? false,
  });

  const acceptedFriends = useMemo(
    () => (acceptedFriendsQuery.data ?? []).map(toProfileFriendSummary),
    [acceptedFriendsQuery.data],
  );
  const receivedRequests = useMemo(
    () => (receivedRequestsQuery.data ?? []).map(toProfileFriendSummary),
    [receivedRequestsQuery.data],
  );

  // Trong danh sách bạn bè của một hồ sơ khác, một người là "bạn chung"
  // khi cả người xem và chủ hồ sơ đều đang là bạn với người đó. API biểu thị
  // điều này qua trạng thái FRIEND của mối quan hệ trực tiếp với người xem.
  // Không dùng số bạn chung giữa người xem và chính thẻ thành viên vì đó là
  // một quan hệ khác, khiến bộ lọc "Bạn chung" bỏ sót người bạn chung thật.
  const profileFriends = useMemo<ProfileFriendSummary[]>(
    () =>
      (profile?.friendsPreview ?? []).map((friend) => ({
        ...friend,
        mutualFriendsCount: friend.friendshipStatus === "FRIEND" ? 1 : 0,
      })),
    [profile?.friendsPreview],
  );

  const overviewFriends = useMemo<ProfileFriendSummary[]>(() => {
    const list = isOwnProfile ? acceptedFriends : profileFriends;
    return list.slice(0, 6);
  }, [isOwnProfile, acceptedFriends, profileFriends]);

  const friendsForFeed = useMemo<FriendContactItem[]>(() => {
    const list = isOwnProfile ? acceptedFriends : profileFriends;
    return list.map((friend) => ({
      id: friend.id,
      fullName: friend.fullName,
      avatarUrl: friend.avatarUrl,
      isOnline: Boolean(friend.isOnline),
    }));
  }, [isOwnProfile, acceptedFriends, profileFriends]);

  const handleOpenUserProfile = (targetUserId: string) => {
    setIsFriendMenuOpen(false);
    navigate(getClientProfilePath(targetUserId, currentUser?.id));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resolvedTargetAuthorId = isOwnProfile
    ? (profile?.id ?? currentUser?.id)
    : profile?.id;

  const postFeed = usePostFeedController({
    limit: 10,
    filter: isOwnProfile ? "mine" : "all",
    authorId: resolvedTargetAuthorId,
    visibility:
      profileVisibilityFilter === "ALL" ? undefined : profileVisibilityFilter,
    sort: isGuest ? "latest" : undefined,
    enabled:
      Boolean(resolvedTargetAuthorId) && !isBlockedByMe && canFetchProfile,
    friends: friendsForFeed,
    profileUser: profile ?? currentUser,
    hasBlockingExternalModal:
      isEditModalOpen || Boolean(unfriendTarget) || Boolean(appealTargetPost),
    onOpenUserProfile: handleOpenUserProfile,
  });

  const friendsTabCounts = useMemo(() => {
    if (isOwnProfile) {
      return {
        all: acceptedFriends.length,
        mutual: 0,
        requests: receivedRequests.length,
        incomingRequests: receivedRequests.length,
        sentRequests: 0,
        suggestions: 0,
      };
    }

    const otherFriends = profileFriends;
    const mutualList = otherFriends.filter(
      (item) => item.mutualFriendsCount > 0,
    );
    return {
      all: otherFriends.length,
      mutual: mutualList.length,
      requests: 0,
      incomingRequests: 0,
      sentRequests: 0,
      suggestions: 0,
    };
  }, [
    isOwnProfile,
    acceptedFriends,
    receivedRequests,
    profileFriends,
  ]);

  const filteredFriendsList = useMemo<ProfileFriendSummary[]>(() => {
    let source: ProfileFriendSummary[] = [];

    if (isOwnProfile) {
      if (friendsFilter === "REQUESTS") {
        source = receivedRequests;
      } else {
        source = acceptedFriends;
      }
    } else {
      const otherFriends = profileFriends;
      source =
        friendsFilter === "MUTUAL"
          ? otherFriends.filter((item) => item.mutualFriendsCount > 0)
          : otherFriends;
    }

    const keyword = friendSearchQuery.trim().toLowerCase();
    if (!keyword) return source;
    return source.filter((item) => {
      const matchName = item.fullName.toLowerCase().includes(keyword);
      const matchLocation =
        item.location?.toLowerCase().includes(keyword) ?? false;
      const matchHeadline =
        item.headline?.toLowerCase().includes(keyword) ?? false;
      return matchName || matchLocation || matchHeadline;
    });
  }, [
    isOwnProfile,
    friendsFilter,
    acceptedFriends,
    receivedRequests,
    profileFriends,
    friendSearchQuery,
  ]);

  const isFriendshipMutating =
    sendRequestMutation.isPending ||
    removeRequestMutation.isPending ||
    acceptRequestMutation.isPending ||
    unfriendMutation.isPending;

  const requireAuthForAction = (
    message = "Vui lòng đăng nhập để tiếp tục.",
  ): boolean => {
    if (currentUser) return true;
    toast.info(message);
    navigate(ROUTES.AUTH.LOGIN, { state: { from: location } });
    return false;
  };

  const handleSelectTab = (tab: ProfileTabKey) => {
    if (tab === "activity" && !isOwnProfile) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === "overview") {
          next.delete("tab");
        } else {
          next.set("tab", tab);
        }
        return next;
      },
      { replace: true },
    );
  };

  const handleSelectProfileVisibilityFilter = (
    filter: VisibilityFilterOption,
  ) => {
    setProfileVisibilityFilter(filter);
  };

  const handleSelectFriendsFilter = (filter: ProfileFriendsFilter) => {
    setFriendsFilter(filter);
  };

  const handleFriendSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFriendSearchQuery(e.target.value);
  };

  const handleClearFriendSearch = () => {
    setFriendSearchQuery("");
  };

  const handleNavigateBackToFeed = () => {
    navigate(ROUTES.CLIENT.ROOT);
  };

  const handleOpenMessages = async () => {
    setIsFriendMenuOpen(false);
    setIsProfileMoreMenuOpen(false);
    if (!requireAuthForAction("Vui lòng đăng nhập để nhắn tin.")) return;
    if (isBlockedByMe) {
      toast.warning("Bạn đã chặn người dùng này. Hãy bỏ chặn trước khi nhắn tin.");
      return;
    }
    if (isBlockedByTarget) {
      toast.warning("Bạn không thể nhắn tin cho người dùng này.");
      return;
    }
    if (!profile) {
      navigate(ROUTES.CLIENT.MESSAGES);
      return;
    }
    try {
      const conversation = await createDirectMutation.mutateAsync({
        targetUserId: profile.id,
      });
      navigate(
        `${ROUTES.CLIENT.MESSAGES}?conversationId=${encodeURIComponent(conversation.id)}`,
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : "Không thể mở cuộc trò chuyện trực tiếp.",
      );
    }
  };

  const handleCopyProfileLink = async () => {
    if (!profile) return;
    const path = getClientProfilePath(profile.id, currentUser?.id);
    const shareUrl = `${window.location.origin}${path}`;
    try {
      if (!navigator.clipboard?.writeText) {
        toast.info("Không thể truy cập bộ nhớ tạm trên trình duyệt.");
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Đã sao chép liên kết trang cá nhân.");
    } catch {
      toast.info("Không thể truy cập bộ nhớ tạm trên trình duyệt.");
    }
  };

  const handleOpenEditModal = () => {
    if (!requireAuthForAction()) return;
    releasePendingMediaPreviews();
    setEditForm(buildEditFormState(profile));
    setEditErrors({});
    setIsEditModalOpen(true);
  };

  const handleCloseEditModal = () => {
    if (updateProfileMutation.isPending || uploadProfileImageMutation.isPending)
      return;
    releasePendingMediaPreviews();
    setIsEditModalOpen(false);
    setEditErrors({});
  };

  const handleEditFormChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    setEditForm((prev) => ({ ...prev, [name]: value }));
    if (editErrors[name] || editErrors._form) {
      setEditErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        delete next._form;
        return next;
      });
    }
  };

  const handleRemoveCover = () => {
    pendingCoverFileRef.current = null;
    setEditForm((prev) => ({ ...prev, coverUrl: null }));
  };

  const handlePickAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.warning("Vui lòng chọn tệp hình ảnh hợp lệ cho ảnh đại diện.");
      return;
    }
    if (exceedsSizeLimit(file, 'profileImageMaxSizeMb')) {
      toast.warning(`Ảnh đại diện có dung lượng ${formatSizeLimitHint(getContentLimits().profileImageMaxSizeMb)}.`);
      return;
    }

    pendingAvatarFileRef.current = file;
    const objectUrl = URL.createObjectURL(file);
    previewBlobUrlsRef.current.add(objectUrl);
    setEditForm((prev) => ({ ...prev, avatarUrl: objectUrl }));
  };

  const handlePickCoverFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.warning("Vui lòng chọn tệp hình ảnh hợp lệ cho ảnh bìa.");
      return;
    }
    if (exceedsSizeLimit(file, 'profileImageMaxSizeMb')) {
      toast.warning(`Ảnh bìa có dung lượng ${formatSizeLimitHint(getContentLimits().profileImageMaxSizeMb)}.`);
      return;
    }

    pendingCoverFileRef.current = file;
    const objectUrl = URL.createObjectURL(file);
    previewBlobUrlsRef.current.add(objectUrl);
    setEditForm((prev) => ({ ...prev, coverUrl: objectUrl }));
  };

  const handleRemoveAvatar = () => {
    pendingAvatarFileRef.current = null;
    setEditForm((prev) => ({ ...prev, avatarUrl: null }));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = updateExtendedProfileSchema.safeParse({
      fullName: editForm.fullName,
      phoneNumber: editForm.phoneNumber,
      bio: editForm.bio,
      location: editForm.location,
      hometown: editForm.hometown,
      workplace: editForm.workplace,
      education: editForm.education,
      website: editForm.website,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? "_form");
        if (!nextErrors[field]) {
          nextErrors[field] = issue.message;
        }
      }
      setEditErrors(nextErrors);
      return;
    }

    try {
      let resolvedAvatarUrl = editForm.avatarUrl;
      if (pendingAvatarFileRef.current) {
        resolvedAvatarUrl = await uploadProfileImageMutation.mutateAsync(
          pendingAvatarFileRef.current,
        );
      }

      let resolvedCoverUrl = editForm.coverUrl;
      if (pendingCoverFileRef.current) {
        resolvedCoverUrl = await uploadProfileImageMutation.mutateAsync(
          pendingCoverFileRef.current,
        );
      }

      await updateProfileMutation.mutateAsync({
        fullName: parsed.data.fullName,
        phoneNumber: parsed.data.phoneNumber || null,
        bio: parsed.data.bio || null,
        location: parsed.data.location || null,
        hometown: parsed.data.hometown || null,
        workplace: parsed.data.workplace || null,
        education: parsed.data.education || null,
        website: parsed.data.website || null,
        avatarUrl: resolvedAvatarUrl,
        coverUrl: resolvedCoverUrl,
      });
      releasePendingMediaPreviews();
      setIsEditModalOpen(false);
      setEditErrors({});
      toast.success("Đã cập nhật hồ sơ cá nhân.");
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : err instanceof Error
          ? err.message
          : "Không thể cập nhật hồ sơ cá nhân lúc này.";
      setEditErrors({ _form: message });
    }
  };

  const handleToggleFriendMenu = () => {
    setIsProfileMoreMenuOpen(false);
    setIsFriendMenuOpen((prev) => !prev);
  };

  const handleToggleProfileMoreMenu = () => {
    setIsFriendMenuOpen(false);
    setIsProfileMoreMenuOpen((prev) => !prev);
  };

  const handleRequestBlockProfileUser = () => {
    setIsFriendMenuOpen(false);
    setIsProfileMoreMenuOpen(false);
    if (!requireAuthForAction()) return;
    if (!profile || isOwnProfile) return;
    postFeed.blockFlow.handleRequestBlockUser({
      id: profile.id,
      fullName: profile.fullName.trim() || "Thành viên Lyora",
    });
  };

  const handleRequestUnblockProfileUser = () => {
    setIsFriendMenuOpen(false);
    setIsProfileMoreMenuOpen(false);
    if (!requireAuthForAction()) return;
    if (!profile || isOwnProfile) return;
    postFeed.blockFlow.handleRequestUnblockUser({
      id: profile.id,
      fullName: profile.fullName.trim() || "Thành viên Lyora",
    });
  };

  const handleSendFriendRequest = async (
    targetUserId: string,
    targetName?: string,
  ) => {
    if (!requireAuthForAction("Vui lòng đăng nhập để tiếp tục.")) return;
    try {
      await sendRequestMutation.mutateAsync(targetUserId);
      toast.success(
        targetName
          ? `Đã gửi lời mời kết bạn tới ${targetName}.`
          : "Đã gửi lời mời kết bạn.",
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : "Không thể gửi lời mời kết bạn.",
      );
    }
  };

  const handleCancelFriendRequest = async (
    targetUserId: string,
    targetName?: string,
  ) => {
    try {
      await removeRequestMutation.mutateAsync(targetUserId);
      toast.info(
        targetName
          ? `Đã hủy lời mời kết bạn với ${targetName}.`
          : "Đã hủy lời mời kết bạn.",
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : "Không thể hủy lời mời kết bạn.",
      );
    }
  };

  const handleAcceptFriendRequest = async (
    targetUserId: string,
    targetName?: string,
  ) => {
    try {
      await acceptRequestMutation.mutateAsync(targetUserId);
      toast.success(
        targetName
          ? `Bạn và ${targetName} đã trở thành bạn bè.`
          : "Đã chấp nhận lời mời kết bạn.",
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : "Không thể chấp nhận lời mời kết bạn.",
      );
    }
  };

  const handleRejectFriendRequest = async (
    targetUserId: string,
    targetName?: string,
  ) => {
    try {
      await removeRequestMutation.mutateAsync(targetUserId);
      toast.info(
        targetName
          ? `Đã từ chối lời mời kết bạn của ${targetName}.`
          : "Đã từ chối lời mời kết bạn.",
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : "Không thể từ chối lời mời kết bạn.",
      );
    }
  };

  const handleToggleFollow = async () => {
    if (!profile || isOwnProfile || isBlockedByMe || isBlockedByTarget) return;
    if (!requireAuthForAction("Vui lòng đăng nhập để theo dõi thành viên.")) return;
    try {
      if (profile.isFollowing) {
        await unfollowUserMutation.mutateAsync(profile.id);
        toast.info(`Đã bỏ theo dõi ${profile.fullName}.`);
      } else {
        await followUserMutation.mutateAsync(profile.id);
        toast.success(`Đã theo dõi ${profile.fullName}.`);
      }
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : "Không thể cập nhật trạng thái theo dõi.",
      );
    }
  };

  const handleRequestUnfriend = (
    targetUserId: string,
    targetFullName: string,
  ) => {
    setIsFriendMenuOpen(false);
    if (!requireAuthForAction()) return;
    setUnfriendTarget({ id: targetUserId, fullName: targetFullName });
  };

  const handleCancelUnfriend = () => {
    if (unfriendMutation.isPending) return;
    setUnfriendTarget(null);
  };

  const handleConfirmUnfriend = async () => {
    if (!unfriendTarget) return;
    const target = unfriendTarget;
    try {
      await unfriendMutation.mutateAsync(target.id);
      setUnfriendTarget(null);
      toast.info(`Đã hủy kết bạn với ${target.fullName}.`);
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : "Không thể hủy kết bạn lúc này.",
      );
    }
  };

  const activityItems = useMemo<MyActivityItem[]>(() => {
    return (myActivityQuery.data?.pages ?? []).flatMap((page) => page.items);
  }, [myActivityQuery.data]);

  const handleSelectActivityTab = (tab: MyActivityType) => {
    setActivityTab(tab);
  };

  const handleOpenActivityTab = (tab: MyActivityType) => {
    if (!isOwnProfile) return;
    setActivityTab(tab);
    handleSelectTab("activity");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleLoadMoreActivity = () => {
    if (myActivityQuery.hasNextPage && !myActivityQuery.isFetchingNextPage) {
      void myActivityQuery.fetchNextPage();
    }
  };

  const handleOpenActivityPost = (postId: string) => {
    navigate(getClientPostDetailPath(postId));
  };

  const handleUnsaveActivityPost = async (postId: string) => {
    try {
      const updated = await bookmarkPostMutation.mutateAsync(postId);
      if (updated.isBookmarked) {
        toast.success("Đã lưu lại bài viết.");
      } else {
        toast.info("Đã bỏ lưu bài viết.");
      }
      void myActivityQuery.refetch();
    } catch (err) {
      toast.error(
        isApiError(err) ? err.message : "Không thể bỏ lưu bài viết, vui lòng thử lại.",
      );
    }
  };

  const handleNavigateToMyPosts = () => {
    handleSelectTab("overview");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleRetryFriends = () => {
    if (!currentUser) return;
    void acceptedFriendsQuery.refetch();
    if (isOwnProfile) {
      void receivedRequestsQuery.refetch();
    }
  };

  const handleRetryActivity = () => {
    if (!currentUser || !isOwnProfile) return;
    void myActivityQuery.refetch();
  };

  const handleRefetchProfile = () => {
    if (canFetchProfile) {
      void profileQuery.refetch();
    }
    if (currentUser) {
      void acceptedFriendsQuery.refetch();
      if (isOwnProfile) {
        void receivedRequestsQuery.refetch();
        if (activeTab === "activity") {
          void myActivityQuery.refetch();
        }
      }
    }
    if (profile) {
      void postFeed.handleRefreshFeed();
    }
  };

  const handleOpenAppealModal = (post: Post) => {
    setAppealTargetPost(post);
  };

  const handleCloseAppealModal = () => {
    if (createPostAppealMutation.isPending) return;
    setAppealTargetPost(null);
  };

  const handleSubmitPostAppeal = async (payload: {
    reasonCategory: string;
    reasonDetail: string;
  }) => {
    if (!appealTargetPost) return;
    try {
      await createPostAppealMutation.mutateAsync({
        postId: appealTargetPost.id,
        reasonCategory: payload.reasonCategory,
        reasonDetail: payload.reasonDetail,
      });
      setAppealTargetPost(null);
      toast.success(
        "Đã gửi khiếu nại bài viết tới Ban Quản Trị để xem xét.",
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : "Không thể gửi khiếu nại bài viết lúc này.",
      );
    }
  };

  const GUEST_INTERACTION_MSG = "Vui lòng đăng nhập để tiếp tục.";

  const handleReactPost: typeof postFeed.handleReactPost = (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleReactPost(...args);
  };

  const handleReactComment: typeof postFeed.handleReactComment = async (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleReactComment(...args);
  };

  const handleToggleBookmark: typeof postFeed.handleToggleBookmark = async (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleToggleBookmark(...args);
  };

  const handleSharePost: typeof postFeed.handleSharePost = (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleSharePost(...args);
  };

  const handleShareToFeed: typeof postFeed.handleShareToFeed = async (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleShareToFeed(...args);
  };

  const handleSubmitComment: typeof postFeed.handleSubmitComment = async (
    postId,
    event,
    ...rest
  ) => {
    if (!currentUser) {
      event.preventDefault();
      requireAuthForAction(GUEST_INTERACTION_MSG);
      return;
    }
    return postFeed.handleSubmitComment(postId, event, ...rest);
  };

  const handleFocusCommentInput: typeof postFeed.handleFocusCommentInput = (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleFocusCommentInput(...args);
  };

  const handleStartReplyComment: typeof postFeed.handleStartReplyComment = (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleStartReplyComment(...args);
  };

  const handleHidePost: typeof postFeed.handleHidePost = async (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleHidePost(...args);
  };

  const handleUndoHidePost: typeof postFeed.handleUndoHidePost = async (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleUndoHidePost(...args);
  };

  const handleDeletePost: typeof postFeed.handleDeletePost = async (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleDeletePost(...args);
  };

  const handleOpenEditPost: typeof postFeed.handleOpenEditPost = (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleOpenEditPost(...args);
  };

  const handleRequestBlockAuthor: typeof postFeed.handleRequestBlockAuthor = (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleRequestBlockAuthor(...args);
  };

  const handleOpenChatWithFriend: typeof postFeed.handleOpenChatWithFriend = (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleOpenChatWithFriend(...args);
  };

  const handleExpandComposer: typeof postFeed.handleExpandComposer = (...args) => {
    if (!requireAuthForAction(GUEST_INTERACTION_MSG)) return;
    return postFeed.handleExpandComposer(...args);
  };

  return {
    ...postFeed,
    handleReactPost,
    handleReactComment,
    handleToggleBookmark,
    handleSharePost,
    handleShareToFeed,
    handleSubmitComment,
    handleFocusCommentInput,
    handleStartReplyComment,
    handleHidePost,
    handleUndoHidePost,
    handleDeletePost,
    handleOpenEditPost,
    handleRequestBlockAuthor,
    handleOpenChatWithFriend,
    handleExpandComposer,
    currentUser,
    isGuest,
    profile,
    isOwnProfile,
    isBlockedByMe,
    isBlockedByTarget,
    isLoading: !canFetchProfile || profileQuery.isLoading,
    isError: profileQuery.isError,
    isLoadingFriends:
      !isGuest &&
      (acceptedFriendsQuery.isLoading || receivedRequestsQuery.isLoading),
    isFriendsError:
      !isGuest &&
      (acceptedFriendsQuery.isError || receivedRequestsQuery.isError),
    activeTab,
    profileVisibilityFilter,
    activityTab,
    activityItems,
    isLoadingActivity: myActivityQuery.isLoading,
    isActivityError: myActivityQuery.isError,
    hasNextActivityPage: Boolean(myActivityQuery.hasNextPage),
    isFetchingNextActivityPage: myActivityQuery.isFetchingNextPage,
    isFetchNextActivityPageError: myActivityQuery.isFetchNextPageError,
    friendsFilter,
    friendSearchQuery,
    filteredFriendsList,
    overviewFriends,
    friendsTabCounts,
    incomingRequests: receivedRequests,
    isEditModalOpen,
    editForm,
    editErrors,
    isSavingProfile:
      updateProfileMutation.isPending || uploadProfileImageMutation.isPending,
    isCreatingDirectChat: createDirectMutation.isPending,
    isFriendshipMutating,
    isFollowMutating:
      followUserMutation.isPending || unfollowUserMutation.isPending,
    isFriendMenuOpen,
    friendMenuRef,
    isProfileMoreMenuOpen,
    profileMoreMenuRef,
    unfriendTarget,
    isUnfriending: unfriendMutation.isPending,
    appealTargetPost,
    isSubmittingAppeal: createPostAppealMutation.isPending,
    handleSelectTab,
    handleSelectProfileVisibilityFilter,
    handleSelectActivityTab,
    handleOpenActivityTab,
    handleUnsaveActivityPost,
    isUnsavingActivityPost: bookmarkPostMutation.isPending,
    handleLoadMoreActivity,
    handleOpenActivityPost,
    handleNavigateToMyPosts,
    handleSelectFriendsFilter,
    handleFriendSearchChange,
    handleClearFriendSearch,
    handleNavigateBackToFeed,
    handleOpenUserProfile,
    handleOpenMessages,
    handleCopyProfileLink,
    handleOpenEditModal,
    handleCloseEditModal,
    handleEditFormChange,
    handleRemoveCover,
    handlePickAvatarFile,
    handlePickCoverFile,
    handleRemoveAvatar,
    handleSaveProfile,
    handleToggleFriendMenu,
    handleToggleProfileMoreMenu,
    handleRequestBlockProfileUser,
    handleRequestUnblockProfileUser,
    handleToggleFollow,
    handleSendFriendRequest,
    handleCancelFriendRequest,
    handleAcceptFriendRequest,
    handleRejectFriendRequest,
    handleRequestUnfriend,
    handleCancelUnfriend,
    handleConfirmUnfriend,
    handleRetryFriends,
    handleRetryActivity,
    handleRefetchProfile,
    handleOpenAppealModal,
    handleCloseAppealModal,
    handleSubmitPostAppeal,
  };
}

export type ProfileController = ReturnType<typeof useProfileController>;
