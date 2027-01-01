import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BlocksModule } from '../blocks/blocks.module';
import { FollowsModule } from '../follows/follows.module';
import { Friendship } from '../friends/entities/friendship.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { User } from './entities/user.entity';
import { ProfileMediaService } from './services/profile-media.service';
import { SuperAdminBootstrapService } from './services/super-admin-bootstrap.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Friendship]),
    BlocksModule,
    FollowsModule,
    NotificationsModule,
    RealtimeModule,
  ],
  controllers: [UsersController],
  providers: [UsersService, ProfileMediaService, SuperAdminBootstrapService],
  exports: [UsersService, ProfileMediaService],
})
export class UsersModule {}
