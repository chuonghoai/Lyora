import React, { useEffect, useMemo, useState } from 'react';
import { AppImage, Button, Input, LoadingSpinner } from '@/core';
import {
  formatLastMessagePreview,
  type ChatMessage,
  type MessageConversationScope,
} from '@/features/messages';
import {
  ChatCloseIcon,
  ChatForwardIcon,
  ChatSearchIcon,
} from './ChatIcons';

export interface ForwardTargetConversation {
  id: string;
  scope: MessageConversationScope;
  title: string;
  subtitle?: string | null;
  avatarUrl?: string | null;
}

export interface ChatForwardMessageModalProps {
  isOpen: boolean;
  message: ChatMessage | null;
  targets: ForwardTargetConversation[];
  onClose: () => void;
  onForwardToTarget: (
    message: ChatMessage,
    target: ForwardTargetConversation,
  ) => Promise<void>;
}

export const ChatForwardMessageModal: React.FC<
  ChatForwardMessageModalProps
> = ({ isOpen, message, targets, onClose, onForwardToTarget }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [sendingTargetKey, setSendingTargetKey] = useState<string | null>(null);
  const [sentKeys, setSentKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isOpen) {
      setSearchTerm('');
      setSentKeys({});
    }
  }, [isOpen, message?.id]);

  const filteredTargets = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return targets;
    return targets.filter(
      (item) =>
        item.title.toLowerCase().includes(query) ||
        (item.subtitle ?? '').toLowerCase().includes(query),
    );
  }, [searchTerm, targets]);

  if (!isOpen || !message) return null;

  const previewSummary = formatLastMessagePreview(message);

  const handleSend = async (target: ForwardTargetConversation) => {
    const key = `${target.scope}:${target.id}`;
    if (sendingTargetKey) return;
    setSendingTargetKey(key);
    try {
      await onForwardToTarget(message, target);
      setSentKeys((prev) => ({ ...prev, [key]: true }));
    } finally {
      setSendingTargetKey(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chia sẻ tin nhắn đến hội thoại khác"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
              <ChatForwardIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground">
                Chia sẻ tin nhắn
              </h3>
              <p className="truncate text-xs text-muted">{previewSummary}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại chia sẻ tin nhắn"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground cursor-pointer transition-colors"
          >
            <ChatCloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="border-b border-border px-4 py-3">
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm kiếm cuộc hội thoại..."
            aria-label="Tìm kiếm cuộc hội thoại để chia sẻ"
            endAdornment={<ChatSearchIcon className="h-4 w-4 text-muted" />}
          />
        </div>

        {/* Target List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {filteredTargets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-background/60 p-6 text-center text-xs text-muted">
              Không tìm thấy hội thoại phù hợp để chuyển tiếp tin nhắn.
            </div>
          ) : (
            filteredTargets.map((target) => {
              const key = `${target.scope}:${target.id}`;
              const isSendingThis = sendingTargetKey === key;
              const isAlreadySent = Boolean(sentKeys[key]);
              const initial = target.title.charAt(0).toUpperCase() || 'L';

              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/40 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {target.avatarUrl ? (
                      <AppImage
                        src={target.avatarUrl}
                        alt={target.title}
                        rounded
                        className="h-9 w-9 shrink-0 border border-border"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-primary-active border border-border">
                        {initial}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {target.title}
                      </p>
                      {target.subtitle && (
                        <p className="truncate text-[11px] text-muted">
                          {target.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant={isAlreadySent ? 'outline' : 'primary'}
                    disabled={isSendingThis || Boolean(sendingTargetKey) || isAlreadySent}
                    onClick={() => {
                      void handleSend(target);
                    }}
                    className="h-8 px-3 text-xs shrink-0"
                  >
                    {isSendingThis ? (
                      <LoadingSpinner size="sm" />
                    ) : isAlreadySent ? (
                      'Đã gửi'
                    ) : (
                      'Gửi'
                    )}
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
