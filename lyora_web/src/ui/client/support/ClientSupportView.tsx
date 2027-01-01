import React from 'react';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  formatDateTime,
  formatRelativeTime,
} from '@/core';
import {
  formatSupportHistoryDetail,
  getSupportCategoryLabel,
  getSupportHistoryActionLabel,
  getSupportMemberRoleLabel,
  getSupportRequestStatusLabel,
  type SupportRequestStatus,
} from '@/features/support';
import {
  ArrowLeftIcon,
  ChatBubbleOutlineIcon,
  ClockIcon,
  HelpCircleIcon,
  PlusIcon,
} from '../home/ClientIcons';
import { CreateSupportRequestModal } from './CreateSupportRequestModal';
import {
  useClientSupportController,
  type ClientSupportStatusFilter,
} from './client-support.controller';

const REQUEST_STATUS_FILTERS: ReadonlyArray<{
  value: ClientSupportStatusFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'PENDING', label: 'Chờ tiếp nhận' },
  { value: 'IN_PROGRESS', label: 'Đang xử lý' },
  { value: 'RESOLVED', label: 'Đã giải quyết' },
  { value: 'CLOSED', label: 'Đã đóng' },
];

const REQUEST_STATUS_BADGE_CLASSES: Record<SupportRequestStatus, string> = {
  PENDING: 'border-warning/30 bg-warning/10 text-warning',
  IN_PROGRESS: 'border-info/30 bg-info/10 text-info',
  RESOLVED: 'border-success/30 bg-success/10 text-success',
  CLOSED: 'border-border bg-background text-muted',
};

export const ClientSupportView: React.FC = () => {
  const ctrl = useClientSupportController();
  const hasSelectedItem = Boolean(ctrl.selectedRequestId);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      {/* Page Header */}
      <header className="rounded-2xl border border-border bg-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-secondary/60 text-primary">
              <HelpCircleIcon className="w-5 h-5" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Liên hệ hỗ trợ
            </h1>
          </div>
          <p className="text-sm text-muted leading-relaxed">
            Gửi yêu cầu trợ giúp đến đội ngũ Quản trị viên Lyora và theo dõi tiến độ xử lý từng yêu cầu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={ctrl.handleOpenSupportMessagesTab}
          >
            <ChatBubbleOutlineIcon className="w-4 h-4 mr-1.5 text-primary" />
            Hội thoại hỗ trợ
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={ctrl.handleOpenCreateModal}
          >
            <PlusIcon className="w-4 h-4 mr-1.5" />
            Tạo yêu cầu hỗ trợ
          </Button>
        </div>
      </header>

      {/* Status Filter Bar */}
      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            Yêu cầu hỗ trợ của tôi
          </h2>
          {ctrl.requestsMeta && (
            <span className="text-xs text-muted tabular-nums">
              {ctrl.requestsMeta.totalItems} yêu cầu
            </span>
          )}
        </div>

        <div
          aria-label="Lọc theo trạng thái yêu cầu"
          className="flex flex-wrap items-center gap-2"
        >
          {REQUEST_STATUS_FILTERS.map((filter) => {
            const isSelected = ctrl.requestStatusFilter === filter.value;
            return (
              <button
                key={filter.value}
                type="button"
                onClick={() =>
                  ctrl.handleRequestStatusFilterChange(filter.value)
                }
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-primary bg-secondary text-primary-active'
                    : 'border-border bg-background text-foreground hover:border-secondary-strong hover:bg-secondary/30'
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Master-Detail Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-5 items-start">
        {/* Left Master List */}
        <aside
          className={`${
            hasSelectedItem ? 'hidden lg:block' : 'block'
          } rounded-2xl border border-border bg-card p-4 space-y-3`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground">
              Danh sách yêu cầu
            </h2>
            {ctrl.requestsMeta && (
              <span className="text-xs text-muted tabular-nums">
                {ctrl.requestsMeta.totalItems} yêu cầu
              </span>
            )}
          </div>

          {ctrl.isLoadingRequests ? (
            <LoadingState
              variant="skeleton-list"
              count={4}
              label="Đang tải danh sách yêu cầu hỗ trợ..."
            />
          ) : ctrl.isRequestsError ? (
            <ErrorState
              compact
              title="Không thể tải yêu cầu hỗ trợ"
              onRetry={ctrl.retryRequests}
            />
          ) : ctrl.requests.length === 0 ? (
            <EmptyState
              compact
              icon={<HelpCircleIcon className="w-5 h-5" />}
              title="Chưa có yêu cầu hỗ trợ nào"
              description="Khi bạn cần hỗ trợ về tài khoản, kiểm duyệt nội dung hoặc sự cố kỹ thuật, hãy tạo yêu cầu mới."
              action={{
                label: 'Tạo yêu cầu hỗ trợ',
                onClick: ctrl.handleOpenCreateModal,
                variant: 'primary',
              }}
            />
          ) : (
            <div className="space-y-2.5">
              {ctrl.requests.map((item) => {
                const isSelected = ctrl.selectedRequestId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => ctrl.handleSelectRequest(item.id)}
                    onMouseEnter={() => ctrl.handlePrefetchRequest(item.id)}
                    onFocus={() => ctrl.handlePrefetchRequest(item.id)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer space-y-2 ${
                      isSelected
                        ? 'border-primary bg-secondary/40'
                        : 'border-border bg-card hover:bg-background'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          REQUEST_STATUS_BADGE_CLASSES[item.status]
                        }`}
                      >
                        {getSupportRequestStatusLabel(item.status)}
                      </span>
                      <span className="text-[11px] text-muted tabular-nums">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-sm font-semibold text-foreground leading-snug">
                      {item.title}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted">
                      <span className="truncate">
                        {getSupportCategoryLabel(item.category)}
                      </span>
                      {item.primaryAdmin && (
                        <span className="truncate font-medium text-primary-active">
                          {item.primaryAdmin.fullName}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {ctrl.requestsMeta && ctrl.requestsMeta.totalPages > 1 && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                disabled={!ctrl.requestsMeta.hasPrevPage}
                onClick={() =>
                  ctrl.handleRequestsPageChange(ctrl.requestsPage - 1)
                }
                className="h-8 px-3 py-1 text-xs"
              >
                Trước
              </Button>
              <span className="text-xs text-muted tabular-nums">
                Trang {ctrl.requestsMeta.page}/{ctrl.requestsMeta.totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={!ctrl.requestsMeta.hasNextPage}
                onClick={() =>
                  ctrl.handleRequestsPageChange(ctrl.requestsPage + 1)
                }
                className="h-8 px-3 py-1 text-xs"
              >
                Sau
              </Button>
            </div>
          )}
        </aside>

        {/* Right Detail Panel */}
        <section
          className={`${
            hasSelectedItem ? 'block' : 'hidden lg:block'
          } min-w-0 space-y-4`}
        >
          {hasSelectedItem && (
            <div className="lg:hidden">
              <Button
                type="button"
                variant="outline"
                onClick={ctrl.handleClearSelectedRequest}
                className="h-9 px-3 text-xs"
              >
                <ArrowLeftIcon className="w-4 h-4 mr-1.5" />
                Quay lại danh sách
              </Button>
            </div>
          )}

          {!ctrl.selectedRequestId ? (
            <EmptyState
              icon={<HelpCircleIcon className="w-6 h-6" />}
              title="Chọn một yêu cầu hỗ trợ để xem chi tiết"
              description="Theo dõi tiến độ tiếp nhận, người phụ trách và lịch sử xử lý. Khi yêu cầu được tiếp nhận, bạn có thể nhấn Nhắn tin để chuyển sang hội thoại hỗ trợ."
              action={{
                label: 'Tạo yêu cầu hỗ trợ',
                onClick: ctrl.handleOpenCreateModal,
                variant: 'primary',
              }}
            />
          ) : ctrl.isLoadingRequestDetail ? (
            <LoadingState
              variant="skeleton-cards"
              count={2}
              label="Đang tải chi tiết yêu cầu hỗ trợ..."
            />
          ) : ctrl.isRequestDetailError || !ctrl.requestDetail ? (
            <ErrorState
              title="Không thể tải chi tiết yêu cầu hỗ trợ"
              description="Yêu cầu có thể không tồn tại hoặc kết nối tạm thời bị gián đoạn."
              onRetry={ctrl.retryRequestDetail}
            />
          ) : (
            <div className="space-y-5">
              {ctrl.requestDetail.status === 'PENDING' && (
                <div
                  role="status"
                  className="rounded-2xl border border-warning/30 bg-warning/10 p-4 flex items-start gap-3"
                >
                  <ClockIcon className="w-5 h-5 text-warning shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">
                      Đang chờ Quản trị viên tiếp nhận
                    </p>
                    <p className="text-xs text-foreground/80 leading-relaxed">
                      Yêu cầu của bạn đã được gửi tới hệ thống. Ngay khi một Quản trị viên tiếp nhận xử lý, nút Nhắn tin sẽ xuất hiện để bạn chuyển sang kênh hội thoại hỗ trợ.
                    </p>
                  </div>
                </div>
              )}

              {/* Request Detail Card */}
              <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          REQUEST_STATUS_BADGE_CLASSES[ctrl.requestDetail.status]
                        }`}
                      >
                        {getSupportRequestStatusLabel(ctrl.requestDetail.status)}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground">
                        {getSupportCategoryLabel(ctrl.requestDetail.category)}
                      </span>
                    </div>

                    <h2 className="text-lg font-semibold text-foreground leading-snug">
                      {ctrl.requestDetail.title}
                    </h2>
                    <p className="text-xs text-muted tabular-nums">
                      Gửi lúc {formatDateTime(ctrl.requestDetail.createdAt)} ·{' '}
                      {formatRelativeTime(ctrl.requestDetail.createdAt)}
                    </p>
                  </div>

                  {ctrl.requestDetail.conversationId && (
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() =>
                        ctrl.handleOpenSupportConversation(
                          ctrl.requestDetail!.conversationId as string,
                        )
                      }
                      onMouseEnter={() =>
                        ctrl.handlePrefetchConversation(
                          ctrl.requestDetail!.conversationId as string,
                        )
                      }
                      onFocus={() =>
                        ctrl.handlePrefetchConversation(
                          ctrl.requestDetail!.conversationId as string,
                        )
                      }
                      className="shrink-0"
                    >
                      <ChatBubbleOutlineIcon className="w-4 h-4 mr-1.5" />
                      Nhắn tin
                    </Button>
                  )}
                </div>

                <div className="rounded-xl border border-border bg-background/60 p-4 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-muted mb-1.5">
                      Mô tả chi tiết
                    </p>
                    <p className="text-sm text-foreground leading-relaxed whitespace-pre-line break-words">
                      {ctrl.requestDetail.description}
                    </p>
                  </div>
                  {ctrl.requestDetail.attachments &&
                    ctrl.requestDetail.attachments.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-muted">
                          Tệp đính kèm ({ctrl.requestDetail.attachments.length})
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {ctrl.requestDetail.attachments.map((att) =>
                            att.type === 'IMAGE' ? (
                              <a
                                key={att.id}
                                href={att.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block aspect-video overflow-hidden rounded-xl border border-border bg-foreground"
                              >
                                <AppImage
                                  src={att.url}
                                  alt={att.fileName || 'Ảnh đính kèm hỗ trợ'}
                                  objectFit="contain"
                                  className="h-full w-full rounded-none object-contain"
                                />
                              </a>
                            ) : (
                              <video
                                key={att.id}
                                src={att.url}
                                controls
                                preload="metadata"
                                className="aspect-video w-full rounded-xl border border-border bg-foreground object-contain"
                              />
                            ),
                          )}
                        </div>
                      </div>
                    )}
                </div>

                {ctrl.requestDetail.members.some(
                  (m) => m.isActive && m.memberRole !== 'CLIENT',
                ) && (
                  <div className="space-y-2.5 pt-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                      Quản trị viên phụ trách
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {ctrl.requestDetail.members
                        .filter((m) => m.isActive && m.memberRole !== 'CLIENT')
                        .map((member) => {
                          const fullName =
                            member.user?.fullName || 'Quản trị viên Lyora';
                          const initial = fullName.charAt(0).toUpperCase();
                          return (
                            <div
                              key={member.id}
                              className="flex items-center justify-between gap-2.5 rounded-xl border border-border bg-background/50 p-3"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {member.user?.avatarUrl ? (
                                  <AppImage
                                    src={member.user.avatarUrl}
                                    alt={fullName}
                                    rounded
                                    className="h-9 w-9 border border-border shrink-0"
                                  />
                                ) : (
                                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-secondary text-xs font-bold text-primary-active">
                                    {initial}
                                  </span>
                                )}
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-foreground truncate">
                                    {fullName}
                                  </p>
                                  <p className="text-[11px] text-muted truncate">
                                    {member.user?.email || 'Đội ngũ Lyora'}
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-foreground">
                                {getSupportMemberRoleLabel(member.memberRole)}
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </section>

              {/* History Timeline */}
              <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <ClockIcon className="w-4 h-4 text-primary" />
                  <h3 className="text-base font-semibold text-foreground">
                    Lịch sử yêu cầu
                  </h3>
                </div>

                {ctrl.requestDetail.histories.length === 0 ? (
                  <p className="text-sm text-muted">
                    Chưa có lịch sử cập nhật nào.
                  </p>
                ) : (
                  <ol className="space-y-3">
                    {ctrl.requestDetail.histories.map((history) => (
                      <li
                        key={history.id}
                        className="flex items-start gap-3 rounded-xl border border-border bg-background/50 p-3.5"
                      >
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center rounded-full border border-border bg-card px-2 py-0.5 text-xs font-semibold text-foreground">
                              {getSupportHistoryActionLabel(history.action)}
                            </span>
                            <span className="text-xs text-muted tabular-nums">
                              {formatDateTime(history.createdAt)}
                            </span>
                          </div>
                          <p className="text-sm text-foreground leading-relaxed">
                            {formatSupportHistoryDetail(history.detail)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
          )}
        </section>
      </div>

      <CreateSupportRequestModal
        isOpen={ctrl.isCreateModalOpen}
        title={ctrl.title}
        category={ctrl.category}
        description={ctrl.description}
        pendingMedia={ctrl.pendingMedia}
        errors={ctrl.formErrors}
        isSubmitting={ctrl.isSubmittingRequest}
        onClose={ctrl.handleCloseCreateModal}
        onTitleChange={ctrl.handleTitleChange}
        onCategoryChange={ctrl.handleCategoryChange}
        onDescriptionChange={ctrl.handleDescriptionChange}
        onPickMediaFiles={ctrl.handlePickMediaFiles}
        onRemovePendingMedia={ctrl.handleRemovePendingMedia}
        onSubmit={ctrl.handleSubmitCreateRequest}
      />
    </div>
  );
};

export default ClientSupportView;
