import React, { useEffect, useState } from 'react';
import { LoadingSpinner, formatConversationSidebarTime } from '@/core';
import {
  messageService,
  type ChatMessage,
  type MessageConversationScope,
} from '@/features/messages';
import { ChatCloseIcon, ChatSearchIcon } from './ChatIcons';

export interface ConversationMessageSearchBarProps {
  scope: MessageConversationScope;
  conversationId: string;
  isOpen: boolean;
  onClose: () => void;
  onSelectMessage: (messageId: string) => void;
}

function renderHighlightedSnippet(text: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === trimmed.toLowerCase() ? (
      <mark key={idx} className="rounded bg-secondary px-0.5 font-semibold text-primary-active">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    ),
  );
}

export const ConversationMessageSearchBar: React.FC<
  ConversationMessageSearchBarProps
> = ({ scope, conversationId, isOpen, onClose, onSelectMessage }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setResults([]);
      setHasSearched(false);
    }
  }, [isOpen, conversationId]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setHasSearched(false);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    const timer = window.setTimeout(() => {
      void messageService
        .searchMessages(scope, conversationId, { q: trimmed, page: 1, limit: 20 })
        .then((res) => {
          if (cancelled) return;
          setResults(Array.isArray(res?.items) ? res.items : []);
          setHasSearched(true);
        })
        .catch(() => {
          if (cancelled) return;
          setResults([]);
          setHasSearched(true);
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [scope, conversationId, query, isOpen]);

  if (!isOpen) return null;

  return (
    <div className="border-b border-border bg-card px-4 py-2.5 shadow-xs z-10 space-y-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <ChatSearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm kiếm tin nhắn trong hội thoại..."
            className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng tìm kiếm tin nhắn"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground cursor-pointer"
        >
          <ChatCloseIcon className="h-4 w-4" />
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-2 text-xs text-muted">
          <LoadingSpinner size="sm" />
          <span>Đang tìm tin nhắn...</span>
        </div>
      ) : hasSearched && results.length === 0 ? (
        <p className="py-1.5 text-center text-xs text-muted">
          Không tìm thấy tin nhắn nào khớp với "{query.trim()}".
        </p>
      ) : results.length > 0 ? (
        <div className="max-h-56 overflow-y-auto divide-y divide-border/60 rounded-xl border border-border bg-background/60">
          {results.map((msg) => (
            <button
              key={msg.id}
              type="button"
              onClick={() => onSelectMessage(msg.id)}
              className="flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-secondary/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-foreground truncate">
                  {msg.sender?.fullName || 'Người dùng Lyora'}
                </span>
                <span className="shrink-0 text-muted tabular-nums">
                  {formatConversationSidebarTime(msg.createdAt)}
                </span>
              </div>
              <p className="line-clamp-2 text-xs text-muted">
                {renderHighlightedSnippet(msg.content ?? '', query)}
              </p>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};
