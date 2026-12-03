import React from 'react';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  formatDateTime,
  formatRelativeTime,
} from '@/core';
import {
  getSupportCategoryLabel,
  getSupportRequestStatusLabel,
  type SupportConversationStatus,
  type SupportConversationType,
} from '@/features/support';
import {
  CloseIcon,
  SearchIcon,
  SupportHeadsetIcon,
  UserPlusIcon,
} from '../components/AdminIcons';
import type { AdminSupportController } from './admin-support.controller';
import {
  SupportConversationStatusBadge,
  SupportConversationTypeBadge,
  SupportHistoryTimeline,
  SupportMembersSection,
  SupportReadinessBlock,
  SupportUserAvatar,
} from './SupportUiBlocks';

const CONVERSATION_TYPE_FILTERS: ReadonlyArray<{
  value: SupportConversationType | 'ALL';
  label: string;
}> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'SUPPORT', label: 'Hỗ trợ Client' },
  { value: 'ADMIN_OUTREACH', label: 'Liên hệ khiếu nại' },
  { value: 'ADMIN_DIRECT', label: 'Nội bộ Admin' },
];

const CONVERSATION_STATUS_FILTERS: ReadonlyArray<{
  value: SupportConversationStatus | 'ALL';
  label: string;
}> = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'CLOSED', label: 'Đã đóng' },
];

export interface AdminSupportConversationsTabProps {
  controller: AdminSupportController;
}

export const AdminSupportConversationsTab: React.FC<
  AdminSupportConversationsTabProps
> = ({ controller }) => {
  const { conversationsMeta, selectedConversation } = controller;
  const startItem =
    conversationsMeta.totalItems === 0
      ? 0
      : (conversationsMeta.page - 1) * conversationsMeta.limit + 1;
  const endItem = Math.min(
    conversationsMeta.page * conversationsMeta.limit,
    conversationsMeta.totalItems,
  );

  const canAddCollaborator = Boolean(
    selectedConversation &&
      selectedConversation.status === 'ACTIVE' &&
      (selectedConversation.type === 'SUPPORT' ||
        selectedConversation.type === 'ADMIN_OUTREACH'),
  );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <section
        aria-label="Bộ lọc hội thoại quản trị"
        className="rounded-xl border border-border bg-card p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="Lọc hội thoại theo phân loại"
            className="inline-flex flex-wrap items-center rounded-lg border border-border bg-background p-1 gap-0.5"
          >
            {CONVERSATION_TYPE_FILTERS.map((opt) => {
              const active = controller.conversationTypeFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() =>
                    controller.handleSelectConversationType(opt.value)
                  }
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

          <Button
            type="button"
            variant="primary"
            onClick={controller.handleOpenAdminDirectModal}
            className="h-9 px-3.5 text-xs gap-1.5"
          >
            <UserPlusIcon className="w-3.5 h-3.5" />
            <span>Liên hệ Admin khác</span>
          </Button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={controller.conversationSearchQuery}
              onChange={controller.handleConversationSearchChange}
              placeholder="Tìm theo chủ đề hội thoại hoặc thành viên..."
              aria-label="Tìm kiếm hội thoại quản trị"
              className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-8 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            {controller.conversationSearchQuery && (
              <button
                type="button"
                onClick={controller.handleClearConversationSearch}
                aria-label="Xóa từ khóa tìm kiếm hội thoại"
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:text-foreground cursor-pointer"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="admin-support-conv-status-filter"
              className="sr-only"
            >
              Lọc theo trạng thái hội thoại
            </label>
            <select
              id="admin-support-conv-status-filter"
              value={controller.conversationStatusFilter}
              onChange={(e) =>
                controller.handleSelectConversationStatus(
                  e.target.value as SupportConversationStatus | 'ALL',
                )
              }
              className="h-9 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 cursor-pointer"
            >
              {CONVERSATION_STATUS_FILTERS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {controller.hasActiveConversationFilters && (
              <Button
                type="button"
                variant="ghost"
                onClick={controller.handleResetConversationFilters}
                className="h-9 px-2.5 text-xs"
              >
                Xóa bộ lọc
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Master-Detail Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left List */}
        <section
          aria-label="Danh sách hội thoại quản trị"
          className="xl:col-span-5 rounded-xl border border-border bg-card overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3 bg-card">
            <h2 className="text-sm font-semibold text-foreground">
              Hội thoại của bạn
            </h2>
            <span className="text-xs text-muted tabular-nums">
              {conversationsMeta.totalItems.toLocaleString('vi-VN')} hội thoại
              {controller.isConversationsFetching &&
              !controller.isConversationsLoading
                ? ' • Đang cập nhật'
                : ''}
            </span>
          </div>

          {controller.isConversationsLoading ? (
            <div className="p-4">
              <LoadingState
                variant="skeleton-list"
                count={5}
                label="Đang tải danh sách hội thoại..."
              />
            </div>
          ) : controller.isConversationsError ? (
            <div className="p-4">
              <ErrorState
                compact
                title="Không thể tải danh sách hội thoại"
                description="Kết nối máy chủ bị gián đoạn khi tải hội thoại hỗ trợ."
                onRetry={controller.handleRetryConversations}
              />
            </div>
          ) : controller.conversations.length === 0 ? (
            <div className="p-4">
              <EmptyState
                compact
                icon={<SupportHeadsetIcon className="w-5 h-5" />}
                title="Chưa có hội thoại nào"
                description={
                  controller.hasActiveConversationFilters
                    ? 'Không tìm thấy hội thoại phù hợp với bộ lọc hiện tại.'
                    : 'Tiếp nhận yêu cầu hỗ trợ, liên hệ người khiếu nại hoặc mở hội thoại nội bộ với quản trị viên khác.'
                }
                action={
                  controller.hasActiveConversationFilters
                    ? {
                        label: 'Xóa bộ lọc',
                        onClick: controller.handleResetConversationFilters,
                        variant: 'outline',
                      }
                    : {
                        label: 'Liên hệ Admin khác',
                        onClick: controller.handleOpenAdminDirectModal,
                        variant: 'outline',
                      }
                }
              />
            </div>
          ) : (
            <>
              <ul className="divide-y divide-border">
                {controller.conversations.map((conv) => {
                  const isSelected = controller.selectedConversationId === conv.id;
                  const activeMembers = conv.members.filter((m) => m.isActive);
                  const peerAdmins = activeMembers
                    .filter(
                      (m) =>
                        m.memberRole !== 'CLIENT' &&
                        m.userId !== controller.currentUserId,
                    )
                    .map((m) => m.user?.fullName)
                    .filter(Boolean);

                  return (
                    <li key={conv.id}>
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() =>
                          controller.handleSelectConversation(conv.id)
                        }
                        onMouseEnter={() =>
                          controller.handlePrefetchConversation(conv.id)
                        }
                        onFocus={() =>
                          controller.handlePrefetchConversation(conv.id)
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
                            <SupportConversationTypeBadge type={conv.type} />
                            <SupportConversationStatusBadge status={conv.status} />
                          </div>
                          <span className="text-[11px] text-muted tabular-nums">
                            {formatRelativeTime(conv.updatedAt)}
                          </span>
                        </div>

                        <p className="text-sm font-semibold text-foreground line-clamp-1">
                          {conv.subject}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                          <span className="truncate">
                            {conv.client ? (
                              <>
                                Người dùng:{' '}
                                <strong className="font-medium text-foreground">
                                  {conv.client.fullName}
                                </strong>
                              </>
                            ) : peerAdmins.length > 0 ? (
                              <>
                                Quản trị viên:{' '}
                                <strong className="font-medium text-foreground">
                                  {peerAdmins.join(', ')}
                                </strong>
                              </>
                            ) : (
                              'Hội thoại quản trị'
                            )}
                          </span>
                          <span className="tabular-nums shrink-0">
                            {activeMembers.length} thành viên
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 bg-card">
                <span className="text-xs text-muted tabular-nums">
                  {startItem}–{endItem} / {conversationsMeta.totalItems}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={
                      !conversationsMeta.hasPrevPage ||
                      controller.isConversationsFetching
                    }
                    onClick={() =>
                      controller.handleConversationPageChange(
                        conversationsMeta.page - 1,
                      )
                    }
                    className="h-8 px-2.5 py-1 text-xs"
                  >
                    Trước
                  </Button>
                  <span className="px-1.5 text-xs text-muted tabular-nums">
                    {conversationsMeta.page}/
                    {Math.max(1, conversationsMeta.totalPages)}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={
                      !conversationsMeta.hasNextPage ||
                      controller.isConversationsFetching
                    }
                    onClick={() =>
                      controller.handleConversationPageChange(
                        conversationsMeta.page + 1,
                      )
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

        {/* Right Workspace */}
        <section
          aria-label="Chi tiết hội thoại quản trị"
          className="xl:col-span-7 rounded-xl border border-border bg-card p-5"
        >
          {!controller.selectedConversationId ? (
            <EmptyState
              compact
              icon={<SupportHeadsetIcon className="w-5 h-5" />}
              title="Chọn một hội thoại để xem không gian làm việc"
              description="Chọn hội thoại ở danh sách bên trái để kiểm tra thành viên tham gia, thêm quản trị viên hỗ trợ hoặc theo dõi lịch sử hội thoại."
            />
          ) : controller.isConversationDetailLoading ? (
            <LoadingState
              variant="skeleton-cards"
              count={2}
              label="Đang tải chi tiết hội thoại..."
            />
          ) : controller.isConversationDetailError || !selectedConversation ? (
            <ErrorState
              compact
              title="Không thể tải chi tiết hội thoại"
              description="Bạn không có quyền truy cập hoặc hội thoại không tồn tại."
              onRetry={controller.handleRetryConversationDetail}
            />
          ) : (
            <div className="space-y-5">
              {/* Metadata Header */}
              <div className="space-y-3 border-b border-border pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <SupportConversationTypeBadge
                      type={selectedConversation.type}
                    />
                    <SupportConversationStatusBadge
                      status={selectedConversation.status}
                    />
                    <span className="text-xs font-mono text-muted">
                      #{selectedConversation.id.slice(0, 8)}
                    </span>
                  </div>

                  {canAddCollaborator && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        controller.handleOpenAddCollaboratorModal(
                          selectedConversation.id,
                        )
                      }
                      className="h-8 px-3 py-1 text-xs gap-1.5"
                    >
                      <UserPlusIcon className="w-3.5 h-3.5 text-primary" />
                      <span>Thêm người hỗ trợ</span>
                    </Button>
                  )}
                </div>

                <h2 className="text-lg font-semibold text-foreground leading-snug">
                  {selectedConversation.subject}
                </h2>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted tabular-nums">
                  <span>
                    Khởi tạo: {formatDateTime(selectedConversation.createdAt)}
                  </span>
                  <span>
                    Cập nhật: {formatDateTime(selectedConversation.updatedAt)}
                  </span>
                  {selectedConversation.closedAt && (
                    <span>
                      Đóng lúc: {formatDateTime(selectedConversation.closedAt)}
                    </span>
                  )}
                </div>
              </div>

              {/* Client Summary if applicable */}
              {selectedConversation.client && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/50 p-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <SupportUserAvatar
                      user={selectedConversation.client}
                      fallbackLabel="U"
                      sizeClassName="h-10 w-10"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {selectedConversation.client.fullName}
                      </p>
                      <p className="text-xs text-muted truncate">
                        {selectedConversation.client.email}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-muted">
                    Người dùng
                  </span>
                </div>
              )}

              {/* Linked Request or Appeal Context */}
              {selectedConversation.request && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/40 p-3.5">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Yêu cầu hỗ trợ liên kết
                    </p>
                    <p className="text-xs font-semibold text-foreground truncate">
                      {selectedConversation.request.title}
                    </p>
                    <p className="text-xs text-muted">
                      {getSupportCategoryLabel(
                        selectedConversation.request.category,
                      )}{' '}
                      ·{' '}
                      {getSupportRequestStatusLabel(
                        selectedConversation.request.status,
                      )}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      controller.handleSelectRequest(
                        selectedConversation.request!.id,
                      )
                    }
                    onMouseEnter={() =>
                      controller.handlePrefetchRequest(
                        selectedConversation.request!.id,
                      )
                    }
                    onFocus={() =>
                      controller.handlePrefetchRequest(
                        selectedConversation.request!.id,
                      )
                    }
                    className="h-8 px-3 py-1 text-xs shrink-0"
                  >
                    Xem yêu cầu gốc
                  </Button>
                </div>
              )}

              {selectedConversation.relatedEntityType === 'POST_APPEAL' && (
                <div className="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-foreground">
                  Hội thoại được khởi tạo từ luồng <strong>Khiếu nại bài viết</strong>{' '}
                  {selectedConversation.relatedEntityId
                    ? `(#${selectedConversation.relatedEntityId.slice(0, 8)})`
                    : ''}
                  .
                </div>
              )}

              {/* Members */}
              <SupportMembersSection
                members={selectedConversation.members}
                title="Danh sách thành viên"
              />

              {/* Read-only Readiness Placeholder */}
              <SupportReadinessBlock
                hasConversation
                conversationStatus={selectedConversation.status}
                memberCount={
                  selectedConversation.members.filter((m) => m.isActive).length
                }
              />

              {/* History Log */}
              <SupportHistoryTimeline
                histories={selectedConversation.histories}
                title="Lịch sử hội thoại"
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
