import React from 'react';
import { Button, EmptyState } from '@/core';
import type { SupportConversationMember } from '@/features/support';
import { CloseIcon, CrownIcon, UsersIcon } from '../components/AdminIcons';
import { AdminDialog } from '../posts/AdminDialog';
import { SupportUserAvatar } from '../support/SupportUiBlocks';

export interface TransferAdminGroupOwnerModalProps {
  isOpen: boolean;
  members: SupportConversationMember[];
  selectedAdminId: string | null;
  isSubmitting: boolean;
  onSelectAdmin: (adminId: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export const TransferAdminGroupOwnerModal: React.FC<
  TransferAdminGroupOwnerModalProps
> = ({
  isOpen,
  members,
  selectedAdminId,
  isSubmitting,
  onSelectAdmin,
  onConfirm,
  onClose,
}) => {
  return (
    <AdminDialog
      open={isOpen}
      onClose={onClose}
      labelledBy="transfer-admin-group-owner-title"
      maxWidthClassName="max-w-md"
      disableDismiss={isSubmitting}
    >
      <div className="flex max-h-[min(85dvh,600px)] flex-col overflow-hidden rounded-2xl bg-card">
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-secondary-strong bg-secondary text-primary-active">
              <CrownIcon className="w-4 h-4" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <h2
                id="transfer-admin-group-owner-title"
                className="text-base font-semibold text-foreground"
              >
                Trao quyền trưởng nhóm
              </h2>
              <p className="text-xs text-muted leading-relaxed">
                Chọn 1 thành viên để trở thành trưởng nhóm mới. Sau khi chuyển quyền, bạn sẽ trở thành thành viên thường của nhóm.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại trao quyền trưởng nhóm"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted hover:bg-background hover:text-foreground cursor-pointer disabled:opacity-50"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
          {members.length === 0 ? (
            <EmptyState
              compact
              icon={<UsersIcon className="w-5 h-5" />}
              title="Chưa có thành viên khả dụng"
              description="Nhóm hiện chưa có thành viên quản trị khác để chuyển quyền trưởng nhóm."
            />
          ) : (
            <ul className="space-y-2" role="radiogroup" aria-label="Chọn thành viên nhận quyền trưởng nhóm">
              {members.map((member) => {
                const isSelected = selectedAdminId === member.userId;
                const displayName =
                  member.user?.fullName || 'Quản trị viên';

                return (
                  <li key={member.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={isSubmitting}
                      onClick={() => onSelectAdmin(member.userId)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer disabled:opacity-50 ${
                        isSelected
                          ? 'border-primary bg-secondary/50'
                          : 'border-border bg-background/40 hover:bg-background'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <SupportUserAvatar
                          user={member.user}
                          fallbackLabel={displayName}
                          sizeClassName="h-9 w-9"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {displayName}
                          </p>
                          <p className="text-xs text-muted truncate">
                            {member.user?.email || 'Thành viên nhóm'}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          isSelected
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-border bg-card text-muted'
                        }`}
                      >
                        {isSelected ? 'Đã chọn' : 'Chọn'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2.5 border-t border-border px-5 py-3.5 bg-background/40 shrink-0">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-9 px-3.5 text-xs"
          >
            Hủy
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={isSubmitting || !selectedAdminId || members.length === 0}
            isLoading={isSubmitting}
            onClick={onConfirm}
            className="h-9 px-4 text-xs"
          >
            Xác nhận trao quyền
          </Button>
        </footer>
      </div>
    </AdminDialog>
  );
};
