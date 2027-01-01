import React, { useEffect, useState } from 'react';
import { AppImage, Button, EmptyState, ErrorState, LoadingState } from '@/core';
import type { GroupMemberItem } from '@/features/groups';
import { CloseIcon } from '../home/ClientIcons';

export interface GroupTransferOwnerModalProps {
  isOpen: boolean;
  groupName: string;
  candidates: GroupMemberItem[];
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirmTransfer: (targetUserId: string) => Promise<void>;
}

export const GroupTransferOwnerModal: React.FC<GroupTransferOwnerModalProps> = ({
  isOpen,
  groupName,
  candidates,
  isLoading = false,
  isError = false,
  onRetry,
  isSubmitting,
  onClose,
  onConfirmTransfer,
}) => {
  const [selectedUserId, setSelectedUserId] = useState<string>('');

  useEffect(() => {
    if (!isOpen) {
      setSelectedUserId('');
      return;
    }
    setSelectedUserId((prev) =>
      prev && candidates.some((c) => c.userId === prev) ? prev : '',
    );
  }, [isOpen, candidates]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Chuyển quyền quản trị chính"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-md space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-foreground">
              Chuyển quyền quản trị chính
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Chọn một thành viên để tiếp quản quyền Quản trị viên chính cho nhóm <strong className="text-foreground">{groupName}</strong> trước khi rời nhóm.
            </p>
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

        <div className="max-h-60 overflow-y-auto space-y-1.5">
          {isLoading ? (
            <LoadingState
              variant="skeleton-list"
              count={3}
              label="Đang tải danh sách thành viên..."
            />
          ) : isError ? (
            <ErrorState
              compact
              title="Không thể tải danh sách thành viên"
              description="Vui lòng thử lại sau giây lát."
              onRetry={onRetry}
            />
          ) : candidates.length === 0 ? (
            <EmptyState
              compact
              title="Không có thành viên phù hợp"
              description="Chưa tìm thấy thành viên nào khác để chuyển quyền quản trị chính."
            />
          ) : (
            candidates.map((member) => (
              <button
                key={member.userId}
                type="button"
                onClick={() => setSelectedUserId(member.userId)}
                className={`w-full flex items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                  selectedUserId === member.userId
                    ? 'border-primary bg-secondary/40'
                    : 'border-border bg-card hover:bg-background'
                }`}
              >
                {member.user.avatarUrl ? (
                  <AppImage
                    src={member.user.avatarUrl}
                    alt={member.user.fullName}
                    rounded
                    className="h-9 w-9 shrink-0 border border-border"
                  />
                ) : (
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                    {member.user.fullName.charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {member.user.fullName}
                  </p>
                  <p className="text-[11px] text-muted">
                    {member.role === 'ADMIN' ? 'Quản trị viên' : 'Thành viên'}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!selectedUserId || isLoading || isError}
            isLoading={isSubmitting}
            onClick={() => void onConfirmTransfer(selectedUserId)}
          >
            Chuyển quyền & Tiếp tục
          </Button>
        </div>
      </div>
    </div>
  );
};
