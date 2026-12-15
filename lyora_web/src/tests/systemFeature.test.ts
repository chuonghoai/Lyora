import { describe, expect, it, vi } from 'vitest';
import {
  SystemService,
  systemKeys,
  type AdminPlatformActivity,
  type ISystemRepository,
} from '@/features/system';

describe('System Feature (Platform Activity)', () => {
  it('builds stable query keys and fetches admin platform activity', async () => {
    expect(systemKeys.platformActivity()).toEqual([
      'system',
      'platform-activity',
      'today',
    ]);
    expect(systemKeys.platformActivity('2026-12-15')).toEqual([
      'system',
      'platform-activity',
      '2026-12-15',
    ]);

    const mockActivity: AdminPlatformActivity = {
      date: '2026-12-15',
      timezone: 'Asia/Ho_Chi_Minh',
      sampledAt: '2026-12-15T12:00:00.000Z',
      current: {
        concurrentUsers: 12,
        concurrentConnections: 15,
        onlineClients: 11,
        onlineAdmins: 1,
        inFlightHttpRequests: 2,
      },
      todaySummary: {
        peakConcurrentUsers: 18,
        peakConcurrentHour: 19,
        totalRequestsToday: 420,
        totalRealtimeEventsToday: 135,
        uniqueActiveUsersToday: 38,
        avgRequestsPerActiveHour: 46,
      },
      hourlySeries: Array.from({ length: 24 }, (_, hour) => ({
        hour,
        label: `${String(hour).padStart(2, '0')}:00`,
        peakConcurrentUsers: hour === 19 ? 18 : 2,
        peakConcurrentConnections: hour === 19 ? 20 : 3,
        totalRequests: 20,
        realtimeEvents: 5,
        uniqueActiveUsers: 4,
        isCurrentHour: hour === 19,
        isFutureHour: hour > 19,
      })),
    };

    const repoMock: ISystemRepository = {
      checkHealth: vi.fn(),
      getPlatformActivity: vi.fn().mockResolvedValue({
        success: true,
        data: mockActivity,
      }),
    };

    const service = new SystemService(repoMock);
    const result = await service.getPlatformActivity(' 2026-12-15 ');

    expect(repoMock.getPlatformActivity).toHaveBeenCalledWith('2026-12-15');
    expect(result.current.concurrentUsers).toBe(12);
    expect(result.hourlySeries).toHaveLength(24);
  });
});
