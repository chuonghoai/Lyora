import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from '../ai/ai.module';
import { BlocksModule } from '../blocks/blocks.module';
import { ConversationMember } from '../conversations/entities/conversation-member.entity';
import { PostHashtag } from '../hashtags/entities/post-hashtag.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { PostComment } from '../posts/entities/post-comment.entity';
import { PostReaction } from '../posts/entities/post-reaction.entity';
import { PostShare } from '../posts/entities/post-share.entity';
import { Post } from '../posts/entities/post.entity';
import { REALTIME_FRIENDS_SERVICE } from '../realtime/realtime.constants';
import { RealtimeModule } from '../realtime/realtime.module';
import { User } from '../users/entities/user.entity';
import { FriendSuggestionFeedback } from './entities/friend-suggestion-feedback.entity';
import { Friendship } from './entities/friendship.entity';
import { FriendsController } from './friends.controller';
import { FriendsService } from './friends.service';
import { FriendProfileTaggingService } from './services/friend-profile-tagging.service';
import { FriendSuggestionRankingService } from './services/friend-suggestion-ranking.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Friendship,
      User,
      FriendSuggestionFeedback,
      Post,
      PostReaction,
      PostComment,
      PostShare,
      PostHashtag,
      ConversationMember,
    ]),
    AiModule,
    BlocksModule,
    NotificationsModule,
    RealtimeModule,
  ],
  controllers: [FriendsController],
  providers: [
    FriendSuggestionRankingService,
    FriendProfileTaggingService,
    FriendsService,
    { provide: REALTIME_FRIENDS_SERVICE, useExisting: FriendsService },
  ],
  exports: [FriendsService, FriendSuggestionRankingService],
})
export class FriendsModule {}
