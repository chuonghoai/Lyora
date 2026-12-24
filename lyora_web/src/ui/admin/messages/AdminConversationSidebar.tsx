import React from 'react';
import { AppImage, EmptyState, ErrorState, formatRelativeTime } from '@/core';
import type { AiConversationSummary } from '@/features/ai-chat';
import {
  EMPTY_MESSAGE_UNREAD_SUMMARY,
  formatMessageBadgeCount,
  type MessageUnreadSummary,
} from '@/features/messages';
import {
  getSupportConversationTypeLabel,
  type SupportConversationAudience,
  type SupportConversationSummary,
} from '@/features/support';
import { AiSidebarChannelItem } from '@/ui/shared/ai-chat';
import {
  CloseIcon,
  GroupPlusIcon,
  LockIcon,
  MessageSquareIcon,
  SearchIcon,
  UserPlusIcon,
  UsersIcon,
} from '../components/AdminIcons';

export interface AdminConversationSidebarProps {
  activeTab: SupportConversationAudience;
  searchQuery: string;
  conversations: SupportConversationSummary[];
  selectedConversationId: string | null;
  currentUserId: string | null;
  isLoading: boolean;
  isError: boolean;
  unreadSummary?: MessageUnreadSummary;
  onSelectTab: (tab: SupportConversationAudience) => void;
  onPrefetchTab: (tab: SupportConversationAudience) => void;
  onSearchChange: (value: string) => void;
  onSelectConversation: (conversationId: string) => void;
  onPrefetchConversation: (conversationId: string) => void;
  onRetry: () => void;
  onOpenDirectAdminModal: () => void;
  onOpenCreateGroupModal: () => void;
  aiConversation?: AiConversationSummary | null;
  isAiSelected?: boolean;
  onSelectAi?: () => void;
  onPrefetchAi?: () => void;
}

function getConversationDisplayMeta(
  conv: SupportConversationSummary,
  currentUserId: string | null,
): {
  title: string;
  subtitle: string;
  avatarUrl: string | null;
  isOnline: boolean;
  isGroup: boolean;
} {
  if (conv.type === 'ADMIN_GROUP') {
    const activeCount = conv.members.filter((m) => m.isActive).length;
    return {
      title: conv.subject,
      subtitle: `Nhóm Admin · ${activeCount} thành viên`,
      avatarUrl: conv.avatarUrl ?? null,
      isOnline: false,
      isGroup: true,
    };
  }

  if (conv.type === 'ADMIN_DIRECT') {
    const peer = conv.members.find(
      (m) => m.isActive && m.userId !== currentUserId,
    )?.user;
    return {
      title: peer?.fullName || conv.subject,
      subtitle: peer?.email || getSupportConversationTypeLabel(conv.type),
      avatarUrl: peer?.avatarUrl ?? null,
      isOnline: Boolean(peer?.isOnline),
      isGroup: false,
    };
  }

  const clientName = conv.client?.fullName || 'Người dùng';
  const subtitle = conv.isLocked
    ? `Đã khóa · ${conv.totalRequestCount} yêu cầu`
    : conv.activeRequestCount > 0
      ? `${conv.activeRequestCount} yêu cầu đang mở`
      : conv.subject;

  return {
    title: clientName,
    subtitle,
    avatarUrl: conv.client?.avatarUrl ?? null,
    isOnline: Boolean(conv.client?.isOnline),
    isGroup: false,
  };
}

export const AdminConversationSidebar: React.FC<
  AdminConversationSidebarProps
> = ({
  activeTab,
  searchQuery,
  conversations,
  selectedConversationId,
  currentUserId,
  isLoading,
  isError,
  unreadSummary = EMPTY_MESSAGE_UNREAD_SUMMARY,
  onSelectTab,
  onPrefetchTab,
  onSearchChange,
  onSelectConversation,
  onPrefetchConversation,
  onRetry,
  onOpenDirectAdminModal,
  onOpenCreateGroupModal,
  aiConversation = null,
  isAiSelected = false,
  onSelectAi,
  onPrefetchAi,
}) => {
  return (
    <aside
      aria-label="Danh sách hội thoại quản trị"
      className="flex h-full w-full flex-col border-r border-border bg-card md:w-80 shrink-0"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3.5 shrink-0">
        <div className="min-w-0">
          <h1 className="text-lg font-bold tracking-tight text-foreground">
            Hội thoại
          </h1>
          <p className="text-[11px] text-muted truncate">
            Trao đổi hỗ trợ & nội bộ quản trị
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenDirectAdminModal}
            title="Nhắn tin 1-1 với Admin khác"
            aria-label="Nhắn tin 1-1 với Admin khác"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:border-secondary-strong hover:bg-secondary/50 hover:text-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <UserPlusIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenCreateGroupModal}
            title="Tạo nhóm Admin"
            aria-label="Tạo nhóm Admin"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:border-secondary-strong hover:bg-secondary/50 hover:text-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <GroupPlusIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Search + 2 Audience Tabs (Người dùng / Admin) */}
      <div className="p-3 border-b border-border space-y-2.5 shrink-0">
        <div className="relative">
          <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm theo tên, email hoặc chủ đề..."
            aria-label="Tìm kiếm hội thoại"
            className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-8 text-sm text-foreground placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:text-foreground cursor-pointer"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Phân loại hội thoại theo đối tượng"
          className="grid grid-cols-2 rounded-lg border border-border bg-background p-1 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'CLIENT'}
            onClick={() => onSelectTab('CLIENT')}
            onMouseEnter={() => onPrefetchTab('CLIENT')}
            onFocus={() => onPrefetchTab('CLIENT')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              activeTab === 'CLIENT'
                ? 'bg-card text-primary shadow-xs border border-border'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <span>Người dùng</span>
            {unreadSummary.supportClient > 0 && (
              <span className="min-w-4.5 h-4.5 px-1 rounded-full bg-accent text-on-primary text-[10px] font-bold leading-none inline-flex items-center justify-center tabular-nums">
                {formatMessageBadgeCount(unreadSummary.supportClient)}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ADMIN'}
            onClick={() => onSelectTab('ADMIN')}
            onMouseEnter={() => onPrefetchTab('ADMIN')}
            onFocus={() => onPrefetchTab('ADMIN')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              activeTab === 'ADMIN'
                ? 'bg-card text-primary shadow-xs border border-border'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <span>Admin</span>
            {unreadSummary.supportAdmin > 0 && (
              <span className="min-w-4.5 h-4.5 px-1 rounded-full bg-accent text-on-primary text-[10px] font-bold leading-none inline-flex items-center justify-center tabular-nums">
                {formatMessageBadgeCount(unreadSummary.supportAdmin)}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Conversation Items */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
        {onSelectAi && (
          <AiSidebarChannelItem
            conversation={aiConversation}
            roleVariant="ADMIN"
            isSelected={isAiSelected}
            searchQuery={searchQuery}
            onSelect={onSelectAi}
            onPrefetch={onPrefetchAi}
          />
        )}
        {isLoading ? (
          Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center gap-3 rounded-xl p-3 animate-pulse"
            >
              <div className="h-11 w-11 rounded-full bg-secondary/50 shrink-0" />
              <div className="flex-1 space-y-2 min-w-0">
                <div className="h-3.5 w-3/4 rounded bg-secondary/50" />
                <div className="h-3 w-1/2 rounded bg-border/80" />
              </div>
            </div>
          ))
        ) : isError ? (
          <ErrorState
            compact
            title="Không thể tải hội thoại"
            description="Vui lòng kiểm tra kết nối máy chủ và thử lại."
            onRetry={onRetry}
          />
        ) : conversations.length === 0 ? (
          searchQuery.trim() ? (
            <EmptyState
              compact
              icon={<SearchIcon className="w-5 h-5" />}
              title="Không tìm thấy hội thoại"
              description="Không có hội thoại nào khớp với từ khóa đã nhập."
              action={{
                label: 'Xóa tìm kiếm',
                variant: 'outline',
                onClick: () => onSearchChange(''),
              }}
            />
          ) : activeTab === 'CLIENT' ? (
            <EmptyState
              compact
              icon={<MessageSquareIcon className="w-5 h-5" />}
              title="Chưa có hội thoại với người dùng"
              description="Khi bạn tiếp nhận yêu cầu hỗ trợ hoặc mở trao đổi khiếu nại, hội thoại với người dùng sẽ hiển thị tại đây."
            />
          ) : (
            <EmptyState
              compact
              icon={<UsersIcon className="w-5 h-5" />}
              title="Chưa có hội thoại nội bộ Admin"
              description="Nhắn tin 1-1 hoặc tạo nhóm trao đổi riêng giữa các quản trị viên."
              action={{
                label: 'Tạo nhóm Admin',
                variant: 'primary',
                onClick: onOpenCreateGroupModal,
              }}
            />
          )
        ) : (
          conversations.map((conv) => {
            const isSelected = conv.id === selectedConversationId;
            const meta = getConversationDisplayMeta(conv, currentUserId);
            const initial = meta.title.charAt(0).toUpperCase() || 'L';
            const unreadCount =
              unreadSummary.byConversation[`SUPPORT:${conv.id}`] ?? 0;
            const unreadLabel = formatMessageBadgeCount(unreadCount);

            return (
              <button
                key={conv.id}
                type="button"
                aria-selected={isSelected}
                onClick={() => onSelectConversation(conv.id)}
                onMouseEnter={() => onPrefetchConversation(conv.id)}
                onFocus={() => onPrefetchConversation(conv.id)}
                className={`group relative flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  isSelected
                    ? 'bg-secondary/70 text-foreground'
                    : 'hover:bg-background text-foreground'
                }`}
              >
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-primary"
                  />
                )}

                <div className="relative shrink-0">
                  {meta.avatarUrl ? (
                    <AppImage
                      src={meta.avatarUrl}
                      alt={meta.title}
                      rounded
                      className="h-11 w-11 border border-border"
                    />
                  ) : (
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-full border border-border text-sm font-bold ${
                        meta.isGroup
                          ? 'bg-secondary text-primary-active'
                          : 'bg-background text-foreground'
                      }`}
                    >
                      {meta.isGroup ? (
                        <UsersIcon className="w-5 h-5" />
                      ) : (
                        <span>{initial}</span>
                      )}
                    </div>
                  )}

                  {!meta.isGroup && meta.isOnline && (
                    <span
                      title="Đang trực tuyến"
                      className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-success ring-2 ring-card"
                    />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`truncate text-sm ${
                        isSelected
                          ? 'font-bold text-primary-active'
                          : 'font-semibold text-foreground'
                      }`}
                    >
                      {meta.title}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted tabular-nums">
                      {formatRelativeTime(conv.updatedAt)}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-1.5">
                    <span
                      className={`truncate text-xs ${
                        unreadCount > 0 && !isSelected
                          ? 'font-semibold text-foreground'
                          : 'text-muted'
                      }`}
                    >
                      {conv.lastMessage ? (
                        conv.lastMessage.type === 'SYSTEM' ? (
                          conv.lastMessage.previewText
                        ) : (
                          <>
                            <span className="font-medium text-foreground">
                              {conv.lastMessage.senderName}:{' '}
                            </span>
                            {conv.lastMessage.previewText}
                          </>
                        )
                      ) : (
                        meta.subtitle
                      )}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {unreadLabel && (
                        <span className="min-w-5 h-5 px-1.5 rounded-full bg-accent text-on-primary text-[11px] font-bold leading-none inline-flex items-center justify-center tabular-nums">
                          {unreadLabel}
                        </span>
                      )}
                      {conv.isLocked && (
                        <span
                          title="Hội thoại đã khóa gửi tin nhắn"
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-border bg-background px-1.5 py-0.5 text-[10px] font-semibold text-muted"
                        >
                          <LockIcon className="w-2.5 h-2.5" />
                          Khóa
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
