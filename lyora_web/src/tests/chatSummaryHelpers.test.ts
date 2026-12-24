import { describe, expect, it } from 'vitest';
import type {
  ChatMessage,
  ConversationMessageSummary,
} from '@/features/messages';
import {
  buildMessageSummaryPlacements,
  filterOwnedSummaries,
  shouldShowSummarizeButton,
} from '@/ui/shared/chatSummaryHelpers';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const CONV_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function makeMsg(id: string, iso: string, senderId = USER_B): ChatMessage {
  return {
    id,
    scope: 'SOCIAL',
    conversationId: CONV_ID,
    senderId,
    sender: {
      id: senderId,
      fullName: 'Người dùng',
      avatarUrl: null,
      role: 'CLIENT',
      isOnline: true,
    },
    type: 'TEXT',
    content: `Nội dung ${id}`,
    attachments: [],
    sharedPostId: null,
    sharedPostUrl: null,
    sharedPost: null,
    clientMessageId: null,
    createdAt: iso,
    updatedAt: iso,
  };
}

function makeSummary(
  id: string,
  ownerId: string,
  anchorMessageId: string | null,
  anchorMessageCreatedAt: string,
): ConversationMessageSummary {
  return {
    id,
    conversationId: CONV_ID,
    ownerId,
    anchorMessageId,
    anchorMessageCreatedAt,
    fromMessageId: null,
    fromMessageCreatedAt: anchorMessageCreatedAt,
    messageCount: 2,
    summaryScope: 'UNREAD',
    title: 'Chủ đề chính',
    overview: 'Tổng quan hội thoại',
    keyPoints: ['Ý 1'],
    actionItems: [],
    participantsSummary: [],
    modelName: 'gemini-3.5-flash-lite',
    createdAt: anchorMessageCreatedAt,
  };
}

describe('chatSummaryHelpers', () => {
  const msgA = makeMsg('msg-a', '2026-12-24T01:00:00.000Z');
  const msgB = makeMsg('msg-b', '2026-12-24T01:10:00.000Z');
  const msgC = makeMsg('msg-c', '2026-12-24T01:20:00.000Z');

  it('filterOwnedSummaries loại bỏ bản tóm tắt của người khác', () => {
    const owned = filterOwnedSummaries(
      [
        makeSummary('s-b', USER_B, msgB.id, msgB.createdAt),
        makeSummary('s-a', USER_A, msgB.id, msgB.createdAt),
      ],
      USER_A,
    );

    expect(owned.map((s) => s.id)).toEqual(['s-a']);
  });

  it('buildMessageSummaryPlacements giữ cố định marker giữa tin B và tin C', () => {
    const summaryAtB = makeSummary('s-a', USER_A, msgB.id, msgB.createdAt);
    const placements = buildMessageSummaryPlacements(
      [msgA, msgB, msgC],
      [summaryAtB],
      USER_A,
    );

    expect(placements.has(msgA.id)).toBe(false);
    expect(placements.get(msgB.id)?.map((s) => s.id)).toEqual(['s-a']);
    expect(placements.has(msgC.id)).toBe(false);
  });

  it('buildMessageSummaryPlacements neo đúng theo thời gian khi tin nhắn gốc bị xóa', () => {
    const summaryAtDeletedMsg = makeSummary(
      's-deleted',
      USER_A,
      'msg-deleted',
      '2026-12-24T01:15:00.000Z',
    );
    const placements = buildMessageSummaryPlacements(
      [msgA, msgB, msgC],
      [summaryAtDeletedMsg],
      USER_A,
    );

    expect(placements.get(msgB.id)?.map((s) => s.id)).toEqual(['s-deleted']);
  });

  it('shouldShowSummarizeButton ẩn nút khi hội thoại chưa có tin nhắn nào', () => {
    expect(
      shouldShowSummarizeButton({
        conversationId: CONV_ID,
        messages: [],
        summaries: [],
        currentUserId: USER_A,
      }),
    ).toBe(false);
  });

  it('shouldShowSummarizeButton ẩn nút khi tin mới nhất đã được tóm tắt và hiện lại khi có tin nhắn C', () => {
    const summaryAtB = makeSummary('s-b', USER_A, msgB.id, msgB.createdAt);

    expect(
      shouldShowSummarizeButton({
        conversationId: CONV_ID,
        messages: [msgA, msgB],
        summaries: [summaryAtB],
        currentUserId: USER_A,
      }),
    ).toBe(false);

    expect(
      shouldShowSummarizeButton({
        conversationId: CONV_ID,
        messages: [msgA, msgB, msgC],
        summaries: [summaryAtB],
        currentUserId: USER_A,
      }),
    ).toBe(true);
  });

  it('shouldShowSummarizeButton vẫn hiện nút cho User A nếu bản tóm tắt tại B thuộc User B', () => {
    const summaryOwnedByB = makeSummary('s-b', USER_B, msgB.id, msgB.createdAt);

    expect(
      shouldShowSummarizeButton({
        conversationId: CONV_ID,
        messages: [msgA, msgB],
        summaries: [summaryOwnedByB],
        currentUserId: USER_A,
      }),
    ).toBe(true);
  });
});
