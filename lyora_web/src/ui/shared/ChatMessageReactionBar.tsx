import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  getMyMessageReactionState,
  MAX_MESSAGE_REACTION_COUNT_PER_TYPE,
  type MessageReactionSummary,
  type MessageReactionType,
} from '@/features/messages';
import { ChatCloseIcon } from './ChatIcons';
import {
  CHAT_REACTION_OPTIONS,
  ChatReactHeartOutlineIcon,
  ChatReactionIcon,
  getChatReactionMeta,
} from './ChatReactionEmotes';

export interface ChatMessageReactionBarProps {
  messageId: string;
  reactions?: MessageReactionSummary;
  currentUserId?: string | null;
  isOutgoing: boolean;
  canReact: boolean;
  onReact?: (type: MessageReactionType) => void;
  onRemoveReaction?: (type?: MessageReactionType) => void;
  onOpenReactionsModal?: () => void;
}

interface DockCoords {
  top: number;
  left: number;
  placement: 'top' | 'bottom';
}

const OPEN_HOVER_DELAY_MS = 140;
const CLOSE_HOVER_DELAY_MS = 220;
const DOCK_ESTIMATED_HEIGHT = 48;
const VIEWPORT_PADDING = 12;

export const ChatMessageReactionBar: React.FC<ChatMessageReactionBarProps> = ({
  messageId,
  reactions,
  currentUserId,
  isOutgoing,
  canReact,
  onReact,
  onRemoveReaction,
  onOpenReactionsModal,
}) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const toolbarBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [isDockOpen, setIsDockOpen] = useState(false);
  const [dockCoords, setDockCoords] = useState<DockCoords | null>(null);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [popAnimKey, setPopAnimKey] = useState(0);
  const [dockPopType, setDockPopType] = useState<{
    type: MessageReactionType;
    seq: number;
  } | null>(null);

  const totalCount = reactions?.totalCount ?? 0;
  const topTypes = useMemo(() => reactions?.topTypes ?? [], [reactions?.topTypes]);

  const { hasReacted, myLastReactionType, myBreakdown } = useMemo(
    () => getMyMessageReactionState(reactions, currentUserId),
    [reactions, currentUserId],
  );

  const quickReactType: MessageReactionType = myLastReactionType ?? 'LOVE';

  const summaryTooltip = useMemo(() => {
    if (!reactions || totalCount <= 0) return '';
    const reactors = Array.isArray(reactions.reactors) ? reactions.reactors : [];
    const names = reactors
      .slice(0, 3)
      .map((r) =>
        r.userId === currentUserId
          ? 'Bạn'
          : (r.fullName || 'Người dùng Lyora'),
      );
    const remaining = reactors.length - names.length;
    if (names.length === 0) {
      return `${totalCount} cảm xúc · Nhấn để xem chi tiết`;
    }
    const base =
      remaining > 0
        ? `${names.join(', ')} và ${remaining} người khác`
        : names.join(', ');
    return `${base} · Nhấn để xem chi tiết`;
  }, [currentUserId, reactions, totalCount]);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const updateDockPosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const estimatedWidth = hasReacted ? 314 : 264;
    const dockWidth = dockRef.current?.offsetWidth || estimatedWidth;
    const dockHeight = dockRef.current?.offsetHeight || DOCK_ESTIMATED_HEIGHT;

    let left = isOutgoing
      ? rect.right - dockWidth + 12
      : rect.left - 12;

    const maxLeft = Math.max(
      VIEWPORT_PADDING,
      window.innerWidth - dockWidth - VIEWPORT_PADDING,
    );
    left = Math.min(Math.max(VIEWPORT_PADDING, left), maxLeft);

    const canPlaceAbove = rect.top - dockHeight - 10 >= VIEWPORT_PADDING;
    const placement: 'top' | 'bottom' = canPlaceAbove ? 'top' : 'bottom';
    const top =
      placement === 'top' ? rect.top - dockHeight - 8 : rect.bottom + 8;

    setDockCoords({ top, left, placement });
  }, [hasReacted, isOutgoing]);

  const openDockImmediate = useCallback(() => {
    if (!canReact || !onReact) return;
    clearTimers();
    setIsDockOpen(true);
    updateDockPosition();
  }, [canReact, clearTimers, onReact, updateDockPosition]);

  const scheduleOpenDock = useCallback(() => {
    if (!canReact || !onReact) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (isDockOpen) return;
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      setIsDockOpen(true);
      updateDockPosition();
    }, OPEN_HOVER_DELAY_MS);
  }, [canReact, isDockOpen, onReact, updateDockPosition]);

  const scheduleCloseDock = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setIsDockOpen(false);
    }, CLOSE_HOVER_DELAY_MS);
  }, []);

  const closeDockImmediate = useCallback(() => {
    clearTimers();
    setIsDockOpen(false);
  }, [clearTimers]);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  useLayoutEffect(() => {
    if (!isDockOpen) return;
    updateDockPosition();
  }, [isDockOpen, hasReacted, updateDockPosition]);

  useEffect(() => {
    if (!isDockOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        (triggerRef.current?.contains(target) ||
          dockRef.current?.contains(target))
      ) {
        return;
      }
      closeDockImmediate();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeDockImmediate();
        triggerRef.current?.focus();
      }
    };

    const handleScrollOrResize = () => {
      closeDockImmediate();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [closeDockImmediate, isDockOpen]);

  const handleSelectReaction = useCallback(
    (type: MessageReactionType) => {
      if (!canReact || !onReact) return;
      onReact(type);
      setPopAnimKey((prev) => prev + 1);
      setDockPopType((prev) => ({
        type,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    [canReact, onReact],
  );

  const handleQuickClick = () => {
    if (!canReact || !onReact) return;
    handleSelectReaction(quickReactType);
  };

  const handleRemoveAll = () => {
    if (!canReact || !onRemoveReaction) return;
    onRemoveReaction();
    closeDockImmediate();
  };

  const handleDockKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const itemCount = CHAT_REACTION_OPTIONS.length + (hasReacted && onRemoveReaction ? 1 : 0);
    if (itemCount === 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIdx = (focusedIndex + 1) % itemCount;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (focusedIndex - 1 + itemCount) % itemCount;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = itemCount - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      setFocusedIndex(nextIdx);
      toolbarBtnRefs.current[nextIdx]?.focus();
    }
  };

  const showTrigger = canReact && Boolean(onReact);
  const showSummary = totalCount > 0;

  if (!showTrigger && !showSummary) {
    return null;
  }

  const quickMeta = getChatReactionMeta(quickReactType);
  const dockId = `msg-reaction-dock-${messageId}`;

  const dockPortal =
    isDockOpen && showTrigger && dockCoords && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={dockRef}
            id={dockId}
            role="toolbar"
            aria-label="Chọn cảm xúc cho tin nhắn"
            {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
            onMouseEnter={clearTimers}
            onMouseLeave={scheduleCloseDock}
            onKeyDown={handleDockKeyDown}
            style={{
              position: 'fixed',
              top: dockCoords.top,
              left: dockCoords.left,
            }}
            className="z-50 flex items-center gap-0.5 rounded-full border border-border bg-card px-2 py-1 shadow-lg animate-emote-dock-in"
          >
            {CHAT_REACTION_OPTIONS.map((option, idx) => {
              const myCountForType = myBreakdown[option.type] ?? 0;
              const isCapped =
                myCountForType >= MAX_MESSAGE_REACTION_COUNT_PER_TYPE;
              const isPopping = dockPopType?.type === option.type;

              return (
                <button
                  key={option.type}
                  ref={(el) => {
                    toolbarBtnRefs.current[idx] = el;
                  }}
                  type="button"
                  tabIndex={focusedIndex === idx ? 0 : -1}
                  aria-label={
                    myCountForType > 0
                      ? `${option.label} (bạn đã thả ${myCountForType} lần)`
                      : `Thả cảm xúc ${option.label}`
                  }
                  aria-pressed={myCountForType > 0}
                  title={
                    isCapped
                      ? `${option.label} (đã đạt tối đa ${MAX_MESSAGE_REACTION_COUNT_PER_TYPE})`
                      : option.label
                  }
                  onFocus={() => setFocusedIndex(idx)}
                  onClick={() => handleSelectReaction(option.type)}
                  className={`group/emote relative inline-flex h-9 w-9 min-h-[36px] min-w-[36px] items-center justify-center rounded-full transition-transform duration-150 hover:-translate-y-1.5 hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer ${
                    myCountForType > 0 ? 'bg-secondary/60' : 'hover:bg-background'
                  }`}
                >
                  <span
                    key={isPopping ? `${option.type}-${dockPopType?.seq}` : option.type}
                    className={isPopping ? 'animate-emote-pop inline-flex' : 'inline-flex'}
                  >
                    <ChatReactionIcon type={option.type} size={24} />
                  </span>
                  {myCountForType > 0 && (
                    <span className="pointer-events-none absolute -top-1 -right-0.5 inline-flex min-w-[16px] items-center justify-center rounded-full border border-card bg-primary px-1 text-[9px] font-bold leading-tight text-on-primary tabular-nums shadow-xs">
                      {myCountForType}
                    </span>
                  )}
                </button>
              );
            })}

            {hasReacted && onRemoveReaction && (
              <>
                <span
                  aria-hidden="true"
                  className="mx-1 h-5 w-px bg-border shrink-0"
                />
                <button
                  ref={(el) => {
                    toolbarBtnRefs.current[CHAT_REACTION_OPTIONS.length] = el;
                  }}
                  type="button"
                  tabIndex={
                    focusedIndex === CHAT_REACTION_OPTIONS.length ? 0 : -1
                  }
                  aria-label="Gỡ tất cả cảm xúc của bạn trên tin nhắn này"
                  title="Gỡ cảm xúc"
                  onFocus={() => setFocusedIndex(CHAT_REACTION_OPTIONS.length)}
                  onClick={handleRemoveAll}
                  className="inline-flex h-8 w-8 min-h-[32px] min-w-[32px] items-center justify-center rounded-full text-muted hover:bg-error/10 hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40 transition-colors cursor-pointer"
                >
                  <ChatCloseIcon className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>,
          document.body,
        )
      : null;

  const summaryPill = showSummary ? (
    <button
      type="button"
      onClick={() => onOpenReactionsModal?.()}
      title={summaryTooltip}
      aria-label={`Xem ${totalCount} biểu cảm trên tin nhắn`}
      className={`inline-flex h-6 min-h-[24px] items-center gap-1 rounded-full border px-1.5 shadow-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
        hasReacted
          ? 'border-primary/40 bg-card text-primary-active hover:bg-secondary/40'
          : 'border-border bg-card text-foreground hover:bg-background'
      }`}
    >
      <span
        key={popAnimKey}
        className={`inline-flex items-center -space-x-1 ${
          popAnimKey > 0 ? 'animate-emote-pop' : ''
        }`}
      >
        {topTypes.slice(0, 3).map((type) => (
          <span
            key={type}
            className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-card ring-1 ring-card"
          >
            <ChatReactionIcon type={type} size={14} />
          </span>
        ))}
      </span>
      <span className="text-[11px] font-semibold leading-none tabular-nums pr-0.5">
        {totalCount}
      </span>
    </button>
  ) : null;

  const triggerButton = showTrigger ? (
    <button
      ref={triggerRef}
      type="button"
      onMouseEnter={scheduleOpenDock}
      onMouseLeave={scheduleCloseDock}
      onFocus={openDockImmediate}
      onClick={handleQuickClick}
      aria-label={
        hasReacted
          ? `Thả thêm ${quickMeta.label} hoặc di chuột để đổi cảm xúc`
          : 'Thả cảm xúc cho tin nhắn'
      }
      aria-controls={isDockOpen ? dockId : undefined}
      aria-expanded={isDockOpen}
      title={
        hasReacted
          ? `Nhấn để thả thêm ${quickMeta.label} · Di chuột để chọn cảm xúc khác`
          : 'Nhấn để thả Yêu thích · Di chuột để chọn cảm xúc khác'
      }
      className={`inline-flex h-6 w-6 min-h-[24px] min-w-[24px] items-center justify-center rounded-full border shadow-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
        hasReacted
          ? 'border-primary/35 bg-card opacity-100 hover:scale-110'
          : isDockOpen
            ? 'border-primary/40 bg-card text-accent opacity-100 scale-105'
            : 'border-border bg-card text-muted hover:text-accent hover:border-accent/40 hover:scale-110 opacity-100 md:opacity-0 md:group-hover/msg:opacity-100 focus-visible:opacity-100'
      }`}
    >
      {myLastReactionType ? (
        <span
          key={popAnimKey}
          className={popAnimKey > 0 ? 'animate-emote-pop inline-flex' : 'inline-flex'}
        >
          <ChatReactionIcon type={myLastReactionType} size={15} />
        </span>
      ) : (
        <ChatReactHeartOutlineIcon className="h-3.5 w-3.5" />
      )}
    </button>
  ) : null;

  return (
    <>
      <div
        className={`absolute -bottom-3 z-10 flex items-center gap-1 ${
          isOutgoing ? 'right-2 flex-row-reverse' : 'left-2 flex-row'
        }`}
      >
        {summaryPill}
        {triggerButton}
      </div>
      {dockPortal}
    </>
  );
};
