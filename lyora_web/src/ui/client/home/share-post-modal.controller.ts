import { useEffect, useState } from 'react';
import { isApiError, toast } from '@/core';
import {
  parseAiModerationBlockError,
  sharePostFeedSchema,
  useSubmitPostModerationReviewMutation,
  type Post,
  type PostAiModerationBlockDetails,
  type PostVisibility,
} from '@/features/posts';

export interface UseSharePostModalControllerOptions {
  post: Post | null;
  isSubmitting: boolean;
  onClose: () => void;
  onShareToFeed: (payload: {
    content: string;
    visibility: PostVisibility;
  }) => Promise<void> | void;
}

export function useSharePostModalController({
  post,
  isSubmitting,
  onClose,
  onShareToFeed,
}: UseSharePostModalControllerOptions) {
  const submitModerationReviewMutation = useSubmitPostModerationReviewMutation();

  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<PostVisibility>('PUBLIC');
  const [formError, setFormError] = useState<string | null>(null);
  const [isFriendsModalOpen, setIsFriendsModalOpen] = useState(false);
  const [aiModerationBlock, setAiModerationBlock] =
    useState<PostAiModerationBlockDetails | null>(null);
  const [authorNote, setAuthorNote] = useState('');

  useEffect(() => {
    setContent('');
    setVisibility('PUBLIC');
    setFormError(null);
    setIsFriendsModalOpen(false);
    setAiModerationBlock(null);
    setAuthorNote('');
  }, [post?.id]);

  const isBusy = isSubmitting || submitModerationReviewMutation.isPending;

  const targetPreview = post
    ? post.sharedPost && !post.sharedPost.isUnavailable
      ? post.sharedPost
      : {
          id: post.id,
          isUnavailable: post.moderationStatus === 'HIDDEN',
          author: post.author,
          content: post.content,
          visibility: post.visibility,
          media: post.media,
          createdAt: post.createdAt,
        }
    : null;

  const isOriginalPrivate = targetPreview?.visibility === 'PRIVATE';
  const isOriginalUnavailable = Boolean(targetPreview?.isUnavailable);
  const canRepostToFeed = Boolean(
    targetPreview && !isOriginalPrivate && !isOriginalUnavailable,
  );

  const handleContentChange = (value: string) => {
    setContent(value);
    if (formError) setFormError(null);
    if (aiModerationBlock) {
      setAiModerationBlock(null);
      setAuthorNote('');
    }
  };

  const handleVisibilityChange = (nextVisibility: PostVisibility) => {
    setVisibility(nextVisibility);
    if (aiModerationBlock) {
      setAiModerationBlock(null);
      setAuthorNote('');
    }
  };

  const handleDismissAiBlock = () => {
    setAiModerationBlock(null);
    setAuthorNote('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRepostToFeed || isBusy) return;

    const parsed = sharePostFeedSchema.safeParse({ content, visibility });
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? 'Nội dung chia sẻ không hợp lệ.',
      );
      return;
    }

    setFormError(null);
    setAiModerationBlock(null);
    try {
      await onShareToFeed({
        content: parsed.data.content,
        visibility: parsed.data.visibility,
      });
    } catch (err) {
      const blocked = parseAiModerationBlockError(err);
      if (blocked) {
        setAiModerationBlock(blocked);
        return;
      }
      const message = isApiError(err)
        ? err.message
        : err instanceof Error && err.message
          ? err.message
          : 'Không thể chia sẻ bài viết lúc này.';
      toast.error(message);
    }
  };

  const handleSubmitAiReview = async () => {
    if (!aiModerationBlock || submitModerationReviewMutation.isPending) return;

    try {
      await submitModerationReviewMutation.mutateAsync({
        reviewToken: aiModerationBlock.reviewToken,
        authorNote: authorNote.trim() || undefined,
      });
      setAiModerationBlock(null);
      setAuthorNote('');
      toast.success(
        'Đã gửi bài chia sẻ tới quản trị viên kiểm duyệt. Bạn sẽ nhận được thông báo ngay khi có kết quả.',
      );
      onClose();
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : err instanceof Error && err.message
          ? err.message
          : 'Không thể gửi bài viết cho quản trị viên lúc này.';
      toast.error(message);
    }
  };

  return {
    content,
    visibility,
    formError,
    isFriendsModalOpen,
    setIsFriendsModalOpen,
    aiModerationBlock,
    authorNote,
    setAuthorNote,
    isBusy,
    isSubmittingReview: submitModerationReviewMutation.isPending,
    targetPreview,
    isOriginalPrivate,
    isOriginalUnavailable,
    canRepostToFeed,
    handleContentChange,
    handleVisibilityChange,
    handleDismissAiBlock,
    handleSubmit,
    handleSubmitAiReview,
  };
}
