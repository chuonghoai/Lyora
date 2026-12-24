import { z } from 'zod';
import { create } from 'zustand';
import type {
  ContentLimitKey,
  ContentLimits,
  ContentLimitValues,
} from '../types/system-settings.types';

/** Giá trị mặc định dùng khi chưa tải xong giới hạn từ máy chủ. */
export const DEFAULT_CONTENT_LIMITS: ContentLimitValues = {
  postMaxFiles: 8,
  postMaxFileSizeMb: 25,
  messageMaxFiles: 8,
  messageMaxFileSizeMb: 25,
  profileImageMaxSizeMb: 5,
  groupImageMaxSizeMb: 10,
  postMaxCharacters: 5000,
  commentMaxCharacters: 1000,
  messageMaxCharacters: 5000,
};

const useContentLimitsStore = create<{ limits: ContentLimits }>(() => ({
  limits: DEFAULT_CONTENT_LIMITS,
}));

export function setContentLimits(limits: ContentLimits): void {
  useContentLimitsStore.setState({ limits });
}

/** Đọc giới hạn tại thời điểm gọi, dùng trong handler và schema. */
export function getContentLimits(): ContentLimits {
  return useContentLimitsStore.getState().limits;
}

/** Đọc giới hạn trong giao diện và tự cập nhật khi admin thay đổi. */
export function useContentLimits(): ContentLimits {
  return useContentLimitsStore((state) => state.limits);
}

export function formatLimitNumber(value: number | null): string {
  return value === null ? 'Không giới hạn' : value.toLocaleString('vi-VN');
}

export function formatSizeLimitHint(limitMb: number | null): string {
  return limitMb === null ? 'không giới hạn dung lượng' : `tối đa ${limitMb}MB`;
}

export function exceedsSizeLimit(
  file: { size: number },
  key: ContentLimitKey,
): boolean {
  const limitMb = getContentLimits()[key];
  return limitMb !== null && file.size > limitMb * 1024 * 1024;
}

/** Số tệp còn được thêm; Infinity khi không giới hạn. */
export function getRemainingFileSlots(
  key: 'postMaxFiles' | 'messageMaxFiles',
  currentCount: number,
): number {
  const limit = getContentLimits()[key];
  return limit === null ? Infinity : Math.max(0, limit - currentCount);
}

export function getPostFilesLimitMessage(): string {
  return `Mỗi bài viết chỉ đính kèm tối đa ${formatLimitNumber(getContentLimits().postMaxFiles)} ảnh, video hoặc bản ghi âm.`;
}

export function getFileSizeLimitMessage(
  fileName: string,
  key: ContentLimitKey,
): string {
  return `Tệp "${fileName}" vượt quá dung lượng tối đa ${getContentLimits()[key]}MB.`;
}

/** Dùng với `superRefine` để schema luôn kiểm tra theo giới hạn mới nhất. */
export function maxByLimit(
  key: ContentLimitKey,
  buildMessage: (limit: string) => string,
) {
  return (
    value: { length: number },
    ctx: { addIssue: (issue: { code: 'custom'; message: string }) => void },
  ): void => {
    const limit = getContentLimits()[key];
    if (limit !== null && value.length > limit) {
      ctx.addIssue({
        code: 'custom',
        message: buildMessage(formatLimitNumber(limit)),
      });
    }
  };
}

export interface ContentLimitFieldMeta {
  key: ContentLimitKey;
  label: string;
  unit: string;
  min: number;
  max: number;
}

export const CONTENT_LIMIT_GROUPS: ReadonlyArray<{
  id: string;
  title: string;
  fields: ContentLimitFieldMeta[];
}> = [
  {
    id: 'posts',
    title: 'Bài viết và bình luận',
    fields: [
      { key: 'postMaxFiles', label: 'Số tệp mỗi bài viết', unit: 'tệp', min: 1, max: 50 },
      { key: 'postMaxFileSizeMb', label: 'Dung lượng mỗi tệp', unit: 'MB', min: 1, max: 100 },
      { key: 'postMaxCharacters', label: 'Độ dài bài viết', unit: 'ký tự', min: 100, max: 50000 },
      { key: 'commentMaxCharacters', label: 'Độ dài bình luận', unit: 'ký tự', min: 50, max: 10000 },
    ],
  },
  {
    id: 'messages',
    title: 'Tin nhắn',
    fields: [
      { key: 'messageMaxFiles', label: 'Số tệp mỗi tin nhắn', unit: 'tệp', min: 1, max: 50 },
      { key: 'messageMaxFileSizeMb', label: 'Dung lượng mỗi tệp', unit: 'MB', min: 1, max: 100 },
      { key: 'messageMaxCharacters', label: 'Độ dài tin nhắn', unit: 'ký tự', min: 100, max: 20000 },
    ],
  },
  {
    id: 'images',
    title: 'Ảnh hồ sơ và hội nhóm',
    fields: [
      { key: 'profileImageMaxSizeMb', label: 'Ảnh đại diện, ảnh bìa hồ sơ', unit: 'MB', min: 1, max: 50 },
      { key: 'groupImageMaxSizeMb', label: 'Ảnh hội nhóm', unit: 'MB', min: 1, max: 50 },
    ],
  },
];

export const contentLimitValuesSchema = z.object(
  Object.fromEntries(
    CONTENT_LIMIT_GROUPS.flatMap((group) => group.fields).map((field) => [
      field.key,
      z
        .number({ message: 'Vui lòng nhập số nguyên hợp lệ' })
        .int('Giá trị phải là số nguyên')
        .min(field.min, `Tối thiểu ${formatLimitNumber(field.min)} ${field.unit}`)
        .max(field.max, `Tối đa ${formatLimitNumber(field.max)} ${field.unit}`),
    ]),
  ) as Record<ContentLimitKey, z.ZodNumber>,
);
