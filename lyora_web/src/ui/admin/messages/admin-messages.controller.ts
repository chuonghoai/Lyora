import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { isAdminRole, isApiError, toast, useAuthStore, useDebounce } from '@/core';
import { useAiChatCacheActions } from '@/features/ai-chat';
import {
  appendMessageToInfiniteCache,
  EMPTY_MESSAGE_UNREAD_SUMMARY,
  migrateConversationMessagesCache,
  normalizeSharedPostPath,
  syncConversationCachesOnMessage,
  updateOptimisticMessageStatus,
  useMarkConversationReadMutation,
  useMessagesCacheActions,
  useMessageUnreadSummaryQuery,
  useSendMessageRealtimeMutation,
  type ChatMessage,
} from '@/features/messages';
import {
  createAdminGroupSchema,
  supportKeys,
  updateAdminGroupSubjectSchema,
  useAddSupportCollaboratorMutation,
  useAdminDirectLookupQuery,
  useAdminSupportConversationDetailQuery,
  useAdminSupportConversationsQuery,
  useAdminSupportSearchAdminsQuery,
  useCreateAdminDirectConversationMutation,
  useCreateAdminGroupConversationMutation,
  useDissolveAdminGroupConversationMutation,
  useLeaveAdminGroupConversationMutation,
  useRemoveSupportCollaboratorMutation,
  useSupportCacheActions,
  useTransferAdminGroupOwnerMutation,
  useUpdateAdminGroupSubjectMutation,
  useUploadAdminGroupAvatarMutation,
  type PaginatedSupportResult,
  type SupportConversationAudience,
  type SupportConversationDetail,
  type SupportConversationMember,
  type SupportConversationSummary,
  type SupportUserSummary,
} from '@/features/support';
import {
  exceedsSizeLimit,
  formatSizeLimitHint,
  getContentLimits,
} from '@/features/system';
import { useAdminUserDetailQuery } from '@/features/user';
import { ROUTES } from '@/routes/paths';
import { useAiRealtimeChat } from '@/ui/shared/ai-chat';
import {
  useRealtimeConversationChat,
  type DraftConversationStartResult,
} from '@/ui/shared/useRealtimeConversationChat';
import type { ForwardTargetConversation } from '@/ui/shared/ChatForwardMessageModal';
import type { AdminSupportPickerMode } from '../support/admin-support.controller';

export type AdminMessagesMobileView = 'list' | 'detail';

export interface DraftDirectAdminTarget {
  id: string;
  fullName: string;
  email?: string | null;
  avatarUrl?: string | null;
  isOnline?: boolean;
}

const ADMIN_MESSAGES_LIST_LIMIT = 50;
const ALLOWED_GROUP_AVATAR_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export function useAdminMessagesController() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);
  const { prefetchAdminConversationDetail, prefetchAdminConversations } =
    useSupportCacheActions();
  const { prefetchConversationMessages } = useMessagesCacheActions();
  const { prefetchAiChat } = useAiChatCacheActions();

  const tabParam = searchParams.get('tab');
  const channelParam = searchParams.get('channel');
  const paramConversationId = searchParams.get('conversationId')?.trim() || null;
  const paramDraftAdminId = searchParams.get('draftAdminId')?.trim() || null;

  const stateDraftAdmin = useMemo<DraftDirectAdminTarget | null>(() => {
    const rawState = location.state as
      | { draftAdmin?: DraftDirectAdminTarget }
      | null;
    if (
      rawState?.draftAdmin &&
      typeof rawState.draftAdmin.id === 'string' &&
      rawState.draftAdmin.id.trim()
    ) {
      return rawState.draftAdmin;
    }
    return null;
  }, [location.state]);

  const [activeTab, setActiveTab] = useState<SupportConversationAudience>(
    tabParam === 'admin' || Boolean(paramDraftAdminId) ? 'ADMIN' : 'CLIENT',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim(), 300);

  const [isAiChannelSelected, setIsAiChannelSelected] = useState<boolean>(
    () => channelParam === 'ai',
  );
  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(channelParam === 'ai' ? null : paramConversationId);
  const [mobileView, setMobileView] = useState<AdminMessagesMobileView>(
    channelParam === 'ai' || paramConversationId || paramDraftAdminId
      ? 'detail'
      : 'list',
  );
  const [isDetailPanelOpen, setIsDetailPanelOpen] = useState(false);
  const [forwardSearch, setForwardSearch] = useState('');
  const debouncedForwardSearch = useDebounce(forwardSearch.trim(), 250);

  // Picker modal state (ADMIN_DIRECT or ADD_COLLABORATOR)
  const [pickerMode, setPickerMode] = useState<AdminSupportPickerMode>(null);
  const [pickerConversationId, setPickerConversationId] = useState<
    string | null
  >(null);
  const [pickerSearchQuery, setPickerSearchQuery] = useState('');
  const debouncedPickerSearch = useDebounce(pickerSearchQuery.trim(), 250);
  const [pickingAdminId, setPickingAdminId] = useState<string | null>(null);

  // Create Admin Group Modal
  const [isCreateGroupModalOpen, setIsCreateGroupModalOpen] = useState(false);
  const [groupSubject, setGroupSubject] = useState('');
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);
  const [groupAdminSearch, setGroupAdminSearch] = useState('');
  const debouncedGroupAdminSearch = useDebounce(groupAdminSearch.trim(), 250);
  const [createGroupError, setCreateGroupError] = useState<string | null>(null);

  // Edit Admin Group Modal (Subject + Avatar)
  const [isRenameGroupModalOpen, setIsRenameGroupModalOpen] = useState(false);
  const [renameSubject, setRenameSubject] = useState('');
  const [editGroupAvatarUrl, setEditGroupAvatarUrl] = useState<string | null>(
    null,
  );
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);

  // Transfer Group Ownership Modal
  const [isTransferOwnerModalOpen, setIsTransferOwnerModalOpen] =
    useState(false);
  const [transferTargetAdminId, setTransferTargetAdminId] = useState<
    string | null
  >(null);

  // Confirmations (Remove member / Leave group / Dissolve group)
  const [pendingRemoveMember, setPendingRemoveMember] =
    useState<SupportConversationMember | null>(null);
  const [isLeaveGroupConfirmOpen, setIsLeaveGroupConfirmOpen] = useState(false);
  const [isDissolveGroupConfirmOpen, setIsDissolveGroupConfirmOpen] =
    useState(false);

  // Cleanup object URL when preview changes or unmounts
  useEffect(() => {
    return () => {
      if (avatarPreviewUrl && avatarPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
    };
  }, [avatarPreviewUrl]);

  // Sync URL params -> state when navigated externally
  useEffect(() => {
    if (channelParam === 'ai') {
      setIsAiChannelSelected(true);
      setSelectedConversationId(null);
      setMobileView('detail');
      return;
    }

    setIsAiChannelSelected(false);

    if (tabParam === 'admin' || paramDraftAdminId) {
      setActiveTab('ADMIN');
    } else if (tabParam === 'client') {
      setActiveTab('CLIENT');
    }

    if (paramConversationId) {
      setSelectedConversationId(paramConversationId);
      setMobileView('detail');
    } else if (paramDraftAdminId) {
      setSelectedConversationId(null);
      setIsDetailPanelOpen(false);
      setMobileView('detail');
    }
  }, [channelParam, tabParam, paramConversationId, paramDraftAdminId]);

  // Queries
  const conversationsQuery = useAdminSupportConversationsQuery({
    page: 1,
    limit: ADMIN_MESSAGES_LIST_LIMIT,
    audience: activeTab,
    search: debouncedSearch || undefined,
  });

  // Luôn giữ sẵn danh sách hội thoại nội bộ Admin để phục vụ Chia sẻ (tuyệt đối không gồm Client)
  const adminOnlyConversationsQuery = useAdminSupportConversationsQuery({
    page: 1,
    limit: ADMIN_MESSAGES_LIST_LIMIT,
    audience: 'ADMIN',
  });

  const activeConversationQuery = useAdminSupportConversationDetailQuery(
    selectedConversationId,
    { enabled: Boolean(selectedConversationId) },
  );

  // Kiểm tra hội thoại 1-1 đã tồn tại với admin đích hay chưa (chỉ đọc, không tạo DB)
  const validDraftAdminId =
    paramDraftAdminId && paramDraftAdminId !== currentUser?.id
      ? paramDraftAdminId
      : null;

  const directLookupQuery = useAdminDirectLookupQuery(validDraftAdminId, {
    enabled: Boolean(validDraftAdminId && !selectedConversationId),
  });

  const draftAdminDetailQuery = useAdminUserDetailQuery(
    validDraftAdminId &&
      (!stateDraftAdmin || stateDraftAdmin.id !== validDraftAdminId)
      ? validDraftAdminId
      : undefined,
  );

  useEffect(() => {
    const existing = directLookupQuery.data;
    if (!validDraftAdminId || !existing?.id) return;
    setSelectedConversationId(existing.id);
    setMobileView('detail');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', 'admin');
        next.set('conversationId', existing.id);
        next.delete('draftAdminId');
        return next;
      },
      { replace: true },
    );
  }, [directLookupQuery.data, setSearchParams, validDraftAdminId]);

  const draftDirectAdmin = useMemo<DraftDirectAdminTarget | null>(() => {
    if (!validDraftAdminId || selectedConversationId || directLookupQuery.data) {
      return null;
    }
    if (stateDraftAdmin && stateDraftAdmin.id === validDraftAdminId) {
      return stateDraftAdmin;
    }
    const fetched = draftAdminDetailQuery.data;
    if (fetched && isAdminRole(fetched.role) && fetched.isActive) {
      return {
        id: fetched.id,
        fullName: fetched.fullName,
        email: fetched.email,
        avatarUrl: fetched.avatarUrl ?? null,
        isOnline: fetched.isOnline,
      };
    }
    return null;
  }, [
    validDraftAdminId,
    selectedConversationId,
    directLookupQuery.data,
    stateDraftAdmin,
    draftAdminDetailQuery.data,
  ]);

  const isLoadingDraftAdmin = Boolean(
    validDraftAdminId &&
      !selectedConversationId &&
      (directLookupQuery.isLoading ||
        (!draftDirectAdmin && draftAdminDetailQuery.isLoading)),
  );

  const createDirectMutation = useCreateAdminDirectConversationMutation();
  const sendRealtimeMutation = useSendMessageRealtimeMutation();

  const unreadSummaryQuery = useMessageUnreadSummaryQuery();
  const unreadSummary = unreadSummaryQuery.data ?? EMPTY_MESSAGE_UNREAD_SUMMARY;
  const markReadMutation = useMarkConversationReadMutation();
  const markConversationRead = markReadMutation.mutate;
  const lastAutoMarkedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      paramDraftAdminId &&
      !selectedConversationId &&
      !validDraftAdminId &&
      !isLoadingDraftAdmin
    ) {
      setMobileView('list');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('draftAdminId');
          return next;
        },
        { replace: true },
      );
      return;
    }
    if (
      validDraftAdminId &&
      !selectedConversationId &&
      !isLoadingDraftAdmin &&
      !directLookupQuery.data &&
      !draftDirectAdmin
    ) {
      setMobileView('list');
    }
  }, [
    paramDraftAdminId,
    validDraftAdminId,
    selectedConversationId,
    isLoadingDraftAdmin,
    directLookupQuery.data,
    draftDirectAdmin,
    setSearchParams,
  ]);

  useEffect(() => {
    if (!selectedConversationId || selectedConversationId.startsWith('temp-')) {
      lastAutoMarkedKeyRef.current = null;
      return;
    }
    const convKey = `SUPPORT:${selectedConversationId}`;
    const unreadCount = unreadSummary.byConversation[convKey] ?? 0;
    if (unreadCount <= 0) {
      // Do not clear the attempt key for the currently open conversation;
      // optimistic cache updates set unreadCount to 0 before stale refetches arrive.
      if (
        lastAutoMarkedKeyRef.current &&
        !lastAutoMarkedKeyRef.current.startsWith(`${convKey}:`)
      ) {
        lastAutoMarkedKeyRef.current = null;
      }
      return;
    }

    const attemptKey = `${convKey}:${unreadCount}`;
    if (lastAutoMarkedKeyRef.current === attemptKey) {
      return;
    }
    lastAutoMarkedKeyRef.current = attemptKey;

    const conversationTypeHint =
      activeConversationQuery.data?.type ??
      conversationsQuery.data?.items?.find(
        (c) => c.id === selectedConversationId,
      )?.type ??
      adminOnlyConversationsQuery.data?.items?.find(
        (c) => c.id === selectedConversationId,
      )?.type;
    markConversationRead({
      scope: 'SUPPORT',
      conversationId: selectedConversationId,
      conversationTypeHint,
    });
  }, [
    selectedConversationId,
    unreadSummary.byConversation,
    activeConversationQuery.data?.type,
    conversationsQuery.data?.items,
    adminOnlyConversationsQuery.data?.items,
    markConversationRead,
  ]);

  const seedTempAdminDirectConversation = useCallback(
    (targetAdmin: DraftDirectAdminTarget): string => {
      const tempId = `temp-admin-direct-${targetAdmin.id}-${Date.now()}`;
      const nowIso = new Date().toISOString();

      const selfSummary: SupportUserSummary | null = currentUser?.id
        ? {
            id: currentUser.id,
            fullName: currentUser.fullName ?? 'Quản trị viên',
            email: currentUser.email ?? '',
            avatarUrl: currentUser.avatarUrl ?? null,
            role: currentUser.role ?? 'ADMIN',
            isOnline: true,
          }
        : null;

      const peerSummary: SupportUserSummary = {
        id: targetAdmin.id,
        fullName: targetAdmin.fullName,
        email: targetAdmin.email ?? '',
        avatarUrl: targetAdmin.avatarUrl ?? null,
        role: 'ADMIN',
        isOnline: Boolean(targetAdmin.isOnline),
      };

      const members: SupportConversationMember[] = [
        ...(selfSummary
          ? [
              {
                id: `temp-member-self-${tempId}`,
                conversationId: tempId,
                userId: selfSummary.id,
                memberRole: 'PRIMARY_ADMIN' as const,
                joinedAt: nowIso,
                addedBy: null,
                leftAt: null,
                isActive: true,
                user: selfSummary,
              },
            ]
          : []),
        {
          id: `temp-member-peer-${tempId}`,
          conversationId: tempId,
          userId: peerSummary.id,
          memberRole: 'ADMIN_COLLABORATOR' as const,
          joinedAt: nowIso,
          addedBy: selfSummary?.id ?? null,
          leftAt: null,
          isActive: true,
          user: peerSummary,
        },
      ];

      const tempDetail: SupportConversationDetail = {
        id: tempId,
        type: 'ADMIN_DIRECT',
        subject: targetAdmin.fullName,
        avatarUrl: targetAdmin.avatarUrl ?? null,
        status: 'ACTIVE',
        clientId: null,
        relatedEntityType: null,
        relatedEntityId: null,
        createdBy: currentUser?.id ?? null,
        primaryAdminId: currentUser?.id ?? null,
        closedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        client: null,
        primaryAdmin: selfSummary,
        members,
        requestId: null,
        activeRequestCount: 0,
        totalRequestCount: 0,
        canSendMessage: true,
        isLocked: false,
        lockReason: null,
        lastMessage: null,
        histories: [],
        request: null,
        requests: [],
        mediaItems: [],
      };

      const {
        histories: _histories,
        request: _request,
        requests: _requests,
        mediaItems: _mediaItems,
        ...tempSummary
      } = tempDetail;

      void queryClient.cancelQueries({
        queryKey: supportKeys.adminConversationLists(),
      });

      const tempPrefix = `temp-admin-direct-${targetAdmin.id}-`;
      const listQueries = queryClient
        .getQueryCache()
        .findAll({ queryKey: supportKeys.adminConversationLists() });

      for (const query of listQueries) {
        const params = query.queryKey[4] as
          | { audience?: string; search?: string }
          | undefined;
        if (params?.audience === 'CLIENT') continue;
        if (params?.search && params.search.trim().length > 0) continue;
        queryClient.setQueryData<PaginatedSupportResult<SupportConversationSummary>>(
          query.queryKey,
          (old) => {
            if (!old) return old;
            return {
              ...old,
              items: [
                tempSummary,
                ...old.items.filter(
                  (item) =>
                    item.id !== tempId && !item.id.startsWith(tempPrefix),
                ),
              ],
            };
          },
        );
      }

      queryClient.setQueryData<SupportConversationDetail>(
        supportKeys.adminConversationDetail(tempId),
        tempDetail,
      );

      return tempId;
    },
    [currentUser, queryClient],
  );

  const promoteTempAdminDirectConversation = useCallback(
    (tempId: string, created: SupportConversationDetail) => {
      queryClient.setQueryData(
        supportKeys.adminConversationDetail(created.id),
        created,
      );

      const {
        histories: _histories,
        request: _request,
        requests: _requests,
        mediaItems: _mediaItems,
        ...createdSummary
      } = created;

      const peerAdminId = created.members.find(
        (m) => m.isActive && m.userId !== currentUser?.id,
      )?.userId;
      const peerTempPrefix = peerAdminId
        ? `temp-admin-direct-${peerAdminId}-`
        : null;

      const listQueries = queryClient
        .getQueryCache()
        .findAll({ queryKey: supportKeys.adminConversationLists() });

      for (const query of listQueries) {
        const params = query.queryKey[4] as
          | { audience?: string }
          | undefined;
        if (params?.audience === 'CLIENT') continue;
        queryClient.setQueryData<PaginatedSupportResult<SupportConversationSummary>>(
          query.queryKey,
          (old) => {
            if (!old) return old;
            const matchingTemp = old.items.find(
              (item) =>
                item.id === tempId ||
                (peerTempPrefix !== null && item.id.startsWith(peerTempPrefix)),
            );
            const existingReal = old.items.find(
              (item) => item.id === created.id,
            );
            const resolvedLastMessage =
              createdSummary.lastMessage ??
              existingReal?.lastMessage ??
              matchingTemp?.lastMessage ??
              null;
            const mergedSummary: SupportConversationSummary = {
              ...createdSummary,
              lastMessage: resolvedLastMessage,
              updatedAt:
                createdSummary.lastMessage || !matchingTemp?.lastMessage
                  ? createdSummary.updatedAt
                  : matchingTemp.updatedAt,
            };
            const filtered = old.items.filter(
              (item) =>
                item.id !== tempId &&
                (peerTempPrefix === null || !item.id.startsWith(peerTempPrefix)) &&
                item.id !== created.id,
            );
            return {
              ...old,
              items: [mergedSummary, ...filtered],
            };
          },
        );
      }

      queryClient.removeQueries({
        queryKey: supportKeys.adminConversationDetail(tempId),
      });

      setActiveTab('ADMIN');
      setSelectedConversationId(created.id);
      setMobileView('detail');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', 'admin');
          next.set('conversationId', created.id);
          next.delete('draftAdminId');
          return next;
        },
        { replace: true },
      );
    },
    [queryClient, setSearchParams],
  );

  const beginDraftConversation = useCallback((): DraftConversationStartResult | null => {
    if (selectedConversationId || !draftDirectAdmin) return null;
    const target = draftDirectAdmin;
    const tempId = seedTempAdminDirectConversation(target);

    setActiveTab('ADMIN');
    setSelectedConversationId(tempId);
    setMobileView('detail');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', 'admin');
        next.set('conversationId', tempId);
        next.delete('draftAdminId');
        return next;
      },
      { replace: true },
    );

    return {
      tempConversationId: tempId,
      resolveRealConversationId: async () => {
        const created = await createDirectMutation.mutateAsync({
          targetAdminId: target.id,
        });
        promoteTempAdminDirectConversation(tempId, created);
        return created.id;
      },
    };
  }, [
    createDirectMutation,
    draftDirectAdmin,
    promoteTempAdminDirectConversation,
    seedTempAdminDirectConversation,
    selectedConversationId,
    setSearchParams,
  ]);

  const handleOpenPostFromMessage = useCallback(
    (postId: string) => {
      navigate(`${ROUTES.ADMIN.POSTS}?postId=${encodeURIComponent(postId)}`);
    },
    [navigate],
  );

  const isActiveLocked = Boolean(
    activeConversationQuery.data &&
      (activeConversationQuery.data.isLocked ||
        !activeConversationQuery.data.canSendMessage),
  );

  const chat = useRealtimeConversationChat({
    scope: selectedConversationId || draftDirectAdmin ? 'SUPPORT' : null,
    conversationId: selectedConversationId,
    currentUserId: currentUser?.id ?? null,
    currentUser,
    isLocked: selectedConversationId ? isActiveLocked : false,
    isDraftMode: Boolean(draftDirectAdmin && !selectedConversationId),
    beginDraftConversation,
    onOpenPost: handleOpenPostFromMessage,
  });

  const aiChat = useAiRealtimeChat({
    enabled: isAiChannelSelected,
  });

  const forwardAdminsQuery = useAdminSupportSearchAdminsQuery(
    {
      search: debouncedForwardSearch || undefined,
      limit: 30,
    },
    { enabled: Boolean(chat.forwardingMessage) },
  );

  // Chỉ cho phép Admin chia sẻ tin nhắn tới các hội thoại Admin nội bộ (1-1 hoặc nhóm Admin), tuyệt đối không hiện Client
  const forwardTargets = useMemo<ForwardTargetConversation[]>(() => {
    const convs = adminOnlyConversationsQuery.data?.items ?? [];
    return convs
      .filter(
        (c) =>
          (c.type === 'ADMIN_DIRECT' || c.type === 'ADMIN_GROUP') &&
          !c.isLocked &&
          c.canSendMessage !== false,
      )
      .map((c) => {
        const isGroup = c.type === 'ADMIN_GROUP';
        const peerAdmin = !isGroup
          ? (c.members.find((m) => m.isActive && m.userId !== currentUser?.id)
              ?.user ?? c.primaryAdmin)
          : c.primaryAdmin;
        const title = isGroup
          ? c.subject
          : peerAdmin?.fullName || c.subject || 'Quản trị viên';
        const avatarUrl = isGroup
          ? (c.avatarUrl ?? null)
          : (peerAdmin?.avatarUrl ?? null);
        return {
          id: c.id,
          scope: 'SUPPORT' as const,
          kind: 'CONVERSATION' as const,
          title,
          subtitle: isGroup ? 'Nhóm quản trị' : 'Quản trị viên',
          avatarUrl,
        };
      });
  }, [adminOnlyConversationsQuery.data?.items, currentUser?.id]);

  const extraForwardTargets = useMemo<ForwardTargetConversation[]>(() => {
    const existingDirectAdminIds = new Set<string>();
    for (const c of adminOnlyConversationsQuery.data?.items ?? []) {
      if (c.type !== 'ADMIN_DIRECT') continue;
      const peer = c.members.find(
        (m) => m.isActive && m.userId !== currentUser?.id,
      );
      if (peer?.userId) {
        existingDirectAdminIds.add(peer.userId);
      }
    }

    return (forwardAdminsQuery.data ?? [])
      .filter(
        (admin) =>
          admin.id !== currentUser?.id && !existingDirectAdminIds.has(admin.id),
      )
      .map((admin) => ({
        id: admin.id,
        scope: 'SUPPORT' as const,
        kind: 'NEW_DIRECT_ADMIN' as const,
        targetUserId: admin.id,
        title: admin.fullName,
        subtitle: admin.email || 'Quản trị viên',
        avatarUrl: admin.avatarUrl ?? null,
        isOnline: admin.isOnline,
      }));
  }, [
    adminOnlyConversationsQuery.data?.items,
    currentUser?.id,
    forwardAdminsQuery.data,
  ]);

  // Automatically align tab if deep-linked directly by conversationId without ?tab=...
  useEffect(() => {
    const conv = activeConversationQuery.data;
    if (!conv || tabParam) return;
    const expectedTab: SupportConversationAudience =
      conv.type === 'ADMIN_DIRECT' || conv.type === 'ADMIN_GROUP'
        ? 'ADMIN'
        : 'CLIENT';
    setActiveTab(expectedTab);
  }, [activeConversationQuery.data, tabParam]);

  const pickerAdminsQuery = useAdminSupportSearchAdminsQuery(
    {
      search: debouncedPickerSearch || undefined,
      excludeConversationId:
        pickerMode === 'ADD_COLLABORATOR'
          ? (pickerConversationId ?? undefined)
          : undefined,
      limit: 30,
    },
    { enabled: Boolean(pickerMode) },
  );

  const groupAdminsQuery = useAdminSupportSearchAdminsQuery(
    {
      search: debouncedGroupAdminSearch || undefined,
      limit: 30,
    },
    { enabled: isCreateGroupModalOpen },
  );

  // Mutations
  const createGroupMutation = useCreateAdminGroupConversationMutation();
  const uploadAvatarMutation = useUploadAdminGroupAvatarMutation();
  const updateGroupSubjectMutation = useUpdateAdminGroupSubjectMutation();
  const transferOwnerMutation = useTransferAdminGroupOwnerMutation();
  const leaveGroupMutation = useLeaveAdminGroupConversationMutation();
  const dissolveGroupMutation = useDissolveAdminGroupConversationMutation();
  const addCollaboratorMutation = useAddSupportCollaboratorMutation();
  const removeCollaboratorMutation = useRemoveSupportCollaboratorMutation();

  const pickerAdmins = useMemo(() => {
    const raw = pickerAdminsQuery.data ?? [];
    if (pickerMode === 'ADMIN_DIRECT' && currentUser?.id) {
      return raw.filter((admin) => admin.id !== currentUser.id);
    }
    return raw;
  }, [pickerAdminsQuery.data, pickerMode, currentUser?.id]);

  const groupCandidateAdmins = useMemo(() => {
    const raw = groupAdminsQuery.data ?? [];
    if (currentUser?.id) {
      return raw.filter((admin) => admin.id !== currentUser.id);
    }
    return raw;
  }, [groupAdminsQuery.data, currentUser?.id]);

  // Handlers
  const handleSelectAiChannel = useCallback(() => {
    setIsAiChannelSelected(true);
    setSelectedConversationId(null);
    setIsDetailPanelOpen(false);
    setMobileView('detail');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('conversationId');
        next.delete('draftAdminId');
        next.set('channel', 'ai');
        return next;
      },
      { replace: false },
    );
  }, [setSearchParams]);

  const handlePrefetchAiChannel = useCallback(() => {
    prefetchAiChat();
  }, [prefetchAiChat]);

  const handleSelectTab = useCallback(
    (nextTab: SupportConversationAudience) => {
      setIsAiChannelSelected(false);
      setActiveTab(nextTab);
      setSelectedConversationId(null);
      setIsDetailPanelOpen(false);
      setMobileView('list');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('channel');
          next.set('tab', nextTab === 'ADMIN' ? 'admin' : 'client');
          next.delete('conversationId');
          next.delete('draftAdminId');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handlePrefetchTab = useCallback(
    (targetTab: SupportConversationAudience) => {
      void prefetchAdminConversations({
        page: 1,
        limit: ADMIN_MESSAGES_LIST_LIMIT,
        audience: targetTab,
        search: debouncedSearch || undefined,
      });
    },
    [prefetchAdminConversations, debouncedSearch],
  );

  const handleSelectConversation = useCallback(
    (conversationId: string) => {
      setIsAiChannelSelected(false);
      setSelectedConversationId(conversationId);
      setMobileView('detail');
      if (
        conversationId === selectedConversationId &&
        activeConversationQuery.isError
      ) {
        void activeConversationQuery.refetch();
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('channel');
          next.set('tab', activeTab === 'ADMIN' ? 'admin' : 'client');
          next.set('conversationId', conversationId);
          next.delete('draftAdminId');
          return next;
        },
        { replace: false },
      );
    },
    [activeTab, selectedConversationId, activeConversationQuery, setSearchParams],
  );

  const handlePrefetchConversation = useCallback(
    (conversationId: string) => {
      if (!conversationId || conversationId.startsWith('temp-')) return;
      void prefetchAdminConversationDetail(conversationId);
      void prefetchConversationMessages('SUPPORT', conversationId);
    },
    [prefetchAdminConversationDetail, prefetchConversationMessages],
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

      const buildOptimisticMessage = (targetConvId: string): ChatMessage => ({
        id: clientMessageId,
        scope: 'SUPPORT',
        conversationId: targetConvId,
        senderId: currentUser?.id ?? '',
        sender: {
          id: currentUser?.id ?? '',
          fullName: currentUser?.fullName ?? 'Quản trị viên',
          avatarUrl: currentUser?.avatarUrl ?? null,
          role: currentUser?.role ?? 'ADMIN',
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

      if (target.kind === 'NEW_DIRECT_ADMIN' && target.targetUserId) {
        const tempId = seedTempAdminDirectConversation({
          id: target.targetUserId,
          fullName: target.title,
          email: target.subtitle,
          avatarUrl: target.avatarUrl,
          isOnline: target.isOnline,
        });

        const optimisticMsg = buildOptimisticMessage(tempId);
        appendMessageToInfiniteCache(queryClient, optimisticMsg);
        syncConversationCachesOnMessage(queryClient, optimisticMsg);

        setActiveTab('ADMIN');
        setSelectedConversationId(tempId);
        setMobileView('detail');
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set('tab', 'admin');
            next.set('conversationId', tempId);
            next.delete('draftAdminId');
            return next;
          },
          { replace: false },
        );

        let resolvedId: string | null = null;
        try {
          const created = await createDirectMutation.mutateAsync({
            targetAdminId: target.targetUserId,
          });
          resolvedId = created.id;

          migrateConversationMessagesCache(
            queryClient,
            'SUPPORT',
            tempId,
            created.id,
          );
          promoteTempAdminDirectConversation(tempId, created);

          await sendRealtimeMutation.mutateAsync({
            scope: 'SUPPORT',
            conversationId: created.id,
            type: message.type,
            content: message.content?.trim() || undefined,
            attachments:
              cleanAttachments.length > 0 ? cleanAttachments : undefined,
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
            'SUPPORT',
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

      // Hội thoại Admin đã tồn tại: Render-First trước, gửi WS nền
      const optimisticMsg = buildOptimisticMessage(target.id);
      appendMessageToInfiniteCache(queryClient, optimisticMsg);
      syncConversationCachesOnMessage(queryClient, optimisticMsg);

      setActiveTab('ADMIN');
      setSelectedConversationId(target.id);
      setMobileView('detail');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', 'admin');
          next.set('conversationId', target.id);
          next.delete('draftAdminId');
          return next;
        },
        { replace: false },
      );

      try {
        await sendRealtimeMutation.mutateAsync({
          scope: 'SUPPORT',
          conversationId: target.id,
          type: message.type,
          content: message.content?.trim() || undefined,
          attachments:
            cleanAttachments.length > 0 ? cleanAttachments : undefined,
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
          'SUPPORT',
          target.id,
          clientMessageId,
          {
            deliveryStatus: 'FAILED',
            localErrorMessage: msg,
          },
        );
        toast.error(msg);
      }
    },
    [
      chat,
      createDirectMutation,
      currentUser,
      promoteTempAdminDirectConversation,
      queryClient,
      seedTempAdminDirectConversation,
      sendRealtimeMutation,
      setSearchParams,
    ],
  );

  const handleBackToList = useCallback(() => {
    setMobileView('list');
  }, []);

  const handleToggleDetailPanel = useCallback(() => {
    setIsDetailPanelOpen((prev) => !prev);
  }, []);

  const handleCloseDetailPanel = useCallback(() => {
    setIsDetailPanelOpen(false);
  }, []);

  const handleSearchChange = useCallback((value: string) => {
    setSearchQuery(value);
  }, []);

  // Picker Modal (Direct Admin / Add Collaborator)
  const handleOpenDirectAdminModal = useCallback(() => {
    setPickerMode('ADMIN_DIRECT');
    setPickerConversationId(null);
    setPickerSearchQuery('');
    setPickingAdminId(null);
  }, []);

  const handleOpenAddMemberModal = useCallback((conversationId: string) => {
    setPickerMode('ADD_COLLABORATOR');
    setPickerConversationId(conversationId);
    setPickerSearchQuery('');
    setPickingAdminId(null);
  }, []);

  const handleClosePickerModal = useCallback(() => {
    if (
      addCollaboratorMutation.isPending ||
      createDirectMutation.isPending
    ) {
      return;
    }
    setPickerMode(null);
    setPickerConversationId(null);
    setPickerSearchQuery('');
    setPickingAdminId(null);
  }, [addCollaboratorMutation.isPending, createDirectMutation.isPending]);

  const handleConfirmPickAdmin = async (admin: SupportUserSummary) => {
    if (
      !pickerMode ||
      addCollaboratorMutation.isPending ||
      createDirectMutation.isPending
    ) {
      return;
    }

    setPickingAdminId(admin.id);
    try {
      if (pickerMode === 'ADD_COLLABORATOR') {
        if (!pickerConversationId) return;
        await addCollaboratorMutation.mutateAsync({
          conversationId: pickerConversationId,
          adminId: admin.id,
        });
        toast.success(`Đã thêm ${admin.fullName} vào hội thoại.`);
        setPickerMode(null);
        setPickerConversationId(null);
        setPickerSearchQuery('');
        return;
      }

      const conversation = await createDirectMutation.mutateAsync({
        targetAdminId: admin.id,
      });
      toast.success(`Đã mở hội thoại với ${admin.fullName}.`);
      setPickerMode(null);
      setPickerConversationId(null);
      setPickerSearchQuery('');
      setSearchQuery('');
      setActiveTab('ADMIN');
      setSelectedConversationId(conversation.id);
      setMobileView('detail');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', 'admin');
          next.set('conversationId', conversation.id);
          return next;
        },
        { replace: false },
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể thực hiện thao tác với quản trị viên đã chọn.',
      );
    } finally {
      setPickingAdminId(null);
    }
  };

  // Create Admin Group Modal
  const handleOpenCreateGroupModal = useCallback(() => {
    setGroupSubject('');
    setGroupMemberIds([]);
    setGroupAdminSearch('');
    setCreateGroupError(null);
    setIsCreateGroupModalOpen(true);
  }, []);

  const handleCloseCreateGroupModal = useCallback(() => {
    if (createGroupMutation.isPending) return;
    setIsCreateGroupModalOpen(false);
    setCreateGroupError(null);
  }, [createGroupMutation.isPending]);

  const handleToggleGroupMember = useCallback((adminId: string) => {
    setGroupMemberIds((prev) =>
      prev.includes(adminId)
        ? prev.filter((id) => id !== adminId)
        : [...prev, adminId],
    );
    setCreateGroupError(null);
  }, []);

  const handleGroupSubjectChange = useCallback((value: string) => {
    setGroupSubject(value);
    setCreateGroupError(null);
  }, []);

  const handleSubmitCreateGroup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (createGroupMutation.isPending) return;

    const parsed = createAdminGroupSchema.safeParse({
      subject: groupSubject,
      memberIds: groupMemberIds,
    });
    if (!parsed.success) {
      setCreateGroupError(
        parsed.error.issues[0]?.message ?? 'Thông tin tạo nhóm không hợp lệ.',
      );
      return;
    }

    try {
      const created = await createGroupMutation.mutateAsync(parsed.data);
      toast.success(`Đã tạo nhóm quản trị "${created.subject}".`);
      setIsCreateGroupModalOpen(false);
      setSearchQuery('');
      setActiveTab('ADMIN');
      setSelectedConversationId(created.id);
      setMobileView('detail');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', 'admin');
          next.set('conversationId', created.id);
          return next;
        },
        { replace: false },
      );
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : 'Không thể tạo nhóm hội thoại quản trị.';
      setCreateGroupError(message);
      toast.error(message);
    }
  };

  // Edit Admin Group Modal (Name & Avatar)
  const handleOpenRenameGroupModal = useCallback(
    (currentSubject: string, currentAvatarUrl?: string | null) => {
      setRenameSubject(currentSubject);
      setEditGroupAvatarUrl(currentAvatarUrl ?? null);
      setPendingAvatarFile(null);
      setAvatarPreviewUrl(currentAvatarUrl ?? null);
      setRenameError(null);
      setIsRenameGroupModalOpen(true);
    },
    [],
  );

  const handleCloseRenameGroupModal = useCallback(() => {
    if (
      updateGroupSubjectMutation.isPending ||
      uploadAvatarMutation.isPending
    ) {
      return;
    }
    setIsRenameGroupModalOpen(false);
    setPendingAvatarFile(null);
    setAvatarPreviewUrl(null);
    setRenameError(null);
  }, [updateGroupSubjectMutation.isPending, uploadAvatarMutation.isPending]);

  const handleRenameSubjectChange = useCallback((value: string) => {
    setRenameSubject(value);
    setRenameError(null);
  }, []);

  const handleSelectGroupAvatarFile = useCallback((file: File | null) => {
    if (!file) return;
    if (!ALLOWED_GROUP_AVATAR_MIMES.has(file.type.toLowerCase())) {
      setRenameError(
        'Chỉ hỗ trợ tệp ảnh định dạng JPG, PNG, WEBP hoặc GIF.',
      );
      return;
    }
    if (exceedsSizeLimit(file, 'profileImageMaxSizeMb')) {
      setRenameError(`Dung lượng ảnh đại diện nhóm ${formatSizeLimitHint(getContentLimits().profileImageMaxSizeMb)}.`);
      return;
    }
    setRenameError(null);
    setPendingAvatarFile(file);
    setAvatarPreviewUrl(URL.createObjectURL(file));
  }, []);

  const handleRemoveGroupAvatar = useCallback(() => {
    setPendingAvatarFile(null);
    setEditGroupAvatarUrl(null);
    setAvatarPreviewUrl(null);
    setRenameError(null);
  }, []);

  const handleSubmitRenameGroup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (
      !selectedConversationId ||
      updateGroupSubjectMutation.isPending ||
      uploadAvatarMutation.isPending
    ) {
      return;
    }

    const parsed = updateAdminGroupSubjectSchema.safeParse({
      subject: renameSubject,
    });
    if (!parsed.success) {
      setRenameError(
        parsed.error.issues[0]?.message ?? 'Tên nhóm không hợp lệ.',
      );
      return;
    }

    try {
      let nextAvatarUrl: string | null | undefined = editGroupAvatarUrl;
      if (pendingAvatarFile) {
        const uploaded =
          await uploadAvatarMutation.mutateAsync(pendingAvatarFile);
        nextAvatarUrl = uploaded.url;
      }

      await updateGroupSubjectMutation.mutateAsync({
        conversationId: selectedConversationId,
        subject: parsed.data.subject,
        avatarUrl: nextAvatarUrl,
      });
      toast.success('Đã cập nhật thông tin nhóm quản trị.');
      setIsRenameGroupModalOpen(false);
      setPendingAvatarFile(null);
      setAvatarPreviewUrl(null);
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : 'Không thể cập nhật thông tin nhóm quản trị.';
      setRenameError(message);
      toast.error(message);
    }
  };

  // Transfer Group Ownership Modal
  const handleOpenTransferOwnerModal = useCallback(() => {
    setTransferTargetAdminId(null);
    setIsTransferOwnerModalOpen(true);
  }, []);

  const handleCloseTransferOwnerModal = useCallback(() => {
    if (transferOwnerMutation.isPending) return;
    setIsTransferOwnerModalOpen(false);
    setTransferTargetAdminId(null);
  }, [transferOwnerMutation.isPending]);

  const handleSelectTransferTarget = useCallback((adminId: string) => {
    setTransferTargetAdminId(adminId);
  }, []);

  const handleConfirmTransferOwner = async () => {
    if (
      !selectedConversationId ||
      !transferTargetAdminId ||
      transferOwnerMutation.isPending
    ) {
      return;
    }

    try {
      await transferOwnerMutation.mutateAsync({
        conversationId: selectedConversationId,
        newOwnerId: transferTargetAdminId,
      });
      toast.success('Đã trao quyền trưởng nhóm thành công.');
      setIsTransferOwnerModalOpen(false);
      setTransferTargetAdminId(null);
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể trao quyền trưởng nhóm.',
      );
    }
  };

  // Remove Member, Leave Group, Dissolve Group
  const handleRequestRemoveMember = useCallback(
    (member: SupportConversationMember) => {
      setPendingRemoveMember(member);
    },
    [],
  );

  const handleCancelRemoveMember = useCallback(() => {
    if (removeCollaboratorMutation.isPending) return;
    setPendingRemoveMember(null);
  }, [removeCollaboratorMutation.isPending]);

  const handleConfirmRemoveMember = async () => {
    if (
      !selectedConversationId ||
      !pendingRemoveMember ||
      removeCollaboratorMutation.isPending
    ) {
      return;
    }

    try {
      await removeCollaboratorMutation.mutateAsync({
        conversationId: selectedConversationId,
        adminId: pendingRemoveMember.userId,
      });
      toast.success(
        `Đã xóa ${pendingRemoveMember.user?.fullName || 'quản trị viên'} khỏi hội thoại.`,
      );
      setPendingRemoveMember(null);
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể xóa quản trị viên khỏi hội thoại.',
      );
    }
  };

  const handleOpenLeaveGroupConfirm = useCallback(() => {
    setIsLeaveGroupConfirmOpen(true);
  }, []);

  const handleCancelLeaveGroupConfirm = useCallback(() => {
    if (leaveGroupMutation.isPending) return;
    setIsLeaveGroupConfirmOpen(false);
  }, [leaveGroupMutation.isPending]);

  const handleConfirmLeaveGroup = async () => {
    if (!selectedConversationId || leaveGroupMutation.isPending) return;

    try {
      await leaveGroupMutation.mutateAsync(selectedConversationId);
      toast.success('Bạn đã rời khỏi nhóm quản trị.');
      setIsLeaveGroupConfirmOpen(false);
      setSelectedConversationId(null);
      setIsDetailPanelOpen(false);
      setMobileView('list');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('conversationId');
          return next;
        },
        { replace: true },
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể rời khỏi nhóm quản trị.',
      );
    }
  };

  const handleOpenDissolveGroupConfirm = useCallback(() => {
    setIsDissolveGroupConfirmOpen(true);
  }, []);

  const handleCancelDissolveGroupConfirm = useCallback(() => {
    if (dissolveGroupMutation.isPending) return;
    setIsDissolveGroupConfirmOpen(false);
  }, [dissolveGroupMutation.isPending]);

  const handleConfirmDissolveGroup = async () => {
    if (!selectedConversationId || dissolveGroupMutation.isPending) return;

    try {
      await dissolveGroupMutation.mutateAsync(selectedConversationId);
      toast.success('Đã xóa nhóm quản trị thành công.');
      setIsDissolveGroupConfirmOpen(false);
      setSelectedConversationId(null);
      setIsDetailPanelOpen(false);
      setMobileView('list');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('conversationId');
          return next;
        },
        { replace: true },
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể xóa nhóm quản trị.',
      );
    }
  };

  const handleOpenSupportRequest = useCallback(
    (requestId: string) => {
      navigate(`${ROUTES.ADMIN.SUPPORT}?requestId=${encodeURIComponent(requestId)}`);
    },
    [navigate],
  );

  const handleNavigateSupportPage = useCallback(() => {
    navigate(ROUTES.ADMIN.SUPPORT);
  }, [navigate]);

  const conversations = conversationsQuery.data?.items ?? [];
  const activeConversation = activeConversationQuery.data ?? null;

  const isPrimaryAdminOfActive = Boolean(
    activeConversation &&
      currentUser?.id &&
      activeConversation.primaryAdminId === currentUser.id,
  );

  const eligibleTransferMembers = useMemo(() => {
    if (!activeConversation) return [];
    return activeConversation.members.filter(
      (m) =>
        m.isActive &&
        m.memberRole !== 'CLIENT' &&
        m.userId !== currentUser?.id,
    );
  }, [activeConversation, currentUser?.id]);

  return {
    currentUserId: currentUser?.id ?? null,
    isAiChannelSelected,
    aiChat,
    activeTab,
    searchQuery,
    selectedConversationId,
    mobileView,
    isDetailPanelOpen,
    composerText: chat.composerText,
    activeMessages: chat.messages,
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
    reactionsModalMessage: chat.reactionsModalMessage,
    forwardTargets,
    extraForwardTargets,
    forwardSearch,
    isLoadingExtraForwardTargets: forwardAdminsQuery.isLoading,
    handleForwardSearchChange: setForwardSearch,
    isRecordingAudio: chat.isRecordingAudio,
    recordingDuration: chat.recordingDuration,
    recordingLevels: chat.recordingLevels,
    isSendingMessage: chat.isSendingMessage,
    lightbox: chat.lightbox,

    unreadSummary,
    conversations,
    isLoadingConversations: conversationsQuery.isLoading,
    isFetchingConversations: conversationsQuery.isFetching,
    isConversationsError: conversationsQuery.isError,
    activeConversation,
    draftDirectAdmin,
    isLoadingDraftAdmin,
    isLoadingActiveConversation: activeConversationQuery.isLoading,
    isActiveConversationError: activeConversationQuery.isError,
    isPrimaryAdminOfActive,
    eligibleTransferMembers,

    // Picker modal
    pickerMode,
    pickerSearchQuery,
    pickerAdmins,
    isSearchingPickerAdmins: pickerAdminsQuery.isLoading,
    isPickerAdminsError: pickerAdminsQuery.isError,
    pickingAdminId,
    isSubmittingPicker:
      addCollaboratorMutation.isPending || createDirectMutation.isPending,

    // Create group modal
    isCreateGroupModalOpen,
    groupSubject,
    groupMemberIds,
    groupAdminSearch,
    groupCandidateAdmins,
    isLoadingGroupAdmins: groupAdminsQuery.isLoading,
    isGroupAdminsError: groupAdminsQuery.isError,
    createGroupError,
    isCreatingGroup: createGroupMutation.isPending,

    // Edit group modal (Name + Avatar)
    isRenameGroupModalOpen,
    renameSubject,
    avatarPreviewUrl,
    renameError,
    isRenamingGroup:
      updateGroupSubjectMutation.isPending || uploadAvatarMutation.isPending,

    // Transfer group ownership modal
    isTransferOwnerModalOpen,
    transferTargetAdminId,
    isTransferringOwner: transferOwnerMutation.isPending,

    // Confirm dialogs
    pendingRemoveMember,
    isRemovingMember: removeCollaboratorMutation.isPending,
    isLeaveGroupConfirmOpen,
    isLeavingGroup: leaveGroupMutation.isPending,
    isDissolveGroupConfirmOpen,
    isDissolvingGroup: dissolveGroupMutation.isPending,

    // Handlers
    handleSelectAiChannel,
    handlePrefetchAiChannel,
    handleSelectTab,
    handlePrefetchTab,
    handleSelectConversation,
    handlePrefetchConversation,
    handleBackToList,
    handleToggleDetailPanel,
    handleCloseDetailPanel,
    handleSearchChange,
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
    handleRetryConversations: () => void conversationsQuery.refetch(),
    handleRetryActiveConversation: () => void activeConversationQuery.refetch(),
    handleOpenDirectAdminModal,
    handleOpenAddMemberModal,
    handleClosePickerModal,
    handlePickerSearchChange: (val: string) => setPickerSearchQuery(val),
    handleClearPickerSearch: () => setPickerSearchQuery(''),
    handleRetryPickerAdmins: () => void pickerAdminsQuery.refetch(),
    handleConfirmPickAdmin,
    handleOpenCreateGroupModal,
    handleCloseCreateGroupModal,
    handleGroupSubjectChange,
    handleToggleGroupMember,
    handleGroupAdminSearchChange: (val: string) => setGroupAdminSearch(val),
    handleRetryGroupAdmins: () => void groupAdminsQuery.refetch(),
    handleSubmitCreateGroup,
    handleOpenRenameGroupModal,
    handleCloseRenameGroupModal,
    handleRenameSubjectChange,
    handleSelectGroupAvatarFile,
    handleRemoveGroupAvatar,
    handleSubmitRenameGroup,
    handleOpenTransferOwnerModal,
    handleCloseTransferOwnerModal,
    handleSelectTransferTarget,
    handleConfirmTransferOwner,
    handleRequestRemoveMember,
    handleCancelRemoveMember,
    handleConfirmRemoveMember,
    handleOpenLeaveGroupConfirm,
    handleCancelLeaveGroupConfirm,
    handleConfirmLeaveGroup,
    handleOpenDissolveGroupConfirm,
    handleCancelDissolveGroupConfirm,
    handleConfirmDissolveGroup,
    handleOpenSupportRequest,
    handleNavigateSupportPage,
  };
}

export type AdminMessagesController = ReturnType<
  typeof useAdminMessagesController
>;
