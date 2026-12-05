import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from '../ai/ai.module';
import { MessagesModule } from '../messages/messages.module';
import { REALTIME_AI_CHAT_SERVICE } from '../realtime/realtime.constants';
import { RealtimeModule } from '../realtime/realtime.module';
import { AiChatController } from './ai-chat.controller';
import { AiChatService } from './ai-chat.service';
import { AiConversation } from './entities/ai-conversation.entity';
import { AiMessage } from './entities/ai-message.entity';
import { AiKnowledgeRetriever } from './knowledge/ai-knowledge.retriever';
import { AiMediaFetcherService } from './services/ai-media-fetcher.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([AiConversation, AiMessage]),
    AiModule,
    MessagesModule,
    RealtimeModule,
  ],
  controllers: [AiChatController],
  providers: [
    AiKnowledgeRetriever,
    AiMediaFetcherService,
    AiChatService,
    {
      provide: REALTIME_AI_CHAT_SERVICE,
      useExisting: AiChatService,
    },
  ],
  exports: [AiChatService, AiKnowledgeRetriever],
})
export class AiChatModule {}
