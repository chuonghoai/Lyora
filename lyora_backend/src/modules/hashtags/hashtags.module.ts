import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BlocksModule } from '../blocks/blocks.module';
import { Friendship } from '../friends/entities/friendship.entity';
import { Post } from '../posts/entities/post.entity';
import { User } from '../users/entities/user.entity';
import { AdminHashtagsController } from './admin-hashtags.controller';
import { CommentMention } from './entities/comment-mention.entity';
import { Hashtag } from './entities/hashtag.entity';
import { PostHashtag } from './entities/post-hashtag.entity';
import { PostMention } from './entities/post-mention.entity';
import { HashtagsController } from './hashtags.controller';
import { HashtagsService } from './hashtags.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Hashtag,
      PostHashtag,
      PostMention,
      CommentMention,
      Post,
      User,
      Friendship,
    ]),
    BlocksModule,
  ],
  controllers: [HashtagsController, AdminHashtagsController],
  providers: [HashtagsService],
  exports: [HashtagsService],
})
export class HashtagsModule {}
