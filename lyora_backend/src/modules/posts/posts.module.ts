import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from '../ai/ai.module';
import { BlocksModule } from '../blocks/blocks.module';
import { FollowsModule } from '../follows/follows.module';
import { Friendship } from '../friends/entities/friendship.entity';
import { GroupMember } from '../groups/entities/group-member.entity';
import { Group } from '../groups/entities/group.entity';
import { HashtagsModule } from '../hashtags/hashtags.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { User } from '../users/entities/user.entity';
import { AdminPostsController } from './admin-posts.controller';
import { PostAppeal } from './entities/post-appeal.entity';
import { PostBookmark } from './entities/post-bookmark.entity';
import { ViolationWarning } from '../reports/entities/violation-warning.entity';
import { PostCommentReaction } from './entities/post-comment-reaction.entity';
import { PostComment } from './entities/post-comment.entity';
import { PostFeedback } from './entities/post-feedback.entity';
import { PostModerationReview } from './entities/post-moderation-review.entity';
import { PostReaction } from './entities/post-reaction.entity';
import { PostShare } from './entities/post-share.entity';
import { Post } from './entities/post.entity';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';
import { AdminPostsService } from './services/admin-posts.service';
import { CloudinaryService } from './services/cloudinary.service';
import { FeedRankingService } from './services/feed-ranking.service';
import { MediaUploadService } from './services/media-upload.service';
import { PostAiModerationService } from './services/post-ai-moderation.service';
import { PostAiSuggestionService } from './services/post-ai-suggestion.service';
import { PostTaggingService } from './services/post-tagging.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Post,
      PostReaction,
      PostComment,
      PostCommentReaction,
      PostShare,
      PostAppeal,
      PostBookmark,
      ViolationWarning,
      PostFeedback,
      PostModerationReview,
      User,
      Friendship,
      Group,
      GroupMember,
    ]),
    AiModule,
    BlocksModule,
    FollowsModule,
    HashtagsModule,
    NotificationsModule,
  ],
  controllers: [PostsController, AdminPostsController],
  providers: [
    PostsService,
    AdminPostsService,
    CloudinaryService,
    MediaUploadService,
    PostAiSuggestionService,
    PostAiModerationService,
    FeedRankingService,
    PostTaggingService,
  ],
  exports: [
    PostsService,
    AdminPostsService,
    CloudinaryService,
    PostAiModerationService,
    PostTaggingService,
  ],
})
export class PostsModule {}
