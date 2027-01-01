import React, { useEffect, useRef, useState } from 'react';
import { AppImage, LoadingSpinner, useClickOutside } from '@/core';
import type { ChatMessage, MessageSharedPostPreview } from '@/features/messages';
import { ChatAudioPlayer } from './ChatAudioPlayer';
import { ChatAudioRecorderBar } from './ChatAudioRecorderBar';
import {
  ChatCloseIcon,
  ChatFileIcon,
  ChatImageIcon,
  ChatMicIcon,
  ChatPaperclipIcon,
  ChatPostLinkIcon,
  ChatSendIcon,
  ChatVideoIcon,
} from './ChatIcons';
import { formatChatFileSize } from './chatMessageHelpers';
import { ChatPostEmbedCard } from './ChatPostEmbedCard';
import { ChatPostLinkPopover } from './ChatPostLinkPopover';
import { ChatReplyPreviewBlock } from './ChatReplyPreviewBlock';

export interface PendingChatFile {
  id: string;
  file: File;
  previewUrl: string;
  mediaType: 'IMAGE' | 'VIDEO' | 'FILE';
}

export interface RecordedChatAudio {
  file: File;
  previewUrl: string;
  duration: number;
}

export interface ChatComposerBarProps {
  text: string;
  onTextChange: (value: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
  pendingFiles: PendingChatFile[];
  onPickFiles: (
    files: FileList | File[] | null,
    kind?: 'IMAGE' | 'VIDEO' | 'FILE' | 'AUTO',
  ) => void;
  onRemovePendingFile: (id: string) => void;
  recordedAudio: RecordedChatAudio | null;
  onClearRecordedAudio: () => void;
  isRecordingAudio: boolean;
  recordingDuration: number;
  recordingLevels: number[];
  onStartRecording: () => void;
  onStopRecording: () => void;
  onCancelRecording: () => void;
  pendingPost: { post: MessageSharedPostPreview; url: string } | null;
  onSelectPost: (post: MessageSharedPostPreview, rawUrl: string) => void;
  onClearPendingPost: () => void;
  replyingMessage?: ChatMessage | null;
  onCancelReply?: () => void;
  isSending?: boolean;
  isStreaming?: boolean;
  onStopStreaming?: () => void;
  showVideoButton?: boolean;
  disabled?: boolean;
  lockedPlaceholder?: string;
  placeholder?: string;
}

const MAX_TEXTAREA_HEIGHT_PX = 196; // ~9 dòng văn bản (giới hạn cứng 8-10 dòng)

export const ChatComposerBar: React.FC<ChatComposerBarProps> = ({
  text,
  onTextChange,
  onKeyDown,
  onSend,
  pendingFiles,
  onPickFiles,
  onRemovePendingFile,
  recordedAudio,
  onClearRecordedAudio,
  isRecordingAudio,
  recordingDuration,
  recordingLevels,
  onStartRecording,
  onStopRecording,
  onCancelRecording,
  pendingPost,
  onSelectPost,
  onClearPendingPost,
  replyingMessage = null,
  onCancelReply,
  isSending = false,
  isStreaming = false,
  onStopStreaming,
  showVideoButton = true,
  disabled = false,
  lockedPlaceholder = 'Hội thoại đã khóa, chỉ có thể xem lại lịch sử...',
  placeholder = 'Nhập tin nhắn... (Enter để gửi, Shift + Enter để xuống dòng)',
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const popoverContainerRef = useRef<HTMLDivElement>(null);
  const [isPostPopoverOpen, setIsPostPopoverOpen] = useState(false);

  useClickOutside(popoverContainerRef, () => {
    if (isPostPopoverOpen) setIsPostPopoverOpen(false);
  });

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT_PX);
    el.style.height = `${Math.max(40, nextHeight)}px`;
    el.style.overflowY =
      el.scrollHeight > MAX_TEXTAREA_HEIGHT_PX ? 'auto' : 'hidden';
  }, [text, isRecordingAudio]);

  useEffect(() => {
    if (disabled) {
      setIsPostPopoverOpen(false);
    }
  }, [disabled]);

  useEffect(() => {
    if (!replyingMessage || disabled || isRecordingAudio) return;
    const el = textareaRef.current;
    if (!el) return;
    window.requestAnimationFrame(() => {
      el.focus();
      const end = el.value.length;
      el.setSelectionRange(end, end);
    });
  }, [replyingMessage, disabled, isRecordingAudio]);

  const hasAttachments =
    pendingFiles.length > 0 || Boolean(recordedAudio) || Boolean(pendingPost);
  const canSend =
    !disabled &&
    !isSending &&
    !isStreaming &&
    !isRecordingAudio &&
    (text.trim().length > 0 || hasAttachments);

  const actionDisabled = disabled || isSending || isStreaming || isRecordingAudio;

  return (
    <footer className="bg-background px-3 pb-3 pt-1.5 sm:px-4 sm:pb-3.5 shrink-0">
      <div ref={popoverContainerRef} className="relative w-full">
        {/* Popover chọn/dán link bài viết */}
        <ChatPostLinkPopover
          isOpen={isPostPopoverOpen}
          onClose={() => setIsPostPopoverOpen(false)}
          onSelectPost={(post, rawUrl) => {
            onSelectPost(post, rawUrl);
            setIsPostPopoverOpen(false);
          }}
        />

        {/* Khung Input Bar thiết kế mới: khối bo tròn thống nhất không viền bao quanh thừa */}
        <div
          onDragOver={(e) => {
            if (!actionDisabled && e.dataTransfer?.types?.includes('Files')) {
              e.preventDefault();
            }
          }}
          onDrop={(e) => {
            if (actionDisabled) return;
            const dropped = e.dataTransfer?.files;
            if (dropped && dropped.length > 0) {
              e.preventDefault();
              onPickFiles(Array.from(dropped), 'AUTO');
            }
          }}
          className={`flex w-full flex-col rounded-[22px] transition-all ${
            disabled
              ? 'bg-card/75'
              : 'bg-card shadow-sm focus-within:ring-2 focus-within:ring-primary/25'
          }`}
        >
          {/* Banner đang trả lời tin nhắn (hiển thị media/bài viết rõ nét, không text thừa) */}
          {replyingMessage && (
            <div className="flex items-center justify-between gap-2.5 rounded-t-[22px] border-b border-foreground/10 bg-foreground/[0.06] px-3.5 py-2.5">
              <div className="flex min-w-0 flex-1 items-center border-l-2 border-primary pl-2.5">
                <ChatReplyPreviewBlock
                  senderName={replyingMessage.sender?.fullName ?? 'Người dùng Lyora'}
                  type={replyingMessage.type}
                  content={replyingMessage.content ?? ''}
                  attachments={replyingMessage.attachments}
                  sharedPost={replyingMessage.sharedPost ?? null}
                  variant="composer"
                />
              </div>
              {onCancelReply && (
                <button
                  type="button"
                  onClick={onCancelReply}
                  aria-label="Hủy trả lời tin nhắn"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground cursor-pointer transition-colors"
                >
                  <ChatCloseIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          {/* Vùng xem trước tệp / audio / bài viết đính kèm */}
          {hasAttachments && (
            <div className="border-b border-border/70 px-3.5 pt-3 pb-2.5 space-y-2">
              {pendingFiles.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {pendingFiles.map((item) =>
                    item.mediaType === 'FILE' ? (
                      <div
                        key={item.id}
                        className="relative flex max-w-[220px] items-center gap-2 rounded-xl border border-border bg-background px-2.5 py-2 pr-7"
                      >
                        <ChatFileIcon className="h-4 w-4 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-foreground">
                            {item.file.name}
                          </p>
                          <p className="text-[10px] text-muted">
                            {formatChatFileSize(item.file.size)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isSending}
                          onClick={() => onRemovePendingFile(item.id)}
                          aria-label={`Gỡ ${item.file.name}`}
                          className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-foreground/80 text-card hover:bg-error transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ChatCloseIcon className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <div
                        key={item.id}
                        className="relative h-16 w-16 overflow-hidden rounded-xl border border-border bg-background group"
                      >
                        {item.mediaType === 'IMAGE' ? (
                          <AppImage
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="h-full w-full object-cover rounded-none"
                          />
                        ) : (
                          <video
                            src={item.previewUrl}
                            muted
                            className="h-full w-full object-cover"
                          />
                        )}
                        <span className="absolute bottom-1 left-1 rounded bg-foreground/75 px-1 py-0.2 text-[9px] font-semibold text-card">
                          {item.mediaType === 'IMAGE' ? 'Ảnh' : 'Video'}
                        </span>
                        <button
                          type="button"
                          disabled={isSending}
                          onClick={() => onRemovePendingFile(item.id)}
                          aria-label={`Gỡ ${item.file.name}`}
                          className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-foreground/80 text-card hover:bg-error transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ChatCloseIcon className="h-3 w-3" />
                        </button>
                      </div>
                    ),
                  )}
                </div>
              )}

              {recordedAudio && (
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <ChatAudioPlayer
                      src={recordedAudio.previewUrl}
                      initialDuration={recordedAudio.duration}
                      variant="preview"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={onClearRecordedAudio}
                    aria-label="Xóa bản ghi âm vừa thu"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-background text-muted hover:text-error hover:border-error/40 transition-colors cursor-pointer"
                  >
                    <ChatCloseIcon className="h-4 w-4" />
                  </button>
                </div>
              )}

              {pendingPost && (
                <div className="relative pr-8">
                  <ChatPostEmbedCard
                    post={pendingPost.post}
                    variant="preview"
                  />
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={onClearPendingPost}
                    aria-label="Gỡ bài viết đính kèm"
                    className="absolute right-0 top-0 inline-flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card text-muted hover:text-error hover:border-error/40 transition-colors cursor-pointer"
                  >
                    <ChatCloseIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Vùng nhập liệu chính hoặc Thanh thu âm trực tiếp */}
          {isRecordingAudio ? (
            <ChatAudioRecorderBar
              durationSeconds={recordingDuration}
              levels={recordingLevels}
              onCancel={onCancelRecording}
              onStop={onStopRecording}
            />
          ) : (
            <div className="px-4 pt-2.5 pb-1">
              <textarea
                ref={textareaRef}
                rows={1}
                value={text}
                onChange={(e) => onTextChange(e.target.value)}
                onKeyDown={onKeyDown}
                onPaste={(e) => {
                  if (actionDisabled) return;
                  const pastedFiles = Array.from(e.clipboardData?.files ?? []);
                  if (pastedFiles.length > 0) {
                    e.preventDefault();
                    onPickFiles(pastedFiles, 'AUTO');
                  }
                }}
                disabled={disabled || isSending}
                placeholder={disabled ? lockedPlaceholder : placeholder}
                aria-label="Nội dung tin nhắn"
                className="w-full min-h-[40px] max-h-[196px] resize-none bg-transparent text-base md:text-sm leading-[22px] md:leading-[21px] text-foreground placeholder:text-muted focus:outline-none disabled:cursor-not-allowed disabled:text-muted/70 block"
              />
            </div>
          )}

          {/* Thanh Action Bar bên trái & 1 nút Send duy nhất bên phải */}
          <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
            <div className="flex items-center gap-1">
              {/* Input file ẩn cho Ảnh & Video (sao chép mảng trước khi reset input để giữ đủ nhiều tệp) */}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/*"
                multiple
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  e.target.value = '';
                  if (files.length > 0) {
                    onPickFiles(files, 'IMAGE');
                  }
                }}
                className="sr-only"
                tabIndex={-1}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/*"
                multiple
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  e.target.value = '';
                  if (files.length > 0) {
                    onPickFiles(files, 'VIDEO');
                  }
                }}
                className="sr-only"
                tabIndex={-1}
              />

              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip"
                multiple
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  e.target.value = '';
                  if (files.length > 0) {
                    onPickFiles(files, 'FILE');
                  }
                }}
                className="sr-only"
                tabIndex={-1}
              />

              {/* 1. Nút Gửi ảnh */}
              <button
                type="button"
                disabled={actionDisabled}
                onClick={() => imageInputRef.current?.click()}
                aria-label="Gửi hình ảnh"
                title={disabled ? 'Hội thoại đã khóa' : 'Chọn một hoặc nhiều hình ảnh'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-secondary/70 hover:text-primary transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent disabled:hover:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <ChatImageIcon className="h-[18px] w-[18px]" />
              </button>

              {/* 2. Nút Gửi video */}
              {showVideoButton && (
                <button
                  type="button"
                  disabled={actionDisabled}
                  onClick={() => videoInputRef.current?.click()}
                  aria-label="Gửi video"
                  title={disabled ? 'Hội thoại đã khóa' : 'Chọn một hoặc nhiều video'}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-secondary/70 hover:text-primary transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent disabled:hover:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <ChatVideoIcon className="h-[18px] w-[18px]" />
                </button>
              )}

              {/* 3. Nút Gửi tệp tài liệu */}
              <button
                type="button"
                disabled={actionDisabled}
                onClick={() => docInputRef.current?.click()}
                aria-label="Gửi tệp tài liệu"
                title={disabled ? 'Hội thoại đã khóa' : 'Gửi tệp tài liệu (PDF, Word, Excel, PowerPoint, TXT, ZIP)'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-secondary/70 hover:text-primary transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent disabled:hover:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <ChatPaperclipIcon className="h-[18px] w-[18px]" />
              </button>

              {/* 4. Nút Thu âm Audio */}
              <button
                type="button"
                disabled={actionDisabled}
                onClick={onStartRecording}
                aria-label="Thu âm tin nhắn thoại"
                title={disabled ? 'Hội thoại đã khóa' : 'Thu âm để gửi audio'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-secondary/70 hover:text-primary transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent disabled:hover:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <ChatMicIcon className="h-[18px] w-[18px]" />
              </button>

              {/* 4. Nút Gửi bài viết qua link */}
              <button
                type="button"
                disabled={actionDisabled}
                onClick={() => setIsPostPopoverOpen((prev) => !prev)}
                aria-expanded={isPostPopoverOpen}
                aria-label="Gửi bài viết qua đường dẫn"
                title={disabled ? 'Hội thoại đã khóa' : 'Nhập link bài viết để gửi'}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  isPostPopoverOpen
                    ? 'bg-secondary text-primary-active'
                    : 'text-muted hover:bg-secondary/70 hover:text-primary disabled:hover:bg-transparent disabled:hover:text-muted'
                }`}
              >
                <ChatPostLinkIcon className="h-[17px] w-[17px]" />
                <span className="hidden sm:inline">Bài viết</span>
              </button>
            </div>

            {/* Nút Dừng tạo (khi AI đang stream) hoặc Nút Send duy nhất */}
            {isStreaming && onStopStreaming ? (
              <button
                type="button"
                onClick={onStopStreaming}
                aria-label="Dừng tạo phản hồi"
                title="Dừng tạo phản hồi"
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-foreground px-3 text-xs font-semibold text-card shadow-xs transition-colors hover:bg-foreground/90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  className="h-3 w-3 shrink-0"
                >
                  <rect x="3" y="3" width="10" height="10" rx="2" />
                </svg>
                <span>Dừng tạo</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!canSend}
                onClick={onSend}
                aria-label="Gửi tin nhắn"
                title={disabled ? 'Hội thoại đã khóa' : 'Gửi tin nhắn'}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary shadow-xs transition-colors hover:bg-primary-hover active:bg-primary-active cursor-pointer disabled:bg-background disabled:text-muted/45 disabled:border disabled:border-border/60 disabled:shadow-none disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {isSending ? (
                  <LoadingSpinner size="sm" />
                ) : (
                  <ChatSendIcon className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
};
