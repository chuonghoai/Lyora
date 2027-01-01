import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isApiError, toast, useDebounce } from '@/core';
import { useInitiatePostAppealOutreachMutation } from '@/features/support';
import {
  exceedsSizeLimit,
  getFileSizeLimitMessage,
  getPostFilesLimitMessage,
  getRemainingFileSlots,
} from '@/features/system';
import { ROUTES } from '@/routes/paths';
import {
  moderateHashtagSchema,
  useAdminHashtagsQuery,
  useFeatureAdminHashtagMutation,
  useModerateAdminHashtagMutation,
  type AdminHashtagItem,
  type AdminHashtagSort,
  type AdminHashtagStatusFilter,
  type HashtagStatus,
} from '@/features/hashtags';
import {
  createPostSchema,
  hidePostModerationSchema,
  parseAiModerationBlockError,
  postKeys,
  rejectPostAppealSchema,
  rejectPostModerationReviewSchema,
  removeModerationReasonSchema,
  suggestPostContentSchema,
  useAdminPostAppealsQuery,
  useAdminPostDetailQuery,
  useAdminPostModerationReviewsQuery,
  useAdminPostsQuery,
  useAdminPostStatisticsQuery,
  useApproveAdminPostModerationReviewMutation,
  useCreatePostMutation,
  useHideAdminPostMutation,
  useInfiniteAdminPostAppealsHistoryQuery,
  useRejectAdminPostAppealMutation,
  useRejectAdminPostModerationReviewMutation,
  useRemoveAdminCommentMutation,
  useRemoveAdminPostMutation,
  useRestoreAdminPostAppealMutation,
  useRestoreAdminPostMutation,
  useSubmitPostModerationReviewMutation,
  useSuggestPostContentMutation,
  useUploadPostMediaMutation,
  type AdminPostAppealItem,
  type AdminPostAppealStatusFilter,
  type AdminPostAuthorRoleFilter,
  type AdminPostComment,
  type AdminPostItem,
  type AdminPostMediaFilter,
  type AdminPostModerationReviewItem,
  type AdminPostModerationReviewStatusFilter,
  type AdminPostsQueryParams,
  type AdminPostStatusFilter,
  type AdminPostVisibilityFilter,
  type PostAiModerationBlockDetails,
  type PostAiModerationSeverity,
  type PostContentSuggestion,
  type PostMediaItem,
  type PostModerationReviewActionType,
  type PostSuggestionTone,
  type SuggestPostMediaContextItem,
} from '@/features/posts';
import { useQueryClient } from '@tanstack/react-query';

export type AdminPostsMainTab = 'posts' | 'appeals' | 'ai-reviews' | 'hashtags';

const ADMIN_POSTS_PAGE_SIZE = 10;
const HASHTAG_PICKER_PAGE_SIZE = 10;
const MAX_FILTER_HASHTAGS = 30;
const MAX_AI_INLINE_MEDIA_BYTES = 18 * 1024 * 1024;

function parseSelectedHashtags(
  hashtagsParam: string | null,
  singleHashtagParam: string | null,
): string[] {
  const rawParts = [
    ...(hashtagsParam ? hashtagsParam.split(',') : []),
    ...(singleHashtagParam ? [singleHashtagParam] : []),
  ];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of rawParts) {
    const cleaned = part.trim().replace(/^#+/, '').trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= MAX_FILTER_HASHTAGS) break;
  }

  return result;
}

export type ModerationModalMode = 'HIDE_POST' | 'REMOVE_POST' | null;

export interface RemoveCommentDialogState {
  postId: string;
  comment: AdminPostComment;
}

export interface AdminMediaLightboxState {
  items: PostMediaItem[];
  index: number;
}

export function useAdminPostsController() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeMainTab: AdminPostsMainTab =
    tabParam === 'appeals'
      ? 'appeals'
      : tabParam === 'ai-reviews'
        ? 'ai-reviews'
        : tabParam === 'hashtags'
          ? 'hashtags'
          : 'posts';
  const detailPostId = searchParams.get('postId')?.trim() || null;
  const isDetailModalOpen = Boolean(detailPostId);
  const focusedAiReviewId = searchParams.get('reviewId')?.trim() || null;
  const rawHashtagsParam = searchParams.get('hashtags');
  const rawSingleHashtagParam = searchParams.get('hashtag');
  const selectedHashtags = useMemo(
    () => parseSelectedHashtags(rawHashtagsParam, rawSingleHashtagParam),
    [rawHashtagsParam, rawSingleHashtagParam],
  );

  // Filter & Pagination States (Posts)
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 350);
  const [statusFilter, setStatusFilter] = useState<AdminPostStatusFilter>('ALL');
  const [visibilityFilter, setVisibilityFilter] =
    useState<AdminPostVisibilityFilter>('ALL');
  const [authorRoleFilter, setAuthorRoleFilter] =
    useState<AdminPostAuthorRoleFilter>('ALL');
  const [mediaFilter, setMediaFilter] = useState<AdminPostMediaFilter>('ALL');
  const [page, setPage] = useState(1);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  // Filter & Pagination States (Appeals)
  const [appealStatusFilter, setAppealStatusFilter] =
    useState<AdminPostAppealStatusFilter>('ALL');
  const [appealSearchQuery, setAppealSearchQuery] = useState('');
  const debouncedAppealSearch = useDebounce(appealSearchQuery, 350);
  const [appealPage, setAppealPage] = useState(1);
  const [restoreAppealTarget, setRestoreAppealTarget] =
    useState<AdminPostAppealItem | null>(null);
  const [evidenceModalTarget, setEvidenceModalTarget] =
    useState<AdminPostAppealItem | null>(null);
  const [evidenceText, setEvidenceText] = useState('');
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [appealHistoryTarget, setAppealHistoryTarget] =
    useState<AdminPostAppealItem | null>(null);
  const [initiatingOutreachAppealId, setInitiatingOutreachAppealId] =
    useState<string | null>(null);

  useEffect(() => {
    setAppealPage(1);
  }, [appealStatusFilter, debouncedAppealSearch]);

  // Filter & Pagination States (AI Reviews)
  const [aiReviewStatusFilter, setAiReviewStatusFilter] =
    useState<AdminPostModerationReviewStatusFilter>('PENDING');
  const [aiReviewSeverityFilter, setAiReviewSeverityFilter] = useState<
    'ALL' | PostAiModerationSeverity
  >('ALL');
  const [aiReviewActionFilter, setAiReviewActionFilter] = useState<
    'ALL' | PostModerationReviewActionType
  >('ALL');
  const [aiReviewSearchQuery, setAiReviewSearchQuery] = useState('');
  const debouncedAiReviewSearch = useDebounce(aiReviewSearchQuery, 350);
  const [aiReviewPage, setAiReviewPage] = useState(1);
  const [approveAiReviewTarget, setApproveAiReviewTarget] =
    useState<AdminPostModerationReviewItem | null>(null);
  const [rejectAiReviewTarget, setRejectAiReviewTarget] =
    useState<AdminPostModerationReviewItem | null>(null);
  const [rejectAiReviewReason, setRejectAiReviewReason] = useState('');
  const [rejectAiReviewError, setRejectAiReviewError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    setAiReviewPage(1);
  }, [
    aiReviewStatusFilter,
    aiReviewSeverityFilter,
    aiReviewActionFilter,
    debouncedAiReviewSearch,
  ]);

  // Filter & Pagination States (Hashtags)
  const [hashtagStatusFilter, setHashtagStatusFilter] =
    useState<AdminHashtagStatusFilter>('ALL');
  const [hashtagSearchQuery, setHashtagSearchQuery] = useState('');
  const debouncedHashtagSearch = useDebounce(hashtagSearchQuery, 350);
  const [hashtagFeaturedOnly, setHashtagFeaturedOnly] = useState(false);
  const [hashtagSort, setHashtagSort] = useState<AdminHashtagSort>('posts_desc');
  const [hashtagPage, setHashtagPage] = useState(1);
  const [moderatingHashtagTarget, setModeratingHashtagTarget] =
    useState<AdminHashtagItem | null>(null);
  const [hashtagModerationStatus, setHashtagModerationStatus] =
    useState<HashtagStatus>('ACTIVE');
  const [hashtagModerationReason, setHashtagModerationReason] = useState('');
  const [hashtagModerationError, setHashtagModerationError] = useState<
    string | null
  >(null);
  const [featuringHashtagId, setFeaturingHashtagId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    setHashtagPage(1);
  }, [
    hashtagStatusFilter,
    debouncedHashtagSearch,
    hashtagFeaturedOnly,
    hashtagSort,
  ]);

  // Hashtag Filter Picker Modal States (Posts Tab)
  const [isHashtagFilterModalOpen, setIsHashtagFilterModalOpen] =
    useState(false);
  const [hashtagPickerSearchQuery, setHashtagPickerSearchQuery] = useState('');
  const debouncedHashtagPickerSearch = useDebounce(
    hashtagPickerSearchQuery,
    300,
  );
  const [hashtagPickerPage, setHashtagPickerPage] = useState(1);
  const [draftSelectedHashtags, setDraftSelectedHashtags] = useState<string[]>(
    [],
  );

  useEffect(() => {
    setHashtagPickerPage(1);
  }, [debouncedHashtagPickerSearch]);

  // Reset về trang 1 khi thay đổi điều kiện lọc/tìm kiếm
  useEffect(() => {
    setPage(1);
  }, [
    debouncedSearch,
    statusFilter,
    visibilityFilter,
    authorRoleFilter,
    mediaFilter,
    selectedHashtags,
  ]);

  const queryParams = useMemo<AdminPostsQueryParams>(() => {
    const hasMedia =
      mediaFilter === 'WITH_MEDIA'
        ? 'true'
        : mediaFilter === 'TEXT_ONLY'
          ? 'false'
          : undefined;

    return {
      page,
      limit: ADMIN_POSTS_PAGE_SIZE,
      search: debouncedSearch.trim() || undefined,
      hashtags: selectedHashtags.length > 0 ? selectedHashtags : undefined,
      status: statusFilter === 'ALL' ? undefined : statusFilter,
      visibility: visibilityFilter === 'ALL' ? undefined : visibilityFilter,
      authorRole: authorRoleFilter === 'ALL' ? undefined : authorRoleFilter,
      hasMedia,
    };
  }, [
    page,
    debouncedSearch,
    selectedHashtags,
    statusFilter,
    visibilityFilter,
    authorRoleFilter,
    mediaFilter,
  ]);

  // Queries & Mutations
  const statsQuery = useAdminPostStatisticsQuery();
  const postsQuery = useAdminPostsQuery(queryParams);
  const appealsQuery = useAdminPostAppealsQuery(
    {
      page: appealPage,
      limit: ADMIN_POSTS_PAGE_SIZE,
      status: appealStatusFilter,
      search: debouncedAppealSearch.trim() || undefined,
    },
    { enabled: activeMainTab === 'appeals' },
  );
  const aiReviewsQuery = useAdminPostModerationReviewsQuery(
    {
      page: aiReviewPage,
      limit: ADMIN_POSTS_PAGE_SIZE,
      reviewId: focusedAiReviewId ?? undefined,
      status: focusedAiReviewId ? 'ALL' : aiReviewStatusFilter,
      severity:
        aiReviewSeverityFilter === 'ALL' ? undefined : aiReviewSeverityFilter,
      actionType:
        aiReviewActionFilter === 'ALL' ? undefined : aiReviewActionFilter,
      search: debouncedAiReviewSearch.trim() || undefined,
    },
    { enabled: activeMainTab === 'ai-reviews' },
  );
  const hashtagsQuery = useAdminHashtagsQuery(
    {
      page: hashtagPage,
      limit: ADMIN_POSTS_PAGE_SIZE,
      status: hashtagStatusFilter,
      search: debouncedHashtagSearch.trim() || undefined,
      featuredOnly: hashtagFeaturedOnly ? 'true' : undefined,
      sort: hashtagSort,
    },
    { enabled: activeMainTab === 'hashtags' },
  );
  const hashtagPickerQuery = useAdminHashtagsQuery(
    {
      page: hashtagPickerPage,
      limit: HASHTAG_PICKER_PAGE_SIZE,
      search: debouncedHashtagPickerSearch.trim() || undefined,
      sort: 'posts_desc',
    },
    { enabled: isHashtagFilterModalOpen },
  );

  const [lightbox, setLightbox] = useState<AdminMediaLightboxState | null>(null);
  const detailQuery = useAdminPostDetailQuery(detailPostId);
  const appealHistoryQuery = useInfiniteAdminPostAppealsHistoryQuery(
    appealHistoryTarget?.postId ?? null,
    10,
  );

  const hidePostMutation = useHideAdminPostMutation();
  const restorePostMutation = useRestoreAdminPostMutation();
  const removePostMutation = useRemoveAdminPostMutation();
  const removeCommentMutation = useRemoveAdminCommentMutation();
  const restoreAppealMutation = useRestoreAdminPostAppealMutation();
  const rejectAppealMutation = useRejectAdminPostAppealMutation();
  const approveAiReviewMutation = useApproveAdminPostModerationReviewMutation();
  const rejectAiReviewMutation = useRejectAdminPostModerationReviewMutation();
  const moderateHashtagMutation = useModerateAdminHashtagMutation();
  const featureHashtagMutation = useFeatureAdminHashtagMutation();
  const initiateAppealOutreachMutation = useInitiatePostAppealOutreachMutation();
  const uploadMediaMutation = useUploadPostMediaMutation();
  const createPostMutation = useCreatePostMutation({
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: postKeys.adminLists() });
      void queryClient.invalidateQueries({ queryKey: postKeys.adminStats() });
    },
  });
  const submitModerationReviewMutation =
    useSubmitPostModerationReviewMutation();
  const suggestMutation = useSuggestPostContentMutation();

  // Moderation Modal States (Hide / Remove Post)
  const [moderationMode, setModerationMode] =
    useState<ModerationModalMode>(null);
  const [lastModerationMode, setLastModerationMode] =
    useState<'HIDE_POST' | 'REMOVE_POST'>('HIDE_POST');
  const [moderationTargetPost, setModerationTargetPost] =
    useState<AdminPostItem | null>(null);
  const [moderationReason, setModerationReason] = useState('');
  const [moderationError, setModerationError] = useState<string | null>(null);
  const [restoringPostId, setRestoringPostId] = useState<string | null>(null);

  // Comment Moderation State inside Detail Modal
  const [removeCommentTarget, setRemoveCommentTarget] =
    useState<RemoveCommentDialogState | null>(null);
  const [removeCommentReason, setRemoveCommentReason] = useState('');
  const [removeCommentError, setRemoveCommentError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    setRemoveCommentTarget(null);
    setRemoveCommentReason('');
    setRemoveCommentError(null);
    setLightbox(null);
  }, [detailPostId]);
  const lastCommentCompositionEndRef = useRef<number | null>(null);
  const lastAiCompositionEndRef = useRef<number | null>(null);

  // Admin Official Post Composer Modal + AI Assistant States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [composerContent, setComposerContent] = useState('');
  const [composerMedia, setComposerMedia] = useState<PostMediaItem[]>([]);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [aiModerationBlock, setAiModerationBlock] =
    useState<PostAiModerationBlockDetails | null>(null);
  const [aiModerationNote, setAiModerationNote] = useState('');
  const composerFilesRef = useRef<Map<string, File>>(new Map());

  const [isAiPanelOpen, setIsAiPanelOpen] = useState(false);
  const [aiTopic, setAiTopic] = useState('');
  const [aiTone, setAiTone] = useState<PostSuggestionTone>('PROFESSIONAL');
  const [aiSuggestions, setAiSuggestions] = useState<PostContentSuggestion[]>(
    [],
  );
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiPreviousContent, setAiPreviousContent] = useState<string | null>(
    null,
  );

  useEffect(() => {
    const filesMap = composerFilesRef.current;
    return () => {
      filesMap.clear();
    };
  }, []);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedHashtags.length > 0 ||
    statusFilter !== 'ALL' ||
    visibilityFilter !== 'ALL' ||
    authorRoleFilter !== 'ALL' ||
    mediaFilter !== 'ALL';

  // Filter & Pagination Handlers
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  };

  const handleClearSearch = () => {
    setSearchQuery('');
  };

  const handleSelectStatusFilter = (status: AdminPostStatusFilter) => {
    setStatusFilter(status);
  };

  const handleSelectVisibilityFilter = (
    visibility: AdminPostVisibilityFilter,
  ) => {
    setVisibilityFilter(visibility);
  };

  const handleSelectAuthorRoleFilter = (role: AdminPostAuthorRoleFilter) => {
    setAuthorRoleFilter(role);
  };

  const handleSelectMediaFilter = (media: AdminPostMediaFilter) => {
    setMediaFilter(media);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setVisibilityFilter('ALL');
    setAuthorRoleFilter('ALL');
    setMediaFilter('ALL');
    setPage(1);
    if (searchParams.has('hashtag') || searchParams.has('hashtags')) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('hashtag');
          next.delete('hashtags');
          return next;
        },
        { replace: true },
      );
    }
  };

  const handleClearHashtagFilter = useCallback(() => {
    setPage(1);
    if (searchParams.has('hashtag') || searchParams.has('hashtags')) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('hashtag');
          next.delete('hashtags');
          return next;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams]);

  const handleRemoveHashtagFilter = useCallback(
    (tag: string) => {
      const targetKey = tag.trim().replace(/^#+/, '').trim().toLowerCase();
      const remaining = selectedHashtags.filter(
        (item) => item.toLowerCase() !== targetKey,
      );
      setPage(1);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('hashtag');
          if (remaining.length > 0) {
            next.set('hashtags', remaining.join(','));
          } else {
            next.delete('hashtags');
          }
          return next;
        },
        { replace: true },
      );
    },
    [selectedHashtags, setSearchParams],
  );

  const handleFilterByHashtag = useCallback(
    (tag: string) => {
      const cleaned = tag.trim().replace(/^#+/, '').trim();
      if (!cleaned) return;
      setPage(1);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('tab');
          next.delete('postId');
          next.delete('hashtag');
          next.set('hashtags', cleaned);
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handleOpenHashtagFilterModal = useCallback(() => {
    setDraftSelectedHashtags(selectedHashtags);
    setHashtagPickerSearchQuery('');
    setHashtagPickerPage(1);
    setIsHashtagFilterModalOpen(true);
  }, [selectedHashtags]);

  const handleCloseHashtagFilterModal = useCallback(() => {
    setIsHashtagFilterModalOpen(false);
  }, []);

  const handleHashtagPickerSearchChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setHashtagPickerSearchQuery(e.target.value);
  };

  const handleClearHashtagPickerSearch = () => {
    setHashtagPickerSearchQuery('');
  };

  const handleHashtagPickerPageChange = (nextPage: number) => {
    const totalPages = hashtagPickerQuery.data?.meta.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages) return;
    setHashtagPickerPage(nextPage);
  };

  const handleRetryHashtagPicker = () => {
    void hashtagPickerQuery.refetch();
  };

  const handleToggleDraftHashtag = useCallback((tagName: string) => {
    const cleaned = tagName.trim().replace(/^#+/, '').trim();
    if (!cleaned) return;
    const key = cleaned.toLowerCase();

    setDraftSelectedHashtags((prev) => {
      if (prev.some((item) => item.toLowerCase() === key)) {
        return prev.filter((item) => item.toLowerCase() !== key);
      }
      if (prev.length >= MAX_FILTER_HASHTAGS) {
        toast.error(
          `Chỉ có thể chọn tối đa ${MAX_FILTER_HASHTAGS} hashtag cùng lúc.`,
        );
        return prev;
      }
      return [...prev, cleaned];
    });
  }, []);

  const handleClearDraftHashtags = useCallback(() => {
    setDraftSelectedHashtags([]);
  }, []);

  const handleApplyHashtagFilter = useCallback(() => {
    setPage(1);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('hashtag');
        if (draftSelectedHashtags.length > 0) {
          next.set('hashtags', draftSelectedHashtags.join(','));
        } else {
          next.delete('hashtags');
        }
        return next;
      },
      { replace: false },
    );
    setIsHashtagFilterModalOpen(false);
  }, [draftSelectedHashtags, setSearchParams]);

  const handleChangePage = (nextPage: number) => {
    const totalPages = postsQuery.data?.meta.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages) return;
    setPage(nextPage);
  };

  const handleSelectMainTab = (tab: AdminPostsMainTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === 'appeals') next.set('tab', 'appeals');
        else if (tab === 'ai-reviews') next.set('tab', 'ai-reviews');
        else if (tab === 'hashtags') next.set('tab', 'hashtags');
        else next.delete('tab');
        next.delete('reviewId');
        return next;
      },
      { replace: false },
    );
  };

  const handleClearFocusedAiReview = () => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('reviewId');
        return next;
      },
      { replace: true },
    );
  };

  const handleNavigateLikesLeaderboard = () => {
    navigate(`${ROUTES.ADMIN.POST_LIKES_LEADERBOARD}?from=posts`, {
      state: { from: 'posts' },
    });
  };

  // Hashtags Tab Handlers
  const handleHashtagStatusFilterChange = (
    status: AdminHashtagStatusFilter,
  ) => {
    setHashtagStatusFilter(status);
  };

  const handleHashtagSearchChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setHashtagSearchQuery(e.target.value);
  };

  const handleClearHashtagSearch = () => {
    setHashtagSearchQuery('');
  };

  const handleToggleHashtagFeaturedOnly = () => {
    setHashtagFeaturedOnly((prev) => !prev);
  };

  const handleHashtagSortChange = (sort: AdminHashtagSort) => {
    setHashtagSort(sort);
  };

  const handleHashtagPageChange = (nextPage: number) => {
    const totalPages = hashtagsQuery.data?.meta.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages) return;
    setHashtagPage(nextPage);
  };

  const handleRetryHashtags = () => {
    void hashtagsQuery.refetch();
  };

  const handleOpenHashtagModerationModal = (item: AdminHashtagItem) => {
    setModeratingHashtagTarget(item);
    setHashtagModerationStatus(item.status);
    setHashtagModerationReason(item.moderationReason ?? '');
    setHashtagModerationError(null);
  };

  const handleCloseHashtagModerationModal = useCallback(() => {
    if (moderateHashtagMutation.isPending) return;
    setModeratingHashtagTarget(null);
    setHashtagModerationReason('');
    setHashtagModerationError(null);
  }, [moderateHashtagMutation.isPending]);

  const handleHashtagModerationStatusChange = (status: HashtagStatus) => {
    setHashtagModerationStatus(status);
    if (hashtagModerationError) setHashtagModerationError(null);
  };

  const handleHashtagModerationReasonChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>,
  ) => {
    setHashtagModerationReason(e.target.value);
    if (hashtagModerationError) setHashtagModerationError(null);
  };

  const handleConfirmHashtagModeration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moderatingHashtagTarget || moderateHashtagMutation.isPending) return;

    const trimmedReason = hashtagModerationReason.trim();
    const parsed = moderateHashtagSchema.safeParse({
      status: hashtagModerationStatus,
      reason: trimmedReason || undefined,
    });

    if (!parsed.success) {
      setHashtagModerationError(
        parsed.error.issues[0]?.message ??
          'Thông tin kiểm duyệt hashtag chưa hợp lệ',
      );
      return;
    }

    try {
      await moderateHashtagMutation.mutateAsync({
        id: moderatingHashtagTarget.id,
        status: parsed.data.status,
        reason: parsed.data.reason,
      });
      const updatedName = moderatingHashtagTarget.name;
      setModeratingHashtagTarget(null);
      setHashtagModerationReason('');
      setHashtagModerationError(null);
      toast.success(
        parsed.data.status === 'BLOCKED'
          ? `Đã cấm sử dụng hashtag #${updatedName}.`
          : parsed.data.status === 'MUTED'
            ? `Đã ẩn hashtag #${updatedName} khỏi bảng xu hướng.`
            : `Đã khôi phục hashtag #${updatedName} về trạng thái hoạt động.`,
      );
    } catch (err) {
      setHashtagModerationError(
        isApiError(err)
          ? err.message
          : 'Không thể cập nhật trạng thái hashtag lúc này.',
      );
    }
  };

  const handleToggleFeatureHashtag = async (item: AdminHashtagItem) => {
    if (item.status !== 'ACTIVE' || featuringHashtagId === item.id) return;
    setFeaturingHashtagId(item.id);
    try {
      await featureHashtagMutation.mutateAsync({
        id: item.id,
        isFeatured: !item.isFeatured,
      });
      toast.success(
        item.isFeatured
          ? `Đã bỏ ghim hashtag #${item.name}.`
          : `Đã ghim hashtag #${item.name} lên chủ đề nổi bật.`,
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể thay đổi trạng thái ghim hashtag lúc này.',
      );
    } finally {
      setFeaturingHashtagId(null);
    }
  };

  const handleAiReviewStatusFilterChange = (
    status: AdminPostModerationReviewStatusFilter,
  ) => {
    setAiReviewStatusFilter(status);
  };

  const handleAiReviewSeverityFilterChange = (
    severity: 'ALL' | PostAiModerationSeverity,
  ) => {
    setAiReviewSeverityFilter(severity);
  };

  const handleAiReviewActionFilterChange = (
    actionType: 'ALL' | PostModerationReviewActionType,
  ) => {
    setAiReviewActionFilter(actionType);
  };

  const handleAiReviewSearchChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setAiReviewSearchQuery(e.target.value);
  };

  const handleClearAiReviewSearch = () => {
    setAiReviewSearchQuery('');
  };

  const handleAiReviewPageChange = (nextPage: number) => {
    const totalPages = aiReviewsQuery.data?.meta.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages) return;
    setAiReviewPage(nextPage);
  };

  const handleRetryAiReviews = () => {
    void aiReviewsQuery.refetch();
  };

  const handleRequestApproveAiReview = (
    review: AdminPostModerationReviewItem,
  ) => {
    setApproveAiReviewTarget(review);
  };

  const handleCancelApproveAiReview = () => {
    if (approveAiReviewMutation.isPending) return;
    setApproveAiReviewTarget(null);
  };

  const handleConfirmApproveAiReview = async () => {
    if (!approveAiReviewTarget || approveAiReviewMutation.isPending) return;
    try {
      const target = approveAiReviewTarget;
      await approveAiReviewMutation.mutateAsync({ reviewId: target.id });
      setApproveAiReviewTarget(null);
      const successMsg =
        target.actionType === 'UPDATE'
          ? 'Đã duyệt và cập nhật bài viết thành công.'
          : target.actionType === 'SHARE'
            ? 'Đã duyệt và chia sẻ bài viết lên bảng tin.'
            : 'Đã duyệt và đăng bài viết lên bảng tin.';
      toast.success(successMsg);
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể duyệt bài viết lúc này, vui lòng thử lại.',
      );
    }
  };

  const handleOpenRejectAiReviewModal = (
    review: AdminPostModerationReviewItem,
  ) => {
    setRejectAiReviewTarget(review);
    setRejectAiReviewReason('');
    setRejectAiReviewError(null);
  };

  const handleCloseRejectAiReviewModal = useCallback(() => {
    if (rejectAiReviewMutation.isPending) return;
    setRejectAiReviewTarget(null);
    setRejectAiReviewReason('');
    setRejectAiReviewError(null);
  }, [rejectAiReviewMutation.isPending]);

  const handleRejectAiReviewReasonChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>,
  ) => {
    setRejectAiReviewReason(e.target.value);
    if (rejectAiReviewError) setRejectAiReviewError(null);
  };

  const handleSelectRejectAiReviewPreset = (preset: string) => {
    setRejectAiReviewReason(preset);
    if (rejectAiReviewError) setRejectAiReviewError(null);
  };

  const handleConfirmRejectAiReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectAiReviewTarget || rejectAiReviewMutation.isPending) return;

    const parsed = rejectPostModerationReviewSchema.safeParse({
      reason: rejectAiReviewReason,
    });
    if (!parsed.success) {
      setRejectAiReviewError(
        parsed.error.issues[0]?.message ?? 'Lý do từ chối chưa hợp lệ',
      );
      return;
    }

    try {
      await rejectAiReviewMutation.mutateAsync({
        reviewId: rejectAiReviewTarget.id,
        reason: parsed.data.reason,
      });
      setRejectAiReviewTarget(null);
      setRejectAiReviewReason('');
      setRejectAiReviewError(null);
      toast.success('Đã từ chối yêu cầu đăng bài viết và gửi thông báo tới tác giả.');
    } catch (err) {
      setRejectAiReviewError(
        isApiError(err) ? err.message : 'Không thể từ chối yêu cầu lúc này.',
      );
    }
  };

  const handleAppealStatusFilterChange = (status: AdminPostAppealStatusFilter) => {
    setAppealStatusFilter(status);
  };

  const handleAppealSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAppealSearchQuery(e.target.value);
  };

  const handleClearAppealSearch = () => {
    setAppealSearchQuery('');
  };

  const handleAppealPageChange = (nextPage: number) => {
    const totalPages = appealsQuery.data?.meta.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages) return;
    setAppealPage(nextPage);
  };

  const handleRetryAppeals = () => {
    void appealsQuery.refetch();
  };

  const handleRequestRestoreAppeal = (appeal: AdminPostAppealItem) => {
    // Close native Top Layer <dialog> before opening ConfirmModal so it isn't trapped inert behind it.
    setAppealHistoryTarget(null);
    setRestoreAppealTarget(appeal);
  };

  const handleCancelRestoreAppeal = () => {
    if (restoreAppealMutation.isPending) return;
    setRestoreAppealTarget(null);
  };

  const handleConfirmRestoreAppeal = async () => {
    if (!restoreAppealTarget || restoreAppealMutation.isPending) return;
    try {
      await restoreAppealMutation.mutateAsync(restoreAppealTarget.id);
      setRestoreAppealTarget(null);
      toast.success('Đã khôi phục bài viết và gửi thông báo tới thành viên.');
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể khôi phục bài viết từ khiếu nại lúc này.',
      );
    }
  };

  const handleOpenEvidenceModal = (appeal: AdminPostAppealItem) => {
    setEvidenceModalTarget(appeal);
    setEvidenceText('');
    setEvidenceError(null);
  };

  const handleOpenAppealHistoryModal = (appeal: AdminPostAppealItem) => {
    setAppealHistoryTarget(appeal);
  };

  const handleInitiateAppealOutreach = async (appeal: AdminPostAppealItem) => {
    if (initiateAppealOutreachMutation.isPending) return;
    setInitiatingOutreachAppealId(appeal.id);
    try {
      const conversation = await initiateAppealOutreachMutation.mutateAsync(
        appeal.id,
      );
      toast.success(
        `Đã mở hội thoại liên hệ với ${appeal.appellant.fullName}.`,
      );
      navigate(
        `${ROUTES.ADMIN.MESSAGES}?tab=client&conversationId=${encodeURIComponent(conversation.id)}`,
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : 'Không thể khởi tạo hội thoại liên hệ người khiếu nại lúc này.',
      );
    } finally {
      setInitiatingOutreachAppealId(null);
    }
  };

  const handleCloseAppealHistoryModal = useCallback(() => {
    setAppealHistoryTarget(null);
  }, []);

  const handleRetryAppealHistory = () => {
    void appealHistoryQuery.refetch();
  };

  const handleLoadMoreAppealHistory = useCallback(() => {
    if (
      appealHistoryQuery.hasNextPage &&
      !appealHistoryQuery.isFetchingNextPage
    ) {
      void appealHistoryQuery.fetchNextPage();
    }
  }, [appealHistoryQuery]);

  const handleCloseEvidenceModal = useCallback(() => {
    if (rejectAppealMutation.isPending) return;
    setEvidenceModalTarget(null);
    setEvidenceText('');
    setEvidenceError(null);
  }, [rejectAppealMutation.isPending]);

  const handleEvidenceTextChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>,
  ) => {
    setEvidenceText(e.target.value);
    if (evidenceError) setEvidenceError(null);
  };

  const handleConfirmRejectAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evidenceModalTarget || rejectAppealMutation.isPending) return;

    const parsed = rejectPostAppealSchema.safeParse({ evidence: evidenceText });
    if (!parsed.success) {
      setEvidenceError(
        parsed.error.issues[0]?.message ?? 'Minh chứng chưa hợp lệ',
      );
      return;
    }

    try {
      await rejectAppealMutation.mutateAsync({
        appealId: evidenceModalTarget.id,
        evidence: parsed.data.evidence,
      });
      setEvidenceModalTarget(null);
      setEvidenceText('');
      setEvidenceError(null);
      toast.success('Đã gửi minh chứng phản hồi khiếu nại tới thành viên.');
    } catch (err) {
      setEvidenceError(
        isApiError(err)
          ? err.message
          : 'Không thể gửi minh chứng lúc này.',
      );
    }
  };

  const handleRefreshAll = async () => {
    setIsManualRefreshing(true);
    try {
      const [statsRes, listRes] = await Promise.all([
        statsQuery.refetch(),
        postsQuery.refetch(),
      ]);
      if (activeMainTab === 'appeals') {
        await appealsQuery.refetch();
      } else if (activeMainTab === 'ai-reviews') {
        await aiReviewsQuery.refetch();
      } else if (activeMainTab === 'hashtags') {
        await hashtagsQuery.refetch();
      }
      if (detailPostId) {
        await detailQuery.refetch();
      }
      if (statsRes.isError || listRes.isError) {
        toast.error('Không thể làm mới đầy đủ dữ liệu bài viết.');
        return;
      }
      toast.success('Đã cập nhật dữ liệu bài viết mới nhất.');
    } catch {
      toast.error('Không thể làm mới dữ liệu lúc này.');
    } finally {
      setIsManualRefreshing(false);
    }
  };

  const handleRetryLoad = () => {
    void statsQuery.refetch();
    void postsQuery.refetch();
  };

  // Detail Modal Handlers
  const handleOpenDetail = useCallback(
    (postId: string) => {
      const normalizedId = postId.trim();
      if (!normalizedId) return;
      setRemoveCommentTarget(null);
      setRemoveCommentReason('');
      setRemoveCommentError(null);
      setLightbox(null);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('postId', normalizedId);
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handleCloseDetail = useCallback(() => {
    setRemoveCommentTarget(null);
    setRemoveCommentReason('');
    setRemoveCommentError(null);
    setLightbox(null);
    setSearchParams(
      (prev) => {
        if (!prev.has('postId')) return prev;
        const next = new URLSearchParams(prev);
        next.delete('postId');
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const handleOpenLightbox = useCallback(
    (items: PostMediaItem[], index: number) => {
      if (items.length === 0) return;
      const safeIndex = Math.max(0, Math.min(index, items.length - 1));
      setLightbox({ items, index: safeIndex });
    },
    [],
  );

  const handleCloseLightbox = useCallback(() => {
    setLightbox(null);
  }, []);

  const handlePrevLightbox = useCallback(() => {
    setLightbox((prev) => {
      if (!prev || prev.items.length <= 1) return prev;
      return {
        ...prev,
        index: (prev.index - 1 + prev.items.length) % prev.items.length,
      };
    });
  }, []);

  const handleNextLightbox = useCallback(() => {
    setLightbox((prev) => {
      if (!prev || prev.items.length <= 1) return prev;
      return {
        ...prev,
        index: (prev.index + 1) % prev.items.length,
      };
    });
  }, []);

  const handleRetryDetail = () => {
    void detailQuery.refetch();
  };

  // Hide / Restore / Remove Post Handlers
  const handleOpenHideModal = (post: AdminPostItem) => {
    setModerationTargetPost(post);
    setLastModerationMode('HIDE_POST');
    setModerationMode('HIDE_POST');
    setModerationReason(post.moderationReason ?? '');
    setModerationError(null);
  };

  const handleOpenRemoveModal = (post: AdminPostItem) => {
    setModerationTargetPost(post);
    setLastModerationMode('REMOVE_POST');
    setModerationMode('REMOVE_POST');
    setModerationReason('');
    setModerationError(null);
  };

  const handleCloseModerationModal = useCallback(() => {
    if (hidePostMutation.isPending || removePostMutation.isPending) return;
    setModerationMode(null);
    setModerationError(null);
  }, [hidePostMutation.isPending, removePostMutation.isPending]);

  const handleModerationReasonChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>,
  ) => {
    setModerationReason(e.target.value);
    if (moderationError) setModerationError(null);
  };

  const handleSelectReasonPreset = (preset: string) => {
    setModerationReason(preset);
    if (moderationError) setModerationError(null);
  };

  const handleConfirmModeration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moderationTargetPost || !moderationMode) return;

    if (moderationMode === 'HIDE_POST') {
      const parsed = hidePostModerationSchema.safeParse({
        reason: moderationReason,
      });
      if (!parsed.success) {
        setModerationError(
          parsed.error.issues[0]?.message ?? 'Lý do ẩn bài viết chưa hợp lệ',
        );
        return;
      }

      try {
        await hidePostMutation.mutateAsync({
          postId: moderationTargetPost.id,
          reason: parsed.data.reason,
        });
        toast.success('Đã ẩn bài viết vi phạm và gửi thông báo cho tác giả.');
        setModerationMode(null);
        setModerationReason('');
        setModerationError(null);
      } catch (err) {
        const msg = isApiError(err)
          ? err.message
          : 'Không thể ẩn bài viết lúc này.';
        setModerationError(msg);
      }
      return;
    }

    const parsedRemove = removeModerationReasonSchema.safeParse({
      reason: moderationReason,
    });
    if (!parsedRemove.success) {
      setModerationError(
        parsedRemove.error.issues[0]?.message ?? 'Lý do gỡ bỏ chưa hợp lệ',
      );
      return;
    }

    try {
      const targetId = moderationTargetPost.id;
      await removePostMutation.mutateAsync({
        postId: targetId,
        reason: parsedRemove.data.reason?.trim() || undefined,
      });
      if (detailPostId === targetId) {
        if (searchParams.has('postId')) {
          setSearchParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              next.delete('postId');
              return next;
            },
            { replace: true },
          );
        }
      }
      toast.success('Đã gỡ bỏ bài viết khỏi hệ thống.');
      setModerationMode(null);
      setModerationReason('');
      setModerationError(null);
    } catch (err) {
      const msg = isApiError(err)
        ? err.message
        : 'Không thể gỡ bỏ bài viết lúc này.';
      setModerationError(msg);
    }
  };

  const handleRestorePost = async (post: AdminPostItem) => {
    if (restoringPostId) return;
    setRestoringPostId(post.id);
    try {
      await restorePostMutation.mutateAsync(post.id);
      toast.success('Đã khôi phục hiển thị bài viết.');
    } catch (err) {
      const msg = isApiError(err)
        ? err.message
        : 'Không thể khôi phục bài viết lúc này.';
      toast.error(msg);
    } finally {
      setRestoringPostId(null);
    }
  };

  // Comment Moderation Handlers
  const handlePromptRemoveComment = (
    postId: string,
    comment: AdminPostComment,
  ) => {
    setRemoveCommentTarget({ postId, comment });
    setRemoveCommentReason('');
    setRemoveCommentError(null);
  };

  const handleCancelRemoveComment = () => {
    if (removeCommentMutation.isPending) return;
    setRemoveCommentTarget(null);
    setRemoveCommentReason('');
    setRemoveCommentError(null);
  };

  const handleRemoveCommentReasonChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setRemoveCommentReason(e.target.value);
    if (removeCommentError) setRemoveCommentError(null);
  };

  const handleRemoveCommentCompositionEnd = (
    e: React.CompositionEvent<HTMLInputElement>,
  ) => {
    lastCommentCompositionEndRef.current = e.nativeEvent.timeStamp;
  };

  const handleConfirmRemoveComment = async () => {
    if (!removeCommentTarget) return;
    const parsed = removeModerationReasonSchema.safeParse({
      reason: removeCommentReason,
    });
    if (!parsed.success) {
      setRemoveCommentError(
        parsed.error.issues[0]?.message ?? 'Lý do gỡ bình luận chưa hợp lệ',
      );
      return;
    }

    try {
      await removeCommentMutation.mutateAsync({
        postId: removeCommentTarget.postId,
        commentId: removeCommentTarget.comment.id,
        reason: parsed.data.reason?.trim() || undefined,
      });
      toast.success('Đã gỡ bình luận vi phạm.');
      setRemoveCommentTarget(null);
      setRemoveCommentReason('');
      setRemoveCommentError(null);
    } catch (err) {
      const msg = isApiError(err)
        ? err.message
        : 'Không thể gỡ bình luận lúc này.';
      setRemoveCommentError(msg);
    }
  };

  const handleRemoveCommentReasonKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
        return;
      }
      if (
        lastCommentCompositionEndRef.current !== null &&
        Math.abs(
          e.nativeEvent.timeStamp - lastCommentCompositionEndRef.current,
        ) < 50
      ) {
        return;
      }
      if (!removeCommentMutation.isPending) {
        void handleConfirmRemoveComment();
      }
    }
  };

  // Admin Official Post Composer & AI Assistant Handlers
  const resetComposerState = useCallback(() => {
    composerMedia.forEach((item) => {
      if (item.url.startsWith('blob:')) {
        URL.revokeObjectURL(item.url);
      }
    });
    composerFilesRef.current.clear();
    setComposerContent('');
    setComposerMedia([]);
    setComposerError(null);
    setAiModerationBlock(null);
    setAiModerationNote('');
    setIsAiPanelOpen(false);
    setAiTopic('');
    setAiTone('PROFESSIONAL');
    setAiSuggestions([]);
    setAiError(null);
    setAiPreviousContent(null);
    suggestMutation.reset();
  }, [composerMedia, suggestMutation]);

  const handleOpenCreateModal = () => {
    setComposerError(null);
    setIsCreateModalOpen(true);
  };

  const handleCloseCreateModal = useCallback(() => {
    if (
      createPostMutation.isPending ||
      uploadMediaMutation.isPending ||
      submitModerationReviewMutation.isPending
    ) {
      return;
    }
    resetComposerState();
    setIsCreateModalOpen(false);
  }, [
    createPostMutation.isPending,
    uploadMediaMutation.isPending,
    submitModerationReviewMutation.isPending,
    resetComposerState,
  ]);

  const handleComposerValueChange = (nextValue: string) => {
    setComposerContent(nextValue);
    setAiPreviousContent(null);
    if (composerError) setComposerError(null);
    if (aiModerationBlock) {
      setAiModerationBlock(null);
      setAiModerationNote('');
    }
  };

  const handleComposerContentChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>,
  ) => {
    handleComposerValueChange(e.target.value);
  };

  const handlePickComposerMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (fileList.length === 0) return;

    const validFiles = fileList.filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/'),
    );
    if (validFiles.length === 0) {
      toast.warning('Chỉ hỗ trợ đính kèm tệp hình ảnh hoặc video.');
      return;
    }

    const oversized = validFiles.find((file) =>
      exceedsSizeLimit(file, 'postMaxFileSizeMb'),
    );
    if (oversized) {
      toast.warning(getFileSizeLimitMessage(oversized.name, 'postMaxFileSizeMb'));
      return;
    }

    const remainingSlots = getRemainingFileSlots(
      'postMaxFiles',
      composerMedia.length,
    );
    if (remainingSlots <= 0) {
      toast.warning(getPostFilesLimitMessage());
      return;
    }

    const accepted = validFiles.slice(0, remainingSlots);
    const nextItems: PostMediaItem[] = accepted.map((file) => {
      const safeId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const localId = `admin-media-${safeId}`;
      composerFilesRef.current.set(localId, file);
      return {
        id: localId,
        url: URL.createObjectURL(file),
        type: file.type.startsWith('video/') ? 'VIDEO' : 'IMAGE',
        fileName: file.name,
        size: file.size,
      };
    });

    setComposerMedia((prev) => [...prev, ...nextItems]);
    if (composerError) setComposerError(null);
    if (aiModerationBlock) {
      setAiModerationBlock(null);
      setAiModerationNote('');
    }
  };

  const handleRemoveComposerMedia = (index: number) => {
    setComposerMedia((prev) => {
      const target = prev[index];
      if (target) {
        if (target.url.startsWith('blob:')) {
          URL.revokeObjectURL(target.url);
        }
        if (target.id) {
          composerFilesRef.current.delete(target.id);
        }
      }
      return prev.filter((_, idx) => idx !== index);
    });
    if (aiModerationBlock) {
      setAiModerationBlock(null);
      setAiModerationNote('');
    }
  };

  const handleToggleAiPanel = () => {
    setIsAiPanelOpen((prev) => !prev);
    setAiError(null);
  };

  const handleAiTopicChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setAiTopic(e.target.value);
    if (aiError) setAiError(null);
  };

  const handleAiTopicCompositionEnd = (
    e: React.CompositionEvent<HTMLTextAreaElement>,
  ) => {
    lastAiCompositionEndRef.current = e.nativeEvent.timeStamp;
  };

  const handleAiToneChange = (tone: PostSuggestionTone) => {
    setAiTone(tone);
    if (aiError) setAiError(null);
  };

  const handleRequestAiSuggestions = async () => {
    const rawFiles = composerMedia
      .map((item) => (item.id ? composerFilesRef.current.get(item.id) : undefined))
      .filter((f): f is File => Boolean(f));

    const selectedFiles: File[] = [];
    let totalBytes = 0;
    for (const file of rawFiles) {
      if (totalBytes + file.size <= MAX_AI_INLINE_MEDIA_BYTES) {
        totalBytes += file.size;
        selectedFiles.push(file);
      }
    }

    const mediaItems: SuggestPostMediaContextItem[] = composerMedia.map(
      (item) => ({
        type: item.type,
        ...(item.fileName?.trim() ? { fileName: item.fileName.trim() } : {}),
      }),
    );

    const parsed = suggestPostContentSchema.safeParse({
      topic: aiTopic,
      currentContent: composerContent,
      tone: aiTone,
      visibility: 'PUBLIC',
      ...(mediaItems.length > 0 ? { mediaItems } : {}),
      ...(selectedFiles.length > 0 ? { mediaFiles: selectedFiles } : {}),
    });

    if (!parsed.success) {
      setAiError(
        parsed.error.issues[0]?.message ??
          'Vui lòng nhập ý chính hoặc nội dung dự thảo để AI gợi ý',
      );
      return;
    }

    setAiError(null);
    try {
      const result = await suggestMutation.mutateAsync({
        tone: parsed.data.tone,
        visibility: parsed.data.visibility,
        ...(parsed.data.topic ? { topic: parsed.data.topic } : {}),
        ...(parsed.data.currentContent
          ? { currentContent: parsed.data.currentContent }
          : {}),
        ...(mediaItems.length > 0 ? { mediaItems } : {}),
        ...(selectedFiles.length > 0 ? { mediaFiles: selectedFiles } : {}),
      });
      setAiSuggestions(result.suggestions);
    } catch (err) {
      const msg = isApiError(err)
        ? err.message
        : err instanceof Error && err.message
          ? err.message
          : 'Không thể tạo gợi ý lúc này, vui lòng thử lại.';
      setAiError(msg);
    }
  };

  const handleAiTopicKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
        return;
      }
      if (
        lastAiCompositionEndRef.current !== null &&
        Math.abs(e.nativeEvent.timeStamp - lastAiCompositionEndRef.current) < 50
      ) {
        return;
      }
      if (!suggestMutation.isPending) {
        void handleRequestAiSuggestions();
      }
    }
  };

  const handleApplyAiSuggestion = (suggestionId: string) => {
    const target = aiSuggestions.find((item) => item.id === suggestionId);
    if (!target) return;
    setAiPreviousContent((prev) => (prev === null ? composerContent : prev));
    setComposerContent(target.content);
    if (composerError) setComposerError(null);
    if (aiModerationBlock) {
      setAiModerationBlock(null);
      setAiModerationNote('');
    }
  };

  const handleUndoAiApply = () => {
    if (aiPreviousContent === null) return;
    setComposerContent(aiPreviousContent);
    setAiPreviousContent(null);
    if (aiModerationBlock) {
      setAiModerationBlock(null);
      setAiModerationNote('');
    }
  };

  const handleDismissAiModerationBlock = () => {
    setAiModerationBlock(null);
    setAiModerationNote('');
  };

  const handleAiModerationNoteChange = (value: string) => {
    setAiModerationNote(value);
  };

  const handleSubmitBlockedPostToAdmin = async () => {
    if (!aiModerationBlock) return;
    try {
      await submitModerationReviewMutation.mutateAsync({
        reviewToken: aiModerationBlock.reviewToken,
        authorNote: aiModerationNote.trim() || undefined,
      });
      resetComposerState();
      setIsCreateModalOpen(false);
      toast.success('Đã gửi bài viết vào hàng chờ kiểm duyệt AI.');
    } catch (err) {
      const msg = isApiError(err)
        ? err.message
        : err instanceof Error && err.message
          ? err.message
          : 'Không thể gửi bài viết vào hàng chờ duyệt lúc này.';
      setComposerError(msg);
    }
  };

  const handleSubmitAdminPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposerError(null);
    setAiModerationBlock(null);

    const validation = createPostSchema.safeParse({
      content: composerContent,
      visibility: 'PUBLIC',
      media: composerMedia,
    });

    if (!validation.success) {
      setComposerError(
        validation.error.issues[0]?.message ?? 'Nội dung bài viết chưa hợp lệ',
      );
      return;
    }

    try {
      const pendingFiles = composerMedia.map((item) =>
        item.id ? composerFilesRef.current.get(item.id) : undefined,
      );
      const filesToUpload = pendingFiles.filter((file): file is File =>
        Boolean(file),
      );
      const uploadedMedia =
        filesToUpload.length > 0
          ? await uploadMediaMutation.mutateAsync(filesToUpload)
          : [];

      if (uploadedMedia.length !== filesToUpload.length) {
        throw new Error('Tải phương tiện lên chưa hoàn tất, vui lòng thử lại.');
      }

      let cursor = 0;
      const finalMedia: PostMediaItem[] = validation.data.media.map(
        (item, idx) => {
          if (!pendingFiles[idx]) return item;
          return uploadedMedia[cursor++];
        },
      );

      if (filesToUpload.length > 0) {
        validation.data.media.forEach((item, idx) => {
          if (pendingFiles[idx]) {
            if (item.url.startsWith('blob:')) {
              URL.revokeObjectURL(item.url);
            }
            if (item.id) {
              composerFilesRef.current.delete(item.id);
            }
          }
        });
        setComposerMedia(finalMedia);
      }

      await createPostMutation.mutateAsync({
        content: validation.data.content,
        visibility: validation.data.visibility,
        media: finalMedia,
      });

      resetComposerState();
      setIsCreateModalOpen(false);
      toast.success('Đã xuất bản bài viết từ Ban Quản Trị.');
    } catch (err) {
      const blockDetails = parseAiModerationBlockError(err);
      if (blockDetails) {
        setAiModerationBlock(blockDetails);
        setAiModerationNote('');
        setComposerError(null);
        return;
      }

      const msg = isApiError(err)
        ? err.message
        : err instanceof Error && err.message
          ? err.message
          : 'Không thể đăng bài viết lúc này.';
      setComposerError(msg);
    }
  };

  const posts = postsQuery.data?.items ?? [];
  const paginationMeta = postsQuery.data?.meta ?? {
    page,
    limit: ADMIN_POSTS_PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };

  const appeals = appealsQuery.data?.items ?? [];
  const appealsPaginationMeta = appealsQuery.data?.meta ?? {
    page: appealPage,
    limit: ADMIN_POSTS_PAGE_SIZE,
    totalItems: appeals.length,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };
  const appealHistoryItems = useMemo(
    () => appealHistoryQuery.data?.pages.flatMap((pageData) => pageData.items) ?? [],
    [appealHistoryQuery.data],
  );
  const appealHistoryTotalItems =
    appealHistoryQuery.data?.pages[0]?.meta.totalItems ??
    appealHistoryTarget?.totalAppealsCount ??
    appealHistoryItems.length;

  const aiReviews = aiReviewsQuery.data?.items ?? [];
  const aiReviewsPaginationMeta = aiReviewsQuery.data?.meta ?? {
    page: aiReviewPage,
    limit: ADMIN_POSTS_PAGE_SIZE,
    totalItems: aiReviews.length,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };

  const adminHashtags = hashtagsQuery.data?.items ?? [];
  const adminHashtagsPaginationMeta = hashtagsQuery.data?.meta ?? {
    page: hashtagPage,
    limit: ADMIN_POSTS_PAGE_SIZE,
    totalItems: adminHashtags.length,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };

  const isStatsInitialLoading =
    statsQuery.isLoading ||
    (statsQuery.isFetching && (!statsQuery.data || statsQuery.isError));
  const isStatsTransitioning =
    statsQuery.isFetching && !isStatsInitialLoading;

  const isPostsInitialLoading =
    postsQuery.isLoading ||
    (postsQuery.isFetching && (!postsQuery.data || postsQuery.isError));
  const isPostsTransitioning =
    postsQuery.isFetching && !isPostsInitialLoading;

  const isHashtagsInitialLoading =
    hashtagsQuery.isLoading ||
    (hashtagsQuery.isFetching &&
      (!hashtagsQuery.data || hashtagsQuery.isError));
  const isHashtagsTransitioning =
    hashtagsQuery.isFetching && !isHashtagsInitialLoading;

  const hashtagPickerItems = hashtagPickerQuery.data?.items ?? [];
  const hashtagPickerPaginationMeta = hashtagPickerQuery.data?.meta ?? {
    page: hashtagPickerPage,
    limit: HASHTAG_PICKER_PAGE_SIZE,
    totalItems: hashtagPickerItems.length,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };
  const isHashtagPickerInitialLoading =
    hashtagPickerQuery.isLoading ||
    (hashtagPickerQuery.isFetching &&
      (!hashtagPickerQuery.data || hashtagPickerQuery.isError));
  const isHashtagPickerTransitioning =
    hashtagPickerQuery.isFetching && !isHashtagPickerInitialLoading;

  return {
    // Main Tab
    activeMainTab,

    // Statistics & List Data
    stats: statsQuery.data ?? null,
    isStatsLoading: statsQuery.isLoading,
    isStatsFetching: statsQuery.isFetching,
    isStatsInitialLoading,
    isStatsTransitioning,
    isStatsError: statsQuery.isError,
    posts,
    paginationMeta,
    isPostsLoading: postsQuery.isLoading,
    isPostsFetching: postsQuery.isFetching,
    isPostsInitialLoading,
    isPostsTransitioning,
    isPostsError: postsQuery.isError,
    isManualRefreshing,

    // Appeals Tab Data
    appeals,
    appealsPaginationMeta,
    isAppealsLoading: appealsQuery.isLoading,
    isAppealsFetching: appealsQuery.isFetching,
    isAppealsError: appealsQuery.isError,
    appealStatusFilter,
    appealSearchQuery,
    restoreAppealTarget,
    isRestoringAppeal: restoreAppealMutation.isPending,
    evidenceModalTarget,
    evidenceText,
    evidenceError,
    isRejectingAppeal: rejectAppealMutation.isPending,
    appealHistoryTarget,
    initiatingOutreachAppealId,
    isInitiatingAppealOutreach: initiateAppealOutreachMutation.isPending,
    appealHistoryItems,
    appealHistoryTotalItems,
    isAppealHistoryLoading: appealHistoryQuery.isLoading,
    isAppealHistoryError: appealHistoryQuery.isError,
    hasNextAppealHistoryPage: Boolean(appealHistoryQuery.hasNextPage),
    isFetchingNextAppealHistory: appealHistoryQuery.isFetchingNextPage,
    isFetchNextAppealHistoryError: appealHistoryQuery.isFetchNextPageError,

    // AI Reviews Tab Data
    aiReviews,
    aiReviewsPaginationMeta,
    isAiReviewsLoading: aiReviewsQuery.isLoading,
    isAiReviewsFetching: aiReviewsQuery.isFetching,
    isAiReviewsError: aiReviewsQuery.isError,
    aiReviewStatusFilter,
    aiReviewSeverityFilter,
    aiReviewActionFilter,
    aiReviewSearchQuery,
    approveAiReviewTarget,
    isApprovingAiReview: approveAiReviewMutation.isPending,
    rejectAiReviewTarget,
    rejectAiReviewReason,
    rejectAiReviewError,
    isRejectingAiReview: rejectAiReviewMutation.isPending,

    // Hashtags Tab Data
    adminHashtags,
    adminHashtagsPaginationMeta,
    isHashtagsLoading: hashtagsQuery.isLoading,
    isHashtagsFetching: hashtagsQuery.isFetching,
    isHashtagsInitialLoading,
    isHashtagsTransitioning,
    isHashtagsError: hashtagsQuery.isError,
    hashtagStatusFilter,
    hashtagSearchQuery,
    hashtagFeaturedOnly,
    hashtagSort,
    moderatingHashtagTarget,
    hashtagModerationStatus,
    hashtagModerationReason,
    hashtagModerationError,
    isModeratingHashtag: moderateHashtagMutation.isPending,
    featuringHashtagId,

    // Filters
    searchQuery,
    debouncedSearch,
    selectedHashtags,
    statusFilter,
    visibilityFilter,
    authorRoleFilter,
    mediaFilter,
    hasActiveFilters,

    // Hashtag Filter Modal
    isHashtagFilterModalOpen,
    hashtagPickerSearchQuery,
    hashtagPickerItems,
    hashtagPickerPaginationMeta,
    isHashtagPickerFetching: hashtagPickerQuery.isFetching,
    isHashtagPickerInitialLoading,
    isHashtagPickerTransitioning,
    isHashtagPickerError: hashtagPickerQuery.isError,
    draftSelectedHashtags,

    // Detail Modal & Media Lightbox
    isDetailModalOpen,
    detailPostId,
    detailPost: detailQuery.data ?? null,
    isDetailLoading: detailQuery.isLoading,
    isDetailError: detailQuery.isError,
    isDetailNotFound: Boolean(
      detailPostId &&
        detailQuery.isError &&
        isApiError(detailQuery.error) &&
        detailQuery.error.statusCode === 404,
    ),
    lightbox,

    // Moderation Modal & Row States
    moderationMode,
    lastModerationMode,
    moderationTargetPost,
    moderationReason,
    moderationError,
    isModeratingPost:
      hidePostMutation.isPending || removePostMutation.isPending,
    restoringPostId,

    // Comment Moderation States
    removeCommentTarget,
    removeCommentReason,
    removeCommentError,
    isRemovingComment: removeCommentMutation.isPending,

    // Create Official Post Modal & AI Assistant States
    isCreateModalOpen,
    isComposerDirty:
      composerContent.trim().length > 0 || composerMedia.length > 0,
    composerContent,
    composerMedia,
    composerError,
    aiModerationBlock,
    aiModerationNote,
    isPublishingPost:
      createPostMutation.isPending || uploadMediaMutation.isPending,
    isSubmittingAiReview: submitModerationReviewMutation.isPending,
    isAiPanelOpen,
    aiTopic,
    aiTone,
    aiSuggestions,
    isGeneratingAi: suggestMutation.isPending,
    aiError,
    canUndoAiApply: aiPreviousContent !== null,

    // Handlers
    handleSelectMainTab,
    focusedAiReviewId,
    handleClearFocusedAiReview,
    handleSearchChange,
    handleClearSearch,
    handleSelectStatusFilter,
    handleSelectVisibilityFilter,
    handleSelectAuthorRoleFilter,
    handleSelectMediaFilter,
    handleResetFilters,
    handleClearHashtagFilter,
    handleRemoveHashtagFilter,
    handleFilterByHashtag,
    handleOpenHashtagFilterModal,
    handleCloseHashtagFilterModal,
    handleHashtagPickerSearchChange,
    handleClearHashtagPickerSearch,
    handleHashtagPickerPageChange,
    handleRetryHashtagPicker,
    handleToggleDraftHashtag,
    handleClearDraftHashtags,
    handleApplyHashtagFilter,
    handleChangePage,
    handleHashtagStatusFilterChange,
    handleHashtagSearchChange,
    handleClearHashtagSearch,
    handleToggleHashtagFeaturedOnly,
    handleHashtagSortChange,
    handleHashtagPageChange,
    handleRetryHashtags,
    handleOpenHashtagModerationModal,
    handleCloseHashtagModerationModal,
    handleHashtagModerationStatusChange,
    handleHashtagModerationReasonChange,
    handleConfirmHashtagModeration,
    handleToggleFeatureHashtag,
    handleAppealStatusFilterChange,
    handleAppealSearchChange,
    handleClearAppealSearch,
    handleAppealPageChange,
    handleRetryAppeals,
    handleRequestRestoreAppeal,
    handleCancelRestoreAppeal,
    handleConfirmRestoreAppeal,
    handleOpenEvidenceModal,
    handleCloseEvidenceModal,
    handleEvidenceTextChange,
    handleConfirmRejectAppeal,
    handleOpenAppealHistoryModal,
    handleInitiateAppealOutreach,
    handleCloseAppealHistoryModal,
    handleRetryAppealHistory,
    handleLoadMoreAppealHistory,
    handleAiReviewStatusFilterChange,
    handleAiReviewSeverityFilterChange,
    handleAiReviewActionFilterChange,
    handleAiReviewSearchChange,
    handleClearAiReviewSearch,
    handleAiReviewPageChange,
    handleRetryAiReviews,
    handleRequestApproveAiReview,
    handleCancelApproveAiReview,
    handleConfirmApproveAiReview,
    handleOpenRejectAiReviewModal,
    handleCloseRejectAiReviewModal,
    handleRejectAiReviewReasonChange,
    handleSelectRejectAiReviewPreset,
    handleConfirmRejectAiReview,
    handleRefreshAll,
    handleNavigateLikesLeaderboard,
    handleRetryLoad,
    handleOpenDetail,
    handleCloseDetail,
    handleRetryDetail,
    handleOpenLightbox,
    handleCloseLightbox,
    handlePrevLightbox,
    handleNextLightbox,
    handleOpenHideModal,
    handleOpenRemoveModal,
    handleCloseModerationModal,
    handleModerationReasonChange,
    handleSelectReasonPreset,
    handleConfirmModeration,
    handleRestorePost,
    handlePromptRemoveComment,
    handleCancelRemoveComment,
    handleRemoveCommentReasonChange,
    handleRemoveCommentCompositionEnd,
    handleRemoveCommentReasonKeyDown,
    handleConfirmRemoveComment,
    handleOpenCreateModal,
    handleCloseCreateModal,
    handleComposerContentChange,
    handleComposerValueChange,
    handlePickComposerMedia,
    handleRemoveComposerMedia,
    handleToggleAiPanel,
    handleAiTopicChange,
    handleAiTopicCompositionEnd,
    handleAiTopicKeyDown,
    handleAiToneChange,
    handleRequestAiSuggestions,
    handleApplyAiSuggestion,
    handleUndoAiApply,
    handleDismissAiModerationBlock,
    handleAiModerationNoteChange,
    handleSubmitBlockedPostToAdmin,
    handleSubmitAdminPost,
  };
}

export type AdminPostsController = ReturnType<typeof useAdminPostsController>;
