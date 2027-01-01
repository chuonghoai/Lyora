import React from 'react';
import { Button } from '@/core';
import type { PendingBlockedGroupInvitation } from '@/features/conversations';
import { BanIcon } from './ConversationIcons';

export interface BlockedGroupInviteConsentModalProps {
  invitation: PendingBlockedGroupInvitation | null;
  isSubmitting?: boolean;
  onRespond: (requestId: string, accept: boolean) => void;
}

export const BlockedGroupInviteConsentModal: React.FC<
  BlockedGroupInviteConsentModalProps
> = ({ invitation, isSubmitting = false, onRespond }) => {
  if (!invitation) return null;

  const blockedNames = invitation.blockedUserNames.join(', ');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xác nhận tham gia nhóm có người đã chặn"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-foreground/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
            <BanIcon className="h-5 w-5" />
          </span>
          <div className="space-y-1.5 min-w-0">
            <h3 className="text-base font-bold text-foreground">
              Cảnh báo người đã chặn trong nhóm
            </h3>
            <p className="text-sm text-muted leading-relaxed">
              Người bạn chặn (<strong className="text-foreground">{blockedNames}</strong>) đang ở trong nhóm{' '}
              <strong className="text-foreground">"{invitation.conversationTitle}"</strong>, bạn có muốn vào hay không?
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => onRespond(invitation.requestId, false)}
          >
            Không vào
          </Button>
          <Button
            type="button"
            variant="primary"
            isLoading={isSubmitting}
            onClick={() => onRespond(invitation.requestId, true)}
          >
            Vẫn vào
          </Button>
        </div>
      </div>
    </div>
  );
};
