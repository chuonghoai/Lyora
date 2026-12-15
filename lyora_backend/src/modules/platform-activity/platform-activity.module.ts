import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformActivityHourly } from './entities/platform-activity-hourly.entity';
import { PlatformActivityController } from './platform-activity.controller';
import { PlatformActivityService } from './platform-activity.service';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([PlatformActivityHourly])],
  controllers: [PlatformActivityController],
  providers: [PlatformActivityService],
  exports: [PlatformActivityService],
})
export class PlatformActivityModule {}
