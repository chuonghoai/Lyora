import type {
  ContentLimitKey,
  ContentLimits,
  ContentLimitValues,
} from '../interfaces/content-limits.interface';

export const BYTES_PER_MB = 1024 * 1024;

export const CONTENT_LIMIT_RULES: Record<
  ContentLimitKey,
  { default: number; min: number; max: number }
> = {
  postMaxFiles: { default: 8, min: 1, max: 50 },
  postMaxFileSizeMb: { default: 25, min: 1, max: 100 },
  messageMaxFiles: { default: 8, min: 1, max: 50 },
  messageMaxFileSizeMb: { default: 25, min: 1, max: 100 },
  profileImageMaxSizeMb: { default: 5, min: 1, max: 50 },
  groupImageMaxSizeMb: { default: 10, min: 1, max: 50 },
  postMaxCharacters: { default: 5000, min: 100, max: 50000 },
  commentMaxCharacters: { default: 1000, min: 50, max: 10000 },
  messageMaxCharacters: { default: 5000, min: 100, max: 20000 },
};

export const CONTENT_LIMIT_KEYS = Object.keys(
  CONTENT_LIMIT_RULES,
) as ContentLimitKey[];

export function getDefaultContentLimitValues(): ContentLimitValues {
  return Object.fromEntries(
    CONTENT_LIMIT_KEYS.map((key) => [key, CONTENT_LIMIT_RULES[key].default]),
  ) as ContentLimitValues;
}

export function toEffectiveContentLimits(
  values: ContentLimitValues,
  isUnlimited: boolean,
): ContentLimits {
  return Object.fromEntries(
    CONTENT_LIMIT_KEYS.map((key) => [key, isUnlimited ? null : values[key]]),
  ) as unknown as ContentLimits;
}

/**
 * Bản sao trong bộ nhớ của giới hạn đang áp dụng. Decorator DTO và interceptor tải tệp chạy
 * ngoài DI nên đọc từ đây; ContentLimitsService chịu trách nhiệm cập nhật.
 */
let currentLimits: ContentLimits = getDefaultContentLimitValues();

export function getContentLimits(): ContentLimits {
  return currentLimits;
}

export function setContentLimits(limits: ContentLimits): void {
  currentLimits = { ...limits };
}

export function exceedsLimit(value: number, limit: number | null): boolean {
  return limit !== null && value > limit;
}

export function exceedsSizeMb(bytes: number, limitMb: number | null): boolean {
  return limitMb !== null && bytes > limitMb * BYTES_PER_MB;
}
