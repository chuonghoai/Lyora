import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from '../ai/ai.module';
import { BlocksModule } from '../blocks/blocks.module';
import { ConversationMember } from '../conversations/entities/conversation-member.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { Friendship } from '../friends/entities/friendship.entity';
import { Post } from '../posts/entities/post.entity';
import { PostsModule } from '../posts/posts.module';
import { REALTIME_MESSAGES_SERVICE } from '../realtime/realtime.constants';
import { RealtimeModule } from '../realtime/realtime.module';
import { SupportConversationMember } from '../support/entities/support-conversation-member.entity';
import { SupportConversation } from '../support/entities/support-conversation.entity';
import { SupportRequest } from '../support/entities/support-request.entity';
import { User } from '../users/entities/user.entity';
import { ConversationMessageSummary } from './entities/conversation-message-summary.entity';
import { MessageReaction } from './entities/message-reaction.entity';
import { Message } from './entities/message.entity';
import { MessageSummaryService } from './message-summary.service';
import { MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Message,
      MessageReaction,
      ConversationMessageSummary,
      Conversation,
      ConversationMember,
      SupportConversation,
      SupportConversationMember,
      SupportRequest,
      Post,
      Friendship,
      User,
    ]),
    AiModule,
    BlocksModule,
    PostsModule,
    RealtimeModule,
  ],
  controllers: [MessagesController],
  providers: [
    MessagesService,
    MessageSummaryService,
    {
      provide: REALTIME_MESSAGES_SERVICE,
      useExisting: MessagesService,
    },
  ],
  exports: [MessagesService, MessageSummaryService],
})
export class MessagesModule {}
