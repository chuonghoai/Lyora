import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationsModule } from '../notifications/notifications.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { Post } from '../posts/entities/post.entity';
import { PostsModule } from '../posts/posts.module';
import { User } from '../users/entities/user.entity';
import { UsersModule } from '../users/users.module';
import {
  AdminAccountAppealsController,
  AdminReportsController,
} from './admin-reports.controller';
import { AccountAppeal } from './entities/account-appeal.entity';
import { Report } from './entities/report.entity';
import { ViolationWarning } from './entities/violation-warning.entity';
import {
  AccountAppealsController,
  ReportsController,
  ViolationWarningsController,
} from './reports.controller';
import { AccountAppealsService } from './services/account-appeals.service';
import { ReportsService } from './services/reports.service';
import { ViolationWarningsService } from './services/violation-warnings.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Report,
      AccountAppeal,
      ViolationWarning,
      Post,
      User,
    ]),
    PostsModule,
    UsersModule,
    NotificationsModule,
    RealtimeModule,
  ],
  controllers: [
    ReportsController,
    AccountAppealsController,
    ViolationWarningsController,
    AdminReportsController,
    AdminAccountAppealsController,
  ],
  providers: [ReportsService, AccountAppealsService, ViolationWarningsService],
  exports: [ReportsService],
})
export class ReportsModule {}
