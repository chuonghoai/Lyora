import { Repository } from 'typeorm';
import { UserRole } from '../../common/enums/role.enum';
import { PlatformActivityHourly } from './entities/platform-activity-hourly.entity';
import { PlatformActivityService } from './platform-activity.service';

describe('PlatformActivityService', () => {
  function setupService() {
    const find = jest.fn().mockResolvedValue([]);
    const query = jest.fn().mockResolvedValue(undefined);
    const repo = {
      find,
      query,
    } as unknown as Repository<PlatformActivityHourly>;

    const service = new PlatformActivityService(repo);
    return { service, repo, find, query };
  }

  it('tracks concurrent WebSocket users and connections separately by role', () => {
    const { service } = setupService();

    service.registerConnection('sock-1', 'user-1', UserRole.CLIENT);
    service.registerConnection('sock-2', 'user-1', UserRole.CLIENT);
    service.registerConnection('sock-3', 'admin-1', UserRole.ADMIN);

    expect(service.getCurrentSnapshot()).toEqual({
      concurrentUsers: 2,
      concurrentConnections: 3,
      onlineClients: 1,
      onlineAdmins: 1,
      inFlightHttpRequests: 0,
    });

    service.unregisterConnection('sock-1');
    expect(service.getCurrentSnapshot()).toEqual({
      concurrentUsers: 2,
      concurrentConnections: 2,
      onlineClients: 1,
      onlineAdmins: 1,
      inFlightHttpRequests: 0,
    });

    service.unregisterConnection('sock-2');
    service.unregisterConnection('sock-3');
    expect(service.getCurrentSnapshot().concurrentUsers).toBe(0);
    expect(service.getCurrentSnapshot().concurrentConnections).toBe(0);
  });

  it('tracks in-flight HTTP requests, realtime events, and merges DB hourly series with live buckets', async () => {
    const { service, find, query } = setupService();

    const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const todayKey = `${vnNow.getUTCFullYear()}-${String(vnNow.getUTCMonth() + 1).padStart(2, '0')}-${String(vnNow.getUTCDate()).padStart(2, '0')}`;
    const currentHour = vnNow.getUTCHours();

    find.mockResolvedValueOnce([
      {
        dateKey: todayKey,
        hour: 0,
        peakConcurrentUsers: 4,
        peakConcurrentConnections: 5,
        totalRequests: 25,
        realtimeEvents: 10,
        uniqueActiveUsers: 4,
      },
    ]);

    service.registerConnection('sock-a', 'client-a', UserRole.CLIENT);
    service.recordHttpRequestStart();
    expect(service.getCurrentSnapshot().inFlightHttpRequests).toBe(1);
    service.recordHttpRequestEnd('user:client-a');
    expect(service.getCurrentSnapshot().inFlightHttpRequests).toBe(0);
    service.recordRealtimeEvent('client-b');

    const activity = await service.getPlatformActivity();
    expect(activity.date).toBe(todayKey);
    expect(activity.hourlySeries).toHaveLength(24);
    expect(activity.current.concurrentUsers).toBe(1);
    expect(activity.todaySummary.peakConcurrentUsers).toBeGreaterThanOrEqual(4);
    expect(activity.todaySummary.totalRequestsToday).toBeGreaterThanOrEqual(26);
    expect(
      activity.todaySummary.totalRealtimeEventsToday,
    ).toBeGreaterThanOrEqual(11);
    expect(activity.todaySummary.uniqueActiveUsersToday).toBeGreaterThanOrEqual(
      2,
    );

    const currentPoint = activity.hourlySeries.find(
      (pt) => pt.hour === currentHour,
    );
    expect(currentPoint?.isCurrentHour).toBe(true);
    expect(currentPoint?.peakConcurrentUsers).toBeGreaterThanOrEqual(1);

    await service.flushHourlyMetrics();
    expect(query).toHaveBeenCalled();
  });

  it('rejects future dates with BadRequestException and serves past dates without live current-hour flags', async () => {
    const { service, find } = setupService();

    const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const tomorrow = new Date(vnNow.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowKey = `${tomorrow.getUTCFullYear()}-${String(tomorrow.getUTCMonth() + 1).padStart(2, '0')}-${String(tomorrow.getUTCDate()).padStart(2, '0')}`;

    await expect(service.getPlatformActivity(tomorrowKey)).rejects.toThrow(
      'Không thể chọn ngày trong tương lai để xem hoạt động nền tảng',
    );

    const yesterday = new Date(vnNow.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayKey = `${yesterday.getUTCFullYear()}-${String(yesterday.getUTCMonth() + 1).padStart(2, '0')}-${String(yesterday.getUTCDate()).padStart(2, '0')}`;

    find.mockResolvedValueOnce([
      {
        dateKey: yesterdayKey,
        hour: 14,
        peakConcurrentUsers: 9,
        peakConcurrentConnections: 12,
        totalRequests: 80,
        realtimeEvents: 22,
        uniqueActiveUsers: 11,
      },
    ]);

    const pastActivity = await service.getPlatformActivity(yesterdayKey);
    expect(pastActivity.date).toBe(yesterdayKey);
    expect(pastActivity.todaySummary.peakConcurrentUsers).toBe(9);
    expect(pastActivity.todaySummary.peakConcurrentHour).toBe(14);
    expect(
      pastActivity.hourlySeries.every(
        (pt) => !pt.isCurrentHour && !pt.isFutureHour,
      ),
    ).toBe(true);
  });
});
