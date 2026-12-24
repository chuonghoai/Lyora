import type {
  ChatMessage,
  ConversationMessageSummary,
} from '@/features/messages';

function toTimestampMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = new Date(iso).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

export function filterOwnedSummaries(
  summaries: readonly ConversationMessageSummary[] | null | undefined,
  currentUserId: string | null | undefined,
): ConversationMessageSummary[] {
  const userId = currentUserId?.trim() ?? '';
  if (!userId || !Array.isArray(summaries) || summaries.length === 0) {
    return [];
  }

  return summaries
    .filter((item) => item.ownerId === userId)
    .slice()
    .sort(
      (a, b) =>
        toTimestampMs(a.anchorMessageCreatedAt) -
          toTimestampMs(b.anchorMessageCreatedAt) ||
        toTimestampMs(a.createdAt) - toTimestampMs(b.createdAt),
    );
}

export function getRealChatMessages(messages: readonly ChatMessage[]): ChatMessage[] {
  return messages.filter(
    (msg) => !msg.id.startsWith('temp-') && msg.deliveryStatus !== 'FAILED',
  );
}

export function buildMessageSummaryPlacements(
  messages: readonly ChatMessage[],
  summaries: readonly ConversationMessageSummary[] | null | undefined,
  currentUserId: string | null | undefined,
): Map<string, ConversationMessageSummary[]> {
  const placements = new Map<string, ConversationMessageSummary[]>();
  const ownedSummaries = filterOwnedSummaries(summaries, currentUserId);
  if (ownedSummaries.length === 0 || messages.length === 0) {
    return placements;
  }

  const realMessages = getRealChatMessages(messages);
  if (realMessages.length === 0) {
    return placements;
  }

  const messageIdSet = new Set(realMessages.map((msg) => msg.id));
  const firstMsgTimeMs = toTimestampMs(realMessages[0].createdAt);

  const pushPlacement = (anchorId: string, summary: ConversationMessageSummary) => {
    const existing = placements.get(anchorId);
    if (existing) {
      existing.push(summary);
    } else {
      placements.set(anchorId, [summary]);
    }
  };

  for (const summary of ownedSummaries) {
    if (summary.anchorMessageId && messageIdSet.has(summary.anchorMessageId)) {
      pushPlacement(summary.anchorMessageId, summary);
      continue;
    }

    // Dự phòng khi tin nhắn neo đã bị xóa: gắn sau tin nhắn gần nhất có createdAt <= anchorMessageCreatedAt
    const anchorTimeMs = toTimestampMs(summary.anchorMessageCreatedAt);
    if (anchorTimeMs < firstMsgTimeMs) {
      continue;
    }

    let fallbackMessageId: string | null = null;
    for (const msg of realMessages) {
      const msgTimeMs = toTimestampMs(msg.createdAt);
      if (msgTimeMs <= anchorTimeMs) {
        fallbackMessageId = msg.id;
      } else {
        break;
      }
    }

    if (fallbackMessageId) {
      pushPlacement(fallbackMessageId, summary);
    }
  }

  return placements;
}

export interface ShouldShowSummarizeButtonInput {
  conversationId: string | null | undefined;
  messages: readonly ChatMessage[];
  summaries: readonly ConversationMessageSummary[] | null | undefined;
  currentUserId: string | null | undefined;
  isLoadingMessages?: boolean;
  isMessagesError?: boolean;
}

export function shouldShowSummarizeButton(
  input: ShouldShowSummarizeButtonInput,
): boolean {
  const {
    conversationId,
    messages,
    summaries,
    currentUserId,
    isLoadingMessages = false,
    isMessagesError = false,
  } = input;

  const convId = conversationId?.trim() ?? '';
  const userId = currentUserId?.trim() ?? '';
  if (
    !convId ||
    convId.startsWith('temp-') ||
    !userId ||
    isLoadingMessages ||
    isMessagesError
  ) {
    return false;
  }

  const realMessages = getRealChatMessages(messages);
  if (realMessages.length === 0) {
    return false;
  }

  const latestMessage = realMessages[realMessages.length - 1];
  const latestMessageTimeMs = toTimestampMs(latestMessage.createdAt);
  const ownedSummaries = filterOwnedSummaries(summaries, userId);

  if (ownedSummaries.length === 0) {
    return true;
  }

  const alreadySummarizedAtLatest = ownedSummaries.some((summary) => {
    if (summary.anchorMessageId && summary.anchorMessageId === latestMessage.id) {
      return true;
    }
    return toTimestampMs(summary.anchorMessageCreatedAt) >= latestMessageTimeMs;
  });

  return !alreadySummarizedAtLatest;
}
