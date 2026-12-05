import React from 'react';

export interface TypingUserBadge {
  userId: string;
  fullName: string;
  avatarUrl?: string | null;
}

export interface ChatTypingIndicatorProps {
  typingUsers: TypingUserBadge[];
}

export const ChatTypingIndicator: React.FC<ChatTypingIndicatorProps> = ({
  typingUsers,
}) => {
  if (typingUsers.length === 0) return null;

  const prefixText =
    typingUsers.length === 1
      ? typingUsers[0].fullName
      : typingUsers.length === 2
        ? `${typingUsers[0].fullName}, ${typingUsers[1].fullName}`
        : `${typingUsers[0].fullName} và ${typingUsers.length - 1} người khác`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2 px-1 py-1"
    >
      <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-border bg-card px-3.5 py-2 shadow-xs">
        <span className="text-xs italic text-muted">
          <span className="font-medium text-foreground not-italic">{prefixText}</span>{' '}
          đang nhập
        </span>
        <span className="inline-flex items-center gap-1" aria-hidden="true">
          <span
            style={{ animationDelay: '0ms' }}
            className="h-1.5 w-1.5 rounded-full bg-primary animate-typing-dot"
          />
          <span
            style={{ animationDelay: '160ms' }}
            className="h-1.5 w-1.5 rounded-full bg-primary animate-typing-dot"
          />
          <span
            style={{ animationDelay: '320ms' }}
            className="h-1.5 w-1.5 rounded-full bg-primary animate-typing-dot"
          />
        </span>
      </div>
    </div>
  );
};
