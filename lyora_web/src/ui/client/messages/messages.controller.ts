import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore, useDebounce } from '@/core';
import { getClientPostDetailPath, getClientProfilePath, ROUTES } from '@/routes/paths';
import {
  conversationKeys,
  conversationService,
  useAddGroupMembersMutation,
  useConversationDetailQuery,
  useConversationFriendsQuery,
  useConversationsQuery,
  useCreateDirectConversationMutation,
  useCreateGroupConversationMutation,
  useDissolveGroupMutation,
  useLeaveGroupMutation,
  useRemoveGroupMemberMutation,
  useTransferGroupOwnershipMutation,
  useUpdateGroupTitleMutation,
  type ConversationSummary,
  type ConversationType,
} from '@/features/conversations';
import {
  useMessagesCacheActions,
  type MessageConversationScope,
} from '@/features/messages';
import {
  useClientSupportConversationDetailQuery,
  useClientSupportConversationsQuery,
  useSupportCacheActions,
  type SupportConversationSummary,
} from '@/features/support';
import { useRealtimeConversationChat } from '@/ui/shared/useRealtimeConversationChat';
import type { ForwardTargetConversation } from '@/ui/shared/ChatForwardMessageModal';

export type MessagesFilterType = 'ALL' | ConversationType | 'SUPPORT';
export type MessagesActiveView = 'list' | 'detail';

export function useMessagesController() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { prefetchConversationMessages } = useMessagesCacheActions();
  const { prefetchClientConversationDetail } = useSupportCacheActions();

  const initialTab = searchParams.get('tab');
  const initialConversationId = searchParams.get('conversationId')?.trim() || null;

  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(() => (initialTab !== 'support' ? initialConversationId : null));
  const [selectedSupportConversationId, setSelectedSupportConversationId] =
    useState<string | null>(() =>
      initialTab === 'support' ? initialConversationId : null,
    );
  const [transferTargetUserId, setTransferTargetUserId] = useState<
    string | null
  >(null);
  const [filterType, setFilterType] = useState<MessagesFilterType>(() =>
    initialTab === 'support' ? 'SUPPORT' : 'ALL',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeView, setActiveView] = useState<MessagesActiveView>(() =>
    initialConversationId ? 'detail' : 'list',
  );
  const [isInfoPanelOpen, setIsInfoPanelOpen] = useState(false);
  const [isNewDirectModalOpen, setIsNewDirectModalOpen] = useState(false);
  const [isNewGroupModalOpen, setIsNewGroupModalOpen] = useState(false);

  // Group Management Modals state
  const [isRenameGroupModalOpen, setIsRenameGroupModalOpen] = useState(false);
  const [isAddGroupMembersModalOpen, setIsAddGroupMembersModalOpen] =
    useState(false);
  const [isTransferOwnershipModalOpen, setIsTransferOwnershipModalOpen] =
    useState(false);
  const [isOwnerLeaveGroupModalOpen, setIsOwnerLeaveGroupModalOpen] =
    useState(false);
  const [confirmModalState, setConfirmModalState] = useState<{
    isOpen: boolean;
    type: 'KICK' | 'LEAVE' | 'DISSOLVE' | null;
    targetUserId?: string;
    targetUserName?: string;
  }>({
    isOpen: false,
    type: null,
  });

  const currentUser = useAuthStore((s) => s.user);

  const debouncedSearch = useDebounce(searchQuery.trim(), 300);

  // Social Queries
  const conversationsQuery = useConversationsQuery({
    type:
      filterType === 'ALL' || filterType === 'SUPPORT'
        ? undefined
        : filterType,
    search: debouncedSearch || undefined,
  });

  const activeConversationQuery = useConversationDetailQuery(
    selectedConversationId,
  );

  const friendsQuery = useConversationFriendsQuery();

  // Support Conversations Queries
  const supportConversationsQuery = useClientSupportConversationsQuery(
    {
      page: 1,
      limit: 50,
      search: debouncedSearch || undefined,
    },
    {
      enabled:
        filterType === 'SUPPORT' || Boolean(selectedSupportConversationId),
    },
  );

  const activeSupportConversationQuery =
    useClientSupportConversationDetailQuery(selectedSupportConversationId, {
      enabled: Boolean(selectedSupportConversationId),
    });

  const activeScope: MessageConversationScope | null =
    selectedSupportConversationId
      ? 'SUPPORT'
      : selectedConversationId
        ? 'SOCIAL'
        : null;
  const activeChatConversationId =
    selectedSupportConversationId ?? selectedConversationId;
  const isActiveChatLocked = selectedSupportConversationId
    ? Boolean(
        activeSupportConversationQuery.data?.isLocked ||
          (activeSupportConversationQuery.data &&
            !activeSupportConversationQuery.data.canSendMessage),
      )
    : false;

  const handleOpenPostFromMessage = useCallback(
    (postId: string) => {
      navigate(getClientPostDetailPath(postId));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate],
  );

  const chat = useRealtimeConversationChat({
    scope: activeScope,
    conversationId: activeChatConversationId,
    currentUserId: currentUser?.id ?? null,
    currentUser,
    isLocked: isActiveChatLocked,
    onOpenPost: handleOpenPostFromMessage,
  });

  useEffect(() => {
    const requestedTab = searchParams.get('tab');
    const requestedConversationId =
      searchParams.get('conversationId')?.trim() || null;

    if (requestedTab === 'support') {
      setFilterType('SUPPORT');
      setSelectedConversationId(null);
      if (requestedConversationId) {
        setSelectedSupportConversationId(requestedConversationId);
        setActiveView('detail');
      } else {
        setSelectedSupportConversationId(null);
        setActiveView('list');
      }
      return;
    }

    if (requestedConversationId) {
      setSelectedConversationId(requestedConversationId);
      setSelectedSupportConversationId(null);
      setActiveView('detail');
      return;
    }

    setSelectedConversationId(null);
    setSelectedSupportConversationId(null);
    setActiveView('list');
  }, [searchParams]);

  // Mutations
  const createDirectMutation = useCreateDirectConversationMutation();
  const createGroupMutation = useCreateGroupConversationMutation();
  const updateGroupTitleMutation = useUpdateGroupTitleMutation();
  const addGroupMembersMutation = useAddGroupMembersMutation();
  const removeMemberMutation = useRemoveGroupMemberMutation();
  const transferOwnershipMutation = useTransferGroupOwnershipMutation();
  const leaveGroupMutation = useLeaveGroupMutation();
  const dissolveGroupMutation = useDissolveGroupMutation();

  const conversations = useMemo<ConversationSummary[]>(() => {
    return conversationsQuery.data ?? [];
  }, [conversationsQuery.data]);

  const supportConversations = useMemo<SupportConversationSummary[]>(() => {
    return supportConversationsQuery.data?.items ?? [];
  }, [supportConversationsQuery.data?.items]);

  const friends = useMemo(() => {
    return friendsQuery.data ?? [];
  }, [friendsQuery.data]);

  const forwardTargets = useMemo<ForwardTargetConversation[]>(() => {
    const socialTargets: ForwardTargetConversation[] = conversations.map((c) => ({
      id: c.id,
      scope: 'SOCIAL',
      title: c.title,
      subtitle:
        c.type === 'GROUP'
          ? `Nhóm · ${c.memberCount ?? 0} thành viên`
          : 'Hội thoại trực tiếp',
      avatarUrl: c.avatarUrl ?? null,
    }));

    const supportTargets: ForwardTargetConversation[] = supportConversations
      .filter((c) => !c.isLocked && c.canSendMessage !== false)
      .map((c) => ({
        id: c.id,
        scope: 'SUPPORT',
        title: c.primaryAdmin?.fullName || 'Quản trị viên Lyora',
        subtitle: c.subject || 'Hội thoại hỗ trợ',
        avatarUrl: c.primaryAdmin?.avatarUrl ?? null,
      }));

    return [...socialTargets, ...supportTargets];
  }, [conversations, supportConversations]);

  // Filter change handler (isolating social vs support selections)
  const handleFilterChange = useCallback(
    (nextFilter: MessagesFilterType) => {
      setFilterType(nextFilter);
      setIsInfoPanelOpen(false);
      if (nextFilter === 'SUPPORT') {
        setSelectedConversationId(null);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set('tab', 'support');
            next.delete('conversationId');
            return next;
          },
          { replace: true },
        );
      } else {
        setSelectedSupportConversationId(null);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('tab');
            if (!selectedConversationId) {
              next.delete('conversationId');
            }
            return next;
          },
          { replace: true },
        );
      }
    },
    [selectedConversationId, setSearchParams],
  );

  // Select social conversation
  const handleSelectConversation = useCallback(
    (id: string) => {
      setSelectedConversationId(id);
      setSelectedSupportConversationId(null);
      setActiveView('detail');
      if (id === selectedConversationId && activeConversationQuery.isError) {
        void activeConversationQuery.refetch();
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('tab');
          next.set('conversationId', id);
          return next;
        },
        { replace: false },
      );
    },
    [selectedConversationId, activeConversationQuery, setSearchParams],
  );

  // Select support conversation
  const handleSelectSupportConversation = useCallback(
    (id: string) => {
      setSelectedSupportConversationId(id);
      setSelectedConversationId(null);
      setActiveView('detail');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', 'support');
          next.set('conversationId', id);
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handlePrefetchConversation = useCallback(
    (id: string) => {
      void queryClient.prefetchQuery({
        queryKey: conversationKeys.detail(id),
        queryFn: () => conversationService.getConversationDetail(id),
        staleTime: 10 * 1000,
      });
      void prefetchConversationMessages('SOCIAL', id);
    },
    [queryClient, prefetchConversationMessages],
  );

  const handlePrefetchSupportConversation = useCallback(
    (id: string) => {
      void prefetchClientConversationDetail(id);
      void prefetchConversationMessages('SUPPORT', id);
    },
    [prefetchClientConversationDetail, prefetchConversationMessages],
  );

  // Back to list (Mobile)
  const handleBackToList = useCallback(() => {
    setActiveView('list');
  }, []);

  // Toggle Info Panel
  const handleToggleInfoPanel = useCallback(() => {
    setIsInfoPanelOpen((prev) => !prev);
  }, []);

  const handleCloseInfoPanel = useCallback(() => {
    setIsInfoPanelOpen(false);
  }, []);

  // Modals
  const handleOpenDirectModal = useCallback(() => {
    setIsNewDirectModalOpen(true);
  }, []);

  const handleCloseDirectModal = useCallback(() => {
    setIsNewDirectModalOpen(false);
  }, []);

  const handleOpenGroupModal = useCallback(() => {
    setIsNewGroupModalOpen(true);
  }, []);

  const handleCloseGroupModal = useCallback(() => {
    setIsNewGroupModalOpen(false);
  }, []);

  // Create Direct Conversation
  const handleCreateDirect = useCallback(
    async (targetUserId: string) => {
      try {
        const conversation = await createDirectMutation.mutateAsync({
          targetUserId,
        });
        toast.success(`Đã mở cuộc trò chuyện với ${conversation.title}`);
        setSelectedConversationId(conversation.id);
        setSelectedSupportConversationId(null);
        setActiveView('detail');
        setIsNewDirectModalOpen(false);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('tab');
            next.set('conversationId', conversation.id);
            return next;
          },
          { replace: false },
        );
      } catch (error: unknown) {
        if (isApiError(error)) {
          toast.error(error.message);
        } else if (error instanceof Error) {
          toast.error(error.message);
        } else {
          toast.error('Không thể khởi tạo cuộc hội thoại trực tiếp');
        }
      }
    },
    [createDirectMutation, setSearchParams],
  );

  // Create Group Conversation với Idempotency Key
  const handleCreateGroup = useCallback(
    async (title: string, memberIds: string[], idempotencyKey?: string) => {
      try {
        const group = await createGroupMutation.mutateAsync({
          title,
          memberIds,
          idempotencyKey,
        });
        toast.success(`Đã tạo nhóm "${group.title}" thành công!`);
        if (filterType === 'DIRECT' || filterType === 'SUPPORT') {
          setFilterType('ALL');
        }
        setSearchQuery('');
        setSelectedSupportConversationId(null);
        setSelectedConversationId(group.id);
        setActiveView('detail');
        setIsNewGroupModalOpen(false);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('tab');
            next.set('conversationId', group.id);
            return next;
          },
          { replace: false },
        );
      } catch (error: unknown) {
        if (isApiError(error)) {
          toast.error(error.message);
        } else if (error instanceof Error) {
          toast.error(error.message);
        } else {
          toast.error('Không thể khởi tạo cuộc hội thoại nhóm');
        }
        throw error;
      }
    },
    [createGroupMutation, filterType, setSearchParams],
  );

  // Danh sách tin nhắn thời gian thực từ TanStack Query cache & WebSocket
  const activeMessages = chat.messages;

  // Group Management Handlers
  const handleOpenRenameGroupModal = useCallback(() => {
    setIsRenameGroupModalOpen(true);
  }, []);

  const handleCloseRenameGroupModal = useCallback(() => {
    setIsRenameGroupModalOpen(false);
  }, []);

  const handleUpdateGroupTitle = useCallback(
    async (title: string) => {
      if (!selectedConversationId) return;
      try {
        await updateGroupTitleMutation.mutateAsync({
          conversationId: selectedConversationId,
          title,
        });
        toast.success('Đã cập nhật tên nhóm thành công');
        setIsRenameGroupModalOpen(false);
      } catch (error: unknown) {
        if (isApiError(error)) {
          toast.error(error.message);
        } else if (error instanceof Error) {
          toast.error(error.message);
        } else {
          toast.error('Không thể cập nhật tên nhóm');
        }
        throw error;
      }
    },
    [selectedConversationId, updateGroupTitleMutation],
  );

  const handleOpenAddGroupMembersModal = useCallback(() => {
    setIsAddGroupMembersModalOpen(true);
  }, []);

  const handleCloseAddGroupMembersModal = useCallback(() => {
    setIsAddGroupMembersModalOpen(false);
  }, []);

  const handleAddGroupMembers = useCallback(
    async (memberIds: string[]) => {
      if (!selectedConversationId) return;
      try {
        await addGroupMembersMutation.mutateAsync({
          conversationId: selectedConversationId,
          memberIds,
        });
        toast.success(`Đã thêm ${memberIds.length} thành viên vào nhóm`);
        setIsAddGroupMembersModalOpen(false);
      } catch (error: unknown) {
        if (isApiError(error)) {
          toast.error(error.message);
        } else if (error instanceof Error) {
          toast.error(error.message);
        } else {
          toast.error('Không thể thêm thành viên vào nhóm');
        }
        throw error;
      }
    },
    [selectedConversationId, addGroupMembersMutation],
  );

  const handleOpenTransferOwnershipModal = useCallback(
    (targetUserId?: string) => {
      setTransferTargetUserId(targetUserId ?? null);
      setIsTransferOwnershipModalOpen(true);
    },
    [],
  );

  const handleCloseTransferOwnershipModal = useCallback(() => {
    setIsTransferOwnershipModalOpen(false);
    setTransferTargetUserId(null);
  }, []);

  const handleTransferOwnership = useCallback(
    async (newOwnerId: string) => {
      if (!selectedConversationId) return;
      try {
        await transferOwnershipMutation.mutateAsync({
          conversationId: selectedConversationId,
          newOwnerId,
        });
        toast.success('Đã chuyển quyền Trưởng nhóm thành công');
        setIsTransferOwnershipModalOpen(false);
      } catch (error: unknown) {
        if (isApiError(error)) {
          toast.error(error.message);
        } else if (error instanceof Error) {
          toast.error(error.message);
        } else {
          toast.error('Không thể chuyển quyền Trưởng nhóm');
        }
        throw error;
      }
    },
    [selectedConversationId, transferOwnershipMutation],
  );

  const handleOpenKickMemberModal = useCallback(
    (userId: string, userName: string) => {
      setConfirmModalState({
        isOpen: true,
        type: 'KICK',
        targetUserId: userId,
        targetUserName: userName,
      });
    },
    [],
  );

  const handleOpenMemberLeaveModal = useCallback(() => {
    setConfirmModalState({
      isOpen: true,
      type: 'LEAVE',
    });
  }, []);

  const handleOpenOwnerLeaveGroupModal = useCallback(() => {
    setIsOwnerLeaveGroupModalOpen(true);
  }, []);

  const handleCloseOwnerLeaveGroupModal = useCallback(() => {
    setIsOwnerLeaveGroupModalOpen(false);
  }, []);

  const handleOwnerLeaveGroup = useCallback(
    async (newOwnerId?: string) => {
      if (!selectedConversationId) return;
      try {
        await leaveGroupMutation.mutateAsync({
          conversationId: selectedConversationId,
          newOwnerId,
        });
        toast.success('Bạn đã rời khỏi nhóm thành công');
        setIsOwnerLeaveGroupModalOpen(false);
        setSelectedConversationId(null);
        setActiveView('list');
        setIsInfoPanelOpen(false);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('conversationId');
            return next;
          },
          { replace: true },
        );
      } catch (error: unknown) {
        if (isApiError(error)) {
          toast.error(error.message);
        } else if (error instanceof Error) {
          toast.error(error.message);
        } else {
          toast.error('Không thể rời khỏi nhóm');
        }
        throw error;
      }
    },
    [selectedConversationId, leaveGroupMutation, setSearchParams],
  );

  const handleOpenDissolveGroupModal = useCallback(() => {
    setConfirmModalState({
      isOpen: true,
      type: 'DISSOLVE',
    });
  }, []);

  const handleCloseConfirmModal = useCallback(() => {
    setConfirmModalState({
      isOpen: false,
      type: null,
    });
  }, []);

  const handleExecuteConfirmAction = useCallback(async () => {
    if (!selectedConversationId) return;
    const { type, targetUserId } = confirmModalState;

    try {
      if (type === 'KICK' && targetUserId) {
        await removeMemberMutation.mutateAsync({
          conversationId: selectedConversationId,
          userId: targetUserId,
        });
        toast.success('Đã xóa thành viên khỏi nhóm');
        handleCloseConfirmModal();
      } else if (type === 'LEAVE') {
        await leaveGroupMutation.mutateAsync({
          conversationId: selectedConversationId,
        });
        toast.success('Bạn đã rời khỏi nhóm thành công');
        handleCloseConfirmModal();
        setSelectedConversationId(null);
        setActiveView('list');
        setIsInfoPanelOpen(false);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('conversationId');
            return next;
          },
          { replace: true },
        );
      } else if (type === 'DISSOLVE') {
        await dissolveGroupMutation.mutateAsync({
          conversationId: selectedConversationId,
        });
        toast.success('Đã giải tán nhóm thành công');
        handleCloseConfirmModal();
        setSelectedConversationId(null);
        setActiveView('list');
        setIsInfoPanelOpen(false);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('conversationId');
            return next;
          },
          { replace: true },
        );
      }
    } catch (error: unknown) {
      if (isApiError(error)) {
        toast.error(error.message);
      } else if (error instanceof Error) {
        toast.error(error.message);
      } else {
        toast.error('Thao tác không thành công');
      }
      throw error;
    }
  }, [
    selectedConversationId,
    confirmModalState,
    removeMemberMutation,
    leaveGroupMutation,
    dissolveGroupMutation,
    handleCloseConfirmModal,
    setSearchParams,
  ]);

  // Actions
  const handleOpenUserProfile = useCallback(
    (targetUserId: string) => {
      navigate(getClientProfilePath(targetUserId, currentUser?.id));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate, currentUser?.id],
  );

  const handleNavigateToSupport = useCallback(
    (requestId?: string) => {
      const target = requestId
        ? `${ROUTES.CLIENT.SUPPORT}?requestId=${encodeURIComponent(requestId)}`
        : ROUTES.CLIENT.SUPPORT;
      navigate(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate],
  );

  const handleRetryConversations = useCallback(() => {
    void conversationsQuery.refetch();
  }, [conversationsQuery]);

  const handleRetryActiveConversation = useCallback(() => {
    void activeConversationQuery.refetch();
  }, [activeConversationQuery]);

  const handleRetrySupportConversations = useCallback(() => {
    void supportConversationsQuery.refetch();
  }, [supportConversationsQuery]);

  const handleRetryActiveSupportConversation = useCallback(() => {
    void activeSupportConversationQuery.refetch();
  }, [activeSupportConversationQuery]);

  const handleRetryFriends = useCallback(() => {
    void friendsQuery.refetch();
  }, [friendsQuery]);

  return {
    // Current User
    currentUser,
    // Composer & Realtime Messages state
    composerText: chat.composerText,
    activeMessages,
    isLoadingMessages: chat.isLoadingMessages,
    isMessagesError: chat.isMessagesError,
    hasMoreOlderMessages: chat.hasMoreOlderMessages,
    isLoadingOlderMessages: chat.isLoadingOlderMessages,
    typingUsers: chat.typingUsers,
    pendingFiles: chat.pendingFiles,
    recordedAudio: chat.recordedAudio,
    pendingPost: chat.pendingPost,
    replyingMessage: chat.replyingMessage,
    forwardingMessage: chat.forwardingMessage,
    forwardTargets,
    isRecordingAudio: chat.isRecordingAudio,
    recordingDuration: chat.recordingDuration,
    recordingLevels: chat.recordingLevels,
    isSendingMessage: chat.isSendingMessage,
    lightbox: chat.lightbox,
    handleComposerTextChange: chat.handleComposerTextChange,
    handleComposerKeyDown: chat.handleComposerKeyDown,
    handleSendMessage: chat.handleSendMessage,
    handleRetryFailedMessage: chat.handleRetryFailedMessage,
    handleRemoveFailedMessage: chat.handleRemoveFailedMessage,
    handleReplyMessage: chat.handleReplyMessage,
    handleCancelReply: chat.handleCancelReply,
    handleOpenForwardModal: chat.handleOpenForwardModal,
    handleCloseForwardModal: chat.handleCloseForwardModal,
    handleForwardMessageToTarget: chat.handleForwardMessageToTarget,
    handlePickFiles: chat.handlePickFiles,
    handleRemovePendingFile: chat.handleRemovePendingFile,
    handleStartRecording: chat.handleStartRecording,
    handleStopRecording: chat.handleStopRecording,
    handleCancelRecording: chat.handleCancelRecording,
    handleClearRecordedAudio: chat.handleClearRecordedAudio,
    handleSelectPost: chat.handleSelectPost,
    handleClearPendingPost: chat.handleClearPendingPost,
    handleLoadOlderMessages: chat.handleLoadOlderMessages,
    handleRetryMessages: chat.handleRetryMessages,
    handleOpenLightbox: chat.handleOpenLightbox,
    handleCloseLightbox: chat.handleCloseLightbox,
    handlePrevLightbox: chat.handlePrevLightbox,
    handleNextLightbox: chat.handleNextLightbox,
    handleOpenPostFromMessage,
    handlePrefetchConversation,
    handlePrefetchSupportConversation,
    // State
    selectedConversationId,
    selectedSupportConversationId,
    filterType,
    searchQuery,
    activeView,
    isInfoPanelOpen,
    isNewDirectModalOpen,
    isNewGroupModalOpen,
    // Group Management Modal States
    isRenameGroupModalOpen,
    isAddGroupMembersModalOpen,
    isTransferOwnershipModalOpen,
    transferTargetUserId,
    isOwnerLeaveGroupModalOpen,
    confirmModalState,
    // Data
    conversations,
    activeConversation: activeConversationQuery.data ?? null,
    supportConversations,
    activeSupportConversation: activeSupportConversationQuery.data ?? null,
    friends,
    // Loading & error states
    isLoadingConversations: conversationsQuery.isLoading,
    isConversationsError: conversationsQuery.isError,
    isLoadingActiveConversation: activeConversationQuery.isLoading,
    isActiveConversationError: activeConversationQuery.isError,
    isLoadingSupportConversations: supportConversationsQuery.isLoading,
    isSupportConversationsError: supportConversationsQuery.isError,
    isLoadingActiveSupportConversation: activeSupportConversationQuery.isLoading,
    isActiveSupportConversationError: activeSupportConversationQuery.isError,
    isLoadingFriends: friendsQuery.isLoading,
    isFriendsError: friendsQuery.isError,
    isCreatingDirect: createDirectMutation.isPending,
    isCreatingGroup: createGroupMutation.isPending,
    isUpdatingGroupTitle: updateGroupTitleMutation.isPending,
    isAddingGroupMembers: addGroupMembersMutation.isPending,
    isRemovingGroupMember: removeMemberMutation.isPending,
    isTransferringOwnership: transferOwnershipMutation.isPending,
    isLeavingGroup: leaveGroupMutation.isPending,
    isDissolvingGroup: dissolveGroupMutation.isPending,
    // Actions
    setFilterType: handleFilterChange,
    setSearchQuery,
    handleSelectConversation,
    handleSelectSupportConversation,
    handleBackToList,
    handleToggleInfoPanel,
    handleCloseInfoPanel,
    handleOpenDirectModal,
    handleCloseDirectModal,
    handleOpenGroupModal,
    handleCloseGroupModal,
    handleCreateDirect,
    handleCreateGroup,
    handleOpenUserProfile,
    handleNavigateToSupport,
    handleRetryConversations,
    handleRetryActiveConversation,
    handleRetrySupportConversations,
    handleRetryActiveSupportConversation,
    handleRetryFriends,
    // Group Management Actions
    handleOpenRenameGroupModal,
    handleCloseRenameGroupModal,
    handleUpdateGroupTitle,
    handleOpenAddGroupMembersModal,
    handleCloseAddGroupMembersModal,
    handleAddGroupMembers,
    handleOpenTransferOwnershipModal,
    handleCloseTransferOwnershipModal,
    handleTransferOwnership,
    handleOpenKickMemberModal,
    handleOpenMemberLeaveModal,
    handleOpenOwnerLeaveGroupModal,
    handleCloseOwnerLeaveGroupModal,
    handleOwnerLeaveGroup,
    handleOpenDissolveGroupModal,
    handleCloseConfirmModal,
    handleExecuteConfirmAction,
  };
}

export type MessagesController = ReturnType<typeof useMessagesController>;
