import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AiMediaPart } from '../interfaces/ai-provider.interface';
import type { MessageAttachment } from '../../messages/interfaces/message.interface';
import { PostMediaType } from '../../posts/enums/post.enums';
import type { PostMediaItem } from '../../posts/interfaces/post-media.interface';

export const MAX_AI_CHAT_TOTAL_MEDIA_BYTES = 18 * 1024 * 1024; // 18MB
export const MAX_AI_MODERATION_MEDIA_PARTS = 4;
export const MAX_AI_MODERATION_TOTAL_MEDIA_BYTES = 12 * 1024 * 1024; // 12MB
const MEDIA_FETCH_TIMEOUT_MS = 10_000;

const ALLOWED_AI_MEDIA_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'audio/webm',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/mp4',
  'audio/aac',
  'audio/x-m4a',
]);

function normalizeMime(raw?: string | null): string {
  if (!raw) return '';
  return raw.split(';')[0].trim().toLowerCase();
}

function buildCloudinaryVideoPosterUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.protocol !== 'https:' ||
      parsed.hostname.toLowerCase() !== 'res.cloudinary.com'
    ) {
      return null;
    }

    const marker = '/video/upload/';
    const markerIndex = parsed.pathname.indexOf(marker);
    if (markerIndex < 0) {
      return null;
    }

    const prefix = parsed.pathname.slice(0, markerIndex + marker.length);
    const remainder = parsed.pathname.slice(markerIndex + marker.length);
    if (!remainder || remainder.includes('..')) {
      return null;
    }

    const withoutExtension = remainder.replace(/\.[a-z0-9]{1,8}$/i, '');
    const transformedRemainder = remainder.startsWith('so_')
      ? `${withoutExtension}.jpg`
      : `so_auto,f_jpg,w_640/${withoutExtension}.jpg`;

    parsed.pathname = `${prefix}${transformedRemainder}`;
    parsed.search = '';
    return parsed.toString();
  } catch {
    return null;
  }
}

@Injectable()
export class AiMediaFetcherService {
  private readonly logger = new Logger(AiMediaFetcherService.name);

  constructor(private readonly configService: ConfigService) {}

  isAllowedCloudinaryUrl(rawUrl: string): boolean {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') {
        return false;
      }
      const hostname = parsed.hostname.toLowerCase();
      if (hostname !== 'res.cloudinary.com') {
        return false;
      }
      if (parsed.username || parsed.password) {
        return false;
      }

      const configuredCloudName = (
        this.configService.get<string>('cloudinary.cloudName', '') ?? ''
      ).trim();
      if (configuredCloudName.length > 0) {
        const expectedPrefix = `/${configuredCloudName}/`;
        if (!parsed.pathname.startsWith(expectedPrefix)) {
          return false;
        }
      }

      return true;
    } catch {
      return false;
    }
  }

  async fetchAttachmentsAsMediaParts(
    attachments: readonly Pick<
      MessageAttachment,
      'url' | 'mimeType' | 'type'
    >[],
    externalSignal?: AbortSignal,
  ): Promise<AiMediaPart[]> {
    const parts: AiMediaPart[] = [];
    let totalBytes = 0;

    for (const att of attachments) {
      if (externalSignal?.aborted) break;
      if (att.type !== 'IMAGE' && att.type !== 'AUDIO') continue;
      if (!this.isAllowedCloudinaryUrl(att.url)) {
        this.logger.warn(
          'Bỏ qua URL đính kèm không thuộc nguồn Cloudinary cho phép khi nạp AI',
        );
        continue;
      }

      const fetched = await this.fetchSingleBuffer(
        att.url,
        att.mimeType,
        MAX_AI_CHAT_TOTAL_MEDIA_BYTES - totalBytes,
        externalSignal,
      );
      if (!fetched) continue;

      totalBytes += fetched.data.length;
      parts.push(fetched);

      if (totalBytes >= MAX_AI_CHAT_TOTAL_MEDIA_BYTES) {
        break;
      }
    }

    return parts;
  }

  async fetchPostMediaAsParts(
    media: readonly Pick<PostMediaItem, 'url' | 'type'>[],
    externalSignal?: AbortSignal,
  ): Promise<AiMediaPart[]> {
    const parts: AiMediaPart[] = [];
    let totalBytes = 0;

    for (const item of media) {
      if (externalSignal?.aborted) break;
      if (parts.length >= MAX_AI_MODERATION_MEDIA_PARTS) break;

      let targetUrl: string | null = item.url;
      let hintMime: string | undefined;

      if (item.type === PostMediaType.VIDEO) {
        targetUrl = buildCloudinaryVideoPosterUrl(item.url);
        hintMime = 'image/jpeg';
        if (!targetUrl) {
          this.logger.warn(
            'Không thể suy xuất khung hình đại diện cho video khi kiểm duyệt AI',
          );
          continue;
        }
      } else if (item.type === PostMediaType.AUDIO) {
        hintMime = 'audio/mpeg';
      } else if (item.type === PostMediaType.IMAGE) {
        hintMime = 'image/jpeg';
      } else {
        continue;
      }

      if (!this.isAllowedCloudinaryUrl(targetUrl)) {
        this.logger.warn(
          'Bỏ qua media bài viết không thuộc nguồn Cloudinary cho phép khi kiểm duyệt AI',
        );
        continue;
      }

      const fetched = await this.fetchSingleBuffer(
        targetUrl,
        hintMime,
        MAX_AI_MODERATION_TOTAL_MEDIA_BYTES - totalBytes,
        externalSignal,
      );
      if (!fetched) continue;

      totalBytes += fetched.data.length;
      parts.push(fetched);

      if (totalBytes >= MAX_AI_MODERATION_TOTAL_MEDIA_BYTES) {
        break;
      }
    }

    return parts;
  }

  private async fetchSingleBuffer(
    url: string,
    hintMimeType: string | null | undefined,
    remainingBudgetBytes: number,
    externalSignal?: AbortSignal,
  ): Promise<AiMediaPart | null> {
    if (remainingBudgetBytes <= 0) return null;

    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), MEDIA_FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: 'GET',
        redirect: 'error',
        signal: controller.signal,
      });

      if (!response.ok) {
        this.logger.warn(
          `Không thể tải tệp media cho AI (status=${response.status})`,
        );
        return null;
      }

      const contentLengthHeader = response.headers.get('content-length');
      if (contentLengthHeader) {
        const declaredSize = Number.parseInt(contentLengthHeader, 10);
        if (
          Number.isFinite(declaredSize) &&
          declaredSize > remainingBudgetBytes
        ) {
          this.logger.warn('Bỏ qua tệp media vì vượt ngân sách dung lượng AI');
          return null;
        }
      }

      const headerMime = normalizeMime(response.headers.get('content-type'));
      const fallbackMime = normalizeMime(hintMimeType);
      const mimeType = ALLOWED_AI_MEDIA_MIME_TYPES.has(headerMime)
        ? headerMime
        : ALLOWED_AI_MEDIA_MIME_TYPES.has(fallbackMime)
          ? fallbackMime
          : '';

      if (!mimeType) {
        this.logger.warn(
          `Bỏ qua tệp media có MIME không được hỗ trợ (${headerMime || fallbackMime})`,
        );
        return null;
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      if (buffer.length === 0 || buffer.length > remainingBudgetBytes) {
        return null;
      }

      return {
        mimeType,
        data: buffer,
      };
    } catch (error) {
      if (!externalSignal?.aborted) {
        const msg = error instanceof Error ? error.name : 'UnknownError';
        this.logger.warn(`Lỗi tải tệp media cho AI (${msg})`);
      }
      return null;
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }
}
