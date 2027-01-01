import { useCallback, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore, useDebounce } from '@/core';
import { useAcceptedFriendsQuery } from '@/features/friends';
import { useApproveAllGroupJoinRequestsMutation, useApproveAllGroupPostsMutation, useApproveGroupJoinRequestMutation, useApproveGroupPostMutation, useCancelGroupJoinRequestMutation, useDeleteGroupMutation, useGroupDetailQuery, useGroupJoinRequestsQuery, useGroupMembersQuery, useGroupMyPostsQuery, useGroupPendingPostsQuery, useInviteGroupFriendsMutation, useJoinGroupMutation, useLeaveCommunityGroupMutation, usePinGroupPostMutation, useRejectAllGroupJoinRequestsMutation, useRejectAllGroupPostsMutation, useRejectGroupJoinRequestMutation, useRejectGroupPostMutation, useRemoveCommunityGroupMemberMutation, useRespondGroupInvitationMutation, useUpdateGroupMemberRoleMutation, useUpdateGroupMutation, type GroupMemberRole, type UpdateGroupPayload } from '@/features/groups';
import { type Post } from '@/features/posts';
import { useUserProfileQuery } from '@/features/user';
import { getClientPostDetailPath, getClientProfilePath, ROUTES } from '@/routes/paths';
import {
  usePostFeedController,
  type FriendContactItem,
} from '../home/post-feed.controller';

export type GroupDetailTab =
  | 'discussion'
  | 'members'
  | 'my-profile'
  | 'requests'
  | 'pending-posts'
  | 'settings';

function getErrorMessage(error: unknown): string {
  return isApiError(error)
    ? error.message
    : error instanceof Error && error.message
      ? error.message
      : 'Không thể hoàn tất thao tác. Vui lòng thử lại.';
}

export function useGroupDetailController() {
  const { groupId } = useParams<{ groupId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);

  const requireAuthForAction = useCallback(
    (message = 'Vui lòng đăng nhập để thực hiện thao tác này.'): boolean => {
      if (currentUser) return true;
      toast.info(message);
      navigate(ROUTES.AUTH.LOGIN, { state: { from: location } });
      return false;
    },
    [currentUser, location, navigate],
  );

  const [memberSearch, setMemberSearch] = useState('');
  const debouncedMemberSearch = useDebounce(memberSearch, 300);
  const [membersPage, setMembersPage] = useState(1);
  const [requestsPage, setRequestsPage] = useState(1);
  const [pendingPostsPage, setPendingPostsPage] = useState(1);
  const [myPostsPage, setMyPostsPage] = useState(1);

  const [isQuestionsModalOpen, setIsQuestionsModalOpen] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isTransferOwnerModalOpen, setIsTransferOwnerModalOpen] = useState(false);
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false);
  const [isDeleteGroupConfirmOpen, setIsDeleteGroupConfirmOpen] = useState(false);
  const [mediaEditMode, setMediaEditMode] = useState<'avatar' | 'cover' | null>(null);
  const [isApproveAllRequestsConfirmOpen, setIsApproveAllRequestsConfirmOpen] =
    useState(false);
  const [isRejectAllRequestsConfirmOpen, setIsRejectAllRequestsConfirmOpen] =
    useState(false);
  const [isApproveAllPostsConfirmOpen, setIsApproveAllPostsConfirmOpen] =
    useState(false);
  const [isRejectAllPostsModalOpen, setIsRejectAllPostsModalOpen] = useState(false);
  const [rejectTargetPost, setRejectTargetPost] = useState<Post | null>(null);
  const [removeTargetPost, setRemoveTargetPost] = useState<Post | null>(null);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [busyPendingPostId, setBusyPendingPostId] = useState<string | null>(null);

  const detailQuery = useGroupDetailQuery(groupId, { enabled: Boolean(groupId) });
  const group = detailQuery.data ?? null;

  const membership = group?.myMembership ?? null;
  const isApprovedMember = membership?.status === 'APPROVED';
  const isPendingMember = membership?.status === 'PENDING';
  const isInvitedMember = membership?.status === 'INVITED';
  const isOwner = isApprovedMember && membership?.role === 'OWNER';
  const isGroupAdmin =
    isApprovedMember &&
    (membership?.role === 'OWNER' || membership?.role === 'ADMIN');

  const canBrowseContent = Boolean(
    group && (group.privacy === 'PUBLIC' || isApprovedMember),
  );

  const requestedTab = searchParams.get('tab');
  const activeTab: GroupDetailTab = (() => {
    if (requestedTab === 'members') return 'members';
    if (requestedTab === 'my-profile' && isApprovedMember) return 'my-profile';
    if (requestedTab === 'requests' && isGroupAdmin) return 'requests';
    if (requestedTab === 'pending-posts' && isGroupAdmin) return 'pending-posts';
    if (requestedTab === 'settings' && isGroupAdmin) return 'settings';
    return 'discussion';
  })();

  const myProfileSection: 'posts' | 'rejected' =
    searchParams.get('section') === 'rejected' ? 'rejected' : 'posts';

  const userProfileQuery = useUserProfileQuery({ enabled: Boolean(currentUser) });
  const acceptedFriendsQuery = useAcceptedFriendsQuery({ enabled: Boolean(currentUser) });
  const rawFriends = useMemo(
    () => acceptedFriendsQuery.data ?? [],
    [acceptedFriendsQuery.data],
  );
  const friends = useMemo<FriendContactItem[]>(
    () =>
      rawFriends.map((friend) => ({
        id: friend.id,
        fullName: friend.fullName,
        avatarUrl: friend.avatarUrl,
        isOnline: friend.isOnline ?? false,
      })),
    [rawFriends],
  );
  const profileUser = userProfileQuery.data ?? currentUser ?? null;

  const feedController = usePostFeedController({
    groupId: group?.id,
    groupName: group?.name,
    groupRequirePostApproval: group?.requirePostApproval,
    isGroupAdmin,
    limit: 6,
    enabled: Boolean(group && canBrowseContent && activeTab === 'discussion'),
    friends,
    profileUser,
    hasBlockingExternalModal:
      isQuestionsModalOpen ||
      isInviteModalOpen ||
      isTransferOwnerModalOpen ||
      isLeaveConfirmOpen ||
      isDeleteGroupConfirmOpen ||
      Boolean(mediaEditMode) ||
      isApproveAllRequestsConfirmOpen ||
      isRejectAllRequestsConfirmOpen ||
      isApproveAllPostsConfirmOpen ||
      isRejectAllPostsModalOpen ||
      Boolean(rejectTargetPost) ||
      Boolean(removeTargetPost),
  });

  const membersQuery = useGroupMembersQuery(
    groupId,
    {
      page: membersPage,
      limit: 20,
      search: debouncedMemberSearch,
    },
    {
      enabled: Boolean(group && canBrowseContent && activeTab === 'members'),
    },
  );

  const unfilteredMembersQuery = useGroupMembersQuery(
    groupId,
    {
      page: 1,
      limit: 50,
    },
    {
      enabled: Boolean(
        group &&
          canBrowseContent &&
          (isInviteModalOpen || isTransferOwnerModalOpen),
      ),
    },
  );

  const joinRequestsQuery = useGroupJoinRequestsQuery(
    groupId,
    { page: requestsPage, limit: 20 },
    { enabled: Boolean(group && isGroupAdmin && activeTab === 'requests') },
  );

  const pendingPostsQuery = useGroupPendingPostsQuery(
    groupId,
    { page: pendingPostsPage, limit: 10 },
    { enabled: Boolean(group && isGroupAdmin && activeTab === 'pending-posts') },
  );

  const myPostsQuery = useGroupMyPostsQuery(
    groupId,
    {
      page: myPostsPage,
      limit: 10,
      status: myProfileSection === 'rejected' ? 'rejected' : 'published',
    },
    { enabled: Boolean(group && isApprovedMember && activeTab === 'my-profile') },
  );

  const joinMutation = useJoinGroupMutation();
  const cancelRequestMutation = useCancelGroupJoinRequestMutation();
  const leaveMutation = useLeaveCommunityGroupMutation();
  const updateGroupMutation = useUpdateGroupMutation();
  const deleteGroupMutation = useDeleteGroupMutation();
  const approveRequestMutation = useApproveGroupJoinRequestMutation();
  const rejectRequestMutation = useRejectGroupJoinRequestMutation();
  const approveAllRequestsMutation = useApproveAllGroupJoinRequestsMutation();
  const rejectAllRequestsMutation = useRejectAllGroupJoinRequestsMutation();
  const updateMemberRoleMutation = useUpdateGroupMemberRoleMutation();
  const removeMemberMutation = useRemoveCommunityGroupMemberMutation();
  const inviteFriendsMutation = useInviteGroupFriendsMutation();
  const respondInvitationMutation = useRespondGroupInvitationMutation();
  const approvePostMutation = useApproveGroupPostMutation();
  const rejectPostMutation = useRejectGroupPostMutation();
  const approveAllPostsMutation = useApproveAllGroupPostsMutation();
  const rejectAllPostsMutation = useRejectAllGroupPostsMutation();
  const pinPostMutation = usePinGroupPostMutation();

  const existingMemberIds = useMemo(() => {
    const ids = new Set<string>();
    for (const m of unfilteredMembersQuery.data?.items ?? []) {
      ids.add(m.userId);
    }
    return ids;
  }, [unfilteredMembersQuery.data]);

  const transferOwnerCandidates = useMemo(
    () =>
      (unfilteredMembersQuery.data?.items ?? []).filter(
        (m) => m.userId !== currentUser?.id && m.role !== 'OWNER',
      ),
    [unfilteredMembersQuery.data, currentUser?.id],
  );

  const handleSelectTab = (tab: GroupDetailTab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tab === 'discussion') next.delete('tab');
      else next.set('tab', tab);
      if (tab !== 'my-profile') {
        next.delete('section');
      }
      return next;
    });
  };

  const handleOpenMyProfile = (section: 'posts' | 'rejected' = 'posts') => {
    setMyPostsPage(1);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'my-profile');
      if (section === 'rejected') next.set('section', 'rejected');
      else next.delete('section');
      return next;
    });
  };

  const handleSelectMyProfileSection = (section: 'posts' | 'rejected') => {
    setMyPostsPage(1);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'my-profile');
      if (section === 'rejected') next.set('section', 'rejected');
      else next.delete('section');
      return next;
    });
  };

  const handleJoinGroup = async () => {
    if (!requireAuthForAction('Vui lòng đăng nhập để tham gia hội nhóm.')) return;
    if (!group) return;
    if (group.joinPolicy === 'QUESTIONS_REQUIRED') {
      setIsQuestionsModalOpen(true);
      return;
    }
    try {
      const updated = await joinMutation.mutateAsync({ groupId: group.id });
      if (updated.myMembership?.status === 'APPROVED') {
        toast.success(`Chào mừng bạn gia nhập nhóm "${group.name}"!`);
      } else {
        toast.info(`Đã gửi yêu cầu gia nhập nhóm "${group.name}".`);
      }
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleSubmitJoinQuestions = async (
    answers: Array<{ questionId: string; answer: string }>,
  ) => {
    if (!group) return;
    try {
      await joinMutation.mutateAsync({
        groupId: group.id,
        payload: { answers },
      });
      setIsQuestionsModalOpen(false);
      toast.success('Đã gửi câu trả lời xét duyệt tới quản trị viên nhóm.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleCancelJoinRequest = async () => {
    if (!requireAuthForAction('Vui lòng đăng nhập để hủy yêu cầu gia nhập.')) {
      return;
    }
    if (!group) return;
    try {
      await cancelRequestMutation.mutateAsync(group.id);
      toast.info('Đã hủy yêu cầu gia nhập.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleRespondInvitation = async (action: 'ACCEPT' | 'DECLINE') => {
    if (!requireAuthForAction('Vui lòng đăng nhập để phản hồi lời mời tham gia nhóm.')) {
      return;
    }
    if (!group) return;
    try {
      const res = await respondInvitationMutation.mutateAsync({
        groupId: group.id,
        action,
      });
      if (action === 'DECLINE') {
        toast.info('Đã từ chối lời mời tham gia nhóm.');
      } else if (res?.myMembership?.status === 'APPROVED') {
        toast.success(`Bạn đã tham gia nhóm "${group.name}".`);
      } else {
        toast.info('Đã xác nhận lời mời và đang chờ quản trị viên duyệt.');
      }
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleClickLeave = () => {
    if (!requireAuthForAction('Vui lòng đăng nhập để rời khỏi hội nhóm.')) return;
    if (!group) return;
    if (isOwner && group.membersCount > 1) {
      setIsTransferOwnerModalOpen(true);
      return;
    }
    setIsLeaveConfirmOpen(true);
  };

  const handleConfirmLeave = async () => {
    if (!group) return;
    try {
      await leaveMutation.mutateAsync(group.id);
      setIsLeaveConfirmOpen(false);
      toast.success(`Đã rời khỏi nhóm "${group.name}".`);
      if (isOwner && group.membersCount <= 1) {
        navigate(ROUTES.CLIENT.GROUPS);
      }
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleTransferOwnerAndContinue = async (targetUserId: string) => {
    if (!group) return;
    try {
      await updateMemberRoleMutation.mutateAsync({
        groupId: group.id,
        userId: targetUserId,
        role: 'OWNER',
      });
      setIsTransferOwnerModalOpen(false);
      toast.success('Đã chuyển quyền quản trị chính thành công. Bạn có thể rời nhóm ngay bây giờ.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleUpdateGroup = async (payload: UpdateGroupPayload) => {
    if (!group) return;
    try {
      await updateGroupMutation.mutateAsync({ groupId: group.id, payload });
      toast.success('Đã lưu cài đặt hội nhóm.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleDeleteGroup = async () => {
    if (!group) return;
    try {
      await deleteGroupMutation.mutateAsync(group.id);
      setIsDeleteGroupConfirmOpen(false);
      toast.success(`Đã giải tán hội nhóm "${group.name}".`);
      navigate(ROUTES.CLIENT.GROUPS);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleApproveRequest = async (memberId: string) => {
    if (!group) return;
    setBusyMemberId(memberId);
    try {
      await approveRequestMutation.mutateAsync({ groupId: group.id, memberId });
      toast.success('Đã phê duyệt thành viên gia nhập nhóm.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRejectRequest = async (memberId: string) => {
    if (!group) return;
    setBusyMemberId(memberId);
    try {
      await rejectRequestMutation.mutateAsync({ groupId: group.id, memberId });
      toast.info('Đã từ chối yêu cầu gia nhập.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleApproveAllRequests = async () => {
    if (!group) return;
    try {
      const res = await approveAllRequestsMutation.mutateAsync(group.id);
      setIsApproveAllRequestsConfirmOpen(false);
      toast.success(
        res.processedCount > 0
          ? `Đã phê duyệt tất cả ${res.processedCount} yêu cầu gia nhập.`
          : 'Không còn yêu cầu gia nhập nào đang chờ.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleRejectAllRequests = async () => {
    if (!group) return;
    try {
      const res = await rejectAllRequestsMutation.mutateAsync({ groupId: group.id });
      setIsRejectAllRequestsConfirmOpen(false);
      toast.info(
        res.processedCount > 0
          ? `Đã từ chối tất cả ${res.processedCount} yêu cầu gia nhập.`
          : 'Không còn yêu cầu gia nhập nào đang chờ.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleChangeMemberRole = async (userId: string, role: GroupMemberRole) => {
    if (!group) return;
    setBusyMemberId(userId);
    try {
      await updateMemberRoleMutation.mutateAsync({
        groupId: group.id,
        userId,
        role,
      });
      toast.success('Đã cập nhật vai trò thành viên.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!group) return;
    setBusyMemberId(userId);
    try {
      await removeMemberMutation.mutateAsync({ groupId: group.id, userId });
      toast.info('Đã xóa thành viên khỏi nhóm.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleInviteFriends = async (userIds: string[]) => {
    if (!group) return;
    try {
      const result = await inviteFriendsMutation.mutateAsync({
        groupId: group.id,
        userIds,
      });
      setIsInviteModalOpen(false);
      toast.success(`Đã gửi lời mời tham gia nhóm tới ${result.invitedCount} bạn bè.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleApprovePendingPost = async (postId: string) => {
    if (!group) return;
    setBusyPendingPostId(postId);
    try {
      await approvePostMutation.mutateAsync({ groupId: group.id, postId });
      toast.success('Đã phê duyệt và hiển thị bài viết trong nhóm.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyPendingPostId(null);
    }
  };

  const handleRejectPendingPost = async (reason: string) => {
    if (!group || !rejectTargetPost) return;
    setBusyPendingPostId(rejectTargetPost.id);
    try {
      await rejectPostMutation.mutateAsync({
        groupId: group.id,
        postId: rejectTargetPost.id,
        reason,
      });
      setRejectTargetPost(null);
      toast.info('Đã từ chối bài viết và gửi lý do tới tác giả.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyPendingPostId(null);
    }
  };

  const handleApproveAllPendingPosts = async () => {
    if (!group) return;
    try {
      const res = await approveAllPostsMutation.mutateAsync(group.id);
      setIsApproveAllPostsConfirmOpen(false);
      toast.success(
        res.processedCount > 0
          ? `Đã phê duyệt tất cả ${res.processedCount} bài viết chờ duyệt.`
          : 'Không còn bài viết nào đang chờ duyệt.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleRejectAllPendingPosts = async (reason: string) => {
    if (!group) return;
    try {
      const res = await rejectAllPostsMutation.mutateAsync({
        groupId: group.id,
        reason,
      });
      setIsRejectAllPostsModalOpen(false);
      toast.info(
        res.processedCount > 0
          ? `Đã từ chối tất cả ${res.processedCount} bài viết và gửi lý do tới tác giả.`
          : 'Không còn bài viết nào đang chờ duyệt.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleTogglePinPost = async (post: Post) => {
    if (!group) return;
    try {
      await pinPostMutation.mutateAsync({
        groupId: group.id,
        postId: post.id,
        pinned: Boolean(post.groupPinnedAt),
      });
      toast.success(
        post.groupPinnedAt ? 'Đã bỏ ghim bài viết.' : 'Đã ghim bài viết lên đầu nhóm.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleConfirmRemoveGroupPost = async () => {
    if (!removeTargetPost) return;
    await feedController.handleDeletePost(removeTargetPost.id);
    setRemoveTargetPost(null);
  };

  const handleOpenUserProfile = (targetUserId: string) => {
    navigate(getClientProfilePath(targetUserId, currentUser?.id));
  };

  const handleOpenPostDetailPage = (targetPostId: string) => {
    navigate(getClientPostDetailPath(targetPostId));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return {
    group,
    isLoadingGroup: detailQuery.isLoading,
    isGroupError: detailQuery.isError,
    activeTab,
    myProfileSection,
    canBrowseContent,
    isApprovedMember,
    isPendingMember,
    isInvitedMember,
    isOwner,
    isGroupAdmin,
    currentUserId: currentUser?.id ?? null,
    currentUser: profileUser
      ? {
          id: profileUser.id,
          fullName: profileUser.fullName,
          avatarUrl: profileUser.avatarUrl,
        }
      : null,

    feedController,
    friends: rawFriends,
    existingMemberIds,
    transferOwnerCandidates,

    memberSearch,
    membersPage,
    members: membersQuery.data?.items ?? [],
    membersMeta: membersQuery.data?.meta,
    isLoadingMembers: membersQuery.isLoading,
    isMembersError: membersQuery.isError,

    requestsPage,
    joinRequests: joinRequestsQuery.data?.items ?? [],
    requestsMeta: joinRequestsQuery.data?.meta,
    isLoadingRequests: joinRequestsQuery.isLoading,
    isRequestsError: joinRequestsQuery.isError,

    pendingPostsPage,
    pendingPosts: pendingPostsQuery.data?.items ?? [],
    pendingPostsMeta: pendingPostsQuery.data?.meta,
    isLoadingPendingPosts: pendingPostsQuery.isLoading,
    isPendingPostsError: pendingPostsQuery.isError,

    isLoadingTransferCandidates: unfilteredMembersQuery.isLoading,
    isTransferCandidatesError: unfilteredMembersQuery.isError,

    myPostsPage,
    myPosts: myPostsQuery.data?.posts ?? [],
    myPostsPagination: myPostsQuery.data?.pagination ?? null,
    myProfileSummary: myPostsQuery.data?.summary ?? null,
    isLoadingMyPosts: myPostsQuery.isLoading,
    isMyPostsError: myPostsQuery.isError,

    isQuestionsModalOpen,
    isInviteModalOpen,
    isTransferOwnerModalOpen,
    isLeaveConfirmOpen,
    isDeleteGroupConfirmOpen,
    mediaEditMode,
    isApproveAllRequestsConfirmOpen,
    isRejectAllRequestsConfirmOpen,
    isApproveAllPostsConfirmOpen,
    isRejectAllPostsModalOpen,
    rejectTargetPost,
    removeTargetPost,
    busyMemberId,
    busyPendingPostId,

    isJoining: joinMutation.isPending || respondInvitationMutation.isPending,
    isCancellingRequest: cancelRequestMutation.isPending,
    isLeaving: leaveMutation.isPending,
    isUpdatingGroup: updateGroupMutation.isPending,
    isDeletingGroup: deleteGroupMutation.isPending,
    isInviting: inviteFriendsMutation.isPending,
    isTransferringOwner: updateMemberRoleMutation.isPending,
    isRejectingPost: rejectPostMutation.isPending,
    isApprovingAllRequests: approveAllRequestsMutation.isPending,
    isRejectingAllRequests: rejectAllRequestsMutation.isPending,
    isApprovingAllPosts: approveAllPostsMutation.isPending,
    isRejectingAllPosts: rejectAllPostsMutation.isPending,
    isBulkRequestsBusy:
      approveAllRequestsMutation.isPending || rejectAllRequestsMutation.isPending,
    isBulkPostsBusy:
      approveAllPostsMutation.isPending || rejectAllPostsMutation.isPending,

    handleSelectTab,
    handleOpenMyProfile,
    handleSelectMyProfileSection,
    handleMemberSearchChange: (value: string) => {
      setMemberSearch(value);
      setMembersPage(1);
    },
    handleChangeMembersPage: setMembersPage,
    handleRetryMembers: () => void membersQuery.refetch(),
    handleRetryTransferCandidates: () => void unfilteredMembersQuery.refetch(),
    handleChangeRequestsPage: setRequestsPage,
    handleRetryRequests: () => void joinRequestsQuery.refetch(),
    handleChangePendingPostsPage: setPendingPostsPage,
    handleRetryPendingPosts: () => void pendingPostsQuery.refetch(),
    handleChangeMyPostsPage: setMyPostsPage,
    handleRetryMyPosts: () => void myPostsQuery.refetch(),
    handleJoinGroup,
    handleCloseQuestionsModal: () => setIsQuestionsModalOpen(false),
    handleSubmitJoinQuestions,
    handleCancelJoinRequest,
    handleRespondInvitation,
    handleOpenInviteModal: () => {
      if (!requireAuthForAction('Vui lòng đăng nhập để mời bạn bè vào nhóm.')) return;
      setIsInviteModalOpen(true);
    },
    handleCloseInviteModal: () => setIsInviteModalOpen(false),
    handleInviteFriends,
    handleClickLeave,
    handleCloseLeaveConfirm: () => setIsLeaveConfirmOpen(false),
    handleConfirmLeave,
    handleCloseTransferOwnerModal: () => setIsTransferOwnerModalOpen(false),
    handleTransferOwnerAndContinue,
    handleUpdateGroup,
    handleOpenDeleteGroupConfirm: () => setIsDeleteGroupConfirmOpen(true),
    handleCloseDeleteGroupConfirm: () => setIsDeleteGroupConfirmOpen(false),
    handleOpenMediaEditModal: (mode: 'avatar' | 'cover') => setMediaEditMode(mode),
    handleCloseMediaEditModal: () => setMediaEditMode(null),
    handleSaveGroupMedia: async (url: string, mode: 'avatar' | 'cover') => {
      if (!groupId) return;
      try {
        await updateGroupMutation.mutateAsync({
          groupId,
          payload: mode === 'avatar' ? { avatarUrl: url } : { coverUrl: url },
        });
        toast.success(
          mode === 'avatar'
            ? 'Đã cập nhật ảnh đại diện nhóm.'
            : 'Đã cập nhật ảnh bìa nhóm.',
        );
        setMediaEditMode(null);
      } catch (err) {
        toast.error(getErrorMessage(err));
        throw err;
      }
    },
    handleDeleteGroup,
    handleApproveRequest,
    handleRejectRequest,
    handleOpenApproveAllRequestsConfirm: () =>
      setIsApproveAllRequestsConfirmOpen(true),
    handleCloseApproveAllRequestsConfirm: () =>
      setIsApproveAllRequestsConfirmOpen(false),
    handleApproveAllRequests,
    handleOpenRejectAllRequestsConfirm: () =>
      setIsRejectAllRequestsConfirmOpen(true),
    handleCloseRejectAllRequestsConfirm: () =>
      setIsRejectAllRequestsConfirmOpen(false),
    handleRejectAllRequests,
    handleChangeMemberRole,
    handleRemoveMember,
    handleApprovePendingPost,
    handleOpenRejectPostModal: setRejectTargetPost,
    handleCloseRejectPostModal: () => setRejectTargetPost(null),
    handleRejectPendingPost,
    handleOpenApproveAllPostsConfirm: () => setIsApproveAllPostsConfirmOpen(true),
    handleCloseApproveAllPostsConfirm: () =>
      setIsApproveAllPostsConfirmOpen(false),
    handleApproveAllPendingPosts,
    handleOpenRejectAllPostsModal: () => setIsRejectAllPostsModalOpen(true),
    handleCloseRejectAllPostsModal: () => setIsRejectAllPostsModalOpen(false),
    handleRejectAllPendingPosts,
    handleTogglePinPost,
    handleRequestRemoveGroupPost: setRemoveTargetPost,
    handleCloseRemoveGroupPost: () => setRemoveTargetPost(null),
    handleConfirmRemoveGroupPost,
    handleOpenUserProfile,
    handleOpenPostDetailPage,
    handleRetryGroup: () => void detailQuery.refetch(),
    handleBackToGroups: () => navigate(ROUTES.CLIENT.GROUPS),
  };
}
