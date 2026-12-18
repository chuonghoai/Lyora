import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { isAdminRole, UserRole } from '../../common/enums/role.enum';
import { PlatformActivityHourly } from './entities/platform-activity-hourly.entity';
import type {
  AdminPlatformActivityResponse,
  PlatformActivityCurrentResponse,
  PlatformActivityHourlyPointResponse,
} from './interfaces/platform-activity.interface';

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const MAX_CACHED_DAYS = 2;

interface ActiveSocketEntry {
  userId: string;
  role: UserRole;
}

interface HourlyMemoryBucket {
  dateKey: string;
  hour: number;
  peakConcurrentUsers: number;
  peakConcurrentConnections: number;
  pendingRequests: number;
  pendingRealtimeEvents: number;
  activeUserKeys: Set<string>;
}

function getVietnamDateTimeParts(date: Date = new Date()): {
  dateKey: string;
  hour: number;
} {
  const vn = new Date(date.getTime() + VIETNAM_OFFSET_MS);
  const year = vn.getUTCFullYear();
  const month = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const day = String(vn.getUTCDate()).padStart(2, '0');
  const hour = vn.getUTCHours();
  return {
    dateKey: `${year}-${month}-${day}`,
    hour,
  };
}

function isValidCalendarDate(dateKey: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() + 1 === month &&
    probe.getUTCDate() === day
  );
}

@Injectable()
export class PlatformActivityService {
  private readonly logger = new Logger(PlatformActivityService.name);
  private readonly activeSockets = new Map<string, ActiveSocketEntry>();
  private readonly hourlyBuckets = new Map<string, HourlyMemoryBucket>();
  private readonly dailyActiveUsers = new Map<string, Set<string>>();
  private inFlightHttpRequests = 0;

  constructor(
    @InjectRepository(PlatformActivityHourly)
    private readonly hourlyRepository: Repository<PlatformActivityHourly>,
  ) {}

  registerConnection(socketId: string, userId: string, role: UserRole): void {
    if (!socketId || !userId) return;
    this.activeSockets.set(socketId, { userId, role });
    const { dateKey, hour } = getVietnamDateTimeParts();
    const bucket = this.getOrCreateBucket(dateKey, hour);
    this.trackActiveActor(dateKey, bucket, `user:${userId}`);
    this.updateCurrentConcurrencyPeaks(bucket);
  }

  unregisterConnection(socketId: string): void {
    if (!socketId) return;
    this.activeSockets.delete(socketId);
  }

  recordHttpRequestStart(): void {
    this.inFlightHttpRequests += 1;
  }

  recordHttpRequestEnd(actorKey: string | null): void {
    this.inFlightHttpRequests = Math.max(0, this.inFlightHttpRequests - 1);
    const { dateKey, hour } = getVietnamDateTimeParts();
    const bucket = this.getOrCreateBucket(dateKey, hour);
    bucket.pendingRequests += 1;
    if (actorKey) {
      this.trackActiveActor(dateKey, bucket, actorKey);
    }
    this.updateCurrentConcurrencyPeaks(bucket);
  }

  recordRealtimeEvent(userId: string): void {
    const { dateKey, hour } = getVietnamDateTimeParts();
    const bucket = this.getOrCreateBucket(dateKey, hour);
    bucket.pendingRealtimeEvents += 1;
    if (userId) {
      this.trackActiveActor(dateKey, bucket, `user:${userId}`);
    }
    this.updateCurrentConcurrencyPeaks(bucket);
  }

  getCurrentSnapshot(): PlatformActivityCurrentResponse {
    const clientUserIds = new Set<string>();
    const adminUserIds = new Set<string>();
    const allUserIds = new Set<string>();

    for (const entry of this.activeSockets.values()) {
      allUserIds.add(entry.userId);
      if (isAdminRole(entry.role)) {
        adminUserIds.add(entry.userId);
      } else {
        clientUserIds.add(entry.userId);
      }
    }

    return {
      concurrentUsers: allUserIds.size,
      concurrentConnections: this.activeSockets.size,
      onlineClients: clientUserIds.size,
      onlineAdmins: adminUserIds.size,
      inFlightHttpRequests: this.inFlightHttpRequests,
    };
  }

  @Cron('*/1 * * * *')
  async flushHourlyMetrics(): Promise<void> {
    const { dateKey, hour } = getVietnamDateTimeParts();
    const currentBucket = this.getOrCreateBucket(dateKey, hour);
    this.updateCurrentConcurrencyPeaks(currentBucket);

    const entries = Array.from(this.hourlyBuckets.entries());
    for (const [key, bucket] of entries) {
      const hasData =
        bucket.pendingRequests > 0 ||
        bucket.pendingRealtimeEvents > 0 ||
        bucket.peakConcurrentUsers > 0 ||
        bucket.peakConcurrentConnections > 0 ||
        bucket.activeUserKeys.size > 0;

      if (!hasData) {
        if (bucket.dateKey < dateKey) {
          this.hourlyBuckets.delete(key);
        }
        continue;
      }

      const requestsDelta = bucket.pendingRequests;
      const realtimeDelta = bucket.pendingRealtimeEvents;
      const peakUsers = bucket.peakConcurrentUsers;
      const peakConnections = bucket.peakConcurrentConnections;
      const uniqueUsers = bucket.activeUserKeys.size;

      try {
        await this.hourlyRepository.query(
          `
          INSERT INTO "platform_activity_hourly" (
            "date_key",
            "hour",
            "peak_concurrent_users",
            "peak_concurrent_connections",
            "total_requests",
            "realtime_events",
            "unique_active_users"
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          ON CONFLICT ("date_key", "hour")
          DO UPDATE SET
            "peak_concurrent_users" = GREATEST("platform_activity_hourly"."peak_concurrent_users", EXCLUDED."peak_concurrent_users"),
            "peak_concurrent_connections" = GREATEST("platform_activity_hourly"."peak_concurrent_connections", EXCLUDED."peak_concurrent_connections"),
            "total_requests" = "platform_activity_hourly"."total_requests" + EXCLUDED."total_requests",
            "realtime_events" = "platform_activity_hourly"."realtime_events" + EXCLUDED."realtime_events",
            "unique_active_users" = GREATEST("platform_activity_hourly"."unique_active_users", EXCLUDED."unique_active_users"),
            "updatedAt" = now()
          `,
          [
            bucket.dateKey,
            bucket.hour,
            peakUsers,
            peakConnections,
            requestsDelta,
            realtimeDelta,
            uniqueUsers,
          ],
        );

        bucket.pendingRequests = Math.max(
          0,
          bucket.pendingRequests - requestsDelta,
        );
        bucket.pendingRealtimeEvents = Math.max(
          0,
          bucket.pendingRealtimeEvents - realtimeDelta,
        );

        if (
          bucket.dateKey !== dateKey &&
          bucket.pendingRequests === 0 &&
          bucket.pendingRealtimeEvents === 0
        ) {
          this.hourlyBuckets.delete(key);
        }
      } catch (err) {
        this.logger.warn(
          `Không thể đồng bộ thống kê hoạt động nền tảng (${bucket.dateKey} ${bucket.hour}h): ${(err as Error).message}`,
        );
      }
    }

    this.pruneOldDailySets(dateKey);
  }

  async getPlatformActivity(
    dateParam?: string,
  ): Promise<AdminPlatformActivityResponse> {
    const now = new Date();
    const { dateKey: todayDateKey, hour: currentHour } =
      getVietnamDateTimeParts(now);
    const targetDate = dateParam?.trim() || todayDateKey;

    if (!isValidCalendarDate(targetDate)) {
      throw new BadRequestException(
        'Ngày thống kê hoạt động nền tảng không hợp lệ',
      );
    }

    if (targetDate > todayDateKey) {
      throw new BadRequestException(
        'Không thể chọn ngày trong tương lai để xem hoạt động nền tảng',
      );
    }

    const current = this.getCurrentSnapshot();
    const isToday = targetDate === todayDateKey;

    let savedRows: PlatformActivityHourly[] = [];
    try {
      savedRows = await this.hourlyRepository.find({
        where: { dateKey: targetDate },
        order: { hour: 'ASC' },
      });
    } catch (err) {
      this.logger.warn(
        `Không thể đọc lịch sử hoạt động nền tảng từ DB: ${(err as Error).message}`,
      );
    }

    const rowMap = new Map<number, PlatformActivityHourly>();
    for (const row of savedRows) {
      rowMap.set(row.hour, row);
    }

    const hourlySeries: PlatformActivityHourlyPointResponse[] = [];
    for (let hour = 0; hour < 24; hour += 1) {
      const saved = rowMap.get(hour);
      const mem = this.hourlyBuckets.get(this.bucketKey(targetDate, hour));
      const isCurrentHour = isToday && hour === currentHour;
      const isFutureHour = isToday && hour > currentHour;

      let peakConcurrentUsers = Math.max(
        saved?.peakConcurrentUsers ?? 0,
        mem?.peakConcurrentUsers ?? 0,
      );
      let peakConcurrentConnections = Math.max(
        saved?.peakConcurrentConnections ?? 0,
        mem?.peakConcurrentConnections ?? 0,
      );

      if (isCurrentHour) {
        peakConcurrentUsers = Math.max(
          peakConcurrentUsers,
          current.concurrentUsers,
        );
        peakConcurrentConnections = Math.max(
          peakConcurrentConnections,
          current.concurrentConnections,
        );
      }

      const totalRequests =
        (saved?.totalRequests ?? 0) + (mem?.pendingRequests ?? 0);
      const realtimeEvents =
        (saved?.realtimeEvents ?? 0) + (mem?.pendingRealtimeEvents ?? 0);
      const uniqueActiveUsers = Math.max(
        saved?.uniqueActiveUsers ?? 0,
        mem?.activeUserKeys.size ?? 0,
      );

      hourlySeries.push({
        hour,
        label: `${String(hour).padStart(2, '0')}:00`,
        peakConcurrentUsers,
        peakConcurrentConnections,
        totalRequests,
        realtimeEvents,
        uniqueActiveUsers,
        isCurrentHour,
        isFutureHour,
      });
    }

    let peakConcurrentUsers = isToday ? current.concurrentUsers : 0;
    let peakConcurrentHour: number | null =
      isToday && current.concurrentUsers > 0 ? currentHour : null;
    let totalRequestsToday = 0;
    let totalRealtimeEventsToday = 0;
    let maxHourlyUniqueUsers = 0;
    let activeHoursCount = 0;

    for (const point of hourlySeries) {
      totalRequestsToday += point.totalRequests;
      totalRealtimeEventsToday += point.realtimeEvents;
      maxHourlyUniqueUsers = Math.max(
        maxHourlyUniqueUsers,
        point.uniqueActiveUsers,
      );

      if (
        !point.isFutureHour &&
        point.peakConcurrentUsers > peakConcurrentUsers
      ) {
        peakConcurrentUsers = point.peakConcurrentUsers;
        peakConcurrentHour = point.hour;
      }

      if (
        point.totalRequests + point.realtimeEvents > 0 ||
        point.peakConcurrentUsers > 0
      ) {
        activeHoursCount += 1;
      }
    }

    const dailySetSize = this.dailyActiveUsers.get(targetDate)?.size ?? 0;
    const uniqueActiveUsersToday = Math.max(
      dailySetSize,
      maxHourlyUniqueUsers,
      isToday ? current.concurrentUsers : 0,
    );

    const avgRequestsPerActiveHour =
      activeHoursCount > 0
        ? Math.round(
            (totalRequestsToday + totalRealtimeEventsToday) / activeHoursCount,
          )
        : 0;

    return {
      date: targetDate,
      timezone: 'Asia/Ho_Chi_Minh',
      sampledAt: now.toISOString(),
      current,
      todaySummary: {
        peakConcurrentUsers,
        peakConcurrentHour,
        totalRequestsToday,
        totalRealtimeEventsToday,
        uniqueActiveUsersToday,
        avgRequestsPerActiveHour,
      },
      hourlySeries,
    };
  }

  private bucketKey(dateKey: string, hour: number): string {
    return `${dateKey}:${hour}`;
  }

  private getOrCreateBucket(dateKey: string, hour: number): HourlyMemoryBucket {
    const key = this.bucketKey(dateKey, hour);
    let bucket = this.hourlyBuckets.get(key);
    if (!bucket) {
      bucket = {
        dateKey,
        hour,
        peakConcurrentUsers: 0,
        peakConcurrentConnections: 0,
        pendingRequests: 0,
        pendingRealtimeEvents: 0,
        activeUserKeys: new Set<string>(),
      };
      this.hourlyBuckets.set(key, bucket);
    }
    return bucket;
  }

  private trackActiveActor(
    dateKey: string,
    bucket: HourlyMemoryBucket,
    actorKey: string,
  ): void {
    if (!actorKey) return;
    bucket.activeUserKeys.add(actorKey);
    let dailySet = this.dailyActiveUsers.get(dateKey);
    if (!dailySet) {
      dailySet = new Set<string>();
      this.dailyActiveUsers.set(dateKey, dailySet);
    }
    dailySet.add(actorKey);
  }

  private updateCurrentConcurrencyPeaks(bucket: HourlyMemoryBucket): void {
    const uniqueUsers = new Set<string>();
    for (const entry of this.activeSockets.values()) {
      uniqueUsers.add(entry.userId);
    }
    bucket.peakConcurrentUsers = Math.max(
      bucket.peakConcurrentUsers,
      uniqueUsers.size,
    );
    bucket.peakConcurrentConnections = Math.max(
      bucket.peakConcurrentConnections,
      this.activeSockets.size,
    );
  }

  private pruneOldDailySets(currentDateKey: string): void {
    if (this.dailyActiveUsers.size <= MAX_CACHED_DAYS) return;
    const keys = Array.from(this.dailyActiveUsers.keys()).sort();
    while (keys.length > MAX_CACHED_DAYS) {
      const oldest = keys.shift();
      if (oldest && oldest !== currentDateKey) {
        this.dailyActiveUsers.delete(oldest);
      }
    }
  }
}
