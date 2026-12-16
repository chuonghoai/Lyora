import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationsModule } from '../notifications/notifications.module';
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
import {
  AccountAppealsController,
  ReportsController,
} from './reports.controller';
import { AccountAppealsService } from './services/account-appeals.service';
import { ReportsService } from './services/reports.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Report, AccountAppeal, Post, User]),
    PostsModule,
    UsersModule,
    NotificationsModule,
  ],
  controllers: [
    ReportsController,
    AccountAppealsController,
    AdminReportsController,
    AdminAccountAppealsController,
  ],
  providers: [ReportsService, AccountAppealsService],
  exports: [ReportsService],
})
export class ReportsModule {}
