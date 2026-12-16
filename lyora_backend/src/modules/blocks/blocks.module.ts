import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Friendship } from '../friends/entities/friendship.entity';
import { RealtimeModule } from '../realtime/realtime.module';
import { User } from '../users/entities/user.entity';
import { BlocksController } from './blocks.controller';
import { UserBlocksService } from './blocks.service';
import { UserBlock } from './entities/user-block.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserBlock, User, Friendship]),
    RealtimeModule,
  ],
  controllers: [BlocksController],
  providers: [UserBlocksService],
  exports: [UserBlocksService],
})
export class BlocksModule {}
