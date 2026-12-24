import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  mixin,
  type NestInterceptor,
  PayloadTooLargeException,
  type Type,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { memoryStorage } from 'multer';
import type { ContentLimitKey } from '../interfaces/content-limits.interface';
import { BYTES_PER_MB, getContentLimits } from '../utils/content-limits.util';

export interface LimitedUploadOptions {
  field: string;
  sizeLimitKey: ContentLimitKey;
  /** Bỏ trống khi endpoint chỉ nhận đúng một tệp. */
  countLimitKey?: ContentLimitKey;
  fileFilter: NonNullable<MulterOptions['fileFilter']>;
}

const TOO_MANY_FILES_MESSAGES = ['Too many files', 'Unexpected field'];

/**
 * Interceptor tải tệp lấy giới hạn hiện hành ở từng request,
 * nhờ đó thay đổi trong Cài đặt hệ thống có hiệu lực mà không cần khởi động lại.
 */
export function LimitedUploadInterceptor(
  options: LimitedUploadOptions,
): Type<NestInterceptor> {
  class LimitedUploadMixin implements NestInterceptor {
    async intercept(context: ExecutionContext, next: CallHandler) {
      const limits = getContentLimits();
      const maxSizeMb = limits[options.sizeLimitKey];
      const maxFiles = options.countLimitKey
        ? limits[options.countLimitKey]
        : 1;
      const multerOptions: MulterOptions = {
        storage: memoryStorage(),
        limits: {
          ...(maxSizeMb !== null ? { fileSize: maxSizeMb * BYTES_PER_MB } : {}),
          ...(maxFiles !== null ? { files: maxFiles } : {}),
        },
        fileFilter: options.fileFilter,
      };
      const Interceptor = options.countLimitKey
        ? FilesInterceptor(options.field, maxFiles ?? undefined, multerOptions)
        : FileInterceptor(options.field, multerOptions);

      try {
        return await new Interceptor().intercept(context, next);
      } catch (error) {
        if (error instanceof PayloadTooLargeException) {
          throw new PayloadTooLargeException(
            `Dung lượng mỗi tệp tối đa là ${maxSizeMb}MB`,
          );
        }
        if (
          error instanceof BadRequestException &&
          TOO_MANY_FILES_MESSAGES.some((text) => error.message.startsWith(text))
        ) {
          throw new BadRequestException(
            `Mỗi lần chỉ được tải lên tối đa ${maxFiles} tệp`,
          );
        }
        throw error;
      }
    }
  }

  return mixin(LimitedUploadMixin);
}
