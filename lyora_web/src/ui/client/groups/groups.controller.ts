import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore, useDebounce } from '@/core';
import { useAcceptedFriendsQuery } from '@/features/friends';
import {
  useCancelGroupJoinRequestMutation,
  useCreateGroupMutation,
  useGroupsQuery,
  useJoinGroupMutation,
  useRespondGroupInvitationMutation,
  type CreateGroupPayload,
  type GroupSummary,
} from '@/features/groups';
import { useUserProfileQuery } from '@/features/user';
import { getClientGroupDetailPath } from '@/routes/paths';
import {
  usePostFeedController,
  type FriendContactItem,
} from '../home/post-feed.controller';

export type GroupsHubTab = 'feed' | 'my-groups' | 'discover';

function getErrorMessage(error: unknown): string {
  return isApiError(error)
    ? error.message
    : error instanceof Error && error.message
      ? error.message
      : 'Không thể hoàn tất thao tác. Vui lòng thử lại.';
}

export function useGroupsController() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);

  const tabParam = searchParams.get('tab');
  const activeTab: GroupsHubTab =
    tabParam === 'my-groups' || tabParam === 'discover' ? tabParam : 'feed';

  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 300);
  const [discoverPage, setDiscoverPage] = useState(1);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [questionTargetGroup, setQuestionTargetGroup] = useState<GroupSummary | null>(
    null,
  );
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);

  const userProfileQuery = useUserProfileQuery({ enabled: Boolean(currentUser) });
  const acceptedFriendsQuery = useAcceptedFriendsQuery({ enabled: Boolean(currentUser) });
  const friends = useMemo<FriendContactItem[]>(
    () =>
      (acceptedFriendsQuery.data ?? []).map((friend) => ({
        id: friend.id,
        fullName: friend.fullName,
        avatarUrl: friend.avatarUrl,
        isOnline: friend.isOnline ?? false,
      })),
    [acceptedFriendsQuery.data],
  );
  const profileUser = userProfileQuery.data ?? currentUser ?? null;

  const feedController = usePostFeedController({
    filter: 'groups',
    limit: 6,
    enabled: activeTab === 'feed',
    friends,
    profileUser,
    hasBlockingExternalModal: isCreateModalOpen || Boolean(questionTargetGroup),
  });

  const joinedGroupsQuery = useGroupsQuery({
    scope: 'joined',
    limit: 30,
    search: debouncedSearch,
  });
  const managedGroupsQuery = useGroupsQuery({
    scope: 'managed',
    limit: 20,
  });
  const invitedGroupsQuery = useGroupsQuery({
    scope: 'invited',
    limit: 20,
  });
  const discoverGroupsQuery = useGroupsQuery(
    {
      scope: 'discover',
      page: discoverPage,
      limit: 12,
      search: debouncedSearch,
    },
    { enabled: activeTab === 'discover' },
  );

  const createGroupMutation = useCreateGroupMutation();
  const joinGroupMutation = useJoinGroupMutation();
  const cancelRequestMutation = useCancelGroupJoinRequestMutation();
  const respondInvitationMutation = useRespondGroupInvitationMutation();

  const handleSelectTab = (tab: GroupsHubTab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tab === 'feed') next.delete('tab');
      else next.set('tab', tab);
      return next;
    });
  };

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    setDiscoverPage(1);
    if (activeTab === 'feed' && value.trim().length > 0) {
      handleSelectTab('discover');
    }
  };

  const handleOpenCreateModal = () => setIsCreateModalOpen(true);
  const handleCloseCreateModal = () => setIsCreateModalOpen(false);

  const handleCreateGroup = async (payload: CreateGroupPayload) => {
    try {
      const created = await createGroupMutation.mutateAsync(payload);
      setIsCreateModalOpen(false);
      toast.success(`Đã tạo hội nhóm "${created.name}" thành công!`);
      navigate(getClientGroupDetailPath(created.id));
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleJoinClick = async (group: GroupSummary) => {
    if (group.joinPolicy === 'QUESTIONS_REQUIRED') {
      setQuestionTargetGroup(group);
      return;
    }

    setBusyGroupId(group.id);
    try {
      const updated = await joinGroupMutation.mutateAsync({ groupId: group.id });
      if (updated.myMembership?.status === 'APPROVED') {
        toast.success(`Bạn đã tham gia nhóm "${group.name}".`);
      } else {
        toast.info(`Đã gửi yêu cầu gia nhập nhóm "${group.name}".`);
      }
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleSubmitJoinQuestions = async (
    answers: Array<{ questionId: string; answer: string }>,
  ) => {
    if (!questionTargetGroup) return;
    setBusyGroupId(questionTargetGroup.id);
    try {
      await joinGroupMutation.mutateAsync({
        groupId: questionTargetGroup.id,
        payload: { answers },
      });
      toast.success(`Đã gửi câu trả lời xét duyệt tới nhóm "${questionTargetGroup.name}".`);
      setQuestionTargetGroup(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleCancelJoinRequest = async (groupId: string) => {
    setBusyGroupId(groupId);
    try {
      await cancelRequestMutation.mutateAsync(groupId);
      toast.info('Đã hủy yêu cầu gia nhập nhóm.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleRespondInvitation = async (
    groupId: string,
    action: 'ACCEPT' | 'DECLINE',
  ) => {
    setBusyGroupId(groupId);
    try {
      const result = await respondInvitationMutation.mutateAsync({ groupId, action });
      if (action === 'DECLINE') {
        toast.info('Đã từ chối lời mời tham gia nhóm.');
      } else if (result?.myMembership?.status === 'APPROVED') {
        toast.success(`Bạn đã trở thành thành viên nhóm "${result.name}".`);
      } else {
        toast.info('Đã xác nhận lời mời và chuyển tới quản trị viên nhóm xét duyệt.');
      }
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyGroupId(null);
    }
  };

  return {
    activeTab,
    searchInput,
    discoverPage,
    isCreateModalOpen,
    questionTargetGroup,
    busyGroupId,
    feedController,

    joinedGroups: joinedGroupsQuery.data?.items ?? [],
    isLoadingJoined: joinedGroupsQuery.isLoading,
    isJoinedError: joinedGroupsQuery.isError,
    managedGroups: managedGroupsQuery.data?.items ?? [],
    invitedGroups: invitedGroupsQuery.data?.items ?? [],
    discoverGroups: discoverGroupsQuery.data?.items ?? [],
    discoverMeta: discoverGroupsQuery.data?.meta,
    isLoadingDiscover: discoverGroupsQuery.isLoading,
    isDiscoverError: discoverGroupsQuery.isError,

    isCreatingGroup: createGroupMutation.isPending,
    isSubmittingQuestions: joinGroupMutation.isPending,

    handleSelectTab,
    handleSearchChange,
    handleChangeDiscoverPage: setDiscoverPage,
    handleOpenCreateModal,
    handleCloseCreateModal,
    handleCreateGroup,
    handleJoinClick,
    handleCloseQuestionsModal: () => setQuestionTargetGroup(null),
    handleSubmitJoinQuestions,
    handleCancelJoinRequest,
    handleRespondInvitation,
    handleRetryJoined: () => void joinedGroupsQuery.refetch(),
    handleRetryDiscover: () => void discoverGroupsQuery.refetch(),
  };
}

export type GroupsController = ReturnType<typeof useGroupsController>;
