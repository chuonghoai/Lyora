export interface AiMediaPart {
  mimeType: string;
  data: Buffer;
}

export interface AiStructuredRequest {
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
  mediaParts?: AiMediaPart[];
  maxOutputTokens?: number;
  temperature?: number;
  safetyMode?: 'STANDARD' | 'MODERATION';
}

export interface AiTokenUsage {
  promptTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface AiStructuredResult<T> {
  data: T;
  modelName: string;
  usage?: AiTokenUsage;
}

export interface AiChatTurn {
  role: 'user' | 'model';
  text: string;
  mediaParts?: AiMediaPart[];
}

export interface AiChatStreamRequest {
  systemInstruction: string;
  history: AiChatTurn[];
  currentTurn: AiChatTurn;
  maxOutputTokens?: number;
  temperature?: number;
  topP?: number;
}

export interface AiChatStreamChunk {
  type: 'delta' | 'done';
  text?: string;
  modelName: string;
  finishReason?: string;
  blockedBySafety?: boolean;
  usage?: AiTokenUsage;
}

export type AiProviderErrorCode =
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'INVALID_RESPONSE'
  | 'MEDIA_UNSUPPORTED_ON_FALLBACK'
  | 'SAFETY_BLOCKED'
  | 'UPSTREAM_ERROR';

export class AiProviderError extends Error {
  constructor(
    public readonly code: AiProviderErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AiProviderError';
  }
}

export interface IAiProvider {
  readonly providerName: string;
  readonly modelName: string;
  readonly fallbackModelName?: string;
  readonly isConfigured: boolean;
  generateStructured<T>(
    request: AiStructuredRequest,
    signal?: AbortSignal,
  ): Promise<T>;
  generateStructuredWithMeta?<T>(
    request: AiStructuredRequest,
    signal?: AbortSignal,
  ): Promise<AiStructuredResult<T>>;
  generateChatStream(
    request: AiChatStreamRequest,
    signal?: AbortSignal,
  ): AsyncGenerator<AiChatStreamChunk, void, unknown>;
}
