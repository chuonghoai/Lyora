import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { AppController } from './app.controller';
import { AppService } from './app.service';

import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';

import appConfig from './config/app.config';
import aiConfig from './config/ai.config';
import cloudinaryConfig from './config/cloudinary.config';
import databaseConfig from './config/database.config';
import feedConfig from './config/feed.config';
import friendSuggestionsConfig from './config/friend-suggestions.config';
import jwtConfig from './config/jwt.config';
import mailConfig from './config/mail.config';
import redisConfig from './config/redis.config';

import { DatabaseModule } from './database/database.module';

import { AiModule } from './modules/ai/ai.module';
import { AdminAiModule } from './modules/admin-ai/admin-ai.module';
import { AiChatModule } from './modules/ai-chat/ai-chat.module';
import { AuthModule } from './modules/auth/auth.module';
import { BlocksModule } from './modules/blocks/blocks.module';
import { ConversationsModule } from './modules/conversations/conversations.module';
import { FriendsModule } from './modules/friends/friends.module';
import { FollowsModule } from './modules/follows/follows.module';
import { GroupsModule } from './modules/groups/groups.module';
import { HashtagsModule } from './modules/hashtags/hashtags.module';
import { HealthModule } from './modules/health/health.module';
import { MailModule } from './modules/mail/mail.module';
import { MessagesModule } from './modules/messages/messages.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PlatformActivityInterceptor } from './modules/platform-activity/platform-activity.interceptor';
import { PlatformActivityModule } from './modules/platform-activity/platform-activity.module';
import { PostsModule } from './modules/posts/posts.module';
import { ReportsModule } from './modules/reports/reports.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { SystemSettingsModule } from './modules/system-settings/system-settings.module';
import { SupportModule } from './modules/support/support.module';
import { UsersModule } from './modules/users/users.module';

import { RedisModule } from './redis/redis.module';
import { RedisService } from './redis/redis.service';
import { RedisThrottlerStorage } from './redis/redis-throttler.storage';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [
        appConfig,
        aiConfig,
        databaseConfig,
        jwtConfig,
        redisConfig,
        mailConfig,
        cloudinaryConfig,
        feedConfig,
        friendSuggestionsConfig,
      ],
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRootAsync({
      imports: [RedisModule],
      inject: [RedisService],
      useFactory: (redisService: RedisService) => ({
        throttlers: [
          {
            name: 'default',
            ttl: 60000,
            limit: 100,
          },
          {
            name: 'short',
            ttl: 1000,
            limit: 15,
          },
        ],
        storage: new RedisThrottlerStorage(redisService),
      }),
    }),
    RedisModule,
    DatabaseModule,
    AiModule,
    HealthModule,
    UsersModule,
    MailModule,
    AuthModule,
    BlocksModule,
    FriendsModule,
    FollowsModule,
    GroupsModule,
    HashtagsModule,
    NotificationsModule,
    PlatformActivityModule,
    RealtimeModule,
    ConversationsModule,
    MessagesModule,
    AiChatModule,
    PostsModule,
    ReportsModule,
    AdminAiModule,
    SupportModule,
    SystemSettingsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: PlatformActivityInterceptor,
    },
  ],
})
export class AppModule {}
