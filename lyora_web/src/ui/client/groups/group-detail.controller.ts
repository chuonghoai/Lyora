import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore, useDebounce } from '@/core';
import { useAcceptedFriendsQuery } from '@/features/friends';
import {
  useApproveGroupJoinRequestMutation,
  useApproveGroupPostMutation,
  useCancelGroupJoinRequestMutation,
  useDeleteGroupMutation,
  useGroupDetailQuery,
  useGroupJoinRequestsQuery,
  useGroupMembersQuery,
  useGroupPendingPostsQuery,
  useInviteGroupFriendsMutation,
  useJoinGroupMutation,
  useLeaveCommunityGroupMutation,
  usePinGroupPostMutation,
  useRejectGroupJoinRequestMutation,
  useRejectGroupPostMutation,
  useRemoveCommunityGroupMemberMutation,
  useRespondGroupInvitationMutation,
  useUpdateGroupMemberRoleMutation,
  useUpdateGroupMutation,
  type GroupMemberRole,
  type UpdateGroupPayload,
} from '@/features/groups';
import { type Post } from '@/features/posts';
import { useUserProfileQuery } from '@/features/user';
import { getClientProfilePath, ROUTES } from '@/routes/paths';
import {
  usePostFeedController,
  type FriendContactItem,
} from '../home/post-feed.controller';

export type GroupDetailTab =
  | 'discussion'
  | 'members'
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
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);

  const [memberSearch, setMemberSearch] = useState('');
  const debouncedMemberSearch = useDebounce(memberSearch, 300);
  const [membersPage, setMembersPage] = useState(1);
  const [requestsPage, setRequestsPage] = useState(1);
  const [pendingPostsPage, setPendingPostsPage] = useState(1);

  const [isQuestionsModalOpen, setIsQuestionsModalOpen] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isTransferOwnerModalOpen, setIsTransferOwnerModalOpen] = useState(false);
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false);
  const [isDeleteGroupConfirmOpen, setIsDeleteGroupConfirmOpen] = useState(false);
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
    if (requestedTab === 'requests' && isGroupAdmin) return 'requests';
    if (requestedTab === 'pending-posts' && isGroupAdmin) return 'pending-posts';
    if (requestedTab === 'settings' && isGroupAdmin) return 'settings';
    return 'discussion';
  })();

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
      enabled: Boolean(
        group &&
          canBrowseContent &&
          (activeTab === 'members' || isInviteModalOpen || isTransferOwnerModalOpen),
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

  const joinMutation = useJoinGroupMutation();
  const cancelRequestMutation = useCancelGroupJoinRequestMutation();
  const leaveMutation = useLeaveCommunityGroupMutation();
  const updateGroupMutation = useUpdateGroupMutation();
  const deleteGroupMutation = useDeleteGroupMutation();
  const approveRequestMutation = useApproveGroupJoinRequestMutation();
  const rejectRequestMutation = useRejectGroupJoinRequestMutation();
  const updateMemberRoleMutation = useUpdateGroupMemberRoleMutation();
  const removeMemberMutation = useRemoveCommunityGroupMemberMutation();
  const inviteFriendsMutation = useInviteGroupFriendsMutation();
  const respondInvitationMutation = useRespondGroupInvitationMutation();
  const approvePostMutation = useApproveGroupPostMutation();
  const rejectPostMutation = useRejectGroupPostMutation();
  const pinPostMutation = usePinGroupPostMutation();

  const existingMemberIds = useMemo(() => {
    const ids = new Set<string>();
    for (const m of membersQuery.data?.items ?? []) {
      ids.add(m.userId);
    }
    return ids;
  }, [membersQuery.data]);

  const transferOwnerCandidates = useMemo(
    () =>
      (membersQuery.data?.items ?? []).filter(
        (m) => m.userId !== currentUser?.id && m.role !== 'OWNER',
      ),
    [membersQuery.data, currentUser?.id],
  );

  const handleSelectTab = (tab: GroupDetailTab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tab === 'discussion') next.delete('tab');
      else next.set('tab', tab);
      return next;
    });
  };

  const handleJoinGroup = async () => {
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
    if (!group) return;
    try {
      await cancelRequestMutation.mutateAsync(group.id);
      toast.info('Đã hủy yêu cầu gia nhập.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleRespondInvitation = async (action: 'ACCEPT' | 'DECLINE') => {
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
      toast.info('Đã từ chối, xóa bài viết và gửi lý do tới tác giả.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyPendingPostId(null);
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

  return {
    group,
    isLoadingGroup: detailQuery.isLoading,
    isGroupError: detailQuery.isError,
    activeTab,
    canBrowseContent,
    isApprovedMember,
    isPendingMember,
    isInvitedMember,
    isOwner,
    isGroupAdmin,
    currentUserId: currentUser?.id ?? null,

    feedController,
    friends: rawFriends,
    existingMemberIds,
    transferOwnerCandidates,

    memberSearch,
    membersPage,
    members: membersQuery.data?.items ?? [],
    membersMeta: membersQuery.data?.meta,
    isLoadingMembers: membersQuery.isLoading,

    requestsPage,
    joinRequests: joinRequestsQuery.data?.items ?? [],
    requestsMeta: joinRequestsQuery.data?.meta,
    isLoadingRequests: joinRequestsQuery.isLoading,

    pendingPostsPage,
    pendingPosts: pendingPostsQuery.data?.items ?? [],
    pendingPostsMeta: pendingPostsQuery.data?.meta,
    isLoadingPendingPosts: pendingPostsQuery.isLoading,

    isQuestionsModalOpen,
    isInviteModalOpen,
    isTransferOwnerModalOpen,
    isLeaveConfirmOpen,
    isDeleteGroupConfirmOpen,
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

    handleSelectTab,
    handleMemberSearchChange: (value: string) => {
      setMemberSearch(value);
      setMembersPage(1);
    },
    handleChangeMembersPage: setMembersPage,
    handleChangeRequestsPage: setRequestsPage,
    handleChangePendingPostsPage: setPendingPostsPage,
    handleJoinGroup,
    handleCloseQuestionsModal: () => setIsQuestionsModalOpen(false),
    handleSubmitJoinQuestions,
    handleCancelJoinRequest,
    handleRespondInvitation,
    handleOpenInviteModal: () => setIsInviteModalOpen(true),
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
    handleDeleteGroup,
    handleApproveRequest,
    handleRejectRequest,
    handleChangeMemberRole,
    handleRemoveMember,
    handleApprovePendingPost,
    handleOpenRejectPostModal: setRejectTargetPost,
    handleCloseRejectPostModal: () => setRejectTargetPost(null),
    handleRejectPendingPost,
    handleTogglePinPost,
    handleRequestRemoveGroupPost: setRemoveTargetPost,
    handleCloseRemoveGroupPost: () => setRemoveTargetPost(null),
    handleConfirmRemoveGroupPost,
    handleOpenUserProfile,
    handleRetryGroup: () => void detailQuery.refetch(),
    handleBackToGroups: () => navigate(ROUTES.CLIENT.GROUPS),
  };
}
