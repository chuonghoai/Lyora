import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { parsePositiveInt } from '../../config/ai.config';
import { AI_PROVIDER } from './ai.constants';
import { AiService } from './ai.service';
import {
  AiProviderError,
  type AiChatStreamChunk,
  type AiChatStreamRequest,
  type AiStructuredRequest,
  type IAiProvider,
} from './interfaces/ai-provider.interface';

describe('AiService', () => {
  const sampleRequest: AiStructuredRequest = {
    systemInstruction: 'System test',
    userPrompt: 'User prompt',
    responseSchema: { type: 'object' },
  };

  function createModuleWithProvider(provider: IAiProvider, timeoutMs = 5000) {
    return Test.createTestingModule({
      providers: [
        AiService,
        { provide: AI_PROVIDER, useValue: provider },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, fallback?: unknown) => {
              if (key === 'ai.timeoutMs') return timeoutMs;
              return fallback;
            }),
          },
        },
      ],
    }).compile();
  }

  it('throws 503 ServiceUnavailableException when provider is not configured', async () => {
    const generateStructured = jest.fn();
    const mockProvider: IAiProvider = {
      providerName: 'gemini',
      modelName: 'gemini-3.5-flash-lite',
      isConfigured: false,
      generateStructured,
      generateChatStream: jest.fn(),
    };

    const moduleRef = await createModuleWithProvider(mockProvider);
    const service = moduleRef.get(AiService);

    expect(service.isAvailable).toBe(false);
    await expect(service.generateStructured(sampleRequest)).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(generateStructured).not.toHaveBeenCalled();
  });

  it('returns parsed structured output when provider succeeds', async () => {
    const expected = { suggestions: [{ content: 'Gợi ý 1' }] };
    const mockProvider: IAiProvider = {
      providerName: 'gemini',
      modelName: 'gemini-3.5-flash-lite',
      isConfigured: true,
      generateStructured: jest.fn().mockResolvedValue(expected),
      generateChatStream: jest.fn(),
    };

    const moduleRef = await createModuleWithProvider(mockProvider);
    const service = moduleRef.get(AiService);

    expect(service.isAvailable).toBe(true);
    await expect(service.generateStructured(sampleRequest)).resolves.toEqual(
      expected,
    );
  });

  it('maps RATE_LIMITED provider error to 429 Too Many Requests', async () => {
    const mockProvider: IAiProvider = {
      providerName: 'gemini',
      modelName: 'gemini-3.5-flash-lite',
      isConfigured: true,
      generateStructured: jest
        .fn()
        .mockRejectedValue(
          new AiProviderError('RATE_LIMITED', '429 Resource exhausted'),
        ),
      generateChatStream: jest.fn(),
    };

    const moduleRef = await createModuleWithProvider(mockProvider);
    const service = moduleRef.get(AiService);

    try {
      await service.generateStructured(sampleRequest);
      fail('Expected HttpException to be thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  });

  it('maps TIMEOUT provider error and signal abort to 502 BadGatewayException', async () => {
    const timeoutProvider: IAiProvider = {
      providerName: 'gemini',
      modelName: 'gemini-3.5-flash-lite',
      isConfigured: true,
      generateStructured: jest
        .fn()
        .mockRejectedValue(new AiProviderError('TIMEOUT', 'Timed out')),
      generateChatStream: jest.fn(),
    };

    const module1 = await createModuleWithProvider(timeoutProvider);
    await expect(
      module1.get(AiService).generateStructured(sampleRequest),
    ).rejects.toThrow(BadGatewayException);

    const hangingProvider: IAiProvider = {
      providerName: 'gemini',
      modelName: 'gemini-3.5-flash-lite',
      isConfigured: true,
      generateStructured: jest.fn(
        (_req, signal) =>
          new Promise((_resolve, reject) => {
            signal?.addEventListener('abort', () => {
              reject(new Error('Aborted'));
            });
          }),
      ),
      generateChatStream: jest.fn(),
    };

    const module2 = await createModuleWithProvider(hangingProvider, 20);
    await expect(
      module2.get(AiService).generateStructured(sampleRequest),
    ).rejects.toThrow(BadGatewayException);
  });

  it('maps INVALID_RESPONSE provider error to 502 BadGatewayException', async () => {
    const mockProvider: IAiProvider = {
      providerName: 'gemini',
      modelName: 'gemini-3.5-flash-lite',
      isConfigured: true,
      generateStructured: jest
        .fn()
        .mockRejectedValue(
          new AiProviderError('INVALID_RESPONSE', 'Malformed JSON'),
        ),
      generateChatStream: jest.fn(),
    };

    const moduleRef = await createModuleWithProvider(mockProvider);
    await expect(
      moduleRef.get(AiService).generateStructured(sampleRequest),
    ).rejects.toThrow(BadGatewayException);
  });

  it('parsePositiveInt falls back on empty, NaN, zero, or negative env values', () => {
    expect(parsePositiveInt(undefined, 20000)).toBe(20000);
    expect(parsePositiveInt('', 20000)).toBe(20000);
    expect(parsePositiveInt('   ', 2048)).toBe(2048);
    expect(parsePositiveInt('abc', 30)).toBe(30);
    expect(parsePositiveInt('0', 30)).toBe(30);
    expect(parsePositiveInt('-5', 30)).toBe(30);
    expect(parsePositiveInt('15000', 20000)).toBe(15000);
  });

  it('streamChat maps MEDIA_UNSUPPORTED_ON_FALLBACK to ServiceUnavailableException and respects user abort', async () => {
    const sampleChatRequest: AiChatStreamRequest = {
      systemInstruction: 'Lyora AI',
      history: [],
      currentTurn: { role: 'user', text: 'Xin chào' },
    };

    const unsupportedProvider: IAiProvider = {
      providerName: 'gemini',
      modelName: 'gemini-3.5-flash-lite',
      isConfigured: true,
      generateStructured: jest.fn(),
      generateChatStream: jest.fn(async function* () {
        await Promise.resolve();
        if (Math.random() < 0) {
          yield {
            type: 'done' as const,
            modelName: 'gemini-3.5-flash-lite',
          };
        }
        throw new AiProviderError(
          'MEDIA_UNSUPPORTED_ON_FALLBACK',
          'No audio on gemma',
        );
      }),
    };

    const mod1 = await createModuleWithProvider(unsupportedProvider);
    const collect = async (
      gen: AsyncGenerator<AiChatStreamChunk, void, unknown>,
    ) => {
      const items: AiChatStreamChunk[] = [];
      for await (const item of gen) items.push(item);
      return items;
    };

    await expect(
      collect(mod1.get(AiService).streamChat(sampleChatRequest)),
    ).rejects.toThrow(ServiceUnavailableException);

    const abortCtrl = new AbortController();
    const abortableProvider: IAiProvider = {
      providerName: 'gemini',
      modelName: 'gemini-3.5-flash-lite',
      isConfigured: true,
      generateStructured: jest.fn(),
      generateChatStream: jest.fn(async function* (_req, signal) {
        await Promise.resolve();
        yield {
          type: 'delta',
          text: 'Phần 1',
          modelName: 'gemini-3.5-flash-lite',
        };
        abortCtrl.abort();
        if (signal?.aborted) {
          throw new AiProviderError('TIMEOUT', 'aborted');
        }
      }),
    };

    const mod2 = await createModuleWithProvider(abortableProvider);
    const received = await collect(
      mod2.get(AiService).streamChat(sampleChatRequest, abortCtrl.signal),
    );
    expect(received).toEqual([
      { type: 'delta', text: 'Phần 1', modelName: 'gemini-3.5-flash-lite' },
    ]);
  });

  it('generateStructuredForModeration sets MODERATION safetyMode, returns modelName, and preserves AiProviderError codes', async () => {
    const generateStructuredWithMeta = jest
      .fn()
      .mockResolvedValueOnce({
        data: { isViolation: true, severity: 'HIGH' },
        modelName: 'gemini-3.5-flash-lite',
      })
      .mockRejectedValueOnce(
        new AiProviderError('SAFETY_BLOCKED', 'Blocked by upstream safety'),
      )
      .mockRejectedValueOnce(
        new AiProviderError('RATE_LIMITED', '429 rate limited'),
      );

    const modProvider: IAiProvider = {
      providerName: 'gemini',
      modelName: 'gemini-3.5-flash-lite',
      isConfigured: true,
      generateStructured: jest.fn(),
      generateStructuredWithMeta,
      generateChatStream: jest.fn(),
    };

    const moduleRef = await createModuleWithProvider(modProvider);
    const service = moduleRef.get(AiService);

    await expect(
      service.generateStructuredForModeration<{
        isViolation: boolean;
        severity: string;
      }>(sampleRequest),
    ).resolves.toEqual({
      data: { isViolation: true, severity: 'HIGH' },
      modelName: 'gemini-3.5-flash-lite',
    });

    expect(generateStructuredWithMeta).toHaveBeenCalledWith(
      expect.objectContaining({ safetyMode: 'MODERATION' }),
      expect.any(AbortSignal),
    );

    await expect(
      service.generateStructuredForModeration(sampleRequest),
    ).rejects.toMatchObject({
      name: 'AiProviderError',
      code: 'SAFETY_BLOCKED',
    });

    await expect(
      service.generateStructuredForModeration(sampleRequest),
    ).rejects.toMatchObject({
      name: 'AiProviderError',
      code: 'RATE_LIMITED',
    });
  });
});
