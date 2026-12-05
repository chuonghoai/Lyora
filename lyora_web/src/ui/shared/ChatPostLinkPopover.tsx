import React, { useEffect, useRef, useState } from 'react';
import { Button, useDebounce } from '@/core';
import {
  extractPostIdFromLink,
  normalizeSharedPostPath,
  usePostLinkPreviewQuery,
  type MessageSharedPostPreview,
} from '@/features/messages';
import { ChatCloseIcon, ChatPostLinkIcon } from './ChatIcons';
import { ChatPostEmbedCard } from './ChatPostEmbedCard';

export interface ChatPostLinkPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPost: (post: MessageSharedPostPreview, rawUrl: string) => void;
}

export const ChatPostLinkPopover: React.FC<ChatPostLinkPopoverProps> = ({
  isOpen,
  onClose,
  onSelectPost,
}) => {
  const [linkInput, setLinkInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const debouncedInput = useDebounce(linkInput.trim(), 250);
  const parsedPostId = extractPostIdFromLink(debouncedInput);

  const previewQuery = usePostLinkPreviewQuery(parsedPostId, {
    enabled: isOpen && Boolean(parsedPostId),
  });

  useEffect(() => {
    if (isOpen) {
      setLinkInput('');
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const hasTyped = debouncedInput.length > 0;
  const isInvalidFormat = hasTyped && !parsedPostId;
  const previewPost = previewQuery.data ?? null;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!previewPost) return;
    onSelectPost(previewPost, normalizeSharedPostPath(previewPost.id));
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-label="Gửi bài viết qua đường dẫn"
      className="absolute bottom-full left-0 right-0 z-30 mb-2.5 sm:left-2 sm:right-auto sm:w-[400px] rounded-2xl border border-border bg-card p-3.5 shadow-md space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-primary">
            <ChatPostLinkIcon className="h-4 w-4" />
          </span>
          <div>
            <h4 className="text-xs font-semibold text-foreground">
              Chia sẻ bài viết
            </h4>
            <p className="text-[11px] text-muted">
              Dán đường dẫn hoặc mã bài viết Lyora để gửi
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng khung gửi bài viết"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground cursor-pointer"
        >
          <ChatCloseIcon className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleConfirm} className="space-y-2.5">
        <input
          ref={inputRef}
          type="text"
          value={linkInput}
          onChange={(e) => setLinkInput(e.target.value)}
          placeholder="Ví dụ: /post/550e8400-e29b-41d4-a716-446655440000"
          aria-label="Đường dẫn bài viết"
          className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/30"
        />

        {isInvalidFormat && (
          <p role="alert" className="text-[11px] text-error">
            Đường dẫn chưa đúng định dạng bài viết Lyora (cần chứa mã bài viết hợp lệ).
          </p>
        )}

        {parsedPostId && previewQuery.isLoading && (
          <div className="rounded-xl border border-border bg-background/60 p-3 space-y-2 animate-pulse">
            <div className="h-3 w-1/2 rounded bg-secondary/60" />
            <div className="h-3 w-4/5 rounded bg-border/80" />
          </div>
        )}

        {parsedPostId && previewQuery.isError && (
          <p role="alert" className="text-[11px] text-error">
            Không tìm thấy bài viết hoặc bạn không có quyền xem bài viết này.
          </p>
        )}

        {previewPost && (
          <ChatPostEmbedCard post={previewPost} variant="preview" />
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose} className="h-8 px-3 text-xs">
            Hủy
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!previewPost}
            className="h-8 px-3.5 text-xs"
          >
            Đính kèm bài viết
          </Button>
        </div>
      </form>
    </div>
  );
};
