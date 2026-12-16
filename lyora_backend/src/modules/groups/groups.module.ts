import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BlocksModule } from '../blocks/blocks.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { Post } from '../posts/entities/post.entity';
import { PostsModule } from '../posts/posts.module';
import { User } from '../users/entities/user.entity';
import { AdminGroupsController } from './admin-groups.controller';
import { GroupMember } from './entities/group-member.entity';
import { Group } from './entities/group.entity';
import { GroupsController } from './groups.controller';
import { GroupsService } from './groups.service';
import { AdminGroupsService } from './services/admin-groups.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Group, GroupMember, Post, User]),
    BlocksModule,
    NotificationsModule,
    PostsModule,
  ],
  controllers: [GroupsController, AdminGroupsController],
  providers: [GroupsService, AdminGroupsService],
  exports: [GroupsService, AdminGroupsService],
})
export class GroupsModule {}
