import React from 'react';
import { formatRelativeTime } from '@/core';
import webIconSymbol from '@/core/assets/web_icon_symbol.svg';
import type { AiConversationSummary } from '@/features/ai-chat';

export interface AiSidebarChannelItemProps {
  conversation: AiConversationSummary | null;
  roleVariant: 'CLIENT' | 'ADMIN';
  isSelected: boolean;
  searchQuery?: string;
  onSelect: () => void;
  onPrefetch?: () => void;
}

function foldForSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

export const AiSidebarChannelItem: React.FC<AiSidebarChannelItemProps> = ({
  conversation,
  roleVariant,
  isSelected,
  searchQuery = '',
  onSelect,
  onPrefetch,
}) => {
  const roleLabel =
    conversation?.assistantRoleLabel ||
    (roleVariant === 'ADMIN' ? 'Trợ lý Quản trị' : 'Trợ lý Lyora');

  const trimmedSearch = searchQuery.trim();
  if (trimmedSearch.length > 0) {
    const foldedQuery = foldForSearch(trimmedSearch);
    const haystack = foldForSearch(
      [
        'lyora ai',
        'tro ly',
        'chatbot',
        'ho tro web',
        roleLabel,
        conversation?.lastMessage?.previewText ?? '',
      ].join(' '),
    );
    if (!haystack.includes(foldedQuery)) {
      return null;
    }
  }

  const lastMsg = conversation?.lastMessage ?? null;
  const isAvailable = conversation?.isAiAvailable ?? true;
  const previewText = lastMsg
    ? `${lastMsg.senderRole === 'USER' ? 'Bạn: ' : ''}${lastMsg.previewText}`
    : roleVariant === 'ADMIN'
      ? 'Hỏi cách vận hành & kiểm duyệt trên Lyora'
      : 'Hỏi cách dùng, thao tác & tính năng Lyora';

  return (
    <div className="mb-1.5 border-b border-border pb-1.5">
      <button
        type="button"
        onClick={onSelect}
        onMouseEnter={onPrefetch}
        onFocus={onPrefetch}
        aria-selected={isSelected}
        className={`group relative flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
          isSelected
            ? 'bg-secondary/80 text-foreground'
            : 'bg-background/60 text-foreground hover:bg-background'
        }`}
      >
        {isSelected && (
          <span
            aria-hidden="true"
            className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-primary"
          />
        )}

        <div className="relative shrink-0">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-secondary-strong/80 bg-secondary p-2">
            <img
              src={webIconSymbol}
              alt=""
              aria-hidden="true"
              className="h-full w-full"
            />
          </div>
          <span
            title={isAvailable ? 'Sẵn sàng hỗ trợ' : 'Tạm ngưng'}
            className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-card ${
              isAvailable ? 'bg-success' : 'bg-muted'
            }`}
          />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`truncate text-sm ${
                  isSelected
                    ? 'font-bold text-primary-active'
                    : 'font-semibold text-foreground'
                }`}
              >
                Lyora AI
              </span>
              <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-primary-active border border-secondary-strong/50">
                {roleLabel}
              </span>
            </div>
            {lastMsg?.createdAt && (
              <span className="shrink-0 text-[11px] text-muted tabular-nums">
                {formatRelativeTime(lastMsg.createdAt)}
              </span>
            )}
          </div>

          <p className="mt-0.5 truncate text-xs text-muted">{previewText}</p>
        </div>
      </button>
    </div>
  );
};
