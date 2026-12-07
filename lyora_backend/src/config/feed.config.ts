import { registerAs } from '@nestjs/config';

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

function parseNumber(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number(raw.trim());
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

/**
 * Cấu hình bảng tin đề xuất. Mọi giá trị đều có mặc định hợp lý, chỉ cần đặt biến
 * môi trường khi muốn chỉnh trọng số mà không sửa code.
 */
export default registerAs('feed', () => ({
  /** Tắt thì sort=recommended tự về thứ tự mới nhất. */
  rankingEnabled: parseBool(process.env.FEED_RANKING_ENABLED, true),
  /** Bật job nền gọi AI gắn chủ đề (cần GEMINI_API_KEY). */
  topicTaggingEnabled: parseBool(process.env.FEED_TOPIC_TAGGING_ENABLED, true),
  /** Số bài gửi cho AI trong một request. */
  topicTaggingBatchSize: Math.max(
    1,
    Math.min(
      50,
      Math.round(parseNumber(process.env.FEED_TOPIC_BATCH_SIZE, 20)),
    ),
  ),
  weights: {
    gravity: parseNumber(process.env.FEED_WEIGHT_GRAVITY, 1.5),
    friendBonus: parseNumber(process.env.FEED_WEIGHT_FRIEND, 1),
    interactionBonus: parseNumber(process.env.FEED_WEIGHT_INTERACTION, 0.5),
    interest: parseNumber(process.env.FEED_WEIGHT_INTEREST, 1),
    seenPenalty: parseNumber(process.env.FEED_PENALTY_SEEN, 0.5),
    interactedPenalty: parseNumber(process.env.FEED_PENALTY_INTERACTED, 0.5),
  },
}));
