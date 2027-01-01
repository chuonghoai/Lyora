import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  getReactionMeta,
  getTopReactions,
  REACTION_OPTIONS,
  type PostComment,
  type ReactionBreakdown,
  type ReactionType,
} from '@/features/posts';
import { ReactionIcon } from './ClientIcons';

const EMPTY_REACTION_BREAKDOWN: ReactionBreakdown = {
  LIKE: 0,
  LOVE: 0,
  HAHA: 0,
  WOW: 0,
  SAD: 0,
  ANGRY: 0,
};

export interface CommentReactionControlProps {
  comment: PostComment;
  onReact: (reactionType: ReactionType) => void;
  onOpenReactions: () => void;
}

export const CommentReactionControl: React.FC<CommentReactionControlProps> = ({
  comment,
  onReact,
  onOpenReactions,
}) => {
  const [isDockOpen, setIsDockOpen] = useState(false);
  const [dockPos, setDockPos] = useState<{
    left: number;
    bottom?: number;
    top?: number;
  } | null>(null);

  const triggerRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeReaction = comment.userReaction
    ? getReactionMeta(comment.userReaction)
    : null;
  const reactionCount = comment.reactionCount ?? 0;
  const breakdown = comment.reactionBreakdown ?? EMPTY_REACTION_BREAKDOWN;
  const topReactions = getTopReactions(breakdown, 3);

  useEffect(() => {
    return () => {
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  useLayoutEffect(() => {
    if (!isDockOpen || !triggerRef.current) {
      setDockPos(null);
      return;
    }

    const updatePosition = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const dockWidth = 264;
      const left = Math.max(
        8,
        Math.min(rect.left, window.innerWidth - dockWidth - 8),
      );
      const openUpward = rect.top >= 64;
      setDockPos(
        openUpward
          ? { left, bottom: window.innerHeight - rect.top + 6 }
          : { left, top: rect.bottom + 6 },
      );
    };

    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isDockOpen]);

  const handleEnterDock = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (openTimerRef.current) clearTimeout(openTimerRef.current);
    openTimerRef.current = setTimeout(() => {
      setIsDockOpen(true);
    }, 90);
  };

  const handleLeaveDock = () => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setIsDockOpen(false);
    }, 180);
  };

  return (
    <>
      <div
        ref={triggerRef}
        onMouseEnter={handleEnterDock}
        onMouseLeave={handleLeaveDock}
        className="relative inline-flex items-center"
      >
        <button
          type="button"
          onClick={() => onReact(comment.userReaction ?? 'LIKE')}
          aria-pressed={Boolean(activeReaction)}
          className={`inline-flex min-h-[32px] md:min-h-0 items-center gap-1 px-1.5 -mx-1 py-1 text-[11px] transition-colors cursor-pointer hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded ${
            activeReaction
              ? `${activeReaction.activeTextClass} font-semibold`
              : 'font-semibold text-muted hover:text-primary'
          }`}
        >
          {activeReaction ? (
            <>
              <ReactionIcon
                key={activeReaction.type}
                type={activeReaction.type}
                className="w-3.5 h-3.5 animate-emote-pop"
              />
              <span>{activeReaction.label}</span>
            </>
          ) : (
            <span>Thích</span>
          )}
        </button>
      </div>

      {reactionCount > 0 && (
        <button
          type="button"
          onClick={onOpenReactions}
          aria-haspopup="dialog"
          title="Xem danh sách người đã bày tỏ cảm xúc về bình luận này"
          className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-1.5 py-0.5 text-[11px] font-medium text-muted shadow-sm hover:bg-background hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <span className="inline-flex items-center -space-x-1">
            {topReactions.map((item) => (
              <span
                key={item.type}
                className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-card ring-1 ring-card"
              >
                <ReactionIcon type={item.type} className="w-3.5 h-3.5" />
              </span>
            ))}
          </span>
          <span className="tabular-nums">{reactionCount}</span>
        </button>
      )}

      {isDockOpen &&
        dockPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="toolbar"
            aria-label="Chọn cảm xúc bình luận"
            onMouseEnter={handleEnterDock}
            onMouseLeave={handleLeaveDock}
            style={{
              left: `${dockPos.left}px`,
              ...(dockPos.top !== undefined ? { top: `${dockPos.top}px` } : {}),
              ...(dockPos.bottom !== undefined
                ? { bottom: `${dockPos.bottom}px` }
                : {}),
            }}
            className="fixed z-[60] flex items-center gap-1 rounded-full border border-border bg-card px-2 py-1 shadow-md animate-emote-dock-in"
          >
            {REACTION_OPTIONS.map((option) => (
              <button
                key={option.type}
                type="button"
                title={option.label}
                aria-label={option.label}
                onClick={() => {
                  setIsDockOpen(false);
                  onReact(option.type);
                }}
                className={`group relative inline-flex h-9 w-9 items-center justify-center rounded-full hover:scale-125 hover:-translate-y-1.5 focus-visible:scale-125 focus-visible:-translate-y-1.5 hover:bg-background transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  comment.userReaction === option.type
                    ? 'bg-secondary scale-110'
                    : ''
                }`}
              >
                <ReactionIcon type={option.type} className="w-7 h-7" />
                <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-foreground px-2 py-0.5 text-[10px] font-medium text-card opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
                  {option.label}
                </span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
};
