export type ConversationMessageSummaryScope = 'UNREAD' | 'LAST_24H';

export interface ConversationMessageSummaryParticipantItem {
  senderName: string;
  summary: string;
}

export interface ConversationMessageSummaryResponse {
  id: string;
  conversationId: string;
  ownerId: string;
  anchorMessageId: string | null;
  anchorMessageCreatedAt: string;
  fromMessageId: string | null;
  fromMessageCreatedAt: string;
  messageCount: number;
  summaryScope: ConversationMessageSummaryScope;
  title: string;
  overview: string;
  keyPoints: string[];
  actionItems: string[];
  participantsSummary: ConversationMessageSummaryParticipantItem[];
  modelName: string | null;
  createdAt: string;
}
