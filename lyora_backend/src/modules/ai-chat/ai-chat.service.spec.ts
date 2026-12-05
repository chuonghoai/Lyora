import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums/role.enum';
import { AiService } from '../ai/ai.service';
import type { AiChatStreamChunk } from '../ai/interfaces/ai-provider.interface';
import { MessagesService } from '../messages/messages.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { AiChatService } from './ai-chat.service';
import { AiConversation } from './entities/ai-conversation.entity';
import { AiMessage } from './entities/ai-message.entity';
import {
  AiMessageSenderRole,
  AiMessageStatus,
  AiMessageType,
} from './enums/ai-chat.enums';
import { AiKnowledgeRetriever } from './knowledge/ai-knowledge.retriever';
import { AI_CHAT_SAFETY_REFUSAL_MESSAGE } from './knowledge/lyora-policy.kb';
import { AiMediaFetcherService } from './services/ai-media-fetcher.service';

describe('AiChatService & AiMediaFetcherService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const convId = '22222222-2222-4222-8222-222222222222';
  const postId = '33333333-3333-4333-8333-333333333333';

  function createHarness() {
    const convEntity: AiConversation = {
      id: convId,
      userId,
      lastReadAt: null,
      createdAt: new Date('2026-12-05T10:00:00.000Z'),
      updatedAt: new Date('2026-12-05T10:00:00.000Z'),
      deletedAt: null,
    };

    const savedMessages: AiMessage[] = [];

    const aiConversationRepo = {
      findOne: jest.fn().mockResolvedValue(convEntity),
      create: jest.fn((data: Partial<AiConversation>) => ({
        ...convEntity,
        ...data,
      })),
      save: jest.fn((entity: AiConversation) => Promise.resolve(entity)),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    const qbMock = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      softDelete: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    const aiMessageRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((data: Partial<AiMessage>) => ({
        id: `44444444-4444-4444-8444-00000000000${savedMessages.length + 1}`,
        createdAt: new Date('2026-12-05T10:01:00.000Z'),
        updatedAt: new Date('2026-12-05T10:01:00.000Z'),
        deletedAt: null,
        ...data,
      })),
      save: jest.fn((entity: AiMessage) => {
        savedMessages.push(entity);
        return Promise.resolve(entity);
      }),
      createQueryBuilder: jest.fn(() => qbMock),
    };

    const dataSource = {
      transaction: jest.fn(
        async (
          cb: (manager: {
            getRepository: (token: unknown) => unknown;
          }) => Promise<unknown>,
        ) =>
          cb({
            getRepository: (token: unknown) =>
              token === AiMessage ? aiMessageRepo : aiConversationRepo,
          }),
      ),
    } as unknown as DataSource;

    const aiService = {
      isAvailable: true,
      streamChat: jest.fn(),
    } as unknown as AiService & {
      isAvailable: boolean;
      streamChat: jest.Mock;
    };

    const messagesService = {
      resolvePostPreview: jest.fn(),
      resolvePostPreviewsMap: jest.fn().mockResolvedValue(new Map()),
    } as unknown as MessagesService & {
      resolvePostPreview: jest.Mock;
      resolvePostPreviewsMap: jest.Mock;
    };

    const realtimeGateway = {
      emitToUser: jest.fn(),
      emitToUsers: jest.fn(),
    } as unknown as RealtimeGateway & {
      emitToUser: jest.Mock;
    };

    const configService = {
      get: jest.fn((key: string, fallback?: unknown) => {
        if (key === 'cloudinary.cloudName') return 'lyora-cloud';
        if (key === 'ai.chatHistoryLimit') return 14;
        return fallback;
      }),
    } as unknown as ConfigService;

    const retriever = new AiKnowledgeRetriever();
    const mediaFetcher = new AiMediaFetcherService(configService);

    const service = new AiChatService(
      aiConversationRepo as never,
      aiMessageRepo as never,
      aiService,
      retriever,
      mediaFetcher,
      messagesService,
      realtimeGateway,
      configService,
      dataSource,
    );

    return {
      service,
      mediaFetcher,
      aiService,
      messagesService,
      realtimeGateway,
      aiConversationRepo,
      aiMessageRepo,
      savedMessages,
    };
  }

  it('blocks SSRF URLs outside res.cloudinary.com/<cloudName> in AiMediaFetcherService', () => {
    const { mediaFetcher } = createHarness();

    expect(
      mediaFetcher.isAllowedCloudinaryUrl(
        'https://res.cloudinary.com/lyora-cloud/image/upload/v1/lyora/messages/pic.png',
      ),
    ).toBe(true);
    expect(
      mediaFetcher.isAllowedCloudinaryUrl(
        'https://res.cloudinary.com/other-cloud/image/upload/v1/pic.png',
      ),
    ).toBe(false);
    expect(
      mediaFetcher.isAllowedCloudinaryUrl('http://127.0.0.1:3000/secret'),
    ).toBe(false);
    expect(
      mediaFetcher.isAllowedCloudinaryUrl(
        'https://169.254.169.254/latest/meta-data/',
      ),
    ).toBe(false);
    expect(
      mediaFetcher.isAllowedCloudinaryUrl('https://evil.example.com/pic.png'),
    ).toBe(false);
  });

  it('handles 23505 race condition safely in getOrCreateConversation and returns role-specific quick prompts', async () => {
    const { service, aiConversationRepo } = createHarness();
    const conv: AiConversation = {
      id: convId,
      userId,
      lastReadAt: null,
      createdAt: new Date('2026-12-05T10:00:00.000Z'),
      updatedAt: new Date('2026-12-05T10:00:00.000Z'),
      deletedAt: null,
    };

    aiConversationRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(conv);
    aiConversationRepo.save.mockRejectedValueOnce({
      code: '23505',
      constraint: 'UQ_ai_conversations_user_active',
    });

    const summary = await service.getOrCreateConversation({
      id: userId,
      role: UserRole.ADMIN,
    });

    expect(summary.id).toBe(convId);
    expect(summary.assistantRoleLabel).toBe('Trợ lý Quản trị');
    expect(summary.quickPrompts.some((q) => q.includes('/admin/posts'))).toBe(
      true,
    );
  });

  it('rejects sharing an inaccessible post with AI (enforcing post privacy)', async () => {
    const { service, messagesService } = createHarness();
    messagesService.resolvePostPreview.mockRejectedValueOnce(
      new NotFoundException('Không có quyền xem bài viết'),
    );

    await expect(
      service.sendMessageRealtime(
        { id: userId, role: UserRole.CLIENT },
        {
          type: AiMessageType.POST,
          sharedPostId: postId,
          content: 'Tóm tắt giúp mình bài này',
        },
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('streams deltas, persists assistant reply, and rejects concurrent send while streaming', async () => {
    const { service, aiService, realtimeGateway, savedMessages } =
      createHarness();

    let releaseSecondChunk!: () => void;
    const secondChunkGate = new Promise<void>((resolve) => {
      releaseSecondChunk = resolve;
    });

    aiService.streamChat.mockImplementationOnce(
      async function* (): AsyncGenerator<AiChatStreamChunk, void, unknown> {
        yield {
          type: 'delta',
          text: 'Bước 1: Mở mục Tin nhắn. ',
          modelName: 'gemini-3.5-flash-lite',
        };
        await secondChunkGate;
        yield {
          type: 'delta',
          text: 'Bước 2: Chọn Tạo nhóm chat.',
          modelName: 'gemini-3.5-flash-lite',
        };
        yield {
          type: 'done',
          modelName: 'gemini-3.5-flash-lite',
          finishReason: 'STOP',
          blockedBySafety: false,
        };
      },
    );

    const ack = await service.sendMessageRealtime(
      { id: userId, role: UserRole.CLIENT },
      {
        type: AiMessageType.TEXT,
        content: 'Làm sao tạo nhóm chat?',
      },
    );

    expect(ack.conversationId).toBe(convId);
    expect(ack.streamId.length).toBeGreaterThan(0);

    // Chặn gửi chồng luồng khi stream đang chạy
    await expect(
      service.sendMessageRealtime(
        { id: userId, role: UserRole.CLIENT },
        { type: AiMessageType.TEXT, content: 'Hỏi thêm ngay' },
      ),
    ).rejects.toThrow(BadRequestException);

    releaseSecondChunk();
    await new Promise((r) => setTimeout(r, 80));

    expect(savedMessages).toHaveLength(2);
    expect(savedMessages[1].senderRole).toBe(AiMessageSenderRole.ASSISTANT);
    expect(savedMessages[1].status).toBe(AiMessageStatus.COMPLETED);
    expect(savedMessages[1].content).toContain('Bước 2: Chọn Tạo nhóm chat.');

    const emittedEvents = realtimeGateway.emitToUser.mock.calls.map(
      (call: unknown[]) => String(call[1]),
    );
    expect(emittedEvents).toContain('ai.chat.stream.start');
    expect(emittedEvents).toContain('ai.chat.stream.delta');
    expect(emittedEvents).toContain('ai.chat.stream.end');
  });

  it('replaces output with standardized safety refusal when blockedBySafety is true', async () => {
    const { service, aiService, savedMessages } = createHarness();

    aiService.streamChat.mockImplementationOnce(
      async function* (): AsyncGenerator<AiChatStreamChunk, void, unknown> {
        await Promise.resolve();
        yield {
          type: 'done',
          modelName: 'gemini-3.5-flash-lite',
          finishReason: 'SAFETY',
          blockedBySafety: true,
        };
      },
    );

    await service.sendMessageRealtime(
      { id: userId, role: UserRole.CLIENT },
      { type: AiMessageType.TEXT, content: 'Nội dung bị chặn an toàn' },
    );

    await new Promise((r) => setTimeout(r, 60));

    expect(savedMessages).toHaveLength(2);
    expect(savedMessages[1].content).toBe(AI_CHAT_SAFETY_REFUSAL_MESSAGE);
  });

  it('stops active stream on stopActiveStream and persists partial content with status=STOPPED', async () => {
    const { service, aiService, savedMessages } = createHarness();

    aiService.streamChat.mockImplementationOnce(async function* (
      _req: unknown,
      signal?: AbortSignal,
    ): AsyncGenerator<AiChatStreamChunk, void, unknown> {
      yield {
        type: 'delta',
        text: 'Phần trả lời một nửa',
        modelName: 'gemini-3.5-flash-lite',
      };
      await new Promise<void>((resolve) => {
        signal?.addEventListener('abort', () => resolve(), { once: true });
      });
    });

    const ack = await service.sendMessageRealtime(
      { id: userId, role: UserRole.CLIENT },
      { type: AiMessageType.TEXT, content: 'Hướng dẫn dùng Lyora' },
    );

    await new Promise((r) => setTimeout(r, 30));
    const stopRes = await service.stopActiveStream(
      { id: userId, role: UserRole.CLIENT },
      { streamId: ack.streamId },
    );
    expect(stopRes).toEqual({ stopped: true });

    await new Promise((r) => setTimeout(r, 60));

    expect(savedMessages).toHaveLength(2);
    expect(savedMessages[1].status).toBe(AiMessageStatus.STOPPED);
    expect(savedMessages[1].content).toBe('Phần trả lời một nửa');
  });
});
