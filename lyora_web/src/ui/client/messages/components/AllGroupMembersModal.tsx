import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppImage, Button, LoadingSpinner } from '@/core';
import {
  useInfiniteGroupMembersQuery,
  type ConversationMember,
} from '@/features/conversations';
import {
  CloseIcon,
  SearchIcon,
  UserPlusIcon,
  UsersIcon,
} from './ConversationIcons';

export interface AllGroupMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  conversationId: string | null;
  currentUserId?: string;
  blockedByMeUserIds?: ReadonlySet<string>;
  onOpenUserProfile?: (userId: string) => void;
  onInviteMembers: () => void;
}

export const AllGroupMembersModal: React.FC<AllGroupMembersModalProps> = ({
  isOpen,
  onClose,
  conversationId,
  currentUserId,
  blockedByMeUserIds,
  onOpenUserProfile,
  onInviteMembers,
}) => {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const scrollRootRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!isOpen) {
      setSearch('');
      setDebouncedSearch('');
    }
  }, [isOpen]);

  const membersQuery = useInfiniteGroupMembersQuery(
    conversationId,
    debouncedSearch,
    { enabled: isOpen && Boolean(conversationId), limit: 20 },
  );

  const members = useMemo(
    () =>
      (membersQuery.data?.pages ?? []).flatMap((p) =>
        Array.isArray(p?.items)
          ? p.items.filter((m): m is ConversationMember => Boolean(m?.userId))
          : [],
      ),
    [membersQuery.data],
  );
  const totalItems = membersQuery.data?.pages[0]?.meta?.totalItems ?? members.length;

  useEffect(() => {
    if (!isOpen) return;
    const root = scrollRootRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0]?.isIntersecting &&
          membersQuery.hasNextPage &&
          !membersQuery.isFetchingNextPage
        ) {
          void membersQuery.fetchNextPage();
        }
      },
      { root, rootMargin: '120px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isOpen, membersQuery.hasNextPage, membersQuery.isFetchingNextPage, membersQuery.fetchNextPage]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tất cả thành viên nhóm"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
              <UsersIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-foreground truncate">
                Thành viên nhóm ({totalItems})
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng danh sách thành viên"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground cursor-pointer"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-border px-4 py-3 space-y-2.5">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm thành viên trong nhóm..."
              className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              onClose();
              onInviteMembers();
            }}
            className="h-9 w-full gap-1.5 text-xs"
          >
            <UserPlusIcon className="h-4 w-4" />
            <span>Mời thành viên</span>
          </Button>
        </div>

        <div ref={scrollRootRef} className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-0">
          {membersQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted">
              <LoadingSpinner size="sm" />
              <span>Đang tải danh sách thành viên...</span>
            </div>
          ) : membersQuery.isError ? (
            <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
              <p className="text-xs text-muted">
                Không thể tải danh sách thành viên. Vui lòng thử lại.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => void membersQuery.refetch()}
                className="h-8 px-3 text-xs"
              >
                Thử lại
              </Button>
            </div>
          ) : members.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted">
              Không tìm thấy thành viên phù hợp.
            </p>
          ) : (
            members.map((member) => {
              const isMe = member.userId === currentUserId;
              const isBlocked = Boolean(
                !isMe && (member.isBlockedByMe || blockedByMeUserIds?.has(member.userId)),
              );
              const initial = (member.user?.fullName || 'U').charAt(0).toUpperCase();
              return (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/50 p-2.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenUserProfile?.(member.userId);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                  >
                    {member.user?.avatarUrl ? (
                      <AppImage
                        src={member.user.avatarUrl}
                        alt={member.user.fullName}
                        rounded
                        className="h-9 w-9 border border-border"
                      />
                    ) : (
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-secondary text-xs font-bold text-primary">
                        {initial}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {member.user?.fullName}
                        {isMe && <span className="ml-1 font-normal text-muted">(Bạn)</span>}
                      </p>
                      <p className="text-[11px] text-muted">
                        {member.role === 'OWNER' ? 'Trưởng nhóm' : 'Thành viên'}
                      </p>
                    </div>
                  </button>
                  {isBlocked && (
                    <span className="shrink-0 rounded bg-error/10 px-1.5 py-0.5 text-[10px] font-semibold text-error">
                      Đã chặn
                    </span>
                  )}
                </div>
              );
            })
          )}
          <div ref={sentinelRef} className="flex h-8 items-center justify-center">
            {membersQuery.isFetchingNextPage && <LoadingSpinner size="sm" />}
          </div>
        </div>
      </div>
    </div>
  );
};
