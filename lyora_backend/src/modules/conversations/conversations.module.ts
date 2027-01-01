import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from '../ai/ai.module';
import { BlocksModule } from '../blocks/blocks.module';
import { FriendsModule } from '../friends/friends.module';
import { Message } from '../messages/entities/message.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { User } from '../users/entities/user.entity';
import { UsersModule } from '../users/users.module';
import { ConversationsController } from './conversations.controller';
import { ConversationsService } from './conversations.service';
import { ConversationBan } from './entities/conversation-ban.entity';
import { ConversationJoinRequest } from './entities/conversation-join-request.entity';
import { ConversationMember } from './entities/conversation-member.entity';
import { Conversation } from './entities/conversation.entity';
import { IdempotencyRecord } from './entities/idempotency-record.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Conversation,
      ConversationMember,
      ConversationBan,
      ConversationJoinRequest,
      IdempotencyRecord,
      Message,
      User,
    ]),
    BlocksModule,
    AiModule,
    FriendsModule,
    NotificationsModule,
    UsersModule,
    RealtimeModule,
  ],
  controllers: [ConversationsController],
  providers: [ConversationsService],
  exports: [ConversationsService],
})
export class ConversationsModule {}
