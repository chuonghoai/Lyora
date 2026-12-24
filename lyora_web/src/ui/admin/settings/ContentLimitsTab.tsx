import React from 'react';
import {
  Button,
  ConfirmModal,
  ErrorState,
  formatDateTime,
  Input,
  LoadingState,
} from '@/core';
import { CONTENT_LIMIT_GROUPS, formatLimitNumber } from '@/features/system';
import type { AdminSettingsController } from './admin-settings.controller';

export const ContentLimitsTab: React.FC<{
  controller: AdminSettingsController;
}> = ({ controller }) => {
  const settings = controller.limitSettings;

  if (controller.isLimitsLoading) {
    return <LoadingState label="Đang tải giới hạn nội dung..." />;
  }
  if (controller.isLimitsError || !settings) {
    return (
      <ErrorState
        title="Không thể tải giới hạn nội dung"
        description="Vui lòng thử tải lại."
        onRetry={controller.handleRetryLimits}
      />
    );
  }

  const isLocked =
    !controller.canEditLimits ||
    settings.isUnlimited ||
    controller.isSavingLimits;

  return (
    <div className="space-y-5">
      <section
        aria-label="Trạng thái giới hạn"
        className={`flex flex-col gap-3 rounded-xl border p-5 sm:flex-row sm:items-center sm:justify-between ${
          settings.isUnlimited
            ? 'border-warning/35 bg-warning/10'
            : 'border-border bg-card'
        }`}
      >
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-foreground">
            {settings.isUnlimited
              ? 'Đang không giới hạn'
              : 'Đang áp dụng giới hạn'}
          </h2>
          <p className="text-xs text-muted">
            {settings.isUnlimited
              ? 'Mọi giới hạn bên dưới đang tạm gỡ. Các con số vẫn được giữ để khôi phục.'
              : 'Thay đổi áp dụng cho toàn bộ người dùng, thường trong vòng vài phút.'}
          </p>
          {settings.updatedAt && (
            <p className="text-xs text-muted">
              Cập nhật {formatDateTime(settings.updatedAt)}
              {settings.updatedByName ? ` bởi ${settings.updatedByName}` : ''}
            </p>
          )}
          {!controller.canEditLimits && (
            <p className="text-xs font-medium text-foreground">
              Chỉ Quản trị cấp cao được thay đổi giới hạn.
            </p>
          )}
        </div>
        {controller.canEditLimits &&
          (settings.isUnlimited ? (
            <Button
              type="button"
              variant="primary"
              isLoading={controller.isSavingLimits}
              onClick={() => void controller.handleSetUnlimited(false)}
              className="shrink-0"
            >
              Khôi phục giới hạn
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={controller.isSavingLimits}
              onClick={controller.handleOpenUnlimitedConfirm}
              className="shrink-0"
            >
              Không giới hạn
            </Button>
          ))}
      </section>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void controller.handleSaveLimits();
        }}
        className="overflow-hidden rounded-xl border border-border bg-card"
      >
        <div className="divide-y divide-border">
          {CONTENT_LIMIT_GROUPS.map((group) => (
            <fieldset
              key={group.id}
              disabled={isLocked}
              className="min-w-0 p-5"
            >
              <legend className="float-left mb-4 w-full text-sm font-semibold text-foreground">
                {group.title}
              </legend>
              <div className="clear-both grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {group.fields.map((field) => (
                  <Input
                    key={field.key}
                    name={field.key}
                    type="number"
                    inputMode="numeric"
                    step={1}
                    min={field.min}
                    max={field.max}
                    label={`${field.label} (${field.unit})`}
                    value={controller.getLimitInputValue(field.key)}
                    onChange={(event) =>
                      controller.handleLimitChange(field.key, event.target.value)
                    }
                    error={controller.limitErrors[field.key]}
                    helperText={`Từ ${formatLimitNumber(field.min)} đến ${formatLimitNumber(field.max)}, mặc định ${formatLimitNumber(settings.defaults[field.key])}`}
                    className="tabular-nums"
                  />
                ))}
              </div>
            </fieldset>
          ))}
        </div>

        {controller.canEditLimits && !settings.isUnlimited && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">
            <Button
              type="button"
              variant="ghost"
              disabled={controller.isSavingLimits}
              onClick={controller.handleUseDefaultLimits}
              className="mr-auto"
            >
              Điền giá trị mặc định
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!controller.hasLimitChanges || controller.isSavingLimits}
              onClick={controller.handleResetLimitDraft}
            >
              Hủy thay đổi
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={
                controller.isSavingLimits && !controller.isUnlimitedConfirmOpen
              }
              disabled={!controller.canSaveLimits}
            >
              Lưu giới hạn
            </Button>
          </div>
        )}
      </form>

      <ConfirmModal
        isOpen={controller.isUnlimitedConfirmOpen}
        title="Gỡ bỏ mọi giới hạn?"
        description="Người dùng sẽ gửi được số tệp, dung lượng và độ dài nội dung tùy ý. Tệp quá lớn có thể làm máy chủ hết bộ nhớ hoặc bị Cloudinary từ chối theo gói đang dùng. Bạn có thể khôi phục các giới hạn hiện tại bất cứ lúc nào."
        confirmLabel="Gỡ bỏ giới hạn"
        isLoading={controller.isSavingLimits}
        onConfirm={() => void controller.handleSetUnlimited(true)}
        onCancel={controller.handleCloseUnlimitedConfirm}
      />
    </div>
  );
};
