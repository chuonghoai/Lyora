import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isApiError, toast, useAuthStore, useDebounce } from '@/core';
import { useMessagesCacheActions } from '@/features/messages';
import {
  createAdminGroupSchema,
  updateAdminGroupSubjectSchema,
  useAddSupportCollaboratorMutation,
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
  type SupportConversationAudience,
  type SupportConversationMember,
  type SupportUserSummary,
} from '@/features/support';
import { ROUTES } from '@/routes/paths';
import { useRealtimeConversationChat } from '@/ui/shared/useRealtimeConversationChat';
import type { AdminSupportPickerMode } from '../support/admin-support.controller';

export type AdminMessagesMobileView = 'list' | 'detail';

const ADMIN_MESSAGES_LIST_LIMIT = 50;
const MAX_GROUP_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_GROUP_AVATAR_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export function useAdminMessagesController() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);
  const { prefetchAdminConversationDetail, prefetchAdminConversations } =
    useSupportCacheActions();
  const { prefetchConversationMessages } = useMessagesCacheActions();

  const tabParam = searchParams.get('tab');
  const paramConversationId = searchParams.get('conversationId')?.trim() || null;

  const [activeTab, setActiveTab] = useState<SupportConversationAudience>(
    tabParam === 'admin' ? 'ADMIN' : 'CLIENT',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim(), 300);

  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(paramConversationId);
  const [mobileView, setMobileView] = useState<AdminMessagesMobileView>(
    paramConversationId ? 'detail' : 'list',
  );
  const [isDetailPanelOpen, setIsDetailPanelOpen] = useState(false);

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
    if (tabParam === 'admin') {
      setActiveTab('ADMIN');
    } else if (tabParam === 'client') {
      setActiveTab('CLIENT');
    }

    if (paramConversationId) {
      setSelectedConversationId(paramConversationId);
      setMobileView('detail');
    }
  }, [tabParam, paramConversationId]);

  // Queries
  const conversationsQuery = useAdminSupportConversationsQuery({
    page: 1,
    limit: ADMIN_MESSAGES_LIST_LIMIT,
    audience: activeTab,
    search: debouncedSearch || undefined,
  });

  const activeConversationQuery = useAdminSupportConversationDetailQuery(
    selectedConversationId,
    { enabled: Boolean(selectedConversationId) },
  );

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
    scope: selectedConversationId ? 'SUPPORT' : null,
    conversationId: selectedConversationId,
    currentUserId: currentUser?.id ?? null,
    isLocked: isActiveLocked,
    onOpenPost: handleOpenPostFromMessage,
  });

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
  const createDirectMutation = useCreateAdminDirectConversationMutation();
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
  const handleSelectTab = useCallback(
    (nextTab: SupportConversationAudience) => {
      setActiveTab(nextTab);
      setSelectedConversationId(null);
      setIsDetailPanelOpen(false);
      setMobileView('list');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', nextTab === 'ADMIN' ? 'admin' : 'client');
          next.delete('conversationId');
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
          next.set('tab', activeTab === 'ADMIN' ? 'admin' : 'client');
          next.set('conversationId', conversationId);
          return next;
        },
        { replace: false },
      );
    },
    [activeTab, selectedConversationId, activeConversationQuery, setSearchParams],
  );

  const handlePrefetchConversation = useCallback(
    (conversationId: string) => {
      void prefetchAdminConversationDetail(conversationId);
      void prefetchConversationMessages('SUPPORT', conversationId);
    },
    [prefetchAdminConversationDetail, prefetchConversationMessages],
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
    if (file.size > MAX_GROUP_AVATAR_BYTES) {
      setRenameError('Dung lượng ảnh đại diện nhóm tối đa 5MB.');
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
    isRecordingAudio: chat.isRecordingAudio,
    recordingDuration: chat.recordingDuration,
    recordingLevels: chat.recordingLevels,
    isSendingMessage: chat.isSendingMessage,
    lightbox: chat.lightbox,

    conversations,
    isLoadingConversations: conversationsQuery.isLoading,
    isFetchingConversations: conversationsQuery.isFetching,
    isConversationsError: conversationsQuery.isError,
    activeConversation,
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
