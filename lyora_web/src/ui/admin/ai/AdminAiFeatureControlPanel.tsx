import React from 'react';
import { Button, formatDateTime } from '@/core';
import { AI_FEATURE_META } from '@/features/admin-ai';
import type {
  AdminAiController,
  AiBooleanSettingKey,
} from './admin-ai.controller';

export interface AdminAiFeatureControlPanelProps {
  controller: AdminAiController;
}

const ToggleSwitch: React.FC<{
  id: string;
  checked: boolean;
  label: string;
  onChange: () => void;
  disabled?: boolean;
}> = ({ id, checked, label, onChange, disabled }) => (
  <button
    id={id}
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    className={[
      'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-50 disabled:cursor-not-allowed',
      checked
        ? 'border-success bg-success'
        : 'border-border bg-background',
    ].join(' ')}
  >
    <span
      aria-hidden="true"
      className={[
        'inline-block h-4 w-4 rounded-full bg-card border border-border/40 transition-transform duration-150',
        checked ? 'translate-x-5.5' : 'translate-x-0.5',
      ].join(' ')}
    />
  </button>
);

const StatusChip: React.FC<{ enabled: boolean }> = ({ enabled }) => (
  <span
    className={[
      'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
      enabled
        ? 'border-success/30 bg-success/10 text-success'
        : 'border-border bg-background text-muted',
    ].join(' ')}
  >
    {enabled ? 'Đang bật' : 'Đang tắt'}
  </span>
);

export const AdminAiFeatureControlPanel: React.FC<
  AdminAiFeatureControlPanelProps
> = ({ controller }) => {
  const values = controller.formValues;
  const errors = controller.validationErrors;
  const savedRuntime = controller.savedRuntime;

  const renderToggleRow = (
    id: string,
    field: AiBooleanSettingKey,
    title: string,
    description: string,
  ) => (
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={id}
            className="text-sm font-semibold text-foreground cursor-pointer"
          >
            {title}
          </label>
          <StatusChip enabled={values[field]} />
        </div>
        <p className="text-xs text-muted leading-relaxed">{description}</p>
      </div>
      <ToggleSwitch
        id={id}
        checked={values[field]}
        label={`Bật hoặc tắt ${title}`}
        disabled={controller.isSaving}
        onChange={() => controller.handleToggleBooleanField(field)}
      />
    </div>
  );

  return (
    <form
      onSubmit={(e) => void controller.handleSubmitSettings(e)}
      noValidate
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Cấu hình vận hành các tính năng AI
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Mọi điều chỉnh có hiệu lực tức thì trên toàn hệ thống sau khi lưu
            cấu hình.
          </p>
        </div>

        {controller.isDirty && (
          <span className="self-start sm:self-auto inline-flex items-center rounded-full border border-warning/35 bg-warning/10 px-2.5 py-0.5 text-xs font-medium text-warning">
            Có thay đổi chưa lưu
          </span>
        )}
      </div>

      <div className="divide-y divide-border">
        {/* 1. Trợ lý Lyora AI */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              {AI_FEATURE_META.AI_CHAT.label}
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              {AI_FEATURE_META.AI_CHAT.description}
            </p>
            <p className="text-xs text-muted pt-1">
              Không áp dụng giới hạn lượt hỏi theo ngày cho thành viên và quản
              trị viên.
            </p>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-border bg-background/40 p-4 space-y-4">
            {renderToggleRow(
              'toggle-ai-chat',
              'aiChatEnabled',
              'Kích hoạt kênh Trợ lý Lyora AI',
              'Khi tắt, người dùng vẫn xem lại lịch sử trò chuyện cũ nhưng không thể gửi thêm câu hỏi mới.',
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-border">
              <div className="space-y-1.5">
                <label
                  htmlFor="ai-chat-history-limit"
                  className="block text-xs font-medium text-foreground"
                >
                  Số tin nhắn ngữ cảnh gửi kèm (4–30)
                </label>
                <input
                  id="ai-chat-history-limit"
                  type="number"
                  min={4}
                  max={30}
                  value={
                    Number.isNaN(values.aiChatHistoryLimit)
                      ? ''
                      : values.aiChatHistoryLimit
                  }
                  disabled={controller.isSaving}
                  onChange={(e) =>
                    controller.handleNumberFieldChange(
                      'aiChatHistoryLimit',
                      e.target.value,
                    )
                  }
                  className="h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-background disabled:text-muted/60"
                />
                {errors.aiChatHistoryLimit ? (
                  <p role="alert" className="text-xs text-error">
                    {errors.aiChatHistoryLimit}
                  </p>
                ) : (
                  <p className="text-xs text-muted">
                    Số tin gần nhất đưa vào ngữ cảnh trả lời.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="ai-chat-max-tokens"
                  className="block text-xs font-medium text-foreground"
                >
                  Token phản hồi tối đa (512–4.096)
                </label>
                <input
                  id="ai-chat-max-tokens"
                  type="number"
                  min={512}
                  max={4096}
                  step={64}
                  value={
                    Number.isNaN(values.aiChatMaxOutputTokens)
                      ? ''
                      : values.aiChatMaxOutputTokens
                  }
                  disabled={controller.isSaving}
                  onChange={(e) =>
                    controller.handleNumberFieldChange(
                      'aiChatMaxOutputTokens',
                      e.target.value,
                    )
                  }
                  className="h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-background disabled:text-muted/60"
                />
                {errors.aiChatMaxOutputTokens ? (
                  <p role="alert" className="text-xs text-error">
                    {errors.aiChatMaxOutputTokens}
                  </p>
                ) : (
                  <p className="text-xs text-muted">
                    Khống chế độ dài mỗi lượt phản hồi của trợ lý.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. AI Kiểm duyệt nội dung bài viết */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              {AI_FEATURE_META.POST_MODERATION.label}
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              {AI_FEATURE_META.POST_MODERATION.description}
            </p>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-border bg-background/40 p-4 space-y-4">
            {renderToggleRow(
              'toggle-post-moderation',
              'postModerationEnabled',
              'Bật kiểm duyệt AI trước khi đăng bài',
              'Áp dụng cho hành động đăng bài mới, chỉnh sửa và chia sẻ lại bài viết kèm bình luận.',
            )}

            <div className="pt-3 border-t border-border space-y-2">
              <p className="text-xs font-medium text-foreground">
                Chế độ xử lý khi dịch vụ AI tạm gián đoạn
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={controller.isSaving}
                  onClick={() => controller.handleFailModeChange('FAIL_CLOSED')}
                  className={[
                    'rounded-lg border p-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    values.postModerationFailMode === 'FAIL_CLOSED'
                      ? 'border-primary bg-secondary/40'
                      : 'border-border bg-card hover:bg-background',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      Chặn tạm & gửi Admin duyệt
                    </span>
                    <span className="font-mono text-[11px] text-muted">
                      FAIL_CLOSED
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-1 leading-relaxed">
                    Ưu tiên an toàn cộng đồng. Tác giả có thể gửi bài vào hàng
                    đợi Chờ duyệt AI.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={controller.isSaving}
                  onClick={() => controller.handleFailModeChange('FAIL_OPEN')}
                  className={[
                    'rounded-lg border p-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    values.postModerationFailMode === 'FAIL_OPEN'
                      ? 'border-warning bg-warning/10'
                      : 'border-border bg-card hover:bg-background',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      Cho phép đăng tạm thời
                    </span>
                    <span className="font-mono text-[11px] text-muted">
                      FAIL_OPEN
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-1 leading-relaxed">
                    Ưu tiên tính liên tục khi AI lỗi kỹ thuật; cần theo dõi hậu
                    kiểm tại Quản lý bài viết.
                  </p>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 3. AI Gợi ý nội dung bài viết */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              {AI_FEATURE_META.POST_SUGGESTION.label}
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              {AI_FEATURE_META.POST_SUGGESTION.description}
            </p>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-border bg-background/40 p-4 space-y-4">
            {renderToggleRow(
              'toggle-post-suggestion',
              'postSuggestionEnabled',
              'Cho phép gợi ý nội dung bài viết bằng AI',
              'Khi tắt, yêu cầu tạo gợi ý trong khung soạn bài sẽ hiển thị thông báo tính năng tạm dừng.',
            )}

            <div className="pt-3 border-t border-border max-w-xs space-y-1.5">
              <label
                htmlFor="post-suggestion-quota"
                className="block text-xs font-medium text-foreground"
              >
                Hạn mức lượt gợi ý / người dùng / ngày (1–200)
              </label>
              <input
                id="post-suggestion-quota"
                type="number"
                min={1}
                max={200}
                value={
                  Number.isNaN(values.postSuggestionDailyQuotaPerUser)
                    ? ''
                    : values.postSuggestionDailyQuotaPerUser
                }
                disabled={controller.isSaving}
                onChange={(e) =>
                  controller.handleNumberFieldChange(
                    'postSuggestionDailyQuotaPerUser',
                    e.target.value,
                  )
                }
                className="h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-background disabled:text-muted/60"
              />
              {errors.postSuggestionDailyQuotaPerUser ? (
                <p role="alert" className="text-xs text-error">
                  {errors.postSuggestionDailyQuotaPerUser}
                </p>
              ) : (
                <p className="text-xs text-muted">
                  Tự động đặt lại lúc 00:00 mỗi ngày theo giờ Việt Nam.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* 4. AI Gắn chủ đề & Bảng tin đề xuất */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              {AI_FEATURE_META.POST_TAGGING.label} & Bảng tin đề xuất
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              {AI_FEATURE_META.POST_TAGGING.description}
            </p>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-border bg-background/40 p-4 space-y-4">
            {renderToggleRow(
              'toggle-post-tagging',
              'postTaggingEnabled',
              'Bật tiến trình tự động gắn chủ đề bài viết (Cron 2 phút/lần)',
              'Gom các bài viết mới thành lô để AI phân loại vào 20 nhóm chủ đề chuẩn của cộng đồng.',
            )}

            <div className="max-w-xs space-y-1.5">
              <label
                htmlFor="post-tagging-batch-size"
                className="block text-xs font-medium text-foreground"
              >
                Kích thước lô xử lý mỗi lượt (5–50 bài)
              </label>
              <input
                id="post-tagging-batch-size"
                type="number"
                min={5}
                max={50}
                value={
                  Number.isNaN(values.postTaggingBatchSize)
                    ? ''
                    : values.postTaggingBatchSize
                }
                disabled={controller.isSaving}
                onChange={(e) =>
                  controller.handleNumberFieldChange(
                    'postTaggingBatchSize',
                    e.target.value,
                  )
                }
                className="h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-background disabled:text-muted/60"
              />
              {errors.postTaggingBatchSize ? (
                <p role="alert" className="text-xs text-error">
                  {errors.postTaggingBatchSize}
                </p>
              ) : (
                <p className="text-xs text-muted">
                  Số bài viết tối đa gửi trong một yêu cầu phân loại chủ đề.
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-border">
              {renderToggleRow(
                'toggle-feed-ranking',
                'feedRankingEnabled',
                'Bật xếp hạng Bảng tin đề xuất (sort=recommended)',
                'Khi tắt, bảng tin người dùng tự động quay về thứ tự bài đăng mới nhất mà không làm gián đoạn trải nghiệm.',
              )}
            </div>
          </div>
        </div>

        {/* 5. AI Tóm tắt tin nhắn */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              {AI_FEATURE_META.MESSAGE_SUMMARY.label}
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              {AI_FEATURE_META.MESSAGE_SUMMARY.description}
            </p>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-border bg-background/40 p-4 space-y-4">
            {renderToggleRow(
              'toggle-message-summary',
              'messageSummaryEnabled',
              'Cho phép AI tóm tắt tin nhắn trong hội thoại',
              'Khi tắt, nút Tóm tắt tin nhắn và công tắc bật/tắt tính năng này trong thông tin hội thoại 1-1 và nhóm sẽ tự động ẩn.',
            )}
          </div>
        </div>

        {/* 6. Ghi chú & Lưu cấu hình */}
        <div className="p-5 bg-background/30 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex-1 max-w-xl space-y-2">
            <label
              htmlFor="ai-settings-note"
              className="block text-xs font-medium text-foreground"
            >
              Ghi chú lý do điều chỉnh cấu hình (tùy chọn)
            </label>
            <input
              id="ai-settings-note"
              type="text"
              maxLength={300}
              value={values.updatedNote ?? ''}
              disabled={controller.isSaving}
              onChange={(e) =>
                controller.handleUpdatedNoteChange(e.target.value)
              }
              placeholder="Ví dụ: Tăng kích thước lô gắn chủ đề cho khung giờ cao điểm..."
              className="h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-background"
            />
            {errors.updatedNote && (
              <p role="alert" className="text-xs text-error">
                {errors.updatedNote}
              </p>
            )}
            <p className="text-xs text-muted tabular-nums">
              {savedRuntime?.updatedAt ? (
                <>
                  Cập nhật gần nhất lúc{' '}
                  <span className="text-foreground font-medium">
                    {formatDateTime(savedRuntime.updatedAt)}
                  </span>
                  {savedRuntime.updatedByName && (
                    <>
                      {' '}
                      bởi{' '}
                      <span className="text-foreground font-medium">
                        {savedRuntime.updatedByName}
                      </span>
                    </>
                  )}
                  {savedRuntime.updatedNote && (
                    <> · “{savedRuntime.updatedNote}”</>
                  )}
                </>
              ) : (
                'Đang áp dụng cấu hình mặc định từ máy chủ.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              disabled={!controller.isDirty || controller.isSaving}
              onClick={controller.handleResetForm}
              className="h-9 px-3.5 py-1.5 text-xs"
            >
              Hủy thay đổi
            </Button>

            <Button
              type="submit"
              variant="primary"
              disabled={!controller.isDirty}
              isLoading={controller.isSaving}
              className="h-9 px-4 py-1.5 text-xs"
            >
              Lưu cấu hình
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
};
