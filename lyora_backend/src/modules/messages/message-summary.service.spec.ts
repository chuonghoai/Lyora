import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Repository } from 'typeorm';
import { UserRole } from '../../common/enums/role.enum';
import { AiService } from '../ai/ai.service';
import { AiRuntimeConfigService } from '../ai/services/ai-runtime-config.service';
import { AiUsageRecorderService } from '../ai/services/ai-usage-recorder.service';
import { UserBlocksService } from '../blocks/blocks.service';
import { ConversationMember } from '../conversations/entities/conversation-member.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { ConversationType } from '../conversations/enums/conversation-type.enum';
import { ConversationMessageSummary } from './entities/conversation-message-summary.entity';
import { Message } from './entities/message.entity';
import { MessageConversationScope, MessageType } from './enums/message.enums';
import { MessageSummaryService } from './message-summary.service';
import { MessagesService } from './messages.service';

function makeMessageQueryBuilderMock(items: Message[]) {
  return {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(items),
  };
}

describe('MessageSummaryService', () => {
  const convId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const userA = {
    id: '11111111-1111-4111-8111-111111111111',
    role: UserRole.CLIENT,
  };
  const userB = {
    id: '22222222-2222-4222-8222-222222222222',
    role: UserRole.CLIENT,
  };
  const blockedUserId = '33333333-3333-4333-8333-333333333333';

  function buildMessage(overrides: Partial<Message>): Message {
    return {
      id: overrides.id ?? '00000000-0000-4000-8000-000000000001',
      conversationScope: MessageConversationScope.SOCIAL,
      socialConversationId: convId,
      supportConversationId: null,
      senderId: overrides.senderId ?? userB.id,
      sender:
        overrides.sender ??
        ({
          id: overrides.senderId ?? userB.id,
          fullName: 'Người bạn',
        } as Message['sender']),
      type: overrides.type ?? MessageType.TEXT,
      content: overrides.content ?? 'Xin chào',
      attachments: [],
      sharedPostId: null,
      sharedPostUrl: null,
      replyToMessageId: null,
      clientMessageId: null,
      createdAt: overrides.createdAt ?? new Date(),
      updatedAt: overrides.updatedAt ?? new Date(),
      deletedAt: null,
    };
  }

  function createHarness() {
    const summaryRepository = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((input: Partial<ConversationMessageSummary>) => ({
        id: '99999999-9999-4999-8999-999999999999',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        ...input,
      })),
      save: jest.fn((entity: ConversationMessageSummary) =>
        Promise.resolve(entity),
      ),
    };

    const messageRepository = {
      findOne: jest.fn().mockResolvedValue(null),
      createQueryBuilder: jest.fn(() => makeMessageQueryBuilderMock([])),
    };

    const conversationRepository = {
      findOne: jest.fn().mockResolvedValue({
        id: convId,
        type: ConversationType.GROUP,
        title: 'Nhóm dự án',
        aiSummaryEnabled: true,
      }),
    };

    const conversationMemberRepository = {
      findOne: jest.fn().mockResolvedValue(null),
    };

    const messagesService = {
      assertConversationAccess: jest
        .fn()
        .mockResolvedValue([userA.id, userB.id]),
    };

    const aiService = {
      providerName: 'gemini',
      modelName: 'gemini-3.5-flash-lite',
      generateStructuredWithMeta: jest.fn().mockResolvedValue({
        modelName: 'gemini-3.5-flash-lite',
        usage: { promptTokens: 100, outputTokens: 80, totalTokens: 180 },
        data: {
          title: 'Chốt lịch họp dự án',
          overview: 'Mọi người thống nhất họp vào tối mai lúc 20:00.',
          keyPoints: ['Họp online lúc 20:00', 'Chuẩn bị slide demo'],
          actionItems: ['User A gửi tài liệu trước 18:00'],
          participantsSummary: [
            { senderName: 'Người bạn', summary: 'Đề xuất lịch họp tối mai' },
          ],
        },
      }),
    };

    const aiUsageRecorderService = {
      record: jest.fn().mockResolvedValue(undefined),
    };

    const userBlocksService = {
      getBlockedByMeIds: jest
        .fn<Promise<string[]>, [string]>()
        .mockResolvedValue([]),
    };

    const service = new MessageSummaryService(
      summaryRepository as unknown as Repository<ConversationMessageSummary>,
      messageRepository as unknown as Repository<Message>,
      conversationRepository as unknown as Repository<Conversation>,
      conversationMemberRepository as unknown as Repository<ConversationMember>,
      messagesService as unknown as MessagesService,
      aiService as unknown as AiService,
      aiUsageRecorderService as unknown as AiUsageRecorderService,
      userBlocksService as unknown as UserBlocksService,
    );

    return {
      service,
      summaryRepository,
      messageRepository,
      conversationRepository,
      conversationMemberRepository,
      messagesService,
      aiService,
      aiUsageRecorderService,
      userBlocksService,
    };
  }

  it('chỉ trả về bản tóm tắt thuộc về đúng ownerId', async () => {
    const { service, summaryRepository } = createHarness();
    await service.getSummariesForConversation(userA, convId);

    expect(summaryRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          conversationId: convId,
          ownerId: userA.id,
        }) as Record<string, unknown>,
      }),
    );
  });

  it('ném NotFoundException khi User B cố đọc summaryId của User A', async () => {
    const { service, summaryRepository } = createHarness();
    summaryRepository.findOne.mockResolvedValue(null);

    await expect(
      service.getSummaryById(
        userB,
        convId,
        '99999999-9999-4999-8999-999999999999',
      ),
    ).rejects.toThrow(NotFoundException);

    expect(summaryRepository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          conversationId: convId,
          ownerId: userB.id,
        }) as Record<string, unknown>,
      }),
    );
  });

  it('từ chối tài khoản không phải CLIENT', async () => {
    const { service } = createHarness();
    await expect(
      service.getSummariesForConversation(
        { id: userA.id, role: UserRole.ADMIN },
        convId,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('ném BadRequestException nếu hội thoại chưa có tin nhắn nào', async () => {
    const { service, messageRepository } = createHarness();
    messageRepository.findOne.mockResolvedValue(null);

    await expect(service.createSummary(userA, convId)).rejects.toThrow(
      new BadRequestException('Hội thoại chưa có tin nhắn nào để tóm tắt'),
    );
  });

  it('ném BadRequestException nếu tin nhắn mới nhất đã quá 24 giờ (không fallback 50 tin)', async () => {
    const { service, messageRepository, aiService } = createHarness();
    const olderThan24h = new Date(Date.now() - 25 * 60 * 60 * 1000);
    messageRepository.findOne.mockResolvedValue(
      buildMessage({ id: 'm-old', createdAt: olderThan24h }),
    );

    await expect(service.createSummary(userA, convId)).rejects.toThrow(
      new BadRequestException(
        'Không có tin nhắn nào trong 24 giờ gần đây để tóm tắt',
      ),
    );
    expect(aiService.generateStructuredWithMeta).not.toHaveBeenCalled();
  });

  it('chỉ tóm tắt tin chưa đọc trong 24h dựa trên lastUnreadCheckpointAt sau khi đã mark read', async () => {
    const {
      service,
      messageRepository,
      conversationMemberRepository,
      aiService,
      summaryRepository,
      aiUsageRecorderService,
    } = createHarness();
    const now = Date.now();
    const checkpointAt = new Date(now - 2 * 60 * 60 * 1000);
    const oldReadMsg = buildMessage({
      id: '00000000-0000-4000-8000-000000000001',
      senderId: userB.id,
      content: 'Tin nhắn cũ đã đọc',
      createdAt: new Date(now - 3 * 60 * 60 * 1000),
    });
    const unreadMsg1 = buildMessage({
      id: '00000000-0000-4000-8000-000000000002',
      senderId: userB.id,
      content: 'Mai 20h họp nhé',
      createdAt: new Date(now - 60 * 60 * 1000),
    });
    const unreadMsg2 = buildMessage({
      id: '00000000-0000-4000-8000-000000000003',
      senderId: userB.id,
      content: 'Nhớ chuẩn bị slide demo',
      createdAt: new Date(now - 30 * 60 * 1000),
    });

    messageRepository.findOne.mockResolvedValue(unreadMsg2);
    conversationMemberRepository.findOne.mockResolvedValue({
      conversationId: convId,
      userId: userA.id,
      joinedAt: new Date(now - 10 * 24 * 60 * 60 * 1000),
      lastReadAt: new Date(now - 5 * 60 * 1000),
      lastUnreadCheckpointAt: checkpointAt,
    });
    const qb = makeMessageQueryBuilderMock([
      oldReadMsg,
      unreadMsg1,
      unreadMsg2,
    ]);
    messageRepository.createQueryBuilder.mockReturnValue(qb);

    const created = await service.createSummary(userA, convId);

    expect(qb.take).not.toHaveBeenCalled();
    expect(created.ownerId).toBe(userA.id);
    expect(created.summaryScope).toBe('UNREAD');
    expect(created.messageCount).toBe(2);
    expect(created.anchorMessageId).toBe(unreadMsg2.id);
    expect(created.fromMessageId).toBe(unreadMsg1.id);
    expect(aiService.generateStructuredWithMeta).toHaveBeenCalledTimes(1);
    const calls = aiService.generateStructuredWithMeta.mock.calls as Array<
      [{ userPrompt: string }]
    >;
    const calledPrompt = calls[0][0].userPrompt;
    expect(calledPrompt).not.toContain('Tin nhắn cũ đã đọc');
    expect(calledPrompt).toContain('Mai 20h họp nhé');
    expect(summaryRepository.save).toHaveBeenCalledTimes(1);
    expect(aiUsageRecorderService.record).toHaveBeenCalledTimes(1);
  });

  it('trả về luôn bản tóm tắt hiện có nếu đã tóm tắt tại cùng anchorMessageId (idempotent)', async () => {
    const { service, messageRepository, summaryRepository, aiService } =
      createHarness();
    const anchor = buildMessage({
      id: '00000000-0000-4000-8000-000000000010',
      createdAt: new Date(),
    });
    messageRepository.findOne.mockResolvedValue(anchor);
    summaryRepository.findOne.mockResolvedValue({
      id: 'summary-existing',
      conversationId: convId,
      ownerId: userA.id,
      anchorMessageId: anchor.id,
      anchorMessageCreatedAt: anchor.createdAt,
      fromMessageId: anchor.id,
      fromMessageCreatedAt: anchor.createdAt,
      messageCount: 3,
      summaryScope: 'UNREAD',
      title: 'Tóm tắt sẵn có',
      overview: 'Nội dung đã lưu',
      keyPoints: ['Ý 1'],
      actionItems: [],
      participantsSummary: [],
      modelName: 'gemini-3.5-flash-lite',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    });

    const result = await service.createSummary(userA, convId, {
      anchorMessageId: anchor.id,
    });

    expect(result.id).toBe('summary-existing');
    expect(aiService.generateStructuredWithMeta).not.toHaveBeenCalled();
  });

  it('lọc bỏ tin nhắn từ người dùng bị chặn và chỉ lấy tin mới sau bản tóm tắt trước đó', async () => {
    const {
      service,
      messageRepository,
      summaryRepository,
      userBlocksService,
      aiService,
    } = createHarness();
    const now = Date.now();
    const prevAnchor = buildMessage({
      id: '00000000-0000-4000-8000-000000000001',
      createdAt: new Date(now - 90 * 60 * 1000),
    });
    const blockedMsg = buildMessage({
      id: '00000000-0000-4000-8000-000000000002',
      senderId: blockedUserId,
      content: 'Tin của người bị chặn',
      createdAt: new Date(now - 45 * 60 * 1000),
    });
    const newMsg = buildMessage({
      id: '00000000-0000-4000-8000-000000000003',
      senderId: userB.id,
      content: 'Tin mới hợp lệ',
      createdAt: new Date(now - 10 * 60 * 1000),
    });

    messageRepository.findOne.mockResolvedValue(newMsg);
    summaryRepository.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'prev-summary',
        anchorMessageId: prevAnchor.id,
        anchorMessageCreatedAt: prevAnchor.createdAt,
      });
    userBlocksService.getBlockedByMeIds.mockResolvedValue([blockedUserId]);
    messageRepository.createQueryBuilder.mockReturnValue(
      makeMessageQueryBuilderMock([prevAnchor, blockedMsg, newMsg]),
    );

    const created = await service.createSummary(userA, convId);

    expect(created.messageCount).toBe(1);
    expect(created.summaryScope).toBe('LAST_24H');
    const calls = aiService.generateStructuredWithMeta.mock.calls as Array<
      [{ userPrompt: string }]
    >;
    const calledPrompt = calls[0][0].userPrompt;
    expect(calledPrompt).not.toContain('Tin của người bị chặn');
    expect(calledPrompt).toContain('Tin mới hợp lệ');
  });

  it('throws ServiceUnavailableException when messageSummaryEnabled is disabled globally', async () => {
    const {
      summaryRepository,
      messageRepository,
      conversationRepository,
      conversationMemberRepository,
      messagesService,
      aiService,
      aiUsageRecorderService,
      userBlocksService,
    } = createHarness();

    const runtimeConfig = {
      getEffectiveSettings: jest.fn().mockResolvedValue({
        messageSummaryEnabled: false,
      }),
    } as unknown as AiRuntimeConfigService;

    const gatedService = new MessageSummaryService(
      summaryRepository as unknown as Repository<ConversationMessageSummary>,
      messageRepository as unknown as Repository<Message>,
      conversationRepository as unknown as Repository<Conversation>,
      conversationMemberRepository as unknown as Repository<ConversationMember>,
      messagesService as unknown as MessagesService,
      aiService as unknown as AiService,
      aiUsageRecorderService as unknown as AiUsageRecorderService,
      userBlocksService as unknown as UserBlocksService,
      runtimeConfig,
    );

    await expect(gatedService.createSummary(userA, convId)).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(aiService.generateStructuredWithMeta).not.toHaveBeenCalled();
  });
});
