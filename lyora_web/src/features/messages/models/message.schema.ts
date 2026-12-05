import { z } from 'zod';

export const MAX_MESSAGE_TEXT_LENGTH = 5000;
export const MAX_MESSAGE_FILES = 8;
export const MAX_MESSAGE_FILE_SIZE = 25 * 1024 * 1024; // 25MB
export const MAX_AUDIO_RECORDING_SECONDS = 120;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const POST_URL_REGEX =
  /(?:\/posts?\/|[?&](?:post|postId)=)([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/i;

export function normalizeSharedPostPath(postId: string): string {
  return `/post/${postId.trim()}`;
}

export function extractPostIdFromLink(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  if (UUID_REGEX.test(trimmed)) return trimmed;

  const matched = trimmed.match(POST_URL_REGEX);
  if (matched?.[1]) return matched[1];

  try {
    const parsed = new URL(trimmed);
    const paramPost =
      parsed.searchParams.get('post') ?? parsed.searchParams.get('postId');
    if (paramPost && UUID_REGEX.test(paramPost)) return paramPost;
    const pathMatch = parsed.pathname.match(
      /\/posts?\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/i,
    );
    return pathMatch?.[1] ?? null;
  } catch {
    return null;
  }
}

export const sendTextMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Nội dung tin nhắn không được để trống')
    .max(
      MAX_MESSAGE_TEXT_LENGTH,
      `Tin nhắn không được vượt quá ${MAX_MESSAGE_TEXT_LENGTH} ký tự`,
    ),
});

export const postLinkInputSchema = z
  .string()
  .trim()
  .min(1, 'Vui lòng dán đường dẫn hoặc mã bài viết')
  .refine((val) => extractPostIdFromLink(val) !== null, {
    message: 'Đường dẫn bài viết không hợp lệ (ví dụ: /post/...)',
  });
