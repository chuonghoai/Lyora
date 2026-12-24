import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from '../ai/ai.module';
import { MailModule } from '../mail/mail.module';
import { PostsModule } from '../posts/posts.module';
import { ContentLimitSetting } from './entities/content-limit-setting.entity';
import { ContentLimitsService } from './services/content-limits.service';
import { SystemHealthService } from './services/system-health.service';
import { SystemSettingsController } from './system-settings.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([ContentLimitSetting]),
    AiModule,
    MailModule,
    PostsModule,
  ],
  controllers: [SystemSettingsController],
  providers: [ContentLimitsService, SystemHealthService],
})
export class SystemSettingsModule {}
