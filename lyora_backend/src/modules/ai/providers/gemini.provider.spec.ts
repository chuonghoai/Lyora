import { ConfigService } from '@nestjs/config';
import {
  AiProviderError,
  type AiChatStreamChunk,
  type AiChatStreamRequest,
  type AiStructuredRequest,
} from '../interfaces/ai-provider.interface';
import { GeminiProvider } from './gemini.provider';

const mockGenerateContent = jest.fn<
  Promise<unknown>,
  [Record<string, unknown>]
>();
const mockGenerateContentStream = jest.fn<
  Promise<AsyncIterable<Record<string, unknown>>>,
  [Record<string, unknown>]
>();

jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      generateContent: mockGenerateContent,
      generateContentStream: mockGenerateContentStream,
    },
  })),
  FinishReason: {
    MAX_TOKENS: 'MAX_TOKENS',
  },
  HarmCategory: {
    HARM_CATEGORY_HARASSMENT: 'HARM_CATEGORY_HARASSMENT',
    HARM_CATEGORY_HATE_SPEECH: 'HARM_CATEGORY_HATE_SPEECH',
    HARM_CATEGORY_SEXUALLY_EXPLICIT: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
    HARM_CATEGORY_DANGEROUS_CONTENT: 'HARM_CATEGORY_DANGEROUS_CONTENT',
  },
  HarmBlockThreshold: {
    BLOCK_MEDIUM_AND_ABOVE: 'BLOCK_MEDIUM_AND_ABOVE',
    BLOCK_NONE: 'BLOCK_NONE',
  },
}));

describe('GeminiProvider', () => {
  const sampleRequest: AiStructuredRequest = {
    systemInstruction: 'System prompt',
    userPrompt: 'User prompt',
    responseSchema: { type: 'object' },
  };

  function createProvider(overrides?: Partial<Record<string, unknown>>) {
    const values: Record<string, unknown> = {
      'ai.apiKey': 'test-api-key',
      'ai.model': 'gemini-3.5-flash-lite',
      'ai.fallbackModel': 'gemma-4-31b-it',
      'ai.maxOutputTokens': 2048,
      ...overrides,
    };

    const configService = {
      get: jest.fn((key: string, fallback?: unknown) =>
        key in values ? values[key] : fallback,
      ),
    } as unknown as ConfigService;

    return new GeminiProvider(configService);
  }

  beforeEach(() => {
    mockGenerateContent.mockReset();
    mockGenerateContentStream.mockReset();
  });

  it('retries primary model once on transient 503 and succeeds without fallback', async () => {
    const transientError = Object.assign(
      new Error('This model is currently experiencing high demand'),
      { status: 503 },
    );

    mockGenerateContent
      .mockRejectedValueOnce(transientError)
      .mockResolvedValueOnce({
        text: JSON.stringify({ suggestions: [{ content: 'Gợi ý 1' }] }),
      });

    const provider = createProvider();
    const result = await provider.generateStructured<{
      suggestions: Array<{ content: string }>;
    }>(sampleRequest);

    expect(result).toEqual({ suggestions: [{ content: 'Gợi ý 1' }] });
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    expect(mockGenerateContent.mock.calls[0]?.[0]).toMatchObject({
      model: 'gemini-3.5-flash-lite',
    });
    expect(mockGenerateContent.mock.calls[1]?.[0]).toMatchObject({
      model: 'gemini-3.5-flash-lite',
    });
  });

  it('falls back to gemma-4-31b-it when primary model keeps returning 503 UNAVAILABLE', async () => {
    const unavailableError = Object.assign(
      new Error('503 UNAVAILABLE high demand'),
      { status: 503 },
    );

    mockGenerateContent
      .mockRejectedValueOnce(unavailableError)
      .mockRejectedValueOnce(unavailableError)
      .mockResolvedValueOnce({
        text: JSON.stringify({ suggestions: [{ content: 'Từ Gemma 4 31B' }] }),
      });

    const provider = createProvider();
    const result = await provider.generateStructured<{
      suggestions: Array<{ content: string }>;
    }>(sampleRequest);

    expect(result).toEqual({ suggestions: [{ content: 'Từ Gemma 4 31B' }] });
    expect(mockGenerateContent).toHaveBeenCalledTimes(3);
    expect(mockGenerateContent.mock.calls[2]?.[0]).toMatchObject({
      model: 'gemma-4-31b-it',
    });
  });

  it('falls back to gemma-4-31b-it immediately on 429 rate limit without retrying primary', async () => {
    const rateLimitError = Object.assign(new Error('429 RESOURCE_EXHAUSTED'), {
      status: 429,
    });

    mockGenerateContent
      .mockRejectedValueOnce(rateLimitError)
      .mockResolvedValueOnce({
        text: JSON.stringify({ suggestions: [{ content: 'Fallback 429 OK' }] }),
      });

    const provider = createProvider();
    const result = await provider.generateStructured<{
      suggestions: Array<{ content: string }>;
    }>(sampleRequest);

    expect(result).toEqual({ suggestions: [{ content: 'Fallback 429 OK' }] });
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    expect(mockGenerateContent.mock.calls[0]?.[0]).toMatchObject({
      model: 'gemini-3.5-flash-lite',
    });
    expect(mockGenerateContent.mock.calls[1]?.[0]).toMatchObject({
      model: 'gemma-4-31b-it',
    });
  });

  it('throws INVALID_RESPONSE with MAX_TOKENS detail when JSON payload is truncated', async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: '{"suggestions":[{"content":"Bị cắt cụt',
      candidates: [{ finishReason: 'MAX_TOKENS' }],
    });

    const provider = createProvider();

    await expect(provider.generateStructured(sampleRequest)).rejects.toThrow(
      new AiProviderError(
        'INVALID_RESPONSE',
        'Truncated JSON payload (MAX_TOKENS)',
      ),
    );
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  });

  it('throws TIMEOUT without retrying or falling back when signal is aborted', async () => {
    const abortController = new AbortController();
    abortController.abort();

    const abortError = new Error('The operation was aborted');
    abortError.name = 'AbortError';
    mockGenerateContent.mockRejectedValueOnce(abortError);

    const provider = createProvider();

    await expect(
      provider.generateStructured(sampleRequest, abortController.signal),
    ).rejects.toMatchObject({
      name: 'AiProviderError',
      code: 'TIMEOUT',
    });
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  });

  it('sends multimodal image and audio inlineData parts to Gemini primary model', async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        suggestions: [{ content: 'Gợi ý theo ảnh & âm thanh' }],
      }),
    });

    const provider = createProvider();
    const imageBuf = Buffer.from('fake-png-bytes');
    const audioBuf = Buffer.from('fake-audio-bytes');

    const result = await provider.generateStructured<{
      suggestions: Array<{ content: string }>;
    }>({
      ...sampleRequest,
      mediaParts: [
        { mimeType: 'image/png', data: imageBuf },
        { mimeType: 'audio/webm', data: audioBuf },
      ],
    });

    expect(result).toEqual({
      suggestions: [{ content: 'Gợi ý theo ảnh & âm thanh' }],
    });
    expect(mockGenerateContent.mock.calls[0]?.[0]).toMatchObject({
      model: 'gemini-3.5-flash-lite',
      contents: [
        {
          role: 'user',
          parts: [
            { text: 'User prompt' },
            {
              inlineData: {
                mimeType: 'image/png',
                data: imageBuf.toString('base64'),
              },
            },
            {
              inlineData: {
                mimeType: 'audio/webm',
                data: audioBuf.toString('base64'),
              },
            },
          ],
        },
      ],
    });
  });

  it('keeps only image inlineData parts when falling back to gemma-4-31b-it', async () => {
    const unavailableError = Object.assign(new Error('503 UNAVAILABLE'), {
      status: 503,
    });
    mockGenerateContent
      .mockRejectedValueOnce(unavailableError)
      .mockRejectedValueOnce(unavailableError)
      .mockResolvedValueOnce({
        text: JSON.stringify({
          suggestions: [{ content: 'Fallback Gemma giữ ảnh' }],
        }),
      });

    const provider = createProvider();
    const imageBuf = Buffer.from('fake-jpg');
    const videoBuf = Buffer.from('fake-mp4');

    const result = await provider.generateStructured<{
      suggestions: Array<{ content: string }>;
    }>({
      ...sampleRequest,
      mediaParts: [
        { mimeType: 'image/jpeg', data: imageBuf },
        { mimeType: 'video/mp4', data: videoBuf },
      ],
    });

    expect(result).toEqual({
      suggestions: [{ content: 'Fallback Gemma giữ ảnh' }],
    });
    expect(mockGenerateContent).toHaveBeenCalledTimes(3);
    expect(mockGenerateContent.mock.calls[2]?.[0]).toMatchObject({
      model: 'gemma-4-31b-it',
      contents: [
        {
          role: 'user',
          parts: [
            { text: 'User prompt' },
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: imageBuf.toString('base64'),
              },
            },
          ],
        },
      ],
    });
  });

  it('uses BLOCK_NONE in MODERATION mode, throws SAFETY_BLOCKED on safety blocks, and returns modelName from fallback', async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: '',
      promptFeedback: { blockReason: 'SAFETY' },
    });

    const provider = createProvider();

    await expect(
      provider.generateStructuredWithMeta({
        ...sampleRequest,
        safetyMode: 'MODERATION',
      }),
    ).rejects.toMatchObject({
      name: 'AiProviderError',
      code: 'SAFETY_BLOCKED',
    });

    expect(mockGenerateContent.mock.calls[0]?.[0]).toMatchObject({
      config: {
        safetySettings: [
          { threshold: 'BLOCK_NONE' },
          { threshold: 'BLOCK_NONE' },
          { threshold: 'BLOCK_NONE' },
          { threshold: 'BLOCK_NONE' },
        ],
      },
    });

    const rateLimitError = Object.assign(new Error('429 RESOURCE_EXHAUSTED'), {
      status: 429,
    });
    mockGenerateContent
      .mockRejectedValueOnce(rateLimitError)
      .mockResolvedValueOnce({
        text: JSON.stringify({ isViolation: false }),
      });

    const metaRes = await provider.generateStructuredWithMeta<{
      isViolation: boolean;
    }>({
      ...sampleRequest,
      safetyMode: 'MODERATION',
    });

    expect(metaRes).toEqual({
      data: { isViolation: false },
      modelName: 'gemma-4-31b-it',
    });
  });

  describe('generateChatStream', () => {
    const sampleChatRequest: AiChatStreamRequest = {
      systemInstruction: 'Bạn là Lyora AI.',
      history: [{ role: 'user', text: 'Xin chào' }],
      currentTurn: { role: 'user', text: 'Làm sao đổi ảnh đại diện?' },
    };

    function createAsyncStream(items: Array<Record<string, unknown>>) {
      return (async function* () {
        for (const item of items) {
          await Promise.resolve();
          yield item;
        }
      })();
    }

    async function collectChunks(
      gen: AsyncGenerator<AiChatStreamChunk, void, unknown>,
    ): Promise<AiChatStreamChunk[]> {
      const chunks: AiChatStreamChunk[] = [];
      for await (const chunk of gen) {
        chunks.push(chunk);
      }
      return chunks;
    }

    it('streams multiple delta chunks and emits done with primary model name', async () => {
      mockGenerateContentStream.mockResolvedValueOnce(
        createAsyncStream([
          { text: 'Bước 1: ' },
          { text: 'Vào Hồ sơ.', candidates: [{ finishReason: 'STOP' }] },
        ]),
      );

      const provider = createProvider();
      const chunks = await collectChunks(
        provider.generateChatStream(sampleChatRequest),
      );

      expect(chunks).toEqual([
        { type: 'delta', text: 'Bước 1: ', modelName: 'gemini-3.5-flash-lite' },
        {
          type: 'delta',
          text: 'Vào Hồ sơ.',
          modelName: 'gemini-3.5-flash-lite',
        },
        {
          type: 'done',
          modelName: 'gemini-3.5-flash-lite',
          finishReason: 'STOP',
          blockedBySafety: false,
        },
      ]);
    });

    it('falls back to gemma-4-31b-it on 429 before first delta for text/image turns', async () => {
      const rateLimitError = Object.assign(
        new Error('429 RESOURCE_EXHAUSTED'),
        {
          status: 429,
        },
      );
      mockGenerateContentStream
        .mockRejectedValueOnce(rateLimitError)
        .mockResolvedValueOnce(
          createAsyncStream([
            {
              text: 'Phản hồi từ Gemma',
              candidates: [{ finishReason: 'STOP' }],
            },
          ]),
        );

      const provider = createProvider();
      const chunks = await collectChunks(
        provider.generateChatStream(sampleChatRequest),
      );

      expect(chunks).toEqual([
        {
          type: 'delta',
          text: 'Phản hồi từ Gemma',
          modelName: 'gemma-4-31b-it',
        },
        {
          type: 'done',
          modelName: 'gemma-4-31b-it',
          finishReason: 'STOP',
          blockedBySafety: false,
        },
      ]);
      expect(mockGenerateContentStream).toHaveBeenCalledTimes(2);
    });

    it('throws MEDIA_UNSUPPORTED_ON_FALLBACK instead of dropping audio when falling back to gemma', async () => {
      const rateLimitError = Object.assign(
        new Error('429 RESOURCE_EXHAUSTED'),
        {
          status: 429,
        },
      );
      mockGenerateContentStream.mockRejectedValueOnce(rateLimitError);

      const provider = createProvider();
      const audioRequest: AiChatStreamRequest = {
        ...sampleChatRequest,
        currentTurn: {
          role: 'user',
          text: 'Nghe giúp mình tin nhắn thoại này',
          mediaParts: [
            { mimeType: 'audio/webm', data: Buffer.from('fake-audio') },
          ],
        },
      };

      await expect(
        collectChunks(provider.generateChatStream(audioRequest)),
      ).rejects.toMatchObject({
        name: 'AiProviderError',
        code: 'MEDIA_UNSUPPORTED_ON_FALLBACK',
      });
      expect(mockGenerateContentStream).toHaveBeenCalledTimes(1);
    });

    it('yields blockedBySafety=true immediately when candidate finishReason is SAFETY', async () => {
      mockGenerateContentStream.mockResolvedValueOnce(
        createAsyncStream([
          { text: '', candidates: [{ finishReason: 'SAFETY' }] },
        ]),
      );

      const provider = createProvider();
      const chunks = await collectChunks(
        provider.generateChatStream(sampleChatRequest),
      );

      expect(chunks).toEqual([
        {
          type: 'done',
          modelName: 'gemini-3.5-flash-lite',
          finishReason: 'SAFETY',
          blockedBySafety: true,
        },
      ]);
    });
  });
});
