import { Column, Entity, Index, Unique } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';

@Entity('platform_activity_hourly')
@Unique('UQ_platform_activity_hourly_date_hour', ['dateKey', 'hour'])
@Index('IDX_platform_activity_hourly_date_key', ['dateKey'])
export class PlatformActivityHourly extends AbstractBaseEntity {
  @Column({ name: 'date_key', type: 'varchar', length: 10 })
  dateKey: string;

  @Column({ type: 'smallint' })
  hour: number;

  @Column({ name: 'peak_concurrent_users', type: 'int', default: 0 })
  peakConcurrentUsers: number;

  @Column({ name: 'peak_concurrent_connections', type: 'int', default: 0 })
  peakConcurrentConnections: number;

  @Column({ name: 'total_requests', type: 'int', default: 0 })
  totalRequests: number;

  @Column({ name: 'realtime_events', type: 'int', default: 0 })
  realtimeEvents: number;

  @Column({ name: 'unique_active_users', type: 'int', default: 0 })
  uniqueActiveUsers: number;
}
