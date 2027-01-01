import React from 'react';
import { AppImage, Button } from '@/core';
import { MAX_AUDIO_RECORDING_SECONDS, type PostFeedController } from './post-feed.controller';
import {
  AtSignIcon,
  CloseIcon,
  EyeIcon,
  GlobeIcon,
  ImageIcon,
  LockIcon,
  MicIcon,
  SparklesIcon,
  StopIcon,
  UploadCloudIcon,
  UsersIcon,
  VideoIcon,
} from './ClientIcons';
import { SocialAutocompleteTextarea } from '@/ui/shared/SocialAutocompleteTextarea';
import { SocialRichText } from '@/ui/shared/SocialRichText';
import { PostAiModerationAlert } from './PostAiModerationAlert';
import { PostAiSuggestionPanel } from './PostAiSuggestionPanel';
import { PostAudioPlayer, PostMediaGallery } from './PostCardPrimitives';

export interface PostComposerProps {
  controller: PostFeedController;
}

const RECORDING_WAVE_BARS = 28;

function formatRecordingTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export const PostComposer: React.FC<PostComposerProps> = ({ controller }) => {
  const displayName = controller.profileUser?.fullName?.trim() || 'Bạn';
  const initials = displayName.charAt(0).toUpperCase();
  const visualMedia = controller.composerMedia.filter((item) => item.type !== 'AUDIO');
  const audioMedia = controller.composerMedia.filter((item) => item.type === 'AUDIO');

  return (
    <section
      aria-label="Tạo bài viết mới"
      onDragEnter={controller.handleDragEnterComposer}
      onDragOver={controller.handleDragOverComposer}
      onDragLeave={controller.handleDragLeaveComposer}
      onDrop={controller.handleDropComposerMedia}
      className={`rounded-2xl border bg-card p-4 sm:p-5 shadow-sm space-y-3 transition-colors ${
        controller.isDraggingComposerMedia
          ? 'border-primary ring-2 ring-primary/30 bg-secondary/15'
          : 'border-border'
      }`}
    >
      {controller.showDraftBanner && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/40 px-3 py-2 text-xs sm:text-sm text-foreground"
        >
          <span>Bạn có một bài viết đang soạn dở. Khôi phục để tiếp tục?</span>
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="ghost" onClick={controller.handleDiscardDraft}>
              Bỏ nháp
            </Button>
            <Button type="button" variant="secondary" onClick={controller.handleRestoreDraft}>
              Khôi phục
            </Button>
          </div>
        </div>
      )}

      {/* Top Row: Avatar + Prompt Trigger */}
      <div className="flex items-center gap-3">
        {controller.profileUser?.avatarUrl ? (
          <AppImage
            src={controller.profileUser.avatarUrl}
            alt={displayName}
            rounded
            className="h-10 w-10 shrink-0 border border-border"
          />
        ) : (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-bold text-primary-active border border-border">
            {initials}
          </span>
        )}

        {!controller.isComposerExpanded ? (
          <button
            id="lyora-post-composer-btn"
            type="button"
            onClick={controller.handleExpandComposer}
            className="w-full rounded-full border border-border bg-background px-4 py-2.5 text-left text-sm text-muted hover:bg-secondary/40 hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {controller.groupId
              ? `${displayName} ơi, viết gì đó cho nhóm ${controller.groupName ?? ''}...`
              : `${displayName} ơi, bạn đang nghĩ gì thế?`}
          </button>
        ) : (
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-foreground truncate pt-1">{displayName}</p>
              <button
                type="button"
                onClick={controller.handleCollapseComposer}
                aria-label="Thu gọn khung đăng bài"
                className="inline-flex h-10 w-10 md:h-8 md:w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>
            {controller.groupId ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-2.5 py-1 text-xs font-medium text-primary-active">
                <UsersIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Đăng vào nhóm {controller.groupName}</span>
              </div>
            ) : (
              <div className="inline-flex max-w-full flex-wrap rounded-lg border border-border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => controller.handleComposerVisibilityChange('PUBLIC')}
                  className={`inline-flex min-h-[32px] md:min-h-0 items-center gap-1 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    controller.composerVisibility === 'PUBLIC'
                      ? 'bg-card text-primary shadow-sm'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  <GlobeIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Công khai</span>
                </button>
                <button
                  type="button"
                  onClick={() => controller.handleComposerVisibilityChange('FRIENDS')}
                  className={`inline-flex min-h-[32px] md:min-h-0 items-center gap-1 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    controller.composerVisibility === 'FRIENDS'
                      ? 'bg-card text-primary shadow-sm'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  <UsersIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Bạn bè</span>
                </button>
                <button
                  type="button"
                  onClick={() => controller.handleComposerVisibilityChange('PRIVATE')}
                  className={`inline-flex min-h-[32px] md:min-h-0 items-center gap-1 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    controller.composerVisibility === 'PRIVATE'
                      ? 'bg-card text-primary shadow-sm'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  <LockIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Riêng tư</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Expanded Editor Form */}
      {controller.isComposerExpanded ? (
        <form onSubmit={controller.handleSubmitPost} className="space-y-3 pt-1">
          {controller.groupId &&
            controller.groupRequirePostApproval &&
            !controller.isGroupAdmin && (
              <div
                role="note"
                className="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-foreground"
              >
                <span className="font-semibold text-warning">Chế độ kiểm duyệt đang bật:</span>{' '}
                Bài viết của bạn sẽ được làm mờ tạm thời cho đến khi quản trị viên nhóm phê duyệt.
              </div>
            )}
          <div>
            <SocialAutocompleteTextarea
              id="lyora-post-composer-input"
              rows={3}
              value={controller.composerContent}
              mentions={controller.composerMentions}
              onValueChange={controller.handleComposerValueChange}
              enableHashtag
              enableMention
              placeholder={
                controller.groupId
                  ? `Chia sẻ suy nghĩ, câu hỏi hoặc hình ảnh với nhóm ${controller.groupName ?? ''}... (dùng #hashtag hoặc @nhắc tên)`
                  : `${displayName} ơi, hãy chia sẻ câu chuyện, cảm nghĩ hoặc hình ảnh hôm nay... (dùng #hashtag hoặc @nhắc tên)`
              }
              aria-invalid={controller.composerError ? 'true' : 'false'}
              className={`w-full resize-y rounded-xl border bg-background/50 p-3.5 text-base md:text-sm text-foreground placeholder:text-muted focus:bg-card focus:outline-none focus:ring-2 transition-colors ${
                controller.composerError
                  ? 'border-error focus:border-error focus:ring-error/25'
                  : 'border-border focus:border-primary focus:ring-primary/40'
              }`}
            />
            {controller.composerError && (
              <p role="alert" className="mt-1 text-xs text-error">
                {controller.composerError}
              </p>
            )}
          </div>

          {controller.composerAiModerationBlock && (
            <PostAiModerationAlert
              blockDetails={controller.composerAiModerationBlock}
              authorNote={controller.composerAuthorNote}
              isSubmittingReview={controller.isSubmittingComposerAiReview}
              onAuthorNoteChange={controller.handleComposerAuthorNoteChange}
              onDismiss={controller.handleDismissComposerAiBlock}
              onSubmitToAdmin={() => void controller.handleSubmitComposerAiReview()}
            />
          )}

          {/* Drag & Drop / Tap-to-pick Local Media Zone */}
          <label
            className={`block cursor-pointer rounded-xl border-2 border-dashed px-4 py-4 text-center transition-colors focus-within:ring-2 focus-within:ring-primary/40 ${
              controller.isDraggingComposerMedia
                ? 'border-primary bg-secondary/40 text-primary-active'
                : 'border-border bg-background/60 text-muted hover:border-secondary-strong'
            }`}
          >
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={(e) => controller.handlePickLocalMedia(e)}
              className="sr-only"
            />
            <div className="flex flex-col items-center justify-center gap-1.5">
              <span
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full border ${
                  controller.isDraggingComposerMedia
                    ? 'border-primary bg-card text-primary'
                    : 'border-border bg-card text-muted'
                }`}
              >
                <UploadCloudIcon className="w-5 h-5" />
              </span>
              <p className="text-xs sm:text-sm font-semibold text-foreground">
                {controller.isDraggingComposerMedia ? (
                  'Thả ảnh hoặc video tại đây để đính kèm'
                ) : (
                  <>
                    <span className="sm:hidden">Chạm để chọn ảnh hoặc video</span>
                    <span className="hidden sm:inline">Kéo thả ảnh hoặc video từ máy tính vào đây</span>
                  </>
                )}
              </p>
              <p className="text-[11px] text-muted">
                Tối đa 8 ảnh, video hoặc bản ghi âm, hoặc chọn nhanh nút Ảnh / Video / Ghi âm bên dưới
              </p>
            </div>
          </label>

          {/* Media Preview Strip */}
          {visualMedia.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {controller.composerMedia.map((item, idx) =>
                item.type === 'AUDIO' ? null : (
                  <div
                    key={item.id ?? `${item.url}-${idx}`}
                    className="relative aspect-square rounded-xl border border-border bg-foreground overflow-hidden group"
                  >
                    {item.type === 'IMAGE' ? (
                      <AppImage
                        src={item.url}
                        alt={item.alt || 'Ảnh đính kèm'}
                        objectFit="contain"
                        className="h-full w-full rounded-none object-contain"
                      />
                    ) : (
                      <video
                        src={item.url}
                        className="h-full w-full object-contain bg-foreground"
                        muted
                      />
                    )}
                    <span className="absolute left-1.5 bottom-1.5 rounded-md bg-foreground/75 px-1.5 py-0.5 text-[10px] font-semibold text-card">
                      {item.type === 'IMAGE' ? 'Ảnh' : 'Video'}
                    </span>
                    <button
                      type="button"
                      onClick={() => controller.handleRemoveMedia(idx)}
                      aria-label="Gỡ phương tiện"
                      className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-foreground/75 text-card hover:bg-error transition-colors cursor-pointer"
                    >
                      <CloseIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ),
              )}
            </div>
          )}

          {/* Voice Recorder Bar */}
          {controller.isRecordingAudio && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-3 rounded-xl border border-border bg-secondary/40 px-3 py-2.5 text-foreground"
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-error animate-pulse" aria-hidden="true" />
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {formatRecordingTime(controller.audioRecordingDuration)}
                <span className="font-normal text-muted">
                  {' '}
                  / {formatRecordingTime(MAX_AUDIO_RECORDING_SECONDS)}
                </span>
              </span>
              <div className="flex h-8 flex-1 items-center gap-[3px]" aria-hidden="true">
                {Array.from({ length: RECORDING_WAVE_BARS }, (_, idx) => (
                  <span
                    key={idx}
                    style={{
                      height: `${25 + ((idx * 37) % 70)}%`,
                      animationDelay: `${(idx % 7) * 90}ms`,
                    }}
                    className="w-[3px] flex-1 rounded-full bg-primary/70 animate-pulse"
                  />
                ))}
              </div>
              <Button type="button" variant="ghost" onClick={controller.cancelAudioRecording}>
                Hủy
              </Button>
              <Button type="button" variant="primary" onClick={controller.stopAudioRecording}>
                <StopIcon className="mr-1.5 w-3.5 h-3.5" />
                Dừng
              </Button>
            </div>
          )}

          {/* Bản ghi âm đã thu */}
          {audioMedia.map((item) => {
            const index = controller.composerMedia.findIndex((media) => media.id === item.id);
            return (
              <div key={item.id} className="flex items-center gap-2">
                <PostAudioPlayer item={item} className="flex-1" />
                <button
                  type="button"
                  onClick={() => controller.handleRemoveMedia(index)}
                  aria-label="Xóa bản ghi âm"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-background hover:text-error transition-colors cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>
            );
          })}

          {/* Gắn thẻ bạn bè */}
          {controller.composerTaggedUsers.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {controller.composerTaggedUsers.map((user) => (
                <span
                  key={user.id}
                  className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-primary-active"
                >
                  @{user.fullName}
                  <button
                    type="button"
                    onClick={() => controller.handleRemoveTaggedUser(user.id)}
                    aria-label={`Bỏ gắn thẻ ${user.fullName}`}
                    className="inline-flex cursor-pointer text-muted hover:text-error"
                  >
                    <CloseIcon className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {controller.isMentionPickerOpen && (
            <div
              role="listbox"
              aria-label="Chọn bạn bè để gắn thẻ"
              className="max-h-44 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-sm"
            >
              {controller.friends.length === 0 ? (
                <p className="px-3 py-2 text-xs text-muted">Chưa có bạn bè để gắn thẻ.</p>
              ) : (
                controller.friends.map((friend) => {
                  const isTagged = controller.composerTaggedUsers.some((user) => user.id === friend.id);
                  return (
                    <button
                      key={friend.id}
                      type="button"
                      role="option"
                      aria-selected={isTagged}
                      onClick={() => controller.handleToggleTaggedUser(friend)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors cursor-pointer hover:bg-background ${
                        isTagged ? 'text-primary font-semibold' : 'text-foreground'
                      }`}
                    >
                      <span>{friend.fullName}</span>
                      {isTagged && <span className="text-xs">Đã gắn thẻ</span>}
                    </button>
                  );
                })
              )}
            </div>
          )}

          <PostAiSuggestionPanel controller={controller} />

          {/* In-Feed Live Preview */}
          {controller.isComposerPreviewOpen && (
            <div className="rounded-xl border border-dashed border-border bg-background/60 p-3 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Xem trước trên bảng tin
              </p>
              <article className="rounded-xl border border-border bg-card p-3 sm:p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active border border-border">
                    {initials}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{displayName}</p>
                    <p className="text-[11px] text-muted">Vừa xong</p>
                  </div>
                </div>
                {controller.composerContent.trim() ? (
                  <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                    <SocialRichText
                      content={controller.composerContent}
                      mentions={controller.composerMentions.map((m) => ({
                        ...m,
                        fullName: m.displayName,
                      }))}
                    />
                  </p>
                ) : (
                  <p className="text-sm text-muted">Nội dung bài viết sẽ hiển thị tại đây.</p>
                )}
                <PostMediaGallery
                  media={controller.composerMedia}
                  onOpenLightbox={controller.handleOpenLightbox}
                />
              </article>
            </div>
          )}

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
            <div className="flex flex-wrap items-center gap-1.5">
              <label className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium text-foreground hover:bg-background transition-colors cursor-pointer">
                <ImageIcon className="w-4 h-4 text-success" />
                <span>Ảnh</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => controller.handlePickLocalMedia(e, 'IMAGE')}
                  className="sr-only"
                />
              </label>

              <label className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium text-foreground hover:bg-background transition-colors cursor-pointer">
                <VideoIcon className="w-4 h-4 text-primary" />
                <span>Video</span>
                <input
                  type="file"
                  accept="video/*"
                  multiple
                  onChange={(e) => controller.handlePickLocalMedia(e, 'VIDEO')}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={controller.startAudioRecording}
                disabled={controller.isRecordingAudio}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium text-foreground hover:bg-background transition-colors cursor-pointer disabled:cursor-not-allowed disabled:text-muted/60"
              >
                <MicIcon className="w-4 h-4 text-primary" />
                <span>Ghi âm</span>
              </button>

              <button
                type="button"
                onClick={controller.handleToggleMentionPicker}
                aria-pressed={controller.isMentionPickerOpen}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer hover:bg-background ${
                  controller.isMentionPickerOpen ? 'text-primary' : 'text-foreground'
                }`}
              >
                <AtSignIcon className="w-4 h-4 text-info" />
                <span>Gắn thẻ</span>
              </button>

              <button
                type="button"
                onClick={controller.handleToggleComposerPreview}
                aria-pressed={controller.isComposerPreviewOpen}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer hover:bg-background ${
                  controller.isComposerPreviewOpen ? 'text-primary' : 'text-foreground'
                }`}
              >
                <EyeIcon className="w-4 h-4 text-muted" />
                <span>Xem trước</span>
              </button>

              <button
                type="button"
                onClick={controller.handleToggleAiPanel}
                aria-pressed={controller.isAiPanelOpen}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  controller.isAiPanelOpen ? 'bg-secondary text-primary-active' : 'text-foreground'
                }`}
              >
                <SparklesIcon className="w-4 h-4 text-primary" />
                <span>Gợi ý AI</span>
              </button>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <Button
                type="button"
                variant="ghost"
                onClick={controller.handleCollapseComposer}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant="primary"
                isLoading={controller.isCreatingPost}
                disabled={controller.isRecordingAudio}
              >
                Đăng bài
              </Button>
            </div>
          </div>
        </form>
      ) : (
        /* Compact Shortcut Row */
        <div className="grid grid-cols-4 gap-1 pt-2 border-t border-border">
          <label
            aria-label="Đính kèm ảnh"
            className="inline-flex min-h-[40px] items-center justify-center gap-1 sm:gap-2 rounded-xl px-1 py-2 text-[11px] sm:text-sm font-medium whitespace-nowrap text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 shrink-0 text-success" />
            <span>Ảnh</span>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => controller.handlePickLocalMedia(e, 'IMAGE')}
              className="sr-only"
            />
          </label>

          <label
            aria-label="Đính kèm video"
            className="inline-flex min-h-[40px] items-center justify-center gap-1 sm:gap-2 rounded-xl px-1 py-2 text-[11px] sm:text-sm font-medium whitespace-nowrap text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer"
          >
            <VideoIcon className="w-4 h-4 shrink-0 text-primary" />
            <span>Video</span>
            <input
              type="file"
              accept="video/*"
              multiple
              onChange={(e) => controller.handlePickLocalMedia(e, 'VIDEO')}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={controller.startAudioRecording}
            aria-label="Ghi âm giọng nói"
            className="inline-flex min-h-[40px] items-center justify-center gap-1 sm:gap-2 rounded-xl px-1 py-2 text-[11px] sm:text-sm font-medium whitespace-nowrap text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer"
          >
            <MicIcon className="w-4 h-4 shrink-0 text-primary" />
            <span>Ghi âm</span>
          </button>

          <button
            type="button"
            onClick={() => {
              controller.handleCycleComposerVisibility();
              controller.handleExpandComposer();
            }}
            aria-label={
              controller.composerVisibility === 'PUBLIC'
                ? 'Quyền riêng tư: Công khai'
                : controller.composerVisibility === 'FRIENDS'
                  ? 'Quyền riêng tư: Bạn bè'
                  : 'Quyền riêng tư: Riêng tư'
            }
            className="inline-flex min-h-[40px] items-center justify-center gap-1 sm:gap-2 rounded-xl px-1 py-2 text-[11px] sm:text-sm font-medium whitespace-nowrap text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer"
          >
            {controller.composerVisibility === 'PUBLIC' ? (
              <>
                <GlobeIcon className="w-4 h-4 shrink-0 text-primary" />
                <span>Công khai</span>
              </>
            ) : controller.composerVisibility === 'FRIENDS' ? (
              <>
                <UsersIcon className="w-4 h-4 shrink-0 text-info" />
                <span>Bạn bè</span>
              </>
            ) : (
              <>
                <LockIcon className="w-4 h-4 shrink-0 text-warning" />
                <span>Riêng tư</span>
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
};
