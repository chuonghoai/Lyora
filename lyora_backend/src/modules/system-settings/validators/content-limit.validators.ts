import { ValidateBy, type ValidationOptions } from 'class-validator';
import type { ContentLimitKey } from '../interfaces/content-limits.interface';
import { exceedsLimit, getContentLimits } from '../utils/content-limits.util';

function formatLimit(key: ContentLimitKey): string {
  return (getContentLimits()[key] ?? 0).toLocaleString('vi-VN');
}

/** Giống `@MaxLength` nhưng đọc giới hạn admin đang cấu hình tại thời điểm kiểm tra. */
export function MaxCharactersByLimit(
  key: ContentLimitKey,
  label: string,
  options?: ValidationOptions,
): PropertyDecorator {
  return ValidateBy(
    {
      name: 'maxCharactersByLimit',
      constraints: [key],
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' &&
          !exceedsLimit(value.length, getContentLimits()[key]),
        defaultMessage: () => `${label} tối đa ${formatLimit(key)} ký tự`,
      },
    },
    options,
  );
}

/** Giống `@ArrayMaxSize` nhưng đọc giới hạn admin đang cấu hình tại thời điểm kiểm tra. */
export function ArrayMaxByLimit(
  key: ContentLimitKey,
  label: string,
  options?: ValidationOptions,
): PropertyDecorator {
  return ValidateBy(
    {
      name: 'arrayMaxByLimit',
      constraints: [key],
      validator: {
        validate: (value: unknown) =>
          Array.isArray(value) &&
          !exceedsLimit(value.length, getContentLimits()[key]),
        defaultMessage: () => `${label} tối đa ${formatLimit(key)} tệp`,
      },
    },
    options,
  );
}
