import { registerAs } from '@nestjs/config';

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

function parseNumber(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number(raw.trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Cấu hình hệ thống gợi ý bạn bè (xung quanh & điểm chung).
 * Các giá trị mặc định cho phép chạy ngay không cần cấu hình thêm trong .env.
 */
export default registerAs('friendSuggestions', () => ({
  /** Bán kính mặc định (km) khi lọc gợi ý quanh đây. */
  defaultRadiusKm: Math.min(
    100,
    Math.max(
      5,
      Math.round(
        parseNumber(process.env.FRIEND_SUGGESTION_DEFAULT_RADIUS_KM, 25),
      ),
    ),
  ),
  /** Số ngày ẩn gợi ý sau khi người dùng bấm "Gỡ". */
  dismissDays: Math.min(
    180,
    Math.max(
      1,
      Math.round(parseNumber(process.env.FRIEND_SUGGESTION_DISMISS_DAYS, 30)),
    ),
  ),
  /** Bật job nền gọi AI trích xuất sở thích từ hồ sơ (bio/workplace/education). */
  profileTaggingEnabled: parseBool(
    process.env.FRIEND_PROFILE_TAGGING_ENABLED,
    true,
  ),
  /** Số hồ sơ gửi cho AI trong một request theo lô. */
  profileTaggingBatchSize: Math.min(
    50,
    Math.max(
      1,
      Math.round(
        parseNumber(process.env.FRIEND_PROFILE_TAGGING_BATCH_SIZE, 20),
      ),
    ),
  ),
}));
