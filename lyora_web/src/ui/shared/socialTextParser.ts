import type {
  TextMentionInput,
  TextMentionItem,
} from '@/features/hashtags/types/hashtag.types';

export type SocialTextSegment =
  | { type: 'text'; value: string }
  | { type: 'hashtag'; value: string; tag: string }
  | { type: 'mention'; value: string; userId: string; displayName: string };

export interface ActiveSocialTrigger {
  type: 'hashtag' | 'mention';
  query: string;
  triggerStart: number;
  cursorPos: number;
}

const HASHTAG_TOKEN_REGEX = /^[\p{L}\p{N}_]{1,50}$/u;
const HASHTAG_CONTAINS_LETTER_REGEX = /\p{L}/u;
const HASHTAG_INLINE_REGEX = /(^|[^\p{L}\p{N}_/#])#([\p{L}\p{N}_]{1,50})/gu;

function splitTextWithHashtags(text: string): SocialTextSegment[] {
  if (!text) return [];
  if (!text.includes('#')) {
    return [{ type: 'text', value: text }];
  }

  const segments: SocialTextSegment[] = [];
  let cursor = 0;

  for (const match of text.matchAll(HASHTAG_INLINE_REGEX)) {
    const matchStart = match.index ?? 0;
    const prefix = match[1] ?? '';
    const rawTag = match[2] ?? '';

    if (
      !HASHTAG_TOKEN_REGEX.test(rawTag) ||
      !HASHTAG_CONTAINS_LETTER_REGEX.test(rawTag)
    ) {
      continue;
    }

    const hashStart = matchStart + prefix.length;
    const hashEnd = hashStart + 1 + rawTag.length;

    if (hashStart > cursor) {
      segments.push({ type: 'text', value: text.slice(cursor, hashStart) });
    }
    segments.push({
      type: 'hashtag',
      value: `#${rawTag}`,
      tag: rawTag,
    });
    cursor = hashEnd;
  }

  if (cursor < text.length) {
    segments.push({ type: 'text', value: text.slice(cursor) });
  }

  return segments;
}

function getValidSortedMentions(
  content: string,
  mentions?: TextMentionItem[],
): TextMentionItem[] {
  if (!mentions || mentions.length === 0) return [];
  const sorted = [...mentions].sort((a, b) => a.offset - b.offset);
  const valid: TextMentionItem[] = [];
  let lastEnd = 0;

  for (const item of sorted) {
    const end = item.offset + item.length;
    if (
      item.offset < lastEnd ||
      item.offset < 0 ||
      item.length < 2 ||
      end > content.length
    ) {
      continue;
    }
    const slice = content.slice(item.offset, end);
    if (!slice.startsWith('@')) {
      continue;
    }
    valid.push(item);
    lastEnd = end;
  }

  return valid;
}

/**
 * Tách nội dung bài viết/bình luận thành các đoạn text, #hashtag và @mention an toàn.
 */
export function parseSocialTextSegments(
  content: string,
  mentions?: TextMentionItem[],
): SocialTextSegment[] {
  if (!content) return [];
  const validMentions = getValidSortedMentions(content, mentions);

  if (validMentions.length === 0) {
    return splitTextWithHashtags(content);
  }

  const segments: SocialTextSegment[] = [];
  let cursor = 0;

  for (const mention of validMentions) {
    if (mention.offset > cursor) {
      segments.push(...splitTextWithHashtags(content.slice(cursor, mention.offset)));
    }
    const mentionValue = content.slice(
      mention.offset,
      mention.offset + mention.length,
    );
    segments.push({
      type: 'mention',
      value: mentionValue,
      userId: mention.userId,
      displayName: mention.fullName || mention.displayName,
    });
    cursor = mention.offset + mention.length;
  }

  if (cursor < content.length) {
    segments.push(...splitTextWithHashtags(content.slice(cursor)));
  }

  return segments;
}

/**
 * Cắt ngắn nội dung bài viết dài mà không cắt ngang giữa token #hashtag hoặc @mention.
 */
export function truncateSocialTextSafely(
  content: string,
  mentions: TextMentionItem[] | undefined,
  maxLength: number,
): { text: string; mentions: TextMentionItem[]; truncated: boolean } {
  if (content.length <= maxLength) {
    return { text: content, mentions: mentions ?? [], truncated: false };
  }

  let cutIndex = maxLength;

  // Không cắt giữa @mention
  const validMentions = getValidSortedMentions(content, mentions);
  for (const mention of validMentions) {
    const end = mention.offset + mention.length;
    if (cutIndex > mention.offset && cutIndex < end) {
      cutIndex = mention.offset;
      break;
    }
  }

  // Không cắt giữa #hashtag
  for (const match of content.matchAll(HASHTAG_INLINE_REGEX)) {
    const start = (match.index ?? 0) + (match[1]?.length ?? 0);
    const end = start + 1 + (match[2]?.length ?? 0);
    if (cutIndex > start && cutIndex < end) {
      cutIndex = start;
      break;
    }
  }

  const safeCut = Math.max(0, cutIndex);
  const sliced = content.slice(0, safeCut).trimEnd();
  const visibleMentions = validMentions.filter(
    (item) => item.offset + item.length <= sliced.length,
  );

  return {
    text: `${sliced}...`,
    mentions: visibleMentions,
    truncated: true,
  };
}

/**
 * Cập nhật lại offset của danh sách @mention khi người dùng thêm/xóa ký tự trong textarea.
 * Nếu chỉnh sửa chạm vào phần thân bên trong của một @mention, mention đó được gỡ bỏ.
 */
export function adjustMentionsOnTextChange(
  prevText: string,
  nextText: string,
  prevMentions: TextMentionInput[],
): TextMentionInput[] {
  if (prevMentions.length === 0 || prevText === nextText) {
    return prevMentions;
  }

  let prefixLen = 0;
  const minLen = Math.min(prevText.length, nextText.length);
  while (prefixLen < minLen && prevText[prefixLen] === nextText[prefixLen]) {
    prefixLen += 1;
  }

  let prevSuffixIdx = prevText.length;
  let nextSuffixIdx = nextText.length;
  while (
    prevSuffixIdx > prefixLen &&
    nextSuffixIdx > prefixLen &&
    prevText[prevSuffixIdx - 1] === nextText[nextSuffixIdx - 1]
  ) {
    prevSuffixIdx -= 1;
    nextSuffixIdx -= 1;
  }

  const editStart = prefixLen;
  const editOldEnd = prevSuffixIdx;
  const delta = nextText.length - prevText.length;

  const updated: TextMentionInput[] = [];
  for (const mention of prevMentions) {
    const mentionEnd = mention.offset + mention.length;
    if (mentionEnd <= editStart) {
      updated.push(mention);
      continue;
    }
    if (mention.offset >= editOldEnd) {
      const shiftedOffset = mention.offset + delta;
      if (
        shiftedOffset >= 0 &&
        shiftedOffset + mention.length <= nextText.length &&
        nextText.slice(shiftedOffset, shiftedOffset + mention.length).toLowerCase() ===
          `@${mention.displayName}`.toLowerCase()
      ) {
        updated.push({ ...mention, offset: shiftedOffset });
      }
      continue;
    }
    // Phần edit chạm vào bên trong mention cũ -> gỡ bỏ mention này
  }

  return updated;
}

/**
 * Phát hiện trigger `#tag` hoặc `@tên` đang gõ tại vị trí con trỏ trong textarea.
 */
export function detectActiveSocialTrigger(
  text: string,
  cursorPos: number,
  options: { enableHashtag?: boolean; enableMention?: boolean } = {},
): ActiveSocialTrigger | null {
  if (cursorPos < 0 || cursorPos > text.length) return null;

  const beforeCursor = text.slice(0, cursorPos);

  if (options.enableHashtag) {
    const hashMatch = beforeCursor.match(/(?:^|[^\p{L}\p{N}_/#])#([\p{L}\p{N}_]{0,50})$/u);
    if (hashMatch) {
      const query = hashMatch[1] ?? '';
      const triggerStart = cursorPos - query.length - 1;
      return {
        type: 'hashtag',
        query,
        triggerStart,
        cursorPos,
      };
    }
  }

  if (options.enableMention) {
    const lastAt = beforeCursor.lastIndexOf('@');
    if (lastAt >= 0) {
      const charBeforeAt = lastAt === 0 ? '' : beforeCursor[lastAt - 1];
      const validBoundary =
        lastAt === 0 || /[\s([{"'.,!?;:]/.test(charBeforeAt);
      if (validBoundary) {
        const query = beforeCursor.slice(lastAt + 1);
        const spaceCount = (query.match(/\s/g) ?? []).length;
        if (
          !query.includes('\n') &&
          !query.includes('@') &&
          !query.includes('#') &&
          query.length <= 36 &&
          spaceCount <= 3
        ) {
          return {
            type: 'mention',
            query,
            triggerStart: lastAt,
            cursorPos,
          };
        }
      }
    }
  }

  return null;
}

/**
 * Chèn gợi ý `#hashtag` hoặc `@mention` vào vị trí trigger, tự động tính lại offset.
 */
export function insertSocialSuggestion(
  text: string,
  mentions: TextMentionInput[],
  trigger: ActiveSocialTrigger,
  suggestion:
    | { type: 'hashtag'; name: string }
    | { type: 'mention'; userId: string; fullName: string },
): {
  nextText: string;
  nextMentions: TextMentionInput[];
  nextCursorPos: number;
} {
  const insertedToken =
    suggestion.type === 'hashtag'
      ? `#${suggestion.name}`
      : `@${suggestion.fullName}`;
  const needsTrailingSpace =
    trigger.cursorPos >= text.length || !/^\s/.test(text.slice(trigger.cursorPos));
  const insertionText = needsTrailingSpace ? `${insertedToken} ` : insertedToken;

  const nextText =
    text.slice(0, trigger.triggerStart) +
    insertionText +
    text.slice(trigger.cursorPos);
  const nextCursorPos = trigger.triggerStart + insertionText.length;

  const shiftedMentions = adjustMentionsOnTextChange(text, nextText, mentions);
  const nextMentions =
    suggestion.type === 'mention'
      ? [
          ...shiftedMentions,
          {
            userId: suggestion.userId,
            displayName: suggestion.fullName,
            offset: trigger.triggerStart,
            length: insertedToken.length,
          },
        ].sort((a, b) => a.offset - b.offset)
      : shiftedMentions;

  return {
    nextText,
    nextMentions,
    nextCursorPos,
  };
}
