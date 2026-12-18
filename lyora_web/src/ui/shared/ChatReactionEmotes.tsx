import React from 'react';
import angryEmoteUrl from '@/assets/emotes/angry.svg';
import hahaEmoteUrl from '@/assets/emotes/haha.svg';
import likeEmoteUrl from '@/assets/emotes/like.svg';
import loveEmoteUrl from '@/assets/emotes/love.svg';
import sadEmoteUrl from '@/assets/emotes/sad.svg';
import wowEmoteUrl from '@/assets/emotes/wow.svg';
import type { MessageReactionType } from '@/features/messages';

export interface ChatReactionOption {
  type: MessageReactionType;
  label: string;
  src: string;
}

export const CHAT_REACTION_OPTIONS: readonly ChatReactionOption[] = [
  { type: 'LIKE', label: 'Thích', src: likeEmoteUrl },
  { type: 'LOVE', label: 'Yêu thích', src: loveEmoteUrl },
  { type: 'HAHA', label: 'Haha', src: hahaEmoteUrl },
  { type: 'WOW', label: 'Wow', src: wowEmoteUrl },
  { type: 'SAD', label: 'Buồn', src: sadEmoteUrl },
  { type: 'ANGRY', label: 'Phẫn nộ', src: angryEmoteUrl },
];

const CHAT_REACTION_MAP: Record<MessageReactionType, ChatReactionOption> = {
  LIKE: CHAT_REACTION_OPTIONS[0],
  LOVE: CHAT_REACTION_OPTIONS[1],
  HAHA: CHAT_REACTION_OPTIONS[2],
  WOW: CHAT_REACTION_OPTIONS[3],
  SAD: CHAT_REACTION_OPTIONS[4],
  ANGRY: CHAT_REACTION_OPTIONS[5],
};

export function getChatReactionMeta(
  type: MessageReactionType,
): ChatReactionOption {
  return CHAT_REACTION_MAP[type] ?? CHAT_REACTION_MAP.LOVE;
}

export interface ChatReactionIconProps {
  type: MessageReactionType;
  size?: number;
  className?: string;
}

export const ChatReactionIcon: React.FC<ChatReactionIconProps> = ({
  type,
  size = 18,
  className = '',
}) => {
  const meta = getChatReactionMeta(type);
  return (
    <img
      src={meta.src}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 select-none object-contain ${className}`}
    />
  );
};

export const ChatReactHeartOutlineIcon: React.FC<{ className?: string }> = ({
  className = 'h-3.5 w-3.5',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
  </svg>
);
