import { BadRequestException } from '@nestjs/common';
import type { MentionInputItem } from '../interfaces/hashtag.interface';

export const MAX_HASHTAGS_PER_POST = 20;
export const MAX_HASHTAG_LENGTH = 50;
export const MAX_MENTIONS_PER_POST = 15;
export const MAX_MENTIONS_PER_COMMENT = 5;

const HASHTAG_TOKEN_REGEX = /^[\p{L}\p{N}_]{1,50}$/u;
const HASHTAG_CONTAINS_LETTER_REGEX = /\p{L}/u;
const HASHTAG_MATCH_REGEX = /(^|[^\p{L}\p{N}_/#])#([\p{L}\p{N}_]{1,50})/gu;

export interface ExtractedHashtag {
  name: string;
  normalizedName: string;
  slug: string;
}

/**
 * Chuyển chuỗi tiếng Việt có dấu sang dạng không dấu phục vụ gợi ý tìm kiếm.
 * Không dùng để gộp định danh hashtag (định danh chỉ phân biệt hoa/thường).
 */
export function foldVietnameseSlug(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

/**
 * Chuẩn hóa tên hashtag theo chuẩn mạng xã hội: bỏ ký tự `#` đầu và chuyển chữ thường,
 * giữ nguyên dấu tiếng Việt.
 */
export function normalizeHashtagName(raw: string): string {
  return raw.replace(/^#+/, '').trim().toLowerCase();
}

export function cleanHashtagDisplayName(raw: string): string {
  return raw.replace(/^#+/, '').trim();
}

export function isValidHashtagToken(tag: string): boolean {
  return (
    HASHTAG_TOKEN_REGEX.test(tag) && HASHTAG_CONTAINS_LETTER_REGEX.test(tag)
  );
}

/**
 * Trích xuất danh sách hashtag duy nhất (theo normalizedName) từ nội dung bài viết.
 * Bỏ qua URL fragment (`https://...#anchor`), mã màu/số thuần (`#2563EB`, `#123`), hoặc `##tag`.
 */
export function extractHashtags(content: string): ExtractedHashtag[] {
  if (!content || !content.includes('#')) {
    return [];
  }

  const seen = new Set<string>();
  const results: ExtractedHashtag[] = [];

  for (const match of content.matchAll(HASHTAG_MATCH_REGEX)) {
    const rawName = (match[2] ?? '').trim();
    if (!isValidHashtagToken(rawName)) {
      continue;
    }

    const normalizedName = normalizeHashtagName(rawName);
    if (!normalizedName || seen.has(normalizedName)) {
      continue;
    }

    seen.add(normalizedName);
    results.push({
      name: rawName,
      normalizedName,
      slug: foldVietnameseSlug(normalizedName),
    });

    if (results.length >= MAX_HASHTAGS_PER_POST) {
      break;
    }
  }

  return results;
}

/**
 * Loại bỏ các hashtag bị cấm khỏi nội dung gợi ý AI trả về.
 */
export function stripBlockedHashtagsFromText(
  content: string,
  blockedNormalizedNames: Set<string>,
): string {
  if (!content || blockedNormalizedNames.size === 0 || !content.includes('#')) {
    return content;
  }

  const stripped = content.replace(
    HASHTAG_MATCH_REGEX,
    (fullMatch, prefix: string, rawTag: string) => {
      const normalized = normalizeHashtagName(rawTag);
      if (blockedNormalizedNames.has(normalized)) {
        return prefix;
      }
      return fullMatch;
    },
  );

  return stripped
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/**
 * Kiểm tra giới hạn và khớp vị trí của danh sách @mention trên nội dung thuần.
 * Các span không còn khớp chuỗi `@displayName` (do người dùng chỉnh sửa dở) được loại bỏ an toàn.
 */
export function validateAndNormalizeMentions(
  content: string,
  mentions: MentionInputItem[] | undefined,
  maxCount: number,
): MentionInputItem[] {
  if (!mentions || mentions.length === 0) {
    return [];
  }

  if (mentions.length > maxCount) {
    throw new BadRequestException(
      `Mỗi nội dung chỉ được nhắc đến tối đa ${maxCount} người`,
    );
  }

  const sorted = [...mentions].sort((a, b) => a.offset - b.offset);
  const normalized: MentionInputItem[] = [];
  let lastEnd = -1;

  for (const item of sorted) {
    const displayName = item.displayName.trim();
    if (!displayName) continue;

    const expectedToken = `@${displayName}`;
    const expectedLength = expectedToken.length;
    const offset = item.offset;
    const length = item.length;

    if (
      offset < 0 ||
      offset < lastEnd ||
      length !== expectedLength ||
      offset + length > content.length
    ) {
      continue;
    }

    const slice = content.slice(offset, offset + length);
    if (slice.toLowerCase() !== expectedToken.toLowerCase()) {
      continue;
    }

    normalized.push({
      userId: item.userId,
      displayName: slice.slice(1),
      offset,
      length,
    });
    lastEnd = offset + length;
  }

  return normalized;
}
