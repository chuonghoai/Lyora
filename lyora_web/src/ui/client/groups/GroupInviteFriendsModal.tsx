import React, { useEffect, useState } from 'react';
import { AppImage, Button, EmptyState } from '@/core';
import type { FriendDiscoveryItem } from '@/features/friends';
import { CheckIcon, CloseIcon, SearchIcon, UsersIcon } from '../home/ClientIcons';

export interface GroupInviteFriendsModalProps {
  isOpen: boolean;
  groupName: string;
  friends: FriendDiscoveryItem[];
  existingMemberIds: Set<string>;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (userIds: string[]) => Promise<void>;
}

export const GroupInviteFriendsModal: React.FC<GroupInviteFriendsModalProps> = ({
  isOpen,
  groupName,
  friends,
  existingMemberIds,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setSelectedIds([]);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const normalized = search.trim().toLowerCase();
  const candidates = friends.filter((f) => {
    if (existingMemberIds.has(f.id)) return false;
    if (f.isBlockedByMe || f.isBlockedByPartner) return false;
    if (!normalized) return true;
    return f.fullName.toLowerCase().includes(normalized);
  });

  const toggleUser = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : prev.length >= 20
          ? prev
          : [...prev, userId],
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Mời bạn bè vào nhóm ${groupName}`}
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md max-h-[85vh] flex flex-col rounded-2xl border border-border bg-card shadow-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Mời bạn bè tham gia nhóm
            </h3>
            <p className="text-xs text-muted mt-0.5 truncate">{groupName}</p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground cursor-pointer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-border">
          <div className="relative">
            <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm bạn bè để mời..."
              className="h-9 w-full rounded-full border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5">
          {candidates.length === 0 ? (
            <EmptyState
              compact
              icon={<UsersIcon className="w-5 h-5" />}
              title="Không có bạn bè khả dụng"
              description="Bạn bè của bạn đã tham gia nhóm này hoặc không khớp từ khóa tìm kiếm."
            />
          ) : (
            candidates.map((friend) => {
              const checked = selectedIds.includes(friend.id);
              return (
                <button
                  key={friend.id}
                  type="button"
                  onClick={() => toggleUser(friend.id)}
                  className={`w-full flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                    checked
                      ? 'border-primary bg-secondary/40'
                      : 'border-border bg-card hover:bg-background'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {friend.avatarUrl ? (
                      <AppImage
                        src={friend.avatarUrl}
                        alt={friend.fullName}
                        rounded
                        className="h-9 w-9 shrink-0 border border-border"
                      />
                    ) : (
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                        {friend.fullName.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="truncate text-sm font-medium text-foreground">
                      {friend.fullName}
                    </span>
                  </div>
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      checked
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-border bg-card'
                    }`}
                  >
                    {checked && <CheckIcon className="w-3 h-3" />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3.5">
          <span className="text-xs text-muted tabular-nums">
            Đã chọn {selectedIds.length} người
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onClose}
              className="h-9 px-3 text-xs"
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={selectedIds.length === 0}
              isLoading={isSubmitting}
              onClick={() => void onSubmit(selectedIds)}
              className="h-9 px-4 text-xs"
            >
              Gửi lời mời
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
