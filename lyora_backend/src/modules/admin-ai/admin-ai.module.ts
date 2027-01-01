import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from '../ai/ai.module';
import { AiUsageLog } from '../ai/entities/ai-usage-log.entity';
import { AiConversation } from '../ai-chat/entities/ai-conversation.entity';
import { AiMessage } from '../ai-chat/entities/ai-message.entity';
import { PostFeedback } from '../posts/entities/post-feedback.entity';
import { PostModerationReview } from '../posts/entities/post-moderation-review.entity';
import { Post } from '../posts/entities/post.entity';
import { PostsModule } from '../posts/posts.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { User } from '../users/entities/user.entity';
import { AdminAiController } from './admin-ai.controller';
import { AdminAiService } from './admin-ai.service';
import { AiActivityTargetsService } from './services/ai-activity-targets.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiUsageLog,
      AiConversation,
      AiMessage,
      PostModerationReview,
      Post,
      PostFeedback,
      User,
    ]),
    AiModule,
    PostsModule,
    RealtimeModule,
  ],
  controllers: [AdminAiController],
  providers: [AdminAiService, AiActivityTargetsService],
  exports: [AdminAiService],
})
export class AdminAiModule {}
