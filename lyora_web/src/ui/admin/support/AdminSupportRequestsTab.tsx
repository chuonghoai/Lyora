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
  SUPPORT_CATEGORY_OPTIONS,
  getSupportCategoryLabel,
  type SupportRequestCategory,
  type SupportRequestStatus,
} from '@/features/support';
import {
  CheckCircleIcon,
  CloseIcon,
  MessageSquareIcon,
  SearchIcon,
  SupportHeadsetIcon,
  UserPlusIcon,
} from '../components/AdminIcons';
import type { AdminSupportController } from './admin-support.controller';
import {
  SupportHistoryTimeline,
  SupportMembersSection,
  SupportReadinessBlock,
  SupportRequestStatusBadge,
  SupportUserAvatar,
} from './SupportUiBlocks';

const REQUEST_STATUS_FILTERS: ReadonlyArray<{
  value: SupportRequestStatus | 'ALL';
  label: string;
}> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'PENDING', label: 'Chờ tiếp nhận' },
  { value: 'IN_PROGRESS', label: 'Đang xử lý' },
  { value: 'RESOLVED', label: 'Đã giải quyết' },
  { value: 'CLOSED', label: 'Đã đóng' },
];

export interface AdminSupportRequestsTabProps {
  controller: AdminSupportController;
}

export const AdminSupportRequestsTab: React.FC<AdminSupportRequestsTabProps> = ({
  controller,
}) => {
  const { requestsMeta, selectedRequest } = controller;
  const startItem =
    requestsMeta.totalItems === 0
      ? 0
      : (requestsMeta.page - 1) * requestsMeta.limit + 1;
  const endItem = Math.min(
    requestsMeta.page * requestsMeta.limit,
    requestsMeta.totalItems,
  );

  const canOpenConversationFromRequest = Boolean(
    selectedRequest?.conversationId &&
      (selectedRequest.primaryAdminId === controller.currentUserId ||
        selectedRequest.members.some(
          (m) => m.isActive && m.userId === controller.currentUserId,
        )),
  );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <section
        aria-label="Bộ lọc yêu cầu hỗ trợ"
        className="rounded-xl border border-border bg-card p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="Lọc yêu cầu theo trạng thái"
            className="inline-flex flex-wrap items-center rounded-lg border border-border bg-background p-1 gap-0.5"
          >
            {REQUEST_STATUS_FILTERS.map((opt) => {
              const active = controller.requestStatusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => controller.handleSelectRequestStatus(opt.value)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    active
                      ? 'bg-card text-primary border border-border shadow-xs font-semibold'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-pressed={controller.requestScope === 'MINE'}
            onClick={controller.handleToggleMyRequests}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              controller.requestScope === 'MINE'
                ? 'border-secondary-strong bg-secondary text-primary-active'
                : 'border-border bg-card text-muted hover:bg-background hover:text-foreground'
            }`}
          >
            <CheckCircleIcon className="w-3.5 h-3.5" />
            <span>Do tôi phụ trách</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={controller.requestSearchQuery}
              onChange={controller.handleRequestSearchChange}
              placeholder="Tìm theo tiêu đề, nội dung yêu cầu hoặc người gửi..."
              aria-label="Tìm kiếm yêu cầu hỗ trợ"
              className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-8 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            {controller.requestSearchQuery && (
              <button
                type="button"
                onClick={controller.handleClearRequestSearch}
                aria-label="Xóa từ khóa tìm kiếm yêu cầu"
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:text-foreground cursor-pointer"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="admin-support-category-filter" className="sr-only">
              Lọc theo danh mục hỗ trợ
            </label>
            <select
              id="admin-support-category-filter"
              value={controller.requestCategoryFilter}
              onChange={(e) =>
                controller.handleSelectRequestCategory(
                  e.target.value as SupportRequestCategory | 'ALL',
                )
              }
              className="h-9 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 cursor-pointer"
            >
              <option value="ALL">Tất cả danh mục</option>
              {SUPPORT_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {controller.hasActiveRequestFilters && (
              <Button
                type="button"
                variant="ghost"
                onClick={controller.handleResetRequestFilters}
                className="h-9 px-2.5 text-xs"
              >
                Xóa bộ lọc
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Master-Detail Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Master List */}
        <section
          aria-label="Danh sách yêu cầu hỗ trợ"
          className="xl:col-span-5 rounded-xl border border-border bg-card overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3 bg-card">
            <h2 className="text-sm font-semibold text-foreground">
              Danh sách yêu cầu
            </h2>
            <span className="text-xs text-muted tabular-nums">
              {requestsMeta.totalItems.toLocaleString('vi-VN')} yêu cầu
              {controller.isRequestsFetching && !controller.isRequestsLoading
                ? ' • Đang cập nhật'
                : ''}
            </span>
          </div>

          {controller.isRequestsLoading ? (
            <div className="p-4">
              <LoadingState
                variant="skeleton-list"
                count={5}
                label="Đang tải danh sách yêu cầu hỗ trợ..."
              />
            </div>
          ) : controller.isRequestsError ? (
            <div className="p-4">
              <ErrorState
                compact
                title="Không thể tải yêu cầu hỗ trợ"
                description="Kết nối máy chủ bị gián đoạn khi tải danh sách yêu cầu."
                onRetry={controller.handleRetryRequests}
              />
            </div>
          ) : controller.requests.length === 0 ? (
            <div className="p-4">
              <EmptyState
                compact
                icon={<SupportHeadsetIcon className="w-5 h-5" />}
                title="Không có yêu cầu hỗ trợ nào"
                description={
                  controller.hasActiveRequestFilters
                    ? 'Không có yêu cầu nào khớp với bộ lọc hiện tại.'
                    : 'Khi người dùng gửi yêu cầu hỗ trợ, danh sách sẽ xuất hiện tại đây.'
                }
                action={
                  controller.hasActiveRequestFilters
                    ? {
                        label: 'Xóa bộ lọc',
                        onClick: controller.handleResetRequestFilters,
                        variant: 'outline',
                      }
                    : undefined
                }
              />
            </div>
          ) : (
            <>
              <ul className="divide-y divide-border">
                {controller.requests.map((item) => {
                  const isSelected = controller.selectedRequestId === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => controller.handleSelectRequest(item.id)}
                        onMouseEnter={() =>
                          controller.handlePrefetchRequest(item.id)
                        }
                        onFocus={() =>
                          controller.handlePrefetchRequest(item.id)
                        }
                        className={`relative w-full text-left p-4 space-y-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${
                          isSelected
                            ? 'bg-secondary/35'
                            : 'hover:bg-background/60'
                        }`}
                      >
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 left-0 w-1 bg-primary"
                          />
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <SupportRequestStatusBadge status={item.status} />
                            <span className="inline-flex items-center rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted">
                              {getSupportCategoryLabel(item.category)}
                            </span>
                          </div>
                          <span className="text-[11px] text-muted tabular-nums">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>

                        <p className="text-sm font-semibold text-foreground line-clamp-1">
                          {item.title}
                        </p>

                        <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-muted">
                          <span className="truncate">
                            Người gửi:{' '}
                            <strong className="font-medium text-foreground">
                              {item.client?.fullName || 'Người dùng'}
                            </strong>
                          </span>
                          <span className="truncate">
                            {item.primaryAdmin
                              ? `Phụ trách: ${item.primaryAdmin.fullName}`
                              : 'Chưa tiếp nhận'}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 bg-card">
                <span className="text-xs text-muted tabular-nums">
                  {startItem}–{endItem} / {requestsMeta.totalItems}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={
                      !requestsMeta.hasPrevPage || controller.isRequestsFetching
                    }
                    onClick={() =>
                      controller.handleRequestPageChange(requestsMeta.page - 1)
                    }
                    className="h-8 px-2.5 py-1 text-xs"
                  >
                    Trước
                  </Button>
                  <span className="px-1.5 text-xs text-muted tabular-nums">
                    {requestsMeta.page}/{Math.max(1, requestsMeta.totalPages)}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={
                      !requestsMeta.hasNextPage || controller.isRequestsFetching
                    }
                    onClick={() =>
                      controller.handleRequestPageChange(requestsMeta.page + 1)
                    }
                    className="h-8 px-2.5 py-1 text-xs"
                  >
                    Sau
                  </Button>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Right Detail Panel */}
        <section
          aria-label="Chi tiết yêu cầu hỗ trợ"
          className="xl:col-span-7 rounded-xl border border-border bg-card p-5"
        >
          {!controller.selectedRequestId ? (
            <EmptyState
              compact
              icon={<SupportHeadsetIcon className="w-5 h-5" />}
              title="Chọn một yêu cầu hỗ trợ để xử lý"
              description="Nhấn vào yêu cầu ở danh sách bên trái để xem thông tin người gửi, tiếp nhận yêu cầu, phân công thêm quản trị viên hoặc theo dõi lịch sử xử lý."
            />
          ) : controller.isRequestDetailLoading ? (
            <LoadingState
              variant="skeleton-cards"
              count={2}
              label="Đang tải chi tiết yêu cầu hỗ trợ..."
            />
          ) : controller.isRequestDetailError || !selectedRequest ? (
            <ErrorState
              compact
              title="Không thể tải chi tiết yêu cầu"
              description="Vui lòng thử lại hoặc chọn một yêu cầu khác trong danh sách."
              onRetry={controller.handleRetryRequestDetail}
            />
          ) : (
            <div className="space-y-5">
              {/* Header */}
              <div className="space-y-3 border-b border-border pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <SupportRequestStatusBadge status={selectedRequest.status} />
                  <span className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground">
                    {getSupportCategoryLabel(selectedRequest.category)}
                  </span>
                  <span className="text-xs font-mono text-muted">
                    #{selectedRequest.id.slice(0, 8)}
                  </span>
                </div>

                <h2 className="text-lg font-semibold text-foreground leading-snug">
                  {selectedRequest.title}
                </h2>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted tabular-nums">
                  <span>Gửi lúc: {formatDateTime(selectedRequest.createdAt)}</span>
                  {selectedRequest.acceptedAt && (
                    <span>
                      Tiếp nhận: {formatDateTime(selectedRequest.acceptedAt)}
                    </span>
                  )}
                  {selectedRequest.resolvedAt && (
                    <span>
                      Giải quyết: {formatDateTime(selectedRequest.resolvedAt)}
                    </span>
                  )}
                  {selectedRequest.closedAt && (
                    <span>Đóng: {formatDateTime(selectedRequest.closedAt)}</span>
                  )}
                </div>
              </div>

              {/* Client Info */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/50 p-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <SupportUserAvatar
                    user={selectedRequest.client}
                    fallbackLabel="U"
                    sizeClassName="h-10 w-10"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {selectedRequest.client?.fullName || 'Người dùng'}
                    </p>
                    <p className="text-xs text-muted truncate">
                      {selectedRequest.client?.email || 'Không có email'}
                    </p>
                  </div>
                </div>

                {selectedRequest.client?.isOnline && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">
                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                    Đang trực tuyến
                  </span>
                )}
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Nội dung yêu cầu
                </h3>
                <p className="rounded-xl border border-border bg-background/30 p-3.5 text-sm text-foreground leading-relaxed whitespace-pre-line break-words">
                  {selectedRequest.description}
                </p>
                {selectedRequest.attachments &&
                  selectedRequest.attachments.length > 0 && (
                    <div className="pt-2 space-y-1.5">
                      <p className="text-xs font-semibold text-muted">
                        Ảnh / Video đính kèm ({selectedRequest.attachments.length})
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {selectedRequest.attachments.map((att) =>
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

              {/* Action Controls */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {selectedRequest.status === 'PENDING' && (
                  <Button
                    type="button"
                    variant="primary"
                    isLoading={controller.isAcceptingRequest}
                    onClick={() =>
                      void controller.handleAcceptRequest(selectedRequest.id)
                    }
                    className="h-9 px-3.5 text-xs"
                  >
                    Tiếp nhận yêu cầu
                  </Button>
                )}

                {selectedRequest.status === 'IN_PROGRESS' &&
                  controller.canManageSelectedRequest && (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        isLoading={controller.isUpdatingRequestStatus}
                        onClick={() =>
                          void controller.handleUpdateRequestStatus(
                            selectedRequest.id,
                            'RESOLVED',
                          )
                        }
                        className="h-9 px-3.5 text-xs"
                      >
                        Đánh dấu đã giải quyết
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={controller.isUpdatingRequestStatus}
                        onClick={() =>
                          void controller.handleUpdateRequestStatus(
                            selectedRequest.id,
                            'CLOSED',
                          )
                        }
                        className="h-9 px-3.5 text-xs"
                      >
                        Đóng yêu cầu
                      </Button>
                    </>
                  )}

                {selectedRequest.status === 'RESOLVED' &&
                  controller.canManageSelectedRequest && (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        isLoading={controller.isUpdatingRequestStatus}
                        onClick={() =>
                          void controller.handleUpdateRequestStatus(
                            selectedRequest.id,
                            'CLOSED',
                          )
                        }
                        className="h-9 px-3.5 text-xs"
                      >
                        Đóng yêu cầu
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={controller.isUpdatingRequestStatus}
                        onClick={() =>
                          void controller.handleUpdateRequestStatus(
                            selectedRequest.id,
                            'IN_PROGRESS',
                          )
                        }
                        className="h-9 px-3.5 text-xs"
                      >
                        Mở lại xử lý
                      </Button>
                    </>
                  )}

                {selectedRequest.conversationId &&
                  selectedRequest.status !== 'CLOSED' &&
                  controller.canManageSelectedRequest && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        controller.handleOpenAddCollaboratorModal(
                          selectedRequest.conversationId as string,
                        )
                      }
                      className="h-9 px-3.5 text-xs gap-1.5"
                    >
                      <UserPlusIcon className="w-3.5 h-3.5 text-primary" />
                      <span>Thêm Admin hỗ trợ</span>
                    </Button>
                  )}

                {canOpenConversationFromRequest &&
                  selectedRequest.conversationId && (
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() =>
                        controller.handleOpenConversationMessages(
                          selectedRequest.conversationId as string,
                        )
                      }
                      onMouseEnter={() =>
                        controller.handlePrefetchConversation(
                          selectedRequest.conversationId as string,
                        )
                      }
                      onFocus={() =>
                        controller.handlePrefetchConversation(
                          selectedRequest.conversationId as string,
                        )
                      }
                      className="h-9 px-3.5 text-xs gap-1.5"
                    >
                      <MessageSquareIcon className="w-3.5 h-3.5" />
                      <span>Nhắn tin</span>
                    </Button>
                  )}
              </div>

              {selectedRequest.status !== 'PENDING' &&
                !controller.canManageSelectedRequest && (
                  <p className="text-xs text-muted">
                    Chỉ quản trị viên phụ trách hoặc được mời hỗ trợ mới có thể cập nhật trạng thái hoặc thêm thành viên cho yêu cầu này.
                  </p>
                )}

              {/* Read-only Conversation Readiness Block */}
              <SupportReadinessBlock
                hasConversation={Boolean(selectedRequest.conversation)}
                conversationStatus={selectedRequest.conversation?.status}
                memberCount={selectedRequest.conversation?.memberCount}
                action={
                  canOpenConversationFromRequest &&
                  selectedRequest.conversationId ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        controller.handleOpenConversationMessages(
                          selectedRequest.conversationId as string,
                        )
                      }
                      onMouseEnter={() =>
                        controller.handlePrefetchConversation(
                          selectedRequest.conversationId as string,
                        )
                      }
                      onFocus={() =>
                        controller.handlePrefetchConversation(
                          selectedRequest.conversationId as string,
                        )
                      }
                      className="h-8 px-3 py-1 text-xs gap-1.5"
                    >
                      <MessageSquareIcon className="w-3.5 h-3.5 text-primary" />
                      <span>Nhắn tin</span>
                    </Button>
                  ) : undefined
                }
              />

              {/* Members */}
              <SupportMembersSection
                members={selectedRequest.members}
                title="Thành viên hỗ trợ"
                emptyText="Yêu cầu đang chờ tiếp nhận, chưa có thành viên hội thoại."
                canRemoveCollaborator={controller.isPrimaryAdminOfSelectedRequest}
                isRemoving={controller.isRemovingCollaborator}
                removingUserId={controller.pendingRemoveMember?.userId ?? null}
                onRemoveCollaborator={controller.handleRequestRemoveCollaborator}
              />

              {/* History */}
              <SupportHistoryTimeline
                histories={selectedRequest.histories}
                title="Lịch sử xử lý"
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
