import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { isApiError, toast, useDebounce } from '@/core';
import {
  groupKeys,
  useAdminGroupDetailQuery,
  useAdminGroupMembersQuery,
  useAdminGroupPostsQuery,
  useApproveAllGroupJoinRequestsMutation,
  useApproveAllGroupPostsMutation,
  useApproveGroupJoinRequestMutation,
  useApproveGroupPostMutation,
  useClearAdminGroupAvatarViolationMutation,
  useClearAdminGroupCoverViolationMutation,
  useClearAdminGroupViolationMutation,
  useFlagAdminGroupAvatarViolationMutation,
  useFlagAdminGroupCoverViolationMutation,
  useFlagAdminGroupViolationMutation,
  useGroupJoinRequestsQuery,
  useGroupPendingPostsQuery,
  useLockAdminGroupMutation,
  usePinGroupPostMutation,
  useRejectAllGroupJoinRequestsMutation,
  useRejectAllGroupPostsMutation,
  useRejectGroupJoinRequestMutation,
  useRejectGroupPostMutation,
  useRemoveAdminGroupMutation,
  useRemoveCommunityGroupMemberMutation,
  useUnlockAdminGroupMutation,
  useUpdateGroupMemberRoleMutation,
  useUpdateGroupMutation,
  type AdminGroupPostFilter,
  type GroupMemberItem,
  type GroupMemberRole,
  type UpdateGroupPayload,
} from '@/features/groups';
import {
  flagPostViolationSchema,
  hidePostModerationSchema,
  rejectPostAppealSchema,
  removeModerationReasonSchema,
  useFlagAdminPostViolationMutation,
  useHideAdminPostMutation,
  useInfinitePostCommentsQuery,
  usePostDetailQuery,
  usePostReactionsQuery,
  usePostSharesQuery,
  useRejectAdminPostAppealMutation,
  useRemoveAdminCommentMutation,
  useRemoveAdminPostMutation,
  useRestoreAdminPostAppealMutation,
  useRestoreAdminPostMutation,
  useUnflagAdminPostViolationMutation,
  type Post,
  type PostAppealSummary,
  type PostComment,
  type PostMediaItem,
  type ReactionType,
} from '@/features/posts';
import { getAdminUserDetailPath, ROUTES } from '@/routes/paths';
import type { ViolationModalTarget } from '@/ui/shared/ViolationIndicators';
import type { AdminPostReactionsModalState } from '../users/AdminPostReactionsModal';
import type { AdminUserAppealEvidenceTarget } from '../users/AdminUserAppealEvidenceModal';
import type { AdminUserModerationTarget } from '../users/AdminUserPostModerationModal';
import type { AdminPostSharesModalState } from '../users/admin-user-detail.controller';
import type {
  AdminGroupActionMode,
  AdminGroupActionTarget,
} from './AdminGroupActionModal';

export type AdminGroupDetailTab =
  | 'discussion'
  | 'members'
  | 'requests'
  | 'pending-posts'
  | 'settings';

export type AdminGroupMemberRoleFilter = 'ALL' | GroupMemberRole;

function getErrorMessage(error: unknown, fallback: string): string {
  return isApiError(error)
    ? error.message
    : error instanceof Error && error.message
      ? error.message
      : fallback;
}

export function useAdminGroupDetailController() {
  const { groupId } = useParams<{ groupId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const requestedTab = searchParams.get('tab');
  const activeTab: AdminGroupDetailTab = useMemo(() => {
    if (requestedTab === 'members') return 'members';
    if (requestedTab === 'requests') return 'requests';
    if (requestedTab === 'pending-posts') return 'pending-posts';
    if (requestedTab === 'settings') return 'settings';
    return 'discussion';
  }, [requestedTab]);

  const detailPostId = useMemo(
    () => searchParams.get('postId')?.trim() || null,
    [searchParams],
  );
  const detailAppealsExpanded = useMemo(
    () => searchParams.get('appeals') === 'expanded',
    [searchParams],
  );

  // Discussion tab filters & pagination
  const [postSearch, setPostSearch] = useState('');
  const debouncedPostSearch = useDebounce(postSearch, 300);
  const [postFilter, setPostFilter] = useState<AdminGroupPostFilter>('ALL');
  const [postsPage, setPostsPage] = useState(1);

  // Members tab filters & pagination
  const [memberSearch, setMemberSearch] = useState('');
  const debouncedMemberSearch = useDebounce(memberSearch, 300);
  const [memberRoleFilter, setMemberRoleFilter] =
    useState<AdminGroupMemberRoleFilter>('ALL');
  const [membersPage, setMembersPage] = useState(1);

  // Requests & pending posts pagination
  const [requestsPage, setRequestsPage] = useState(1);
  const [pendingPostsPage, setPendingPostsPage] = useState(1);

  // Group / media moderation modal states
  const [actionModal, setActionModal] = useState<{
    mode: AdminGroupActionMode;
    group: AdminGroupActionTarget;
  } | null>(null);
  const [isUnlockConfirmOpen, setIsUnlockConfirmOpen] = useState(false);
  const [isClearGroupViolationConfirmOpen, setIsClearGroupViolationConfirmOpen] =
    useState(false);
  const [violationDetailTarget, setViolationDetailTarget] =
    useState<ViolationModalTarget | null>(null);
  const [violationClearingKind, setViolationClearingKind] = useState<
    'GROUP' | 'AVATAR' | 'COVER' | 'POST' | null
  >(null);

  // Group management confirm / reject modal states
  const [transferOwnerTarget, setTransferOwnerTarget] =
    useState<GroupMemberItem | null>(null);
  const [removeMemberTarget, setRemoveMemberTarget] =
    useState<GroupMemberItem | null>(null);
  const [isApproveAllRequestsConfirmOpen, setIsApproveAllRequestsConfirmOpen] =
    useState(false);
  const [isRejectAllRequestsConfirmOpen, setIsRejectAllRequestsConfirmOpen] =
    useState(false);
  const [isApproveAllPostsConfirmOpen, setIsApproveAllPostsConfirmOpen] =
    useState(false);
  const [isRejectAllPostsModalOpen, setIsRejectAllPostsModalOpen] =
    useState(false);
  const [rejectTargetPost, setRejectTargetPost] = useState<Post | null>(null);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [busyPendingPostId, setBusyPendingPostId] = useState<string | null>(null);
  const [pinningPostId, setPinningPostId] = useState<string | null>(null);

  // Post / comment moderation modal states
  const [reactionsModal, setReactionsModal] =
    useState<AdminPostReactionsModalState | null>(null);
  const [sharesModal, setSharesModal] =
    useState<AdminPostSharesModalState | null>(null);
  const [moderationTarget, setModerationTarget] =
    useState<AdminUserModerationTarget | null>(null);
  const [moderationReason, setModerationReason] = useState('');
  const [moderationError, setModerationError] = useState<string | null>(null);
  const [restoringPostId, setRestoringPostId] = useState<string | null>(null);
  const [restoreAppealTarget, setRestoreAppealTarget] =
    useState<AdminUserAppealEvidenceTarget | null>(null);
  const [evidenceAppealTarget, setEvidenceAppealTarget] =
    useState<AdminUserAppealEvidenceTarget | null>(null);
  const [evidenceText, setEvidenceText] = useState('');
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{
    items: PostMediaItem[];
    index: number;
  } | null>(null);

  // Queries
  const detailQuery = useAdminGroupDetailQuery(groupId ?? null);
  const group = detailQuery.data ?? null;

  const postsQuery = useAdminGroupPostsQuery(
    groupId ?? null,
    {
      page: postsPage,
      limit: 10,
      search: debouncedPostSearch,
      filter: postFilter,
    },
    { enabled: Boolean(groupId) && activeTab === 'discussion' },
  );

  const membersQuery = useAdminGroupMembersQuery(
    groupId ?? null,
    {
      page: membersPage,
      limit: 15,
      search: debouncedMemberSearch,
      role: memberRoleFilter === 'ALL' ? undefined : memberRoleFilter,
    },
    { enabled: Boolean(groupId) && activeTab === 'members' },
  );

  const joinRequestsQuery = useGroupJoinRequestsQuery(
    groupId,
    { page: requestsPage, limit: 20 },
    { enabled: Boolean(groupId) && activeTab === 'requests' },
  );

  const pendingPostsQuery = useGroupPendingPostsQuery(
    groupId,
    { page: pendingPostsPage, limit: 10 },
    { enabled: Boolean(groupId) && activeTab === 'pending-posts' },
  );

  const detailPostQuery = usePostDetailQuery(detailPostId);
  const detailCommentsQuery = useInfinitePostCommentsQuery(detailPostId, 10);

  const reactionsQuery = usePostReactionsQuery(reactionsModal?.postId ?? null, {
    page: reactionsModal?.page ?? 1,
    limit: 10,
    reactionType: reactionsModal?.reactionType,
  });

  const sharesQuery = usePostSharesQuery(sharesModal?.postId ?? null, {
    page: sharesModal?.page ?? 1,
    limit: 10,
  });

  // Admin group moderation mutations
  const lockMutation = useLockAdminGroupMutation();
  const unlockMutation = useUnlockAdminGroupMutation();
  const removeGroupMutation = useRemoveAdminGroupMutation();
  const flagGroupViolationMutation = useFlagAdminGroupViolationMutation();
  const clearGroupViolationMutation = useClearAdminGroupViolationMutation();
  const flagAvatarViolationMutation = useFlagAdminGroupAvatarViolationMutation();
  const clearAvatarViolationMutation = useClearAdminGroupAvatarViolationMutation();
  const flagCoverViolationMutation = useFlagAdminGroupCoverViolationMutation();
  const clearCoverViolationMutation = useClearAdminGroupCoverViolationMutation();

  // Group management mutations
  const updateGroupMutation = useUpdateGroupMutation();
  const approveRequestMutation = useApproveGroupJoinRequestMutation();
  const rejectRequestMutation = useRejectGroupJoinRequestMutation();
  const approveAllRequestsMutation = useApproveAllGroupJoinRequestsMutation();
  const rejectAllRequestsMutation = useRejectAllGroupJoinRequestsMutation();
  const updateMemberRoleMutation = useUpdateGroupMemberRoleMutation();
  const removeMemberMutation = useRemoveCommunityGroupMemberMutation();
  const approvePostMutation = useApproveGroupPostMutation();
  const rejectPostMutation = useRejectGroupPostMutation();
  const approveAllPostsMutation = useApproveAllGroupPostsMutation();
  const rejectAllPostsMutation = useRejectAllGroupPostsMutation();
  const pinPostMutation = usePinGroupPostMutation();

  // Post / comment moderation mutations
  const hidePostMutation = useHideAdminPostMutation();
  const restorePostMutation = useRestoreAdminPostMutation();
  const flagPostViolationMutation = useFlagAdminPostViolationMutation();
  const unflagPostViolationMutation = useUnflagAdminPostViolationMutation();
  const removePostMutation = useRemoveAdminPostMutation();
  const removeCommentMutation = useRemoveAdminCommentMutation();
  const restoreAppealMutation = useRestoreAdminPostAppealMutation();
  const rejectAppealMutation = useRejectAdminPostAppealMutation();

  const invalidateGroupContext = useCallback(() => {
    if (!groupId) return;
    void queryClient.invalidateQueries({ queryKey: groupKeys.adminDetail(groupId) });
    void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
    void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
  }, [groupId, queryClient]);

  const posts = useMemo(() => postsQuery.data?.items ?? [], [postsQuery.data]);
  const detailComments = useMemo(
    () => detailCommentsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [detailCommentsQuery.data],
  );
  const totalDetailRootComments =
    detailCommentsQuery.data?.pages[0]?.meta.totalItems ?? 0;

  const isDetailPostNotFound = Boolean(
    detailPostId &&
      detailPostQuery.isError &&
      isApiError(detailPostQuery.error) &&
      detailPostQuery.error.statusCode === 404,
  );

  const reactionsModalPost = useMemo<Post | null>(() => {
    if (!reactionsModal) return null;
    if (detailPostQuery.data && detailPostQuery.data.id === reactionsModal.postId) {
      return detailPostQuery.data;
    }
    return posts.find((item) => item.id === reactionsModal.postId) ?? null;
  }, [posts, reactionsModal, detailPostQuery.data]);

  const sharesModalPost = useMemo<Post | null>(() => {
    if (!sharesModal) return null;
    if (detailPostQuery.data && detailPostQuery.data.id === sharesModal.postId) {
      return detailPostQuery.data;
    }
    return posts.find((item) => item.id === sharesModal.postId) ?? null;
  }, [posts, sharesModal, detailPostQuery.data]);

  const isSubmittingActionModal =
    lockMutation.isPending ||
    removeGroupMutation.isPending ||
    flagGroupViolationMutation.isPending ||
    flagAvatarViolationMutation.isPending ||
    flagCoverViolationMutation.isPending;

  const isModeratingMedia =
    clearAvatarViolationMutation.isPending ||
    clearCoverViolationMutation.isPending ||
    clearGroupViolationMutation.isPending ||
    flagAvatarViolationMutation.isPending ||
    flagCoverViolationMutation.isPending ||
    flagGroupViolationMutation.isPending;

  const isModeratingPost =
    hidePostMutation.isPending ||
    restorePostMutation.isPending ||
    flagPostViolationMutation.isPending ||
    unflagPostViolationMutation.isPending ||
    removePostMutation.isPending ||
    removeCommentMutation.isPending;

  const handleOpenPostDetail = useCallback(
    (postId: string, openOptions?: { expandAppeals?: boolean }) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('postId', postId);
          if (openOptions?.expandAppeals) {
            next.set('appeals', 'expanded');
          } else {
            next.delete('appeals');
          }
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handleClosePostDetail = useCallback(() => {
    setSearchParams(
      (prev) => {
        if (!prev.has('postId') && !prev.has('appeals')) return prev;
        const next = new URLSearchParams(prev);
        next.delete('postId');
        next.delete('appeals');
        return next;
      },
      { replace: false },
    );
  }, [setSearchParams]);

  const handleToggleDetailAppealsExpanded = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (next.get('appeals') === 'expanded') {
          next.delete('appeals');
        } else {
          next.set('appeals', 'expanded');
        }
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  useEffect(() => {
    if (
      !reactionsModal &&
      !sharesModal &&
      !detailPostId &&
      !restoreAppealTarget &&
      !evidenceAppealTarget &&
      !lightbox
    ) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (moderationTarget || evidenceAppealTarget || actionModal) return;
      if (lightbox) setLightbox(null);
      else if (restoreAppealTarget) {
        if (!restoreAppealMutation.isPending) setRestoreAppealTarget(null);
      } else if (reactionsModal) setReactionsModal(null);
      else if (sharesModal) setSharesModal(null);
      else if (detailPostId) handleClosePostDetail();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    reactionsModal,
    sharesModal,
    detailPostId,
    moderationTarget,
    restoreAppealTarget,
    evidenceAppealTarget,
    actionModal,
    lightbox,
    restoreAppealMutation.isPending,
    handleClosePostDetail,
  ]);

  const handleBackToList = () => {
    navigate(ROUTES.ADMIN.GROUPS);
  };

  const handleSelectTab = (tab: AdminGroupDetailTab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tab === 'discussion') next.delete('tab');
      else next.set('tab', tab);
      return next;
    });
  };

  const handleRefreshAll = () => {
    void detailQuery.refetch();
    if (activeTab === 'discussion') void postsQuery.refetch();
    if (activeTab === 'members') void membersQuery.refetch();
    if (activeTab === 'requests') void joinRequestsQuery.refetch();
    if (activeTab === 'pending-posts') void pendingPostsQuery.refetch();
    if (detailPostId) {
      void detailPostQuery.refetch();
      void detailCommentsQuery.refetch();
    }
  };

  const handleInspectUserProfile = (targetUserId: string) => {
    setReactionsModal(null);
    setSharesModal(null);
    navigate(getAdminUserDetailPath(targetUserId));
  };

  // Group & Media Action Modal
  const handleOpenActionModal = (mode: AdminGroupActionMode) => {
    if (!group) return;
    if (mode === 'flag-avatar' && !group.avatarUrl?.trim()) {
      toast.info('Hội nhóm hiện chưa có ảnh đại diện để đánh dấu vi phạm.');
      return;
    }
    if (mode === 'flag-cover' && !group.coverUrl?.trim()) {
      toast.info('Hội nhóm hiện chưa có ảnh bìa để đánh dấu vi phạm.');
      return;
    }
    setActionModal({ mode, group });
  };

  const handleCloseActionModal = () => {
    if (isSubmittingActionModal) return;
    setActionModal(null);
  };

  const handleConfirmActionModal = async (reason: string) => {
    if (!actionModal) return;
    const { mode, group: targetGroup } = actionModal;
    try {
      if (mode === 'lock') {
        await lockMutation.mutateAsync({ groupId: targetGroup.id, reason });
        toast.success(`Đã tạm khóa hội nhóm "${targetGroup.name}".`);
      } else if (mode === 'flag-group') {
        await flagGroupViolationMutation.mutateAsync({
          groupId: targetGroup.id,
          reason,
        });
        toast.success(`Đã đánh dấu vi phạm hội nhóm "${targetGroup.name}".`);
      } else if (mode === 'flag-avatar') {
        await flagAvatarViolationMutation.mutateAsync({
          groupId: targetGroup.id,
          reason,
        });
        toast.success('Đã đánh dấu vi phạm ảnh đại diện hội nhóm.');
      } else if (mode === 'flag-cover') {
        await flagCoverViolationMutation.mutateAsync({
          groupId: targetGroup.id,
          reason,
        });
        toast.success('Đã đánh dấu vi phạm ảnh bìa hội nhóm.');
      } else {
        await removeGroupMutation.mutateAsync({
          groupId: targetGroup.id,
          reason,
        });
        setActionModal(null);
        toast.success(`Đã giải tán hội nhóm "${targetGroup.name}".`);
        navigate(ROUTES.ADMIN.GROUPS, { replace: true });
        return;
      }
      setActionModal(null);
      invalidateGroupContext();
    } catch (error) {
      toast.error(
        getErrorMessage(error, 'Không thể thực hiện thao tác quản trị hội nhóm.'),
      );
    }
  };

  const handleOpenUnlockConfirm = () => setIsUnlockConfirmOpen(true);
  const handleCloseUnlockConfirm = () => {
    if (unlockMutation.isPending) return;
    setIsUnlockConfirmOpen(false);
  };
  const handleConfirmUnlock = async () => {
    if (!group) return;
    try {
      await unlockMutation.mutateAsync(group.id);
      setIsUnlockConfirmOpen(false);
      invalidateGroupContext();
      toast.success(`Đã mở khóa hội nhóm "${group.name}".`);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể mở khóa hội nhóm lúc này.'));
    }
  };

  const handleOpenClearGroupViolationConfirm = () =>
    setIsClearGroupViolationConfirmOpen(true);
  const handleCloseClearGroupViolationConfirm = () => {
    if (clearGroupViolationMutation.isPending) return;
    setIsClearGroupViolationConfirmOpen(false);
  };
  const handleConfirmClearGroupViolation = async () => {
    if (!group || clearGroupViolationMutation.isPending) return;
    setViolationClearingKind('GROUP');
    try {
      await clearGroupViolationMutation.mutateAsync(group.id);
      setIsClearGroupViolationConfirmOpen(false);
      if (violationDetailTarget?.kind === 'GROUP') {
        setViolationDetailTarget(null);
      }
      invalidateGroupContext();
      toast.success('Đã gỡ đánh dấu vi phạm hội nhóm.');
    } catch (error) {
      toast.error(
        getErrorMessage(error, 'Không thể gỡ đánh dấu vi phạm hội nhóm.'),
      );
    } finally {
      setViolationClearingKind(null);
    }
  };

  const handleClearAvatarViolation = async () => {
    if (!group || clearAvatarViolationMutation.isPending) return;
    setViolationClearingKind('AVATAR');
    try {
      await clearAvatarViolationMutation.mutateAsync(group.id);
      if (violationDetailTarget?.kind === 'AVATAR') {
        setViolationDetailTarget(null);
      }
      invalidateGroupContext();
      toast.success('Đã gỡ đánh dấu vi phạm ảnh đại diện nhóm.');
    } catch (error) {
      toast.error(
        getErrorMessage(error, 'Không thể gỡ đánh dấu vi phạm ảnh đại diện.'),
      );
    } finally {
      setViolationClearingKind(null);
    }
  };

  const handleClearCoverViolation = async () => {
    if (!group || clearCoverViolationMutation.isPending) return;
    setViolationClearingKind('COVER');
    try {
      await clearCoverViolationMutation.mutateAsync(group.id);
      if (violationDetailTarget?.kind === 'COVER') {
        setViolationDetailTarget(null);
      }
      invalidateGroupContext();
      toast.success('Đã gỡ đánh dấu vi phạm ảnh bìa nhóm.');
    } catch (error) {
      toast.error(
        getErrorMessage(error, 'Không thể gỡ đánh dấu vi phạm ảnh bìa.'),
      );
    } finally {
      setViolationClearingKind(null);
    }
  };

  // Group settings, members, requests, pending posts
  const handleUpdateGroup = async (payload: UpdateGroupPayload) => {
    if (!group) return;
    try {
      await updateGroupMutation.mutateAsync({ groupId: group.id, payload });
      invalidateGroupContext();
      toast.success('Đã lưu cài đặt hội nhóm.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể cập nhật cài đặt nhóm.'));
    }
  };

  const handleChangeMemberRole = async (
    userId: string,
    role: GroupMemberRole,
  ) => {
    if (!group) return;
    setBusyMemberId(userId);
    try {
      await updateMemberRoleMutation.mutateAsync({
        groupId: group.id,
        userId,
        role,
      });
      invalidateGroupContext();
      toast.success('Đã cập nhật vai trò thành viên.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể cập nhật vai trò thành viên.'));
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleConfirmTransferOwner = async () => {
    if (!group || !transferOwnerTarget) return;
    setBusyMemberId(transferOwnerTarget.userId);
    try {
      await updateMemberRoleMutation.mutateAsync({
        groupId: group.id,
        userId: transferOwnerTarget.userId,
        role: 'OWNER',
      });
      setTransferOwnerTarget(null);
      invalidateGroupContext();
      toast.success(
        `Đã chuyển quyền trưởng nhóm cho ${transferOwnerTarget.user.fullName}.`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể chuyển quyền trưởng nhóm.'));
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!group || !removeMemberTarget) return;
    setBusyMemberId(removeMemberTarget.userId);
    try {
      await removeMemberMutation.mutateAsync({
        groupId: group.id,
        userId: removeMemberTarget.userId,
      });
      toast.info(`Đã mời ${removeMemberTarget.user.fullName} ra khỏi nhóm.`);
      setRemoveMemberTarget(null);
      invalidateGroupContext();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể xóa thành viên khỏi nhóm.'));
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleApproveRequest = async (memberId: string) => {
    if (!group) return;
    setBusyMemberId(memberId);
    try {
      await approveRequestMutation.mutateAsync({ groupId: group.id, memberId });
      invalidateGroupContext();
      toast.success('Đã phê duyệt thành viên gia nhập nhóm.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể phê duyệt yêu cầu gia nhập.'));
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRejectRequest = async (memberId: string) => {
    if (!group) return;
    setBusyMemberId(memberId);
    try {
      await rejectRequestMutation.mutateAsync({ groupId: group.id, memberId });
      invalidateGroupContext();
      toast.info('Đã từ chối yêu cầu gia nhập.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể từ chối yêu cầu gia nhập.'));
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleApproveAllRequests = async () => {
    if (!group) return;
    try {
      const res = await approveAllRequestsMutation.mutateAsync(group.id);
      setIsApproveAllRequestsConfirmOpen(false);
      invalidateGroupContext();
      toast.success(
        res.processedCount > 0
          ? `Đã phê duyệt tất cả ${res.processedCount} yêu cầu gia nhập.`
          : 'Không còn yêu cầu gia nhập nào đang chờ.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể phê duyệt tất cả yêu cầu.'));
    }
  };

  const handleRejectAllRequests = async () => {
    if (!group) return;
    try {
      const res = await rejectAllRequestsMutation.mutateAsync({
        groupId: group.id,
      });
      setIsRejectAllRequestsConfirmOpen(false);
      invalidateGroupContext();
      toast.info(
        res.processedCount > 0
          ? `Đã từ chối tất cả ${res.processedCount} yêu cầu gia nhập.`
          : 'Không còn yêu cầu gia nhập nào đang chờ.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể từ chối tất cả yêu cầu.'));
    }
  };

  const handleApprovePendingPost = async (postId: string) => {
    if (!group) return;
    setBusyPendingPostId(postId);
    try {
      await approvePostMutation.mutateAsync({ groupId: group.id, postId });
      invalidateGroupContext();
      toast.success('Đã phê duyệt và hiển thị bài viết trong nhóm.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể phê duyệt bài viết.'));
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
      invalidateGroupContext();
      toast.info('Đã từ chối bài viết và gửi lý do tới tác giả.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể từ chối bài viết.'));
    } finally {
      setBusyPendingPostId(null);
    }
  };

  const handleApproveAllPendingPosts = async () => {
    if (!group) return;
    try {
      const res = await approveAllPostsMutation.mutateAsync(group.id);
      setIsApproveAllPostsConfirmOpen(false);
      invalidateGroupContext();
      toast.success(
        res.processedCount > 0
          ? `Đã phê duyệt tất cả ${res.processedCount} bài viết chờ duyệt.`
          : 'Không còn bài viết nào đang chờ duyệt.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể phê duyệt tất cả bài viết.'));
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
      invalidateGroupContext();
      toast.info(
        res.processedCount > 0
          ? `Đã từ chối tất cả ${res.processedCount} bài viết và gửi lý do tới tác giả.`
          : 'Không còn bài viết nào đang chờ duyệt.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể từ chối tất cả bài viết.'));
    }
  };

  const handleTogglePinPost = async (post: Post) => {
    if (!group) return;
    setPinningPostId(post.id);
    try {
      await pinPostMutation.mutateAsync({
        groupId: group.id,
        postId: post.id,
        pinned: Boolean(post.groupPinnedAt),
      });
      invalidateGroupContext();
      toast.success(
        post.groupPinnedAt
          ? 'Đã bỏ ghim bài viết.'
          : 'Đã ghim bài viết lên đầu nhóm.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể thay đổi trạng thái ghim bài viết.'));
    } finally {
      setPinningPostId(null);
    }
  };

  // Post & Comment moderation handlers
  const handleFlagPostViolation = (post: Post) => {
    setModerationTarget({ mode: 'FLAG_POST', post });
    setModerationReason(post.violationFlag?.reason ?? '');
    setModerationError(null);
  };

  const handleUnflagPostViolation = async (postId: string) => {
    if (unflagPostViolationMutation.isPending) return;
    setViolationClearingKind('POST');
    try {
      await unflagPostViolationMutation.mutateAsync(postId);
      if (
        violationDetailTarget?.kind === 'POST' &&
        violationDetailTarget.postId === postId
      ) {
        setViolationDetailTarget(null);
      }
      invalidateGroupContext();
      toast.success('Đã gỡ đánh dấu vi phạm bài viết.');
    } catch (err) {
      toast.error(
        getErrorMessage(err, 'Không thể gỡ đánh dấu vi phạm bài viết lúc này.'),
      );
    } finally {
      setViolationClearingKind(null);
    }
  };

  const handleOpenHidePostModal = (post: Post) => {
    setModerationTarget({ mode: 'HIDE_POST', post });
    setModerationReason('');
    setModerationError(null);
  };

  const handleOpenRemovePostModal = (post: Post) => {
    setModerationTarget({ mode: 'REMOVE_POST', post });
    setModerationReason('');
    setModerationError(null);
  };

  const handleOpenRemoveCommentModal = (postId: string, comment: PostComment) => {
    setModerationTarget({ mode: 'REMOVE_COMMENT', postId, comment });
    setModerationReason('');
    setModerationError(null);
  };

  const handleCloseModerationModal = () => {
    if (isModeratingPost) return;
    setModerationTarget(null);
    setModerationReason('');
    setModerationError(null);
  };

  const handleConfirmModeration = async (event: FormEvent) => {
    event.preventDefault();
    if (!moderationTarget || isModeratingPost) return;

    if (moderationTarget.mode === 'FLAG_POST') {
      const parsed = flagPostViolationSchema.safeParse({
        reason: moderationReason,
      });
      if (!parsed.success) {
        setModerationError(
          parsed.error.issues[0]?.message ?? 'Lý do đánh dấu vi phạm chưa hợp lệ',
        );
        return;
      }
      try {
        await flagPostViolationMutation.mutateAsync({
          postId: moderationTarget.post.id,
          reason: parsed.data.reason,
        });
        setModerationTarget(null);
        setModerationReason('');
        setModerationError(null);
        invalidateGroupContext();
        toast.success('Đã đánh dấu vi phạm bài viết và gửi thông báo realtime.');
      } catch (err) {
        toast.error(
          getErrorMessage(err, 'Không thể đánh dấu vi phạm bài viết lúc này.'),
        );
      }
      return;
    }

    if (moderationTarget.mode === 'HIDE_POST') {
      const parsed = hidePostModerationSchema.safeParse({
        reason: moderationReason,
      });
      if (!parsed.success) {
        setModerationError(
          parsed.error.issues[0]?.message ?? 'Lý do ẩn bài viết chưa hợp lệ',
        );
        return;
      }
      const targetPostId = moderationTarget.post.id;
      try {
        await hidePostMutation.mutateAsync({
          postId: targetPostId,
          reason: parsed.data.reason,
        });
        setModerationTarget(null);
        setModerationReason('');
        setModerationError(null);
        if (reactionsModal?.postId === targetPostId) setReactionsModal(null);
        if (sharesModal?.postId === targetPostId) setSharesModal(null);
        invalidateGroupContext();
        toast.success('Đã ẩn bài viết vi phạm và gửi thông báo cho tác giả.');
      } catch (err) {
        toast.error(getErrorMessage(err, 'Không thể ẩn bài viết lúc này.'));
      }
      return;
    }

    const parsed = removeModerationReasonSchema.safeParse({
      reason: moderationReason,
    });
    if (!parsed.success) {
      setModerationError(
        parsed.error.issues[0]?.message ?? 'Lý do gỡ bỏ chưa hợp lệ',
      );
      return;
    }
    const cleanReason = parsed.data.reason || undefined;

    if (moderationTarget.mode === 'REMOVE_POST') {
      const targetPostId = moderationTarget.post.id;
      try {
        await removePostMutation.mutateAsync({
          postId: targetPostId,
          reason: cleanReason,
        });
        setModerationTarget(null);
        setModerationReason('');
        setModerationError(null);
        if (reactionsModal?.postId === targetPostId) setReactionsModal(null);
        if (sharesModal?.postId === targetPostId) setSharesModal(null);
        if (detailPostId === targetPostId) handleClosePostDetail();
        invalidateGroupContext();
        toast.success('Đã gỡ bỏ bài viết khỏi hội nhóm.');
      } catch (err) {
        toast.error(getErrorMessage(err, 'Không thể gỡ bỏ bài viết lúc này.'));
      }
      return;
    }

    if (moderationTarget.mode === 'REMOVE_COMMENT') {
      try {
        await removeCommentMutation.mutateAsync({
          postId: moderationTarget.postId,
          commentId: moderationTarget.comment.id,
          reason: cleanReason,
        });
        setModerationTarget(null);
        setModerationReason('');
        setModerationError(null);
        invalidateGroupContext();
        toast.success('Đã gỡ bỏ bình luận vi phạm.');
      } catch (err) {
        toast.error(getErrorMessage(err, 'Không thể gỡ bỏ bình luận lúc này.'));
      }
    }
  };

  const handleRestorePost = async (post: Post) => {
    if (restorePostMutation.isPending) return;
    setRestoringPostId(post.id);
    try {
      await restorePostMutation.mutateAsync(post.id);
      invalidateGroupContext();
      toast.success('Đã khôi phục hiển thị bài viết.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể khôi phục bài viết lúc này.'));
    } finally {
      setRestoringPostId(null);
    }
  };

  const handleConfirmRestoreAppeal = async () => {
    if (!restoreAppealTarget || restoreAppealMutation.isPending) return;
    try {
      await restoreAppealMutation.mutateAsync(restoreAppealTarget.appeal.id);
      setRestoreAppealTarget(null);
      invalidateGroupContext();
      toast.success('Đã khôi phục bài viết và gửi thông báo tới thành viên.');
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          'Không thể khôi phục bài viết từ khiếu nại lúc này.',
        ),
      );
    }
  };

  const handleConfirmRejectAppeal = async (event: FormEvent) => {
    event.preventDefault();
    if (!evidenceAppealTarget || rejectAppealMutation.isPending) return;

    const parsed = rejectPostAppealSchema.safeParse({ evidence: evidenceText });
    if (!parsed.success) {
      setEvidenceError(
        parsed.error.issues[0]?.message ?? 'Minh chứng chưa hợp lệ',
      );
      return;
    }

    try {
      await rejectAppealMutation.mutateAsync({
        appealId: evidenceAppealTarget.appeal.id,
        evidence: parsed.data.evidence,
      });
      setEvidenceAppealTarget(null);
      setEvidenceText('');
      setEvidenceError(null);
      invalidateGroupContext();
      toast.success('Đã gửi minh chứng phản hồi khiếu nại tới thành viên.');
    } catch (err) {
      setEvidenceError(
        getErrorMessage(err, 'Không thể gửi minh chứng lúc này.'),
      );
    }
  };

  const handleOpenLightbox = (items: PostMediaItem[], index: number) => {
    if (!items.length) return;
    setLightbox({ items, index });
  };
  const handleCloseLightbox = () => setLightbox(null);
  const handlePrevLightbox = () => {
    setLightbox((prev) =>
      prev && prev.items.length > 1
        ? {
            ...prev,
            index: (prev.index - 1 + prev.items.length) % prev.items.length,
          }
        : prev,
    );
  };
  const handleNextLightbox = () => {
    setLightbox((prev) =>
      prev && prev.items.length > 1
        ? { ...prev, index: (prev.index + 1) % prev.items.length }
        : prev,
    );
  };

  return {
    groupId,
    group,
    activeTab,
    isLoadingGroup: detailQuery.isLoading,
    isFetchingGroup: detailQuery.isFetching,
    isGroupError: detailQuery.isError,

    // Discussion
    postSearch,
    postFilter,
    postsPage,
    posts,
    postsMeta: postsQuery.data?.meta,
    isLoadingPosts: postsQuery.isLoading,
    isPostsError: postsQuery.isError,
    pinningPostId,

    // Members
    memberSearch,
    memberRoleFilter,
    membersPage,
    members: membersQuery.data?.items ?? [],
    membersMeta: membersQuery.data?.meta,
    isLoadingMembers: membersQuery.isLoading,
    isMembersError: membersQuery.isError,
    busyMemberId,

    // Requests
    requestsPage,
    joinRequests: joinRequestsQuery.data?.items ?? [],
    joinRequestsMeta: joinRequestsQuery.data?.meta,
    isLoadingRequests: joinRequestsQuery.isLoading,
    isRequestsError: joinRequestsQuery.isError,
    isApprovingAllRequests: approveAllRequestsMutation.isPending,
    isRejectingAllRequests: rejectAllRequestsMutation.isPending,
    isBulkRequestsBusy:
      approveAllRequestsMutation.isPending || rejectAllRequestsMutation.isPending,

    // Pending Posts
    pendingPostsPage,
    pendingPosts: pendingPostsQuery.data?.items ?? [],
    pendingPostsMeta: pendingPostsQuery.data?.meta,
    isLoadingPendingPosts: pendingPostsQuery.isLoading,
    isPendingPostsError: pendingPostsQuery.isError,
    busyPendingPostId,
    isRejectingPost: rejectPostMutation.isPending,
    isApprovingAllPosts: approveAllPostsMutation.isPending,
    isRejectingAllPosts: rejectAllPostsMutation.isPending,
    isBulkPostsBusy:
      approveAllPostsMutation.isPending || rejectAllPostsMutation.isPending,

    // Settings
    isUpdatingGroup: updateGroupMutation.isPending,

    // Modals & action states
    actionModal,
    isSubmittingActionModal,
    isUnlockConfirmOpen,
    isUnlockingGroup: unlockMutation.isPending,
    isClearGroupViolationConfirmOpen,
    isClearingGroupViolation: clearGroupViolationMutation.isPending,
    isModeratingMedia,
    transferOwnerTarget,
    removeMemberTarget,
    isTransferringOwner: updateMemberRoleMutation.isPending,
    isRemovingMember: removeMemberMutation.isPending,
    isApproveAllRequestsConfirmOpen,
    isRejectAllRequestsConfirmOpen,
    isApproveAllPostsConfirmOpen,
    isRejectAllPostsModalOpen,
    rejectTargetPost,

    // Post detail / moderation / reactions / shares / appeals / lightbox
    detailPostId,
    detailAppealsExpanded,
    detailPost: detailPostQuery.data ?? null,
    isDetailPostLoading: detailPostQuery.isLoading,
    isDetailPostError: detailPostQuery.isError && !isDetailPostNotFound,
    isDetailPostNotFound,
    detailComments,
    totalDetailRootComments,
    isDetailCommentsLoading: detailCommentsQuery.isLoading,
    isDetailCommentsError: detailCommentsQuery.isError,
    hasNextDetailCommentsPage: Boolean(detailCommentsQuery.hasNextPage),
    isFetchingNextDetailComments: detailCommentsQuery.isFetchingNextPage,
    isFetchNextDetailCommentsError: detailCommentsQuery.isFetchNextPageError,
    restoringPostId,
    restoreAppealTarget,
    isRestoringAppeal: restoreAppealMutation.isPending,
    evidenceAppealTarget,
    evidenceText,
    evidenceError,
    isRejectingAppeal: rejectAppealMutation.isPending,
    reactionsModal,
    reactionsModalPost,
    reactionsData: reactionsQuery.data,
    isReactionsLoading: reactionsQuery.isLoading || reactionsQuery.isFetching,
    isReactionsError: reactionsQuery.isError,
    sharesModal,
    sharesModalPost,
    sharesData: sharesQuery.data,
    isSharesLoading: sharesQuery.isLoading || sharesQuery.isFetching,
    isSharesError: sharesQuery.isError,
    moderationTarget,
    moderationReason,
    moderationError,
    isModeratingPost,
    violationDetailTarget,
    isClearingViolation: Boolean(violationClearingKind),
    lightbox,

    // Navigation & top controls
    handleBackToList,
    handleSelectTab,
    handleRefreshAll,
    handleInspectUserProfile,

    // Discussion filters & actions
    handlePostSearchChange: (value: string) => {
      setPostSearch(value);
      setPostsPage(1);
    },
    handlePostFilterChange: (value: AdminGroupPostFilter) => {
      setPostFilter(value);
      setPostsPage(1);
    },
    handleChangePostsPage: setPostsPage,
    handleRetryPosts: () => void postsQuery.refetch(),
    handleTogglePinPost,

    // Member filters & actions
    handleMemberSearchChange: (value: string) => {
      setMemberSearch(value);
      setMembersPage(1);
    },
    handleMemberRoleFilterChange: (value: AdminGroupMemberRoleFilter) => {
      setMemberRoleFilter(value);
      setMembersPage(1);
    },
    handleChangeMembersPage: setMembersPage,
    handleRetryMembers: () => void membersQuery.refetch(),
    handleChangeMemberRole,
    handleOpenTransferOwnerConfirm: setTransferOwnerTarget,
    handleCloseTransferOwnerConfirm: () => {
      if (!updateMemberRoleMutation.isPending) setTransferOwnerTarget(null);
    },
    handleConfirmTransferOwner,
    handleOpenRemoveMemberConfirm: setRemoveMemberTarget,
    handleCloseRemoveMemberConfirm: () => {
      if (!removeMemberMutation.isPending) setRemoveMemberTarget(null);
    },
    handleConfirmRemoveMember,

    // Requests handlers
    handleChangeRequestsPage: setRequestsPage,
    handleRetryRequests: () => void joinRequestsQuery.refetch(),
    handleApproveRequest,
    handleRejectRequest,
    handleOpenApproveAllRequestsConfirm: () =>
      setIsApproveAllRequestsConfirmOpen(true),
    handleCloseApproveAllRequestsConfirm: () => {
      if (!approveAllRequestsMutation.isPending)
        setIsApproveAllRequestsConfirmOpen(false);
    },
    handleApproveAllRequests,
    handleOpenRejectAllRequestsConfirm: () =>
      setIsRejectAllRequestsConfirmOpen(true),
    handleCloseRejectAllRequestsConfirm: () => {
      if (!rejectAllRequestsMutation.isPending)
        setIsRejectAllRequestsConfirmOpen(false);
    },
    handleRejectAllRequests,

    // Pending posts handlers
    handleChangePendingPostsPage: setPendingPostsPage,
    handleRetryPendingPosts: () => void pendingPostsQuery.refetch(),
    handleApprovePendingPost,
    handleOpenRejectPostModal: setRejectTargetPost,
    handleCloseRejectPostModal: () => {
      if (!rejectPostMutation.isPending) setRejectTargetPost(null);
    },
    handleRejectPendingPost,
    handleOpenApproveAllPostsConfirm: () =>
      setIsApproveAllPostsConfirmOpen(true),
    handleCloseApproveAllPostsConfirm: () => {
      if (!approveAllPostsMutation.isPending)
        setIsApproveAllPostsConfirmOpen(false);
    },
    handleApproveAllPendingPosts,
    handleOpenRejectAllPostsModal: () => setIsRejectAllPostsModalOpen(true),
    handleCloseRejectAllPostsModal: () => {
      if (!rejectAllPostsMutation.isPending)
        setIsRejectAllPostsModalOpen(false);
    },
    handleRejectAllPendingPosts,

    // Settings
    handleUpdateGroup,

    // Group & media moderation modals
    handleOpenActionModal,
    handleCloseActionModal,
    handleConfirmActionModal,
    handleOpenUnlockConfirm,
    handleCloseUnlockConfirm,
    handleConfirmUnlock,
    handleOpenClearGroupViolationConfirm,
    handleCloseClearGroupViolationConfirm,
    handleConfirmClearGroupViolation,
    handleClearAvatarViolation,
    handleClearCoverViolation,
    handleOpenViolationDetail: setViolationDetailTarget,
    handleCloseViolationDetail: () => {
      if (!violationClearingKind) setViolationDetailTarget(null);
    },

    // Post & comment moderation
    handleFlagPostViolation,
    handleUnflagPostViolation,
    handleOpenHidePostModal,
    handleOpenRemovePostModal,
    handleOpenRemoveCommentModal,
    handleCloseModerationModal,
    handleModerationReasonChange: (value: string) => {
      setModerationReason(value);
      if (moderationError) setModerationError(null);
    },
    handleSelectModerationReasonPreset: (preset: string) => {
      setModerationReason(preset);
      if (moderationError) setModerationError(null);
    },
    handleConfirmModeration,
    handleRestorePost,

    // Post detail, appeals, reactions, shares, lightbox
    handleOpenPostDetail,
    handleClosePostDetail,
    handleToggleDetailAppealsExpanded,
    handleRetryDetail: () => void detailPostQuery.refetch(),
    handleRetryDetailComments: () => void detailCommentsQuery.refetch(),
    handleLoadMoreDetailComments: () => {
      if (
        detailCommentsQuery.hasNextPage &&
        !detailCommentsQuery.isFetchingNextPage
      ) {
        void detailCommentsQuery.fetchNextPage();
      }
    },
    handleRequestRestoreAppeal: (post: Post, appeal: PostAppealSummary) =>
      setRestoreAppealTarget({ post, appeal }),
    handleCancelRestoreAppeal: () => {
      if (!restoreAppealMutation.isPending) setRestoreAppealTarget(null);
    },
    handleConfirmRestoreAppeal,
    handleOpenEvidenceModal: (post: Post, appeal: PostAppealSummary) => {
      setEvidenceAppealTarget({ post, appeal });
      setEvidenceText('');
      setEvidenceError(null);
    },
    handleCloseEvidenceModal: () => {
      if (rejectAppealMutation.isPending) return;
      setEvidenceAppealTarget(null);
      setEvidenceText('');
      setEvidenceError(null);
    },
    handleEvidenceTextChange: (value: string) => {
      setEvidenceText(value);
      if (evidenceError) setEvidenceError(null);
    },
    handleConfirmRejectAppeal,
    handleOpenReactionsModal: (postId: string) =>
      setReactionsModal({ postId, page: 1, reactionType: undefined }),
    handleCloseReactionsModal: () => setReactionsModal(null),
    handleChangeReactionsFilter: (reactionType?: ReactionType) =>
      setReactionsModal((prev) =>
        prev ? { ...prev, page: 1, reactionType } : null,
      ),
    handleChangeReactionsPage: (page: number) =>
      setReactionsModal((prev) => (prev ? { ...prev, page } : null)),
    handleRetryReactions: () => void reactionsQuery.refetch(),
    handleOpenSharesModal: (postId: string) =>
      setSharesModal({ postId, page: 1 }),
    handleCloseSharesModal: () => setSharesModal(null),
    handleChangeSharesPage: (page: number) =>
      setSharesModal((prev) => (prev ? { ...prev, page } : null)),
    handleRetryShares: () => void sharesQuery.refetch(),
    handleOpenLightbox,
    handleCloseLightbox,
    handlePrevLightbox,
    handleNextLightbox,
  };
}

export type AdminGroupDetailController = ReturnType<
  typeof useAdminGroupDetailController
>;
