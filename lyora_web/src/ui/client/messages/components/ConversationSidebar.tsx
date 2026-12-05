import React from 'react';
import { AppImage, EmptyState, ErrorState, formatRelativeTime } from '@/core';
import type { ConversationSummary } from '@/features/conversations';
import {
  getSupportConversationTypeLabel,
  type SupportConversationSummary,
} from '@/features/support';
import type { MessagesFilterType } from '../messages.controller';
import {
  LockIcon,
  PlusIcon,
  SearchIcon,
  SupportHeadsetIcon,
  UserIcon,
  UsersIcon,
} from './ConversationIcons';
import { ConversationListItem } from './ConversationListItem';

interface ConversationSidebarProps {
  conversations: ConversationSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onPrefetch?: (id: string) => void;
  isLoading: boolean;
  isError?: boolean;
  onRetry?: () => void;
  filterType: MessagesFilterType;
  onFilterChange: (type: MessagesFilterType) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onOpenDirectModal: () => void;
  onOpenGroupModal: () => void;
  supportConversations?: SupportConversationSummary[];
  selectedSupportId?: string | null;
  onSelectSupport?: (id: string) => void;
  onPrefetchSupport?: (id: string) => void;
  isLoadingSupport?: boolean;
  isSupportError?: boolean;
  onRetrySupport?: () => void;
  onOpenSupportPage?: () => void;
}

export const ConversationSidebar: React.FC<ConversationSidebarProps> = ({
  conversations,
  selectedId,
  onSelect,
  onPrefetch,
  isLoading,
  isError = false,
  onRetry,
  filterType,
  onFilterChange,
  searchQuery,
  onSearchChange,
  onOpenDirectModal,
  onOpenGroupModal,
  supportConversations = [],
  selectedSupportId = null,
  onSelectSupport,
  onPrefetchSupport,
  isLoadingSupport = false,
  isSupportError = false,
  onRetrySupport,
  onOpenSupportPage,
}) => {
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  const isSupportTab = filterType === 'SUPPORT';

  return (
    <aside className="flex h-full w-full flex-col border-r border-border bg-card md:w-80 shrink-0">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-border p-4">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Tin nhắn
        </h1>

        <div className="relative">
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            aria-label="Tạo cuộc hội thoại mới"
            aria-expanded={isMenuOpen}
            className="group min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-foreground hover:text-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <PlusIcon className="h-6 w-6" />
          </button>

          {/* New Chat Dropdown Menu */}
          {isMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => setIsMenuOpen(false)}
              />
              <div className="absolute right-0 top-full mt-1.5 z-30 w-48 rounded-xl border border-border bg-card p-1.5 shadow-md">
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenDirectModal();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-background hover:text-primary transition-colors cursor-pointer text-left"
                >
                  <UserIcon className="h-4 w-4" />
                  <span>Tin nhắn 1-1</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenGroupModal();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-background hover:text-primary transition-colors cursor-pointer text-left"
                >
                  <UsersIcon className="h-4 w-4" />
                  <span>Tạo nhóm chat</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Search Input & Filter Tabs */}
      <div className="p-3 border-b border-border">
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-muted">
            <SearchIcon className="h-4 w-4" />
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              isSupportTab
                ? 'Tìm hội thoại hỗ trợ...'
                : 'Tìm kiếm hội thoại...'
            }
            className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        {/* Filter Tabs */}
        <div
          role="tablist"
          aria-label="Phân loại cuộc hội thoại"
          className="mt-2.5 flex items-center gap-1 overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filterType === 'ALL'}
            onClick={() => onFilterChange('ALL')}
            className={`min-h-[36px] shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              filterType === 'ALL'
                ? 'bg-secondary text-primary font-semibold'
                : 'text-muted hover:bg-background hover:text-foreground'
            }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterType === 'DIRECT'}
            onClick={() => onFilterChange('DIRECT')}
            className={`min-h-[36px] shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              filterType === 'DIRECT'
                ? 'bg-secondary text-primary font-semibold'
                : 'text-muted hover:bg-background hover:text-foreground'
            }`}
          >
            Cá nhân
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterType === 'GROUP'}
            onClick={() => onFilterChange('GROUP')}
            className={`min-h-[36px] shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              filterType === 'GROUP'
                ? 'bg-secondary text-primary font-semibold'
                : 'text-muted hover:bg-background hover:text-foreground'
            }`}
          >
            Nhóm
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterType === 'SUPPORT'}
            onClick={() => onFilterChange('SUPPORT')}
            className={`min-h-[36px] shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              filterType === 'SUPPORT'
                ? 'bg-secondary text-primary font-semibold'
                : 'text-muted hover:bg-background hover:text-foreground'
            }`}
          >
            Hỗ trợ
          </button>
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {isSupportTab ? (
          isLoadingSupport ? (
            Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 rounded-xl p-3 animate-pulse"
              >
                <div className="h-12 w-12 rounded-full bg-secondary/50" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-secondary/50" />
                  <div className="h-3 w-1/2 rounded bg-secondary/40" />
                </div>
              </div>
            ))
          ) : isSupportError ? (
            <ErrorState
              compact
              title="Không thể tải hội thoại hỗ trợ"
              description="Vui lòng kiểm tra kết nối và thử lại."
              onRetry={onRetrySupport}
            />
          ) : supportConversations.length === 0 ? (
            searchQuery.trim() ? (
              <EmptyState
                compact
                title="Không tìm thấy hội thoại hỗ trợ"
                description="Không có hội thoại hỗ trợ nào khớp với từ khóa của bạn."
                action={{
                  label: 'Xóa tìm kiếm',
                  variant: 'outline',
                  onClick: () => onSearchChange(''),
                }}
              />
            ) : (
              <EmptyState
                compact
                icon={<SupportHeadsetIcon className="h-5 w-5" />}
                title="Chưa có hội thoại hỗ trợ nào"
                description="Khi Quản trị viên tiếp nhận yêu cầu hỗ trợ hoặc liên hệ xử lý khiếu nại, hội thoại sẽ hiển thị tại đây."
                action={
                  onOpenSupportPage
                    ? {
                        label: 'Đi tới Liên hệ hỗ trợ',
                        variant: 'primary',
                        onClick: onOpenSupportPage,
                      }
                    : undefined
                }
              />
            )
          ) : (
            supportConversations.map((conv) => {
              const isSelected = conv.id === selectedSupportId;
              const adminUser = conv.primaryAdmin;
              const displayName =
                adminUser?.fullName || 'Đội ngũ Quản trị viên Lyora';
              const initial = displayName.charAt(0).toUpperCase();

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectSupport?.(conv.id)}
                  onMouseEnter={() => onPrefetchSupport?.(conv.id)}
                  onFocus={() => onPrefetchSupport?.(conv.id)}
                  aria-selected={isSelected}
                  className={`group flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    isSelected
                      ? 'bg-secondary text-primary font-semibold'
                      : 'text-foreground hover:bg-background'
                  }`}
                >
                  <div className="relative shrink-0">
                    {adminUser?.avatarUrl ? (
                      <AppImage
                        src={adminUser.avatarUrl}
                        alt={displayName}
                        rounded
                        className="h-12 w-12 border border-border"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-secondary text-sm font-bold text-primary-active">
                        {initial}
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <h3 className="truncate text-sm font-semibold leading-tight">
                        {displayName}
                      </h3>
                      <span className="shrink-0 text-[11px] text-muted tabular-nums">
                        {formatRelativeTime(conv.updatedAt)}
                      </span>
                    </div>

                    <p className="mt-0.5 truncate text-xs text-muted">
                      {conv.lastMessage ? (
                        <>
                          <span className="font-medium text-foreground">
                            {conv.lastMessage.senderName}:{' '}
                          </span>
                          {conv.lastMessage.previewText}
                        </>
                      ) : (
                        conv.subject
                      )}
                    </p>

                    <div className="mt-1 flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center rounded bg-secondary/70 px-1.5 py-0.5 text-[10px] font-medium text-primary-active">
                        {getSupportConversationTypeLabel(conv.type)}
                      </span>
                      {conv.isLocked ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full border border-border bg-background px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                          <LockIcon className="h-2.5 w-2.5" />
                          Đã khóa
                        </span>
                      ) : (
                        conv.activeRequestCount > 0 && (
                          <span className="text-[10px] font-medium text-success">
                            {conv.activeRequestCount} yêu cầu đang mở
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )
        ) : isLoading ? (
          Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center gap-3 rounded-xl p-3 animate-pulse"
            >
              <div className="h-12 w-12 rounded-full bg-secondary/50" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-3/4 rounded bg-secondary/50" />
                <div className="h-3 w-1/2 rounded bg-secondary/40" />
              </div>
            </div>
          ))
        ) : isError ? (
          <ErrorState
            compact
            title="Không thể tải hội thoại"
            description="Vui lòng kiểm tra kết nối và thử lại."
            onRetry={onRetry}
          />
        ) : conversations.length === 0 ? (
          searchQuery.trim() ? (
            <EmptyState
              compact
              title="Không tìm thấy hội thoại"
              description="Không có cuộc hội thoại nào phù hợp với từ khóa bạn nhập."
              action={{
                label: 'Xóa tìm kiếm',
                variant: 'outline',
                onClick: () => onSearchChange(''),
              }}
            />
          ) : filterType !== 'ALL' ? (
            <EmptyState
              compact
              title={
                filterType === 'DIRECT'
                  ? 'Chưa có tin nhắn 1-1 nào'
                  : 'Chưa có nhóm trò chuyện nào'
              }
              description="Thử chuyển về Tất cả để xem toàn bộ hội thoại của bạn."
              action={{
                label: 'Xem tất cả',
                variant: 'outline',
                onClick: () => onFilterChange('ALL'),
              }}
            />
          ) : (
            <EmptyState
              compact
              title="Chưa có cuộc trò chuyện nào"
              description="Hãy tạo cuộc trò chuyện mới để bắt đầu kết nối với bạn bè."
              action={{
                label: 'Bắt đầu trò chuyện',
                variant: 'primary',
                onClick: onOpenDirectModal,
              }}
            />
          )
        ) : (
          conversations.map((conv) => (
            <ConversationListItem
              key={conv.id}
              conversation={conv}
              isSelected={conv.id === selectedId}
              onSelect={onSelect}
              onPrefetch={onPrefetch}
            />
          ))
        )}
      </div>
    </aside>
  );
};
