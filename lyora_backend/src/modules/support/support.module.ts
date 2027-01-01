import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationsModule } from '../notifications/notifications.module';
import { PostAppeal } from '../posts/entities/post-appeal.entity';
import { PostsModule } from '../posts/posts.module';
import { Message } from '../messages/entities/message.entity';
import { RealtimeModule } from '../realtime/realtime.module';
import { User } from '../users/entities/user.entity';
import { UsersModule } from '../users/users.module';
import { AdminSupportController } from './admin-support.controller';
import { ClientSupportController } from './client-support.controller';
import { SupportConversationMember } from './entities/support-conversation-member.entity';
import { SupportConversation } from './entities/support-conversation.entity';
import { SupportRequestHistory } from './entities/support-request-history.entity';
import { SupportRequest } from './entities/support-request.entity';
import { SupportService } from './support.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupportRequest,
      SupportConversation,
      SupportConversationMember,
      SupportRequestHistory,
      User,
      PostAppeal,
      Message,
    ]),
    NotificationsModule,
    PostsModule,
    UsersModule,
    RealtimeModule,
  ],
  controllers: [ClientSupportController, AdminSupportController],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}
