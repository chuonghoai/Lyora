import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AI_PROVIDER } from './ai.constants';
import {
  AiProviderError,
  type AiChatStreamChunk,
  type AiChatStreamRequest,
  type AiStructuredRequest,
  type AiStructuredResult,
  type IAiProvider,
} from './interfaces/ai-provider.interface';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @Inject(AI_PROVIDER) private readonly provider: IAiProvider,
    private readonly configService: ConfigService,
  ) {}

  get isAvailable(): boolean {
    return this.provider.isConfigured;
  }

  get providerName(): string {
    return this.provider.providerName;
  }

  get modelName(): string {
    return this.provider.modelName;
  }

  get fallbackModelName(): string {
    return (
      this.provider.fallbackModelName ??
      this.configService.get<string>('ai.fallbackModel', 'gemma-4-31b-it')
    );
  }

  async generateStructured<T>(request: AiStructuredRequest): Promise<T> {
    const result = await this.generateStructuredWithMeta<T>(request);
    return result.data;
  }

  async generateStructuredWithMeta<T>(
    request: AiStructuredRequest,
  ): Promise<AiStructuredResult<T>> {
    if (!this.provider.isConfigured) {
      throw new ServiceUnavailableException(
        'Tính năng gợi ý AI hiện chưa khả dụng',
      );
    }

    const configuredTimeoutMs = this.configService.get<number>(
      'ai.timeoutMs',
      20000,
    );
    const timeoutMs =
      request.mediaParts && request.mediaParts.length > 0
        ? Math.max(configuredTimeoutMs, 45000)
        : configuredTimeoutMs;
    const abortController = new AbortController();
    const timer = setTimeout(() => abortController.abort(), timeoutMs);
    const startedAt = Date.now();

    try {
      const result = this.provider.generateStructuredWithMeta
        ? await this.provider.generateStructuredWithMeta<T>(
            request,
            abortController.signal,
          )
        : {
            data: await this.provider.generateStructured<T>(
              request,
              abortController.signal,
            ),
            modelName: this.provider.modelName,
          };
      this.logger.log(
        `AI request succeeded: provider=${this.provider.providerName} model=${result.modelName} durationMs=${Date.now() - startedAt}`,
      );
      return result;
    } catch (error) {
      const durationMs = Date.now() - startedAt;

      if (error instanceof HttpException) {
        throw error;
      }

      if (error instanceof AiProviderError) {
        if (error.code === 'RATE_LIMITED') {
          this.logger.warn(
            `AI request rate-limited: provider=${this.provider.providerName} model=${this.provider.modelName} durationMs=${durationMs}`,
          );
          throw new HttpException(
            'Hệ thống AI đang quá tải, vui lòng thử lại sau.',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }

        if (error.code === 'TIMEOUT' || abortController.signal.aborted) {
          this.logger.warn(
            `AI request timed out: provider=${this.provider.providerName} model=${this.provider.modelName} durationMs=${durationMs}`,
          );
          throw new BadGatewayException(
            'Yêu cầu tạo gợi ý bị quá thời gian, vui lòng thử lại.',
          );
        }

        this.logger.warn(
          `AI provider error (${error.code}): provider=${this.provider.providerName} model=${this.provider.modelName} durationMs=${durationMs}`,
        );
        throw new BadGatewayException(
          'Không thể tạo gợi ý lúc này, vui lòng thử lại.',
        );
      }

      if (abortController.signal.aborted) {
        this.logger.warn(
          `AI request aborted on timeout: provider=${this.provider.providerName} model=${this.provider.modelName} durationMs=${durationMs}`,
        );
        throw new BadGatewayException(
          'Yêu cầu tạo gợi ý bị quá thời gian, vui lòng thử lại.',
        );
      }

      const errorName = error instanceof Error ? error.name : 'UnknownError';
      this.logger.warn(
        `AI request failed (${errorName}): provider=${this.provider.providerName} model=${this.provider.modelName} durationMs=${durationMs}`,
      );
      throw new BadGatewayException(
        'Không thể tạo gợi ý lúc này, vui lòng thử lại.',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async pingConnection(): Promise<{
    ok: boolean;
    provider: string;
    modelName: string | null;
    isFallback: boolean;
    latencyMs: number;
    errorCode?: string;
    message: string;
  }> {
    const startedAt = Date.now();
    if (!this.provider.isConfigured) {
      return {
        ok: false,
        provider: this.provider.providerName,
        modelName: null,
        isFallback: false,
        latencyMs: Math.max(1, Date.now() - startedAt),
        errorCode: 'NOT_CONFIGURED',
        message: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ backend.',
      };
    }

    const timeoutMs = Math.min(
      15000,
      this.configService.get<number>('ai.timeoutMs', 15000),
    );
    const abortController = new AbortController();
    const timer = setTimeout(() => abortController.abort(), timeoutMs);

    try {
      const request: AiStructuredRequest = {
        systemInstruction: 'Trả về JSON {"ok": true} để xác nhận kết nối.',
        userPrompt: 'ping',
        responseSchema: {
          type: 'object',
          properties: { ok: { type: 'boolean' } },
          required: ['ok'],
        },
        maxOutputTokens: 32,
        temperature: 0,
      };
      const result = this.provider.generateStructuredWithMeta
        ? await this.provider.generateStructuredWithMeta<{ ok?: boolean }>(
            request,
            abortController.signal,
          )
        : {
            data: await this.provider.generateStructured<{ ok?: boolean }>(
              request,
              abortController.signal,
            ),
            modelName: this.provider.modelName,
          };

      const latencyMs = Math.max(1, Date.now() - startedAt);
      const isFallback =
        Boolean(result.modelName) &&
        result.modelName !== this.provider.modelName;

      return {
        ok: true,
        provider: this.provider.providerName,
        modelName: result.modelName || this.provider.modelName,
        isFallback,
        latencyMs,
        message: isFallback
          ? `Kết nối thành công qua model dự phòng (${result.modelName}) trong ${latencyMs} ms.`
          : `Kết nối ổn định với ${result.modelName || this.provider.modelName} trong ${latencyMs} ms.`,
      };
    } catch (error) {
      const latencyMs = Math.max(1, Date.now() - startedAt);
      const errorCode =
        error instanceof AiProviderError
          ? error.code
          : abortController.signal.aborted
            ? 'TIMEOUT'
            : 'UPSTREAM_ERROR';
      return {
        ok: false,
        provider: this.provider.providerName,
        modelName: this.provider.modelName,
        isFallback: false,
        latencyMs,
        errorCode,
        message:
          errorCode === 'RATE_LIMITED'
            ? 'Nhà cung cấp AI đang quá tải (429), vui lòng kiểm tra hạn mức API.'
            : errorCode === 'TIMEOUT'
              ? 'Kết nối tới nhà cung cấp AI bị quá thời gian chờ.'
              : 'Không thể kết nối tới nhà cung cấp AI. Vui lòng kiểm tra khóa API và mạng máy chủ.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async generateStructuredForModeration<T>(
    request: AiStructuredRequest,
  ): Promise<AiStructuredResult<T>> {
    if (!this.provider.isConfigured) {
      throw new AiProviderError(
        'UPSTREAM_ERROR',
        'AI provider is not configured',
      );
    }

    const configuredTimeoutMs = this.configService.get<number>(
      'ai.timeoutMs',
      20000,
    );
    const timeoutMs =
      request.mediaParts && request.mediaParts.length > 0
        ? Math.max(configuredTimeoutMs, 45000)
        : configuredTimeoutMs;
    const abortController = new AbortController();
    const timer = setTimeout(() => abortController.abort(), timeoutMs);
    const startedAt = Date.now();
    const moderationRequest: AiStructuredRequest = {
      ...request,
      safetyMode: 'MODERATION',
    };

    try {
      const result = this.provider.generateStructuredWithMeta
        ? await this.provider.generateStructuredWithMeta<T>(
            moderationRequest,
            abortController.signal,
          )
        : {
            data: await this.provider.generateStructured<T>(
              moderationRequest,
              abortController.signal,
            ),
            modelName: this.provider.modelName,
          };

      this.logger.log(
        `AI moderation succeeded: provider=${this.provider.providerName} model=${result.modelName} durationMs=${Date.now() - startedAt}`,
      );
      return result;
    } catch (error) {
      const durationMs = Date.now() - startedAt;

      if (error instanceof AiProviderError) {
        this.logger.warn(
          `AI moderation provider error (${error.code}): provider=${this.provider.providerName} model=${this.provider.modelName} durationMs=${durationMs}`,
        );
        throw error;
      }

      if (abortController.signal.aborted) {
        this.logger.warn(
          `AI moderation timed out: provider=${this.provider.providerName} model=${this.provider.modelName} durationMs=${durationMs}`,
        );
        throw new AiProviderError('TIMEOUT', 'AI moderation request timed out');
      }

      const errorName = error instanceof Error ? error.name : 'UnknownError';
      this.logger.warn(
        `AI moderation failed (${errorName}): provider=${this.provider.providerName} model=${this.provider.modelName} durationMs=${durationMs}`,
      );
      throw new AiProviderError(
        'UPSTREAM_ERROR',
        error instanceof Error ? error.message : 'AI moderation request failed',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async *streamChat(
    request: AiChatStreamRequest,
    externalSignal?: AbortSignal,
  ): AsyncGenerator<AiChatStreamChunk, void, unknown> {
    if (!this.provider.isConfigured) {
      throw new ServiceUnavailableException(
        'Trợ lý Lyora AI hiện chưa khả dụng. Vui lòng thử lại sau.',
      );
    }

    const configuredTimeoutMs = this.configService.get<number>(
      'ai.chatStreamTimeoutMs',
      60000,
    );
    const hasMedia = Boolean(
      request.currentTurn.mediaParts &&
      request.currentTurn.mediaParts.length > 0,
    );
    const timeoutMs = hasMedia
      ? Math.max(configuredTimeoutMs, 90000)
      : configuredTimeoutMs;

    const combinedController = new AbortController();
    let timedOut = false;

    const onExternalAbort = () => {
      combinedController.abort();
    };

    if (externalSignal) {
      if (externalSignal.aborted) {
        return;
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      combinedController.abort();
    }, timeoutMs);

    const startedAt = Date.now();
    let resolvedModel = this.provider.modelName;

    try {
      for await (const chunk of this.provider.generateChatStream(
        {
          ...request,
          maxOutputTokens:
            request.maxOutputTokens ??
            this.configService.get<number>('ai.chatMaxOutputTokens', 1536),
        },
        combinedController.signal,
      )) {
        resolvedModel = chunk.modelName || resolvedModel;
        yield chunk;
      }

      this.logger.log(
        `AI chat stream completed: provider=${this.provider.providerName} model=${resolvedModel} durationMs=${Date.now() - startedAt}`,
      );
    } catch (error) {
      const durationMs = Date.now() - startedAt;

      if (externalSignal?.aborted && !timedOut) {
        this.logger.log(
          `AI chat stream stopped by user: provider=${this.provider.providerName} model=${resolvedModel} durationMs=${durationMs}`,
        );
        return;
      }

      if (error instanceof HttpException) {
        throw error;
      }

      if (error instanceof AiProviderError) {
        if (error.code === 'MEDIA_UNSUPPORTED_ON_FALLBACK') {
          this.logger.warn(
            `AI chat audio unsupported on fallback: durationMs=${durationMs}`,
          );
          throw new ServiceUnavailableException(
            'Hệ thống xử lý tin nhắn thoại đang tạm bận. Bạn vui lòng thử lại sau ít giây hoặc nhập câu hỏi bằng văn bản nhé.',
          );
        }

        if (error.code === 'RATE_LIMITED') {
          this.logger.warn(
            `AI chat stream rate-limited: provider=${this.provider.providerName} model=${resolvedModel} durationMs=${durationMs}`,
          );
          throw new HttpException(
            'Hệ thống Lyora AI đang tạm quá tải, bạn vui lòng thử lại sau ít giây.',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }

        if (error.code === 'TIMEOUT' || timedOut) {
          this.logger.warn(
            `AI chat stream timed out: provider=${this.provider.providerName} model=${resolvedModel} durationMs=${durationMs}`,
          );
          throw new BadGatewayException(
            'Lyora AI phản hồi quá thời gian chờ. Bạn vui lòng thử lại nhé.',
          );
        }

        this.logger.warn(
          `AI chat stream error (${error.code}): provider=${this.provider.providerName} model=${resolvedModel} durationMs=${durationMs}`,
        );
        throw new BadGatewayException(
          'Không thể nhận phản hồi từ Lyora AI lúc này, bạn vui lòng thử lại.',
        );
      }

      if (timedOut) {
        this.logger.warn(
          `AI chat stream aborted on timeout: provider=${this.provider.providerName} model=${resolvedModel} durationMs=${durationMs}`,
        );
        throw new BadGatewayException(
          'Lyora AI phản hồi quá thời gian chờ. Bạn vui lòng thử lại nhé.',
        );
      }

      const errorName = error instanceof Error ? error.name : 'UnknownError';
      this.logger.warn(
        `AI chat stream failed (${errorName}): provider=${this.provider.providerName} model=${resolvedModel} durationMs=${durationMs}`,
      );
      throw new BadGatewayException(
        'Không thể nhận phản hồi từ Lyora AI lúc này, bạn vui lòng thử lại.',
      );
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }
}
