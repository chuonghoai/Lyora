import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppImage, LoadingSpinner, useClickOutside, useDebounce } from '@/core';
import {
  useHashtagSuggestionsQuery,
  useMentionSuggestionsQuery,
  type HashtagSummary,
  type MentionSuggestionUser,
  type TextMentionInput,
} from '@/features/hashtags';
import {
  adjustMentionsOnTextChange,
  detectActiveSocialTrigger,
  insertSocialSuggestion,
  type ActiveSocialTrigger,
} from './socialTextParser';

export interface SocialAutocompleteTextareaProps
  extends Omit<
    React.TextareaHTMLAttributes<HTMLTextAreaElement>,
    'value' | 'onChange'
  > {
  value: string;
  onValueChange: (
    nextValue: string,
    nextMentions: TextMentionInput[],
  ) => void;
  mentions?: TextMentionInput[];
  enableHashtag?: boolean;
  enableMention?: boolean;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  popoverPlacement?: 'top' | 'bottom';
}

export const SocialAutocompleteTextarea: React.FC<
  SocialAutocompleteTextareaProps
> = ({
  value,
  onValueChange,
  mentions = [],
  enableHashtag = true,
  enableMention = true,
  textareaRef: externalRef,
  popoverPlacement = 'bottom',
  onKeyDown,
  onClick,
  onKeyUp,
  disabled,
  className = '',
  ...restProps
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const internalRef = useRef<HTMLTextAreaElement>(null);
  const activeTextareaRef = externalRef ?? internalRef;

  const [trigger, setTrigger] = useState<ActiveSocialTrigger | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const debouncedQuery = useDebounce(trigger?.query ?? '', 200);
  const isHashtagOpen = Boolean(
    enableHashtag && trigger?.type === 'hashtag' && !disabled,
  );
  const isMentionOpen = Boolean(
    enableMention && trigger?.type === 'mention' && !disabled,
  );

  const hashtagQuery = useHashtagSuggestionsQuery(debouncedQuery, 8, {
    enabled: isHashtagOpen,
  });
  const mentionQuery = useMentionSuggestionsQuery(debouncedQuery, 8, {
    enabled: isMentionOpen,
  });

  const hashtagItems: HashtagSummary[] = useMemo(
    () => (isHashtagOpen ? (hashtagQuery.data ?? []) : []),
    [isHashtagOpen, hashtagQuery.data],
  );
  const mentionItems: MentionSuggestionUser[] = useMemo(
    () => (isMentionOpen ? (mentionQuery.data ?? []) : []),
    [isMentionOpen, mentionQuery.data],
  );

  const totalItems =
    trigger?.type === 'hashtag'
      ? hashtagItems.length
      : trigger?.type === 'mention'
        ? mentionItems.length
        : 0;

  useEffect(() => {
    setHighlightedIndex(0);
  }, [trigger?.type, debouncedQuery, totalItems]);

  useClickOutside(containerRef, () => setTrigger(null));

  const syncTriggerFromElement = useCallback(
    (text: string, cursorPos: number | null) => {
      if (cursorPos === null || disabled) {
        setTrigger(null);
        return;
      }
      const nextTrigger = detectActiveSocialTrigger(text, cursorPos, {
        enableHashtag,
        enableMention,
      });
      setTrigger(nextTrigger);
    },
    [disabled, enableHashtag, enableMention],
  );

  const handleSelectHashtag = useCallback(
    (item: HashtagSummary) => {
      if (!trigger || trigger.type !== 'hashtag') return;
      const { nextText, nextMentions, nextCursorPos } = insertSocialSuggestion(
        value,
        mentions,
        trigger,
        { type: 'hashtag', name: item.name },
      );
      onValueChange(nextText, nextMentions);
      setTrigger(null);
      requestAnimationFrame(() => {
        const el = activeTextareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(nextCursorPos, nextCursorPos);
        }
      });
    },
    [activeTextareaRef, mentions, onValueChange, trigger, value],
  );

  const handleSelectMention = useCallback(
    (user: MentionSuggestionUser) => {
      if (!trigger || trigger.type !== 'mention') return;
      const { nextText, nextMentions, nextCursorPos } = insertSocialSuggestion(
        value,
        mentions,
        trigger,
        { type: 'mention', userId: user.id, fullName: user.fullName },
      );
      onValueChange(nextText, nextMentions);
      setTrigger(null);
      requestAnimationFrame(() => {
        const el = activeTextareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(nextCursorPos, nextCursorPos);
        }
      });
    },
    [activeTextareaRef, mentions, onValueChange, trigger, value],
  );

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextValue = e.target.value;
    const nextMentions = adjustMentionsOnTextChange(value, nextValue, mentions);
    onValueChange(nextValue, nextMentions);
    syncTriggerFromElement(nextValue, e.target.selectionStart);
  };

  const handleKeyDownInternal = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    const isPopoverActive = isHashtagOpen || isMentionOpen;
    if (isPopoverActive && totalItems > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % totalItems);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + totalItems) % totalItems);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        if (trigger?.type === 'hashtag' && hashtagItems[highlightedIndex]) {
          handleSelectHashtag(hashtagItems[highlightedIndex]);
        } else if (
          trigger?.type === 'mention' &&
          mentionItems[highlightedIndex]
        ) {
          handleSelectMention(mentionItems[highlightedIndex]);
        }
        return;
      }
    }

    if (isPopoverActive && e.key === 'Escape') {
      e.preventDefault();
      setTrigger(null);
      return;
    }

    onKeyDown?.(e);
  };

  const isLoadingSuggestions =
    (isHashtagOpen && hashtagQuery.isFetching) ||
    (isMentionOpen && mentionQuery.isFetching);
  const showPopover =
    (isHashtagOpen || isMentionOpen) &&
    (isLoadingSuggestions || totalItems > 0 || debouncedQuery.length > 0);

  return (
    <div ref={containerRef} className="relative w-full">
      <textarea
        ref={activeTextareaRef}
        value={value}
        disabled={disabled}
        onChange={handleChange}
        onKeyDown={handleKeyDownInternal}
        onClick={(e) => {
          syncTriggerFromElement(
            e.currentTarget.value,
            e.currentTarget.selectionStart,
          );
          onClick?.(e);
        }}
        onKeyUp={(e) => {
          if (
            e.key !== 'ArrowDown' &&
            e.key !== 'ArrowUp' &&
            e.key !== 'Enter' &&
            e.key !== 'Tab' &&
            e.key !== 'Escape'
          ) {
            syncTriggerFromElement(
              e.currentTarget.value,
              e.currentTarget.selectionStart,
            );
          }
          onKeyUp?.(e);
        }}
        className={className}
        {...restProps}
      />

      {showPopover && (
        <div
          role="listbox"
          aria-label={
            trigger?.type === 'hashtag' ? 'Gợi ý hashtag' : 'Gợi ý nhắc đến'
          }
          className={`absolute left-0 z-50 w-full max-w-sm overflow-hidden rounded-xl border border-border bg-card p-1.5 shadow-sm ${
            popoverPlacement === 'top'
              ? 'bottom-[calc(100%+0.375rem)]'
              : 'top-[calc(100%+0.375rem)]'
          }`}
        >
          {isLoadingSuggestions && totalItems === 0 ? (
            <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted">
              <LoadingSpinner size="sm" />
              <span>Đang tìm gợi ý...</span>
            </div>
          ) : trigger?.type === 'hashtag' ? (
            hashtagItems.length === 0 ? (
              <p className="px-3 py-2 text-xs text-muted">
                Chưa có hashtag khớp — tiếp tục gõ để tạo #{debouncedQuery}
              </p>
            ) : (
              <ul className="max-h-56 overflow-y-auto space-y-0.5">
                {hashtagItems.map((item, idx) => {
                  const active = idx === highlightedIndex;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSelectHashtag(item);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-secondary/60 text-primary-active'
                            : 'text-foreground hover:bg-background'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                          <span className="truncate">#{item.name}</span>
                          {item.isFeatured && (
                            <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-primary-active">
                              Nổi bật
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 text-[11px] text-muted tabular-nums">
                          {(item.postsCount ?? 0).toLocaleString('vi-VN')} bài viết
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          ) : mentionItems.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted">
              Không tìm thấy thành viên phù hợp.
            </p>
          ) : (
            <ul className="max-h-60 overflow-y-auto space-y-0.5">
              {mentionItems.map((user, idx) => {
                const active = idx === highlightedIndex;
                return (
                  <li key={user.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectMention(user);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-secondary/60 text-primary-active'
                          : 'text-foreground hover:bg-background'
                      }`}
                    >
                          {user.avatarUrl ? (
                        <AppImage
                          src={user.avatarUrl}
                          alt={user.fullName ?? 'Người dùng Lyora'}
                          rounded
                          className="h-7 w-7 shrink-0 border border-border"
                        />
                      ) : (
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                          {(user.fullName ?? '').trim().charAt(0).toUpperCase() || 'L'}
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold">
                          {user.fullName}
                        </span>
                        <span className="block text-[11px] text-muted">
                          {user.isFriend ? 'Bạn bè' : 'Thành viên Lyora'}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
