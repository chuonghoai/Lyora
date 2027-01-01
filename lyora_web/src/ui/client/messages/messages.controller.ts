import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore, useDebounce, webSocketService } from '@/core';
import { getClientPostDetailPath, getClientProfilePath, ROUTES } from '@/routes/paths';
import {
  conversationKeys,
  conversationService,
  useAddGroupMembersMutation,
  useCancelAiSummaryRequestMutation,
  useConversationDetailQuery,
  useConversationFriendsQuery,
  useConversationsQuery,
  useCreateDirectConversationMutation,
  useCreateGroupConversationMutation,
  useDissolveGroupMutation,
  useLeaveGroupMutation,
  usePendingBlockedGroupInvitationsQuery,
  useRemoveGroupMemberMutation,
  useRespondAiSummaryRequestMutation,
  useRespondBlockedInvitationConsentMutation,
  useTransferGroupOwnershipMutation,
  useUpdateAiSummarySettingMutation,
  useUpdateGroupTitleMutation,
  useUploadGroupAvatarMutation,
  type ConversationDetail,
  type ConversationQueryParams,
  type ConversationSummary,
  type ConversationType,
} from '@/features/conversations';
import { MAX_BLOCKED_USERS_LIMIT, useBlockedUsersQuery } from '@/features/blocks';
import { useInfiniteAcceptedFriendsQuery } from '@/features/friends';
import {
  appendMessageToInfiniteCache,
  applyConversationReadCache,
  EMPTY_MESSAGE_UNREAD_SUMMARY,
  migrateConversationMessagesCache,
  normalizeSharedPostPath,
  removeConversationFromCaches,
  syncConversationCachesOnMessage,
  updateOptimisticMessageStatus,
  useConversationSummariesQuery,
  useCreateConversationSummaryMutation,
  useMarkConversationReadMutation,
  useMessagesCacheActions,
  useMessageUnreadSummaryQuery,
  useSendMessageRealtimeMutation,
  type ChatMessage,
  type ConversationMessageSummary,
  type ConversationRemovedEvent,
  type MessageConversationScope,
} from '@/features/messages';
import {
  useAiChatCacheActions,
} from '@/features/ai-chat';
import {
  useClientSupportConversationDetailQuery,
  useClientSupportConversationsQuery,
  useSupportCacheActions,
  type SupportConversationSummary,
} from '@/features/support';
import { useAiRealtimeChat } from '@/ui/shared/ai-chat';
import { useRealtimeConversationChat } from '@/ui/shared/useRealtimeConversationChat';
import type { ForwardTargetConversation } from '@/ui/shared/ChatForwardMessageModal';
import { useBlockUserFlowController } from '@/ui/shared/useBlockUserFlowController';
import {
  filterOwnedSummaries,
  getRealChatMessages,
  shouldShowSummarizeButton,
} from '@/ui/shared/chatSummaryHelpers';

export type MessagesFilterType = 'ALL' | ConversationType | 'SUPPORT';
export type MessagesActiveView = 'list' | 'detail';

export function useMessagesController() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { prefetchConversationMessages } = useMessagesCacheActions();
  const { prefetchClientConversationDetail } = useSupportCacheActions();
  const { prefetchAiChat } = useAiChatCacheActions();

  const initialTab = searchParams.get('tab');
  const initialChannel = searchParams.get('channel');
  const initialConversationId = searchParams.get('conversationId')?.trim() || null;

  const [isAiChannelSelected, setIsAiChannelSelected] = useState<boolean>(
    () => initialChannel === 'ai',
  );
  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(() =>
    initialChannel !== 'ai' && initialTab !== 'support'
      ? initialConversationId
      : null,
  );
  const [selectedSupportConversationId, setSelectedSupportConversationId] =
    useState<string | null>(() =>
      initialChannel !== 'ai' && initialTab === 'support'
        ? initialConversationId
        : null,
    );
  const [transferTargetUserId, setTransferTargetUserId] = useState<
    string | null
  >(null);
  const [filterType, setFilterType] = useState<MessagesFilterType>(() =>
    initialTab === 'support' ? 'SUPPORT' : 'ALL',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeView, setActiveView] = useState<MessagesActiveView>(() =>
    initialChannel === 'ai' || initialConversationId ? 'detail' : 'list',
  );
  const [isInfoPanelOpen, setIsInfoPanelOpen] = useState(false);
  const [isNewDirectModalOpen, setIsNewDirectModalOpen] = useState(false);
  const [isNewGroupModalOpen, setIsNewGroupModalOpen] = useState(false);
  const [forwardSearch, setForwardSearch] = useState('');
  const debouncedForwardSearch = useDebounce(forwardSearch.trim(), 250);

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
    selectedConversationId && !selectedConversationId.includes('/')
      ? selectedConversationId
      : null,
  );

  const friendsQuery = useConversationFriendsQuery();
  const blockedUsersQuery = useBlockedUsersQuery(
    { page: 1, limit: MAX_BLOCKED_USERS_LIMIT },
    { enabled: Boolean(currentUser) },
  );
  const blockFlow = useBlockUserFlowController();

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
  const activeSocialConversation = activeConversationQuery.data ?? null;
  const isActiveSocialDirectBlocked = Boolean(
    !selectedSupportConversationId &&
      activeSocialConversation?.type === 'DIRECT' &&
      (activeSocialConversation.canSendMessage === false ||
        activeSocialConversation.isBlockedByMe ||
        activeSocialConversation.isBlockedByPartner),
  );
  const isActiveChatLocked = selectedSupportConversationId
    ? Boolean(
        activeSupportConversationQuery.data?.isLocked ||
          (activeSupportConversationQuery.data &&
            !activeSupportConversationQuery.data.canSendMessage),
      )
    : isActiveSocialDirectBlocked;

  const blockedByMeUserIds = useMemo<ReadonlySet<string>>(() => {
    const ids = new Set<string>();
    for (const item of blockedUsersQuery.data?.items ?? []) {
      if (item.user?.id) ids.add(item.user.id);
    }
    for (const member of activeSocialConversation?.members ?? []) {
      if (member.isBlockedByMe && member.userId) {
        ids.add(member.userId);
      }
    }
    if (
      activeSocialConversation?.type === 'DIRECT' &&
      activeSocialConversation.isBlockedByMe
    ) {
      const partnerMember = activeSocialConversation.members?.find(
        (m) => m.userId !== currentUser?.id,
      );
      if (partnerMember?.userId) {
        ids.add(partnerMember.userId);
      }
    }
    return ids;
  }, [
    blockedUsersQuery.data?.items,
    activeSocialConversation,
    currentUser?.id,
  ]);

  const activeDirectBlockState = useMemo(() => {
    if (
      selectedSupportConversationId ||
      !activeSocialConversation ||
      activeSocialConversation.type !== 'DIRECT'
    ) {
      return {
        isBlocked: false,
        isBlockedByMe: false,
        isBlockedByPartner: false,
        blockReason: null as string | null,
        partnerId: null as string | null,
        partnerName: '',
      };
    }

    const partnerMember = activeSocialConversation.members?.find(
      (m) => m.userId !== currentUser?.id,
    );
    const isBlockedByMe = Boolean(activeSocialConversation.isBlockedByMe);
    const isBlockedByPartner = Boolean(
      activeSocialConversation.isBlockedByPartner,
    );
    const isBlocked =
      isBlockedByMe ||
      isBlockedByPartner ||
      activeSocialConversation.canSendMessage === false;
    const fallbackReason = isBlockedByMe
      ? 'Bạn đã chặn người dùng này. Hãy bỏ chặn nếu muốn tiếp tục nhắn tin.'
      : isBlockedByPartner
        ? 'Bạn không thể gửi tin nhắn cho người dùng này.'
        : null;

    return {
      isBlocked,
      isBlockedByMe,
      isBlockedByPartner,
      blockReason: activeSocialConversation.blockReason ?? fallbackReason,
      partnerId: partnerMember?.userId ?? partnerMember?.user?.id ?? null,
      partnerName:
        partnerMember?.user?.fullName ||
        activeSocialConversation.title ||
        'Người dùng',
    };
  }, [selectedSupportConversationId, activeSocialConversation, currentUser?.id]);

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

  const aiChat = useAiRealtimeChat({
    enabled: isAiChannelSelected,
  });

  // Private AI message summary (SOCIAL direct/group conversations only)
  const [activeSummaryModal, setActiveSummaryModal] =
    useState<ConversationMessageSummary | null>(null);

  const activeSocialSummaryConversationId =
    activeScope === 'SOCIAL' &&
    selectedConversationId &&
    !selectedConversationId.startsWith('temp-')
      ? selectedConversationId
      : null;

  const messageSummariesQuery = useConversationSummariesQuery(
    activeSocialSummaryConversationId,
    currentUser?.id,
    { enabled: Boolean(activeSocialSummaryConversationId && currentUser?.id) },
  );
  const createSummaryMutation = useCreateConversationSummaryMutation(
    currentUser?.id,
  );

  useEffect(() => {
    setActiveSummaryModal(null);
  }, [activeSocialSummaryConversationId]);

  const activeMessageSummaries = useMemo(
    () => filterOwnedSummaries(messageSummariesQuery.data, currentUser?.id),
    [messageSummariesQuery.data, currentUser?.id],
  );

  const isMessageSummaryFeatureEnabled =
    activeConversationQuery.data?.aiSummaryFeatureEnabled !== false;

  const canShowSummarizeButton = useMemo(
    () =>
      isMessageSummaryFeatureEnabled &&
      Boolean(activeConversationQuery.data?.aiSummaryEnabled) &&
      shouldShowSummarizeButton({
        conversationId: activeSocialSummaryConversationId,
        messages: chat.messages,
        summaries: activeMessageSummaries,
        currentUserId: currentUser?.id,
        isLoadingMessages: chat.isLoadingMessages,
        isMessagesError: chat.isMessagesError,
      }),
    [
      isMessageSummaryFeatureEnabled,
      activeConversationQuery.data?.aiSummaryEnabled,
      activeSocialSummaryConversationId,
      chat.messages,
      activeMessageSummaries,
      currentUser?.id,
      chat.isLoadingMessages,
      chat.isMessagesError,
    ],
  );

  const handleSummarizeConversationMessages = useCallback(async () => {
    if (!activeSocialSummaryConversationId || !currentUser?.id) {
      return;
    }
    const realMessages = getRealChatMessages(chat.messages);
    const latestMessage = realMessages[realMessages.length - 1];
    if (!latestMessage) {
      return;
    }

    try {
      const created = await createSummaryMutation.mutateAsync({
        conversationId: activeSocialSummaryConversationId,
        payload: { anchorMessageId: latestMessage.id },
      });
      if (created.ownerId === currentUser.id) {
        setActiveSummaryModal(created);
        toast.success(`Đã tóm tắt xong ${created.messageCount} tin nhắn`);
      }
    } catch (error) {
      const message = isApiError(error)
        ? error.message
        : 'Không thể tóm tắt tin nhắn lúc này. Vui lòng thử lại.';
      toast.error(message);
    }
  }, [
    activeSocialSummaryConversationId,
    chat.messages,
    createSummaryMutation,
    currentUser?.id,
  ]);

  const handleOpenMessageSummary = useCallback(
    (summary: ConversationMessageSummary) => {
      if (!currentUser?.id || summary.ownerId !== currentUser.id) {
        return;
      }
      setActiveSummaryModal(summary);
    },
    [currentUser?.id],
  );

  const handleCloseMessageSummary = useCallback(() => {
    setActiveSummaryModal(null);
  }, []);

  // Unread summary & auto mark-read when viewing a real conversation
  const unreadSummaryQuery = useMessageUnreadSummaryQuery();
  const unreadSummary = unreadSummaryQuery.data ?? EMPTY_MESSAGE_UNREAD_SUMMARY;
  const markReadMutation = useMarkConversationReadMutation();

  useEffect(() => {
    if (
      !activeScope ||
      !activeChatConversationId ||
      activeChatConversationId.startsWith('temp-')
    ) {
      return;
    }
    const convKey = `${activeScope}:${activeChatConversationId}`;
    const unreadCount = unreadSummary.byConversation[convKey] ?? 0;
    if (unreadCount <= 0) return;

    const conversationTypeHint =
      activeScope === 'SOCIAL'
        ? (activeConversationQuery.data?.type ??
            conversationsQuery.data?.find(
              (c) => c.id === activeChatConversationId,
            )?.type ??
            (filterType === 'GROUP'
              ? 'GROUP'
              : filterType === 'DIRECT'
                ? 'DIRECT'
                : undefined))
        : (activeSupportConversationQuery.data?.type ??
            supportConversationsQuery.data?.items?.find(
              (c) => c.id === activeChatConversationId,
            )?.type);

    applyConversationReadCache(
      queryClient,
      activeScope,
      activeChatConversationId,
      conversationTypeHint,
    );
    markReadMutation.mutate({
      scope: activeScope,
      conversationId: activeChatConversationId,
      conversationTypeHint,
    });
  }, [
    activeScope,
    activeChatConversationId,
    unreadSummary.byConversation,
    activeConversationQuery.data?.type,
    conversationsQuery.data,
    activeSupportConversationQuery.data?.type,
    supportConversationsQuery.data?.items,
    filterType,
    queryClient,
    markReadMutation,
  ]);

  useEffect(() => {
    const requestedChannel = searchParams.get('channel');
    const requestedTab = searchParams.get('tab');
    const requestedConversationId =
      searchParams.get('conversationId')?.trim() || null;

    if (requestedChannel === 'ai') {
      setIsAiChannelSelected(true);
      setSelectedConversationId(null);
      setSelectedSupportConversationId(null);
      setActiveView('detail');
      return;
    }

    setIsAiChannelSelected(false);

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
  const uploadGroupAvatarMutation = useUploadGroupAvatarMutation();
  const addGroupMembersMutation = useAddGroupMembersMutation();
  const removeMemberMutation = useRemoveGroupMemberMutation();
  const transferOwnershipMutation = useTransferGroupOwnershipMutation();
  const leaveGroupMutation = useLeaveGroupMutation();
  const dissolveGroupMutation = useDissolveGroupMutation();
  const updateAiSummaryMutation = useUpdateAiSummarySettingMutation();
  const respondAiSummaryMutation = useRespondAiSummaryRequestMutation();
  const cancelAiSummaryMutation = useCancelAiSummaryRequestMutation();
  const respondBlockedInviteMutation = useRespondBlockedInvitationConsentMutation();
  const pendingBlockedInvitationsQuery = usePendingBlockedGroupInvitationsQuery({
    enabled: Boolean(currentUser?.id),
  });
  const sendRealtimeMutation = useSendMessageRealtimeMutation();

  const [isAllGroupMembersModalOpen, setIsAllGroupMembersModalOpen] = useState(false);
  const [isGroupSettingsModalOpen, setIsGroupSettingsModalOpen] = useState(false);
  const selectedConversationIdRef = useRef<string | null>(selectedConversationId);
  selectedConversationIdRef.current = selectedConversationId;

  // Lắng nghe realtime các sự kiện nhóm mới (Mục 12, 15-Chat TH2, 16)
  useEffect(() => {
    const unsubAiReq = webSocketService.subscribe<{ payload?: { conversationId?: string } }>(
      'conversation.ai_summary.request',
      (event) => {
        const convId = event?.payload?.conversationId;
        if (convId) {
          void queryClient.invalidateQueries({ queryKey: conversationKeys.detail(convId) });
        }
        void queryClient.invalidateQueries({ queryKey: conversationKeys.lists() });
      },
    );
    const unsubAiUpdated = webSocketService.subscribe<{ payload?: { conversationId?: string } }>(
      'conversation.ai_summary.updated',
      (event) => {
        const convId = event?.payload?.conversationId;
        if (convId) {
          void queryClient.invalidateQueries({ queryKey: conversationKeys.detail(convId) });
        }
        void queryClient.invalidateQueries({ queryKey: conversationKeys.lists() });
      },
    );
    const unsubJoinReq = webSocketService.subscribe<{ payload?: { conversationId?: string } }>(
      'conversation.join_request.updated',
      (event) => {
        const convId = event?.payload?.conversationId;
        if (convId) {
          void queryClient.invalidateQueries({ queryKey: conversationKeys.joinRequests(convId) });
          void queryClient.invalidateQueries({ queryKey: conversationKeys.detail(convId) });
        }
        void queryClient.invalidateQueries({ queryKey: conversationKeys.lists() });
      },
    );
    const unsubBlockedInvite = webSocketService.subscribe('conversation.blocked_invite', () => {
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.pendingBlockedInvitations(),
      });
    });
    const unsubConversationRemoved = webSocketService.subscribe<{
      payload?: ConversationRemovedEvent;
    }>('conversation.removed', (event) => {
      const payload = event?.payload;
      if (!payload || payload.scope !== 'SOCIAL' || !payload.conversationId) {
        return;
      }

      const isViewingRemoved =
        selectedConversationIdRef.current === payload.conversationId;

      removeConversationFromCaches(
        queryClient,
        'SOCIAL',
        payload.conversationId,
        { deferActiveDetailRemoval: isViewingRemoved },
      );

      if (isViewingRemoved) {
        setSelectedConversationId(null);
        setActiveView('list');
        setIsInfoPanelOpen(false);
        setIsRenameGroupModalOpen(false);
        setIsAddGroupMembersModalOpen(false);
        setIsTransferOwnershipModalOpen(false);
        setIsOwnerLeaveGroupModalOpen(false);
        setIsAllGroupMembersModalOpen(false);
        setIsGroupSettingsModalOpen(false);
        setConfirmModalState({ isOpen: false, type: null });
        setActiveSummaryModal(null);
        navigate(ROUTES.CLIENT.MESSAGES, { replace: true });
      }
    });

    const unsubAiSettingsUpdated = webSocketService.subscribe<{
      payload?: { messageSummaryEnabled?: boolean };
    }>('ai.settings.updated', (event) => {
      const enabled = event?.payload?.messageSummaryEnabled;
      if (typeof enabled !== 'boolean') return;

      const listEntries = queryClient.getQueriesData<ConversationSummary[]>({
        queryKey: conversationKeys.lists(),
      });
      for (const [key, list] of listEntries) {
        if (!Array.isArray(list)) continue;
        queryClient.setQueryData<ConversationSummary[]>(
          key,
          list.map((item) => ({
            ...item,
            aiSummaryFeatureEnabled: enabled,
          })),
        );
      }

      const detailEntries = queryClient.getQueriesData<ConversationDetail>({
        queryKey: conversationKeys.details(),
      });
      for (const [key, detail] of detailEntries) {
        if (!detail) continue;
        queryClient.setQueryData<ConversationDetail>(key, {
          ...detail,
          aiSummaryFeatureEnabled: enabled,
        });
      }
    });

    return () => {
      unsubAiReq();
      unsubAiUpdated();
      unsubJoinReq();
      unsubBlockedInvite();
      unsubConversationRemoved();
      unsubAiSettingsUpdated();
    };
  }, [queryClient, navigate]);

  const isForwardModalOpen = Boolean(chat.forwardingMessage);

  const forwardSocialConversationsQuery = useConversationsQuery(undefined);
  const forwardSupportConversationsQuery = useClientSupportConversationsQuery(
    { page: 1, limit: 50 },
    { enabled: isForwardModalOpen },
  );
  const forwardFriendsQuery = useInfiniteAcceptedFriendsQuery(
    debouncedForwardSearch || undefined,
    { enabled: isForwardModalOpen, limit: 15, excludeBlocked: true },
  );

  const conversations = useMemo<ConversationSummary[]>(() => {
    return conversationsQuery.data ?? [];
  }, [conversationsQuery.data]);

  const supportConversations = useMemo<SupportConversationSummary[]>(() => {
    return supportConversationsQuery.data?.items ?? [];
  }, [supportConversationsQuery.data?.items]);

  const friends = useMemo(() => {
    return friendsQuery.data ?? [];
  }, [friendsQuery.data]);

  const allKnownSocialConversations = useMemo<ConversationSummary[]>(() => {
    return forwardSocialConversationsQuery.data ?? conversations;
  }, [forwardSocialConversationsQuery.data, conversations]);

  const allKnownSupportConversations = useMemo<SupportConversationSummary[]>(() => {
    return forwardSupportConversationsQuery.data?.items ?? supportConversations;
  }, [forwardSupportConversationsQuery.data?.items, supportConversations]);

  const forwardTargets = useMemo<ForwardTargetConversation[]>(() => {
    const socialTargets: ForwardTargetConversation[] = allKnownSocialConversations
      .filter(
        (c) =>
          c.canSendMessage !== false &&
          !c.isBlockedByMe &&
          !c.isBlockedByPartner,
      )
      .map((c) => ({
        id: c.id,
        scope: 'SOCIAL',
        kind: 'CONVERSATION',
        title: c.title,
        subtitle:
          c.type === 'GROUP'
            ? `Nhóm · ${c.memberCount ?? 0} thành viên`
            : 'Hội thoại trực tiếp',
        avatarUrl: c.avatarUrl ?? null,
      }));

    const supportTargets: ForwardTargetConversation[] = allKnownSupportConversations
      .filter((c) => !c.isLocked && c.canSendMessage !== false)
      .map((c) => ({
        id: c.id,
        scope: 'SUPPORT',
        kind: 'CONVERSATION',
        title: c.primaryAdmin?.fullName || 'Quản trị viên Lyora',
        subtitle: c.subject || 'Hội thoại hỗ trợ',
        avatarUrl: c.primaryAdmin?.avatarUrl ?? null,
      }));

    return [...socialTargets, ...supportTargets];
  }, [allKnownSocialConversations, allKnownSupportConversations]);

  const extraForwardTargets = useMemo<ForwardTargetConversation[]>(() => {
    const existingDirectUserIds = new Set<string>();
    for (const conv of allKnownSocialConversations) {
      if (conv.type === 'DIRECT' && conv.directParticipant?.id) {
        existingDirectUserIds.add(conv.directParticipant.id);
      }
    }

    const seenFriendIds = new Set<string>();
    const results: ForwardTargetConversation[] = [];
    for (const page of forwardFriendsQuery.data?.pages ?? []) {
      for (const friend of page.items) {
        if (!friend.id || seenFriendIds.has(friend.id)) continue;
        seenFriendIds.add(friend.id);
        if (existingDirectUserIds.has(friend.id)) continue;
        results.push({
          id: friend.id,
          scope: 'SOCIAL',
          kind: 'NEW_DIRECT_CLIENT',
          targetUserId: friend.id,
          title: friend.fullName,
          subtitle: friend.isOnline ? 'Đang trực tuyến · Bạn bè' : 'Bạn bè',
          avatarUrl: friend.avatarUrl ?? null,
          isOnline: friend.isOnline,
        });
      }
    }
    return results;
  }, [allKnownSocialConversations, forwardFriendsQuery.data?.pages]);

  const handleLoadMoreExtraForwardTargets = useCallback(() => {
    if (
      forwardFriendsQuery.hasNextPage &&
      !forwardFriendsQuery.isFetchingNextPage
    ) {
      void forwardFriendsQuery.fetchNextPage();
    }
  }, [forwardFriendsQuery]);

  // Filter change handler (isolating social vs support selections)
  const handleFilterChange = useCallback(
    (nextFilter: MessagesFilterType) => {
      setFilterType(nextFilter);
      setIsInfoPanelOpen(false);
      setIsAiChannelSelected(false);
      if (nextFilter === 'SUPPORT') {
        setSelectedConversationId(null);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('channel');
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
            next.delete('channel');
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

  const handleSelectAiChannel = useCallback(() => {
    setIsAiChannelSelected(true);
    setSelectedConversationId(null);
    setSelectedSupportConversationId(null);
    setIsInfoPanelOpen(false);
    setActiveView('detail');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('tab');
        next.delete('conversationId');
        next.set('channel', 'ai');
        return next;
      },
      { replace: false },
    );
  }, [setSearchParams]);

  const handlePrefetchAiChannel = useCallback(() => {
    prefetchAiChat();
  }, [prefetchAiChat]);

  // Select social conversation
  const handleSelectConversation = useCallback(
    (id: string) => {
      setIsAiChannelSelected(false);
      setSelectedConversationId(id);
      setSelectedSupportConversationId(null);
      setIsInfoPanelOpen(false);
      setActiveView('detail');
      if (id === selectedConversationId && activeConversationQuery.isError) {
        void activeConversationQuery.refetch();
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('channel');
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
      setIsAiChannelSelected(false);
      setSelectedSupportConversationId(id);
      setSelectedConversationId(null);
      setIsInfoPanelOpen(false);
      setActiveView('detail');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('channel');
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
      if (!id || id.startsWith('temp-')) return;
      void queryClient.prefetchQuery({
        queryKey: conversationKeys.detail(id),
        queryFn: () => conversationService.getConversationDetail(id),
        staleTime: 10 * 1000,
      });
      void prefetchConversationMessages('SOCIAL', id);
    },
    [queryClient, prefetchConversationMessages],
  );

  const handleOpenForwardModal = useCallback(
    (message: ChatMessage) => {
      setForwardSearch('');
      chat.handleOpenForwardModal(message);
    },
    [chat],
  );

  const handleCloseForwardModal = useCallback(() => {
    setForwardSearch('');
    chat.handleCloseForwardModal();
  }, [chat]);

  const handleForwardMessageToTarget = useCallback(
    async (message: ChatMessage, target: ForwardTargetConversation) => {
      chat.handleCloseForwardModal();
      setForwardSearch('');

      const cleanAttachments = (message.attachments ?? []).filter(
        (att) => Boolean(att.url) && !att.url.startsWith('blob:'),
      );
      const clientMessageId = `fwd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const nowIso = new Date().toISOString();

      const buildOptimisticForwardedMessage = (
        targetScope: MessageConversationScope,
        targetConvId: string,
      ): ChatMessage => ({
        id: clientMessageId,
        scope: targetScope,
        conversationId: targetConvId,
        senderId: currentUser?.id ?? '',
        sender: {
          id: currentUser?.id ?? '',
          fullName: currentUser?.fullName ?? 'Bạn',
          avatarUrl: currentUser?.avatarUrl ?? null,
          role: currentUser?.role ?? 'CLIENT',
          isOnline: true,
        },
        type: message.type,
        content: message.content ?? '',
        attachments: cleanAttachments,
        sharedPostId: message.sharedPostId ?? null,
        sharedPostUrl: message.sharedPostId
          ? normalizeSharedPostPath(message.sharedPostId)
          : null,
        sharedPost: message.sharedPost ?? null,
        replyToMessageId: null,
        replyTo: null,
        clientMessageId,
        createdAt: nowIso,
        updatedAt: nowIso,
        deliveryStatus: 'SENDING',
      });

      if (target.kind === 'NEW_DIRECT_CLIENT' && target.targetUserId) {
        const tempId = `temp-direct-${target.targetUserId}-${Date.now()}`;
        const optimisticMsg = buildOptimisticForwardedMessage('SOCIAL', tempId);

        const tempSummary: ConversationSummary = {
          id: tempId,
          type: 'DIRECT',
          title: target.title,
          avatarUrl: target.avatarUrl ?? null,
          memberCount: 2,
          directParticipant: {
            id: target.targetUserId,
            fullName: target.title,
            avatarUrl: target.avatarUrl ?? null,
            isOnline: Boolean(target.isOnline),
          },
          lastMessage: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const tempDetail: ConversationDetail = {
          id: tempId,
          type: 'DIRECT',
          title: target.title,
          avatarUrl: target.avatarUrl ?? null,
          createdAt: nowIso,
          updatedAt: nowIso,
          members: [
            ...(currentUser?.id
              ? [
                  {
                    id: `temp-member-self-${tempId}`,
                    userId: currentUser.id,
                    role: 'OWNER' as const,
                    joinedAt: nowIso,
                    user: {
                      id: currentUser.id,
                      fullName: currentUser.fullName ?? 'Bạn',
                      avatarUrl: currentUser.avatarUrl ?? null,
                      isOnline: true,
                    },
                  },
                ]
              : []),
            {
              id: `temp-member-peer-${tempId}`,
              userId: target.targetUserId,
              role: 'MEMBER' as const,
              joinedAt: nowIso,
              user: {
                id: target.targetUserId,
                fullName: target.title,
                avatarUrl: target.avatarUrl ?? null,
                isOnline: Boolean(target.isOnline),
              },
            },
          ],
        };

        void queryClient.cancelQueries({ queryKey: conversationKeys.lists() });

        const tempPrefix = `temp-direct-${target.targetUserId}-`;
        const listQueries = queryClient
          .getQueryCache()
          .findAll({ queryKey: conversationKeys.lists() });

        for (const query of listQueries) {
          const params = query.queryKey[2] as ConversationQueryParams | undefined;
          if (params?.search && params.search.trim().length > 0) continue;
          if (params?.type && params.type !== 'DIRECT') continue;
          queryClient.setQueryData<ConversationSummary[]>(
            query.queryKey,
            (old) => {
              if (!old) return [tempSummary];
              return [
                tempSummary,
                ...old.filter(
                  (item) =>
                    item.id !== tempId && !item.id.startsWith(tempPrefix),
                ),
              ];
            },
          );
        }
        queryClient.setQueryData<ConversationDetail>(
          conversationKeys.detail(tempId),
          tempDetail,
        );

        appendMessageToInfiniteCache(queryClient, optimisticMsg);
        syncConversationCachesOnMessage(queryClient, optimisticMsg);

        if (filterType === 'SUPPORT' || filterType === 'GROUP') {
          setFilterType('ALL');
        }
        setSelectedConversationId(tempId);
        setSelectedSupportConversationId(null);
        setActiveView('detail');
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('tab');
            next.set('conversationId', tempId);
            return next;
          },
          { replace: false },
        );

        let resolvedId: string | null = null;
        try {
          const created = await createDirectMutation.mutateAsync({
            targetUserId: target.targetUserId,
          });
          resolvedId = created.id;

          queryClient.setQueryData<ConversationDetail>(
            conversationKeys.detail(created.id),
            (prev) =>
              prev ?? {
                ...tempDetail,
                id: created.id,
                title: created.title,
                avatarUrl: created.avatarUrl,
                createdAt: created.createdAt,
                updatedAt: created.updatedAt,
              },
          );
          void queryClient.invalidateQueries({
            queryKey: conversationKeys.detail(created.id),
          });
          queryClient.setQueriesData<ConversationSummary[]>(
            { queryKey: conversationKeys.lists() },
            (old) => {
              if (!old) return old;
              const matchingTemp = old.find(
                (item) =>
                  item.id === tempId || item.id.startsWith(tempPrefix),
              );
              const existingReal = old.find((item) => item.id === created.id);
              const resolvedLastMessage =
                created.lastMessage ??
                existingReal?.lastMessage ??
                matchingTemp?.lastMessage ??
                null;
              const realSummary: ConversationSummary = {
                ...created,
                memberCount: created.memberCount ?? 2,
                directParticipant:
                  created.directParticipant ?? tempSummary.directParticipant,
                lastMessage: resolvedLastMessage,
                updatedAt:
                  created.lastMessage || !matchingTemp?.lastMessage
                    ? created.updatedAt
                    : matchingTemp.updatedAt,
              };
              const withoutDupes = old.filter(
                (item) =>
                  item.id !== tempId &&
                  !item.id.startsWith(tempPrefix) &&
                  item.id !== created.id,
              );
              return [realSummary, ...withoutDupes];
            },
          );

          migrateConversationMessagesCache(
            queryClient,
            'SOCIAL',
            tempId,
            created.id,
          );
          queryClient.removeQueries({
            queryKey: conversationKeys.detail(tempId),
          });

          setSelectedConversationId(created.id);
          setSearchParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              next.delete('tab');
              next.set('conversationId', created.id);
              return next;
            },
            { replace: true },
          );

          await sendRealtimeMutation.mutateAsync({
            scope: 'SOCIAL',
            conversationId: created.id,
            type: message.type,
            content: message.content?.trim() || undefined,
            attachments: cleanAttachments.length > 0 ? cleanAttachments : undefined,
            sharedPostId: message.sharedPostId ?? undefined,
            sharedPostUrl: message.sharedPostId
              ? normalizeSharedPostPath(message.sharedPostId)
              : undefined,
            clientMessageId,
          });

          toast.success(`Đã chuyển tiếp tin nhắn tới ${target.title}`);
        } catch (error: unknown) {
          const msg = isApiError(error)
            ? error.message
            : error instanceof Error
              ? error.message
              : 'Không thể chuyển tiếp tin nhắn';
          updateOptimisticMessageStatus(
            queryClient,
            'SOCIAL',
            resolvedId ?? tempId,
            clientMessageId,
            {
              deliveryStatus: 'FAILED',
              localErrorMessage: msg,
            },
          );
          toast.error(msg);
        }
        return;
      }

      // Trường hợp hội thoại đã tồn tại: Render-First trước, gửi WS nền
      const optimisticMsg = buildOptimisticForwardedMessage(target.scope, target.id);
      appendMessageToInfiniteCache(queryClient, optimisticMsg);
      syncConversationCachesOnMessage(queryClient, optimisticMsg);

      if (target.scope === 'SUPPORT') {
        setFilterType('SUPPORT');
        handleSelectSupportConversation(target.id);
      } else {
        if (filterType === 'SUPPORT' || filterType === 'GROUP') {
          setFilterType('ALL');
        }
        handleSelectConversation(target.id);
      }

      try {
        await sendRealtimeMutation.mutateAsync({
          scope: target.scope,
          conversationId: target.id,
          type: message.type,
          content: message.content?.trim() || undefined,
          attachments: cleanAttachments.length > 0 ? cleanAttachments : undefined,
          sharedPostId: message.sharedPostId ?? undefined,
          sharedPostUrl: message.sharedPostId
            ? normalizeSharedPostPath(message.sharedPostId)
            : undefined,
          clientMessageId,
        });
        toast.success(`Đã chuyển tiếp tin nhắn tới ${target.title}`);
        return true;
      } catch (error: unknown) {
        const msg = isApiError(error)
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Không thể chuyển tiếp tin nhắn';
        updateOptimisticMessageStatus(
          queryClient,
          target.scope,
          target.id,
          clientMessageId,
          {
            deliveryStatus: 'FAILED',
            localErrorMessage: msg,
          },
        );
        toast.error(msg);
        return false;
      }
    },
    [
      chat,
      createDirectMutation,
      currentUser,
      filterType,
      handleSelectConversation,
      handleSelectSupportConversation,
      queryClient,
      sendRealtimeMutation,
      setSearchParams,
    ],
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
    async (payload: {
      title: string;
      avatarFile: File | null;
      removeAvatar: boolean;
    }) => {
      if (!selectedConversationId) return;
      try {
        let avatarUrl: string | null | undefined;
        if (payload.avatarFile) {
          const uploaded = await uploadGroupAvatarMutation.mutateAsync(
            payload.avatarFile,
          );
          avatarUrl = uploaded.url;
        } else if (payload.removeAvatar) {
          avatarUrl = null;
        }

        await updateGroupTitleMutation.mutateAsync({
          conversationId: selectedConversationId,
          title: payload.title,
          avatarUrl,
        });
        toast.success('Đã cập nhật thông tin nhóm thành công');
        setIsRenameGroupModalOpen(false);
      } catch (error: unknown) {
        if (isApiError(error)) {
          toast.error(error.message);
        } else if (error instanceof Error) {
          toast.error(error.message);
        } else {
          toast.error('Không thể cập nhật thông tin nhóm');
        }
        throw error;
      }
    },
    [
      selectedConversationId,
      updateGroupTitleMutation,
      uploadGroupAvatarMutation,
    ],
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
        const res = await addGroupMembersMutation.mutateAsync({
          conversationId: selectedConversationId,
          memberIds,
        });
        const addedCount = res.addedUserIds?.length ?? 0;
        const pendingApprovalCount = res.pendingApprovalUserIds?.length ?? 0;
        const pendingConsentCount = res.pendingConsentUserIds?.length ?? 0;
        if (addedCount > 0) {
          toast.success(`Đã thêm ${addedCount} thành viên vào nhóm`);
        }
        if (pendingApprovalCount > 0) {
          toast.info(`Đã gửi ${pendingApprovalCount} yêu cầu chờ Trưởng nhóm phê duyệt`);
        }
        if (pendingConsentCount > 0) {
          toast.info(
            `Đã gửi ${pendingConsentCount} lời mời chờ người nhận xác nhận (có người đã chặn trong nhóm)`,
          );
        }
        if (addedCount === 0 && pendingApprovalCount === 0 && pendingConsentCount === 0) {
          toast.success(`Đã xử lý lời mời ${memberIds.length} thành viên`);
        }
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

  const handleToggleAiSummarySetting = useCallback(
    async (enabled: boolean) => {
      if (!selectedConversationId) return;
      try {
        const updated = await updateAiSummaryMutation.mutateAsync({
          conversationId: selectedConversationId,
          enabled,
        });
        if (updated.type === 'DIRECT') {
          toast.info(
            enabled
              ? 'Đã gửi yêu cầu bật AI tóm tắt tin nhắn. Đang chờ đối phương đồng ý.'
              : 'Đã gửi yêu cầu tắt AI tóm tắt tin nhắn. Đang chờ đối phương đồng ý.',
          );
        } else {
          toast.success(
            enabled
              ? 'Đã bật AI tóm tắt tin nhắn cho nhóm'
              : 'Đã tắt AI tóm tắt tin nhắn cho nhóm',
          );
        }
      } catch (error: unknown) {
        toast.error(
          isApiError(error)
            ? error.message
            : 'Không thể cập nhật cài đặt AI tóm tắt tin nhắn',
        );
      }
    },
    [selectedConversationId, updateAiSummaryMutation],
  );

  const handleRespondAiSummaryRequest = useCallback(
    async (accept: boolean) => {
      if (!selectedConversationId) return;
      try {
        await respondAiSummaryMutation.mutateAsync({
          conversationId: selectedConversationId,
          accept,
        });
        toast.success(
          accept
            ? 'Đã đồng ý thay đổi cài đặt AI tóm tắt tin nhắn'
            : 'Đã từ chối thay đổi cài đặt AI tóm tắt tin nhắn',
        );
      } catch (error: unknown) {
        toast.error(
          isApiError(error) ? error.message : 'Không thể phản hồi yêu cầu',
        );
      }
    },
    [selectedConversationId, respondAiSummaryMutation],
  );

  const handleCancelAiSummaryRequest = useCallback(async () => {
    if (!selectedConversationId) return;
    try {
      await cancelAiSummaryMutation.mutateAsync(selectedConversationId);
      toast.info('Đã hủy yêu cầu thay đổi AI tóm tắt tin nhắn');
    } catch (error: unknown) {
      toast.error(
        isApiError(error) ? error.message : 'Không thể hủy yêu cầu',
      );
    }
  }, [selectedConversationId, cancelAiSummaryMutation]);

  const handleRespondBlockedGroupInvitation = useCallback(
    async (requestId: string, accept: boolean) => {
      try {
        const res = await respondBlockedInviteMutation.mutateAsync({
          requestId,
          accept,
        });
        if (accept) {
          toast.success('Bạn đã tham gia nhóm trò chuyện');
          handleSelectConversation(res.conversationId);
        } else {
          toast.info('Bạn đã từ chối tham gia nhóm');
        }
      } catch (error: unknown) {
        toast.error(
          isApiError(error) ? error.message : 'Không thể phản hồi lời mời',
        );
      }
    },
    [handleSelectConversation, respondBlockedInviteMutation],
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

  const handleRequestBlockUser = useCallback(
    (userId: string, fullName: string) => {
      if (!userId || userId === currentUser?.id) return;
      blockFlow.handleRequestBlockUser({
        id: userId,
        fullName: fullName.trim() || 'Thành viên Lyora',
      });
    },
    [blockFlow, currentUser?.id],
  );

  const handleRequestUnblockUser = useCallback(
    (userId: string, fullName: string) => {
      if (!userId || userId === currentUser?.id) return;
      blockFlow.handleRequestUnblockUser({
        id: userId,
        fullName: fullName.trim() || 'Thành viên Lyora',
      });
    },
    [blockFlow, currentUser?.id],
  );

  const handleRequestBlockDirectPartner = useCallback(() => {
    if (!activeDirectBlockState.partnerId) return;
    handleRequestBlockUser(
      activeDirectBlockState.partnerId,
      activeDirectBlockState.partnerName,
    );
  }, [activeDirectBlockState, handleRequestBlockUser]);

  const handleRequestUnblockDirectPartner = useCallback(() => {
    if (!activeDirectBlockState.partnerId) return;
    handleRequestUnblockUser(
      activeDirectBlockState.partnerId,
      activeDirectBlockState.partnerName,
    );
  }, [activeDirectBlockState, handleRequestUnblockUser]);

  const visibleTypingUsers = useMemo(
    () => chat.typingUsers.filter((u) => !blockedByMeUserIds.has(u.userId)),
    [chat.typingUsers, blockedByMeUserIds],
  );

  return {
    // Current User
    currentUser,
    // Block state & flow
    blockFlow,
    blockedByMeUserIds,
    isActiveChatLocked,
    activeDirectBlockState,
    // Composer & Realtime Messages state
    composerText: chat.composerText,
    activeMessages,
    isLoadingMessages: chat.isLoadingMessages,
    isMessagesError: chat.isMessagesError,
    hasMoreOlderMessages: chat.hasMoreOlderMessages,
    isLoadingOlderMessages: chat.isLoadingOlderMessages,
    typingUsers: visibleTypingUsers,
    pendingFiles: chat.pendingFiles,
    recordedAudio: chat.recordedAudio,
    pendingPost: chat.pendingPost,
    replyingMessage: chat.replyingMessage,
    forwardingMessage: chat.forwardingMessage,
    reactionsModalMessage: chat.reactionsModalMessage,
    forwardTargets,
    extraForwardTargets,
    forwardSearch,
    isLoadingExtraForwardTargets: forwardFriendsQuery.isLoading,
    hasMoreExtraForwardTargets: Boolean(forwardFriendsQuery.hasNextPage),
    isFetchingMoreExtraForwardTargets: forwardFriendsQuery.isFetchingNextPage,
    handleForwardSearchChange: setForwardSearch,
    handleLoadMoreExtraForwardTargets,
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
    handleRecallMessage: chat.handleRecallMessage,
    handleReplyMessage: chat.handleReplyMessage,
    handleCancelReply: chat.handleCancelReply,
    handleOpenForwardModal,
    handleCloseForwardModal,
    handleForwardMessageToTarget,
    handleReactMessage: chat.handleReactMessage,
    handleRemoveMessageReaction: chat.handleRemoveMessageReaction,
    handleOpenMessageReactions: chat.handleOpenMessageReactions,
    handleCloseMessageReactions: chat.handleCloseMessageReactions,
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
    // AI Message Summary
    activeMessageSummaries,
    activeSummaryModal,
    isMessageSummaryFeatureEnabled,
    canShowSummarizeButton,
    isSummarizingMessages: createSummaryMutation.isPending,
    handleSummarizeConversationMessages,
    handleOpenMessageSummary,
    handleCloseMessageSummary,
    // State
    isAiChannelSelected,
    aiChat,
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
    unreadSummary,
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
    isUpdatingGroupTitle:
      updateGroupTitleMutation.isPending || uploadGroupAvatarMutation.isPending,
    isAddingGroupMembers: addGroupMembersMutation.isPending,
    isUpdatingAiSummary: updateAiSummaryMutation.isPending,
    isRespondingAiSummary: respondAiSummaryMutation.isPending,
    isCancellingAiSummary: cancelAiSummaryMutation.isPending,
    isRespondingBlockedInvite: respondBlockedInviteMutation.isPending,
    isAllGroupMembersModalOpen,
    isGroupSettingsModalOpen,
    pendingBlockedInvitation: pendingBlockedInvitationsQuery.data?.[0] ?? null,
    isRemovingGroupMember: removeMemberMutation.isPending,
    isTransferringOwnership: transferOwnershipMutation.isPending,
    isLeavingGroup: leaveGroupMutation.isPending,
    isDissolvingGroup: dissolveGroupMutation.isPending,
    // Actions
    setFilterType: handleFilterChange,
    setSearchQuery,
    handleSelectAiChannel,
    handlePrefetchAiChannel,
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
    handleRequestBlockUser,
    handleRequestUnblockUser,
    handleRequestBlockDirectPartner,
    handleRequestUnblockDirectPartner,
    // Group Management Actions
    handleOpenRenameGroupModal,
    handleCloseRenameGroupModal,
    handleUpdateGroupTitle,
    handleOpenAddGroupMembersModal,
    handleOpenAllGroupMembersModal: () => setIsAllGroupMembersModalOpen(true),
    handleCloseAllGroupMembersModal: () => setIsAllGroupMembersModalOpen(false),
    handleOpenGroupSettingsModal: () => setIsGroupSettingsModalOpen(true),
    handleCloseGroupSettingsModal: () => setIsGroupSettingsModalOpen(false),
    handleToggleAiSummarySetting,
    handleRespondAiSummaryRequest,
    handleCancelAiSummaryRequest,
    handleRespondBlockedGroupInvitation,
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
