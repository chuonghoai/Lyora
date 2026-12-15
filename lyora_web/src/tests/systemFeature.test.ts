import { describe, expect, it, vi } from 'vitest';
import {
  SystemService,
  systemKeys,
  type AdminPlatformActivity,
  type ISystemRepository,
} from '@/features/system';
import {
  shiftDateKey,
  validatePlatformActivityDateSelection,
} from '@/ui/admin/dashboard/dashboard.controller';
import { resolveLeaderboardBackTarget } from '@/ui/admin/posts/admin-post-likes-leaderboard.controller';
import { ROUTES } from '@/routes/paths';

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

  it('validates platform activity date selection to allow past/today dates and block future dates', () => {
    const today = '2026-12-15';

    expect(validatePlatformActivityDateSelection('', today)).toEqual({
      valid: true,
      dateKey: today,
    });
    expect(validatePlatformActivityDateSelection('2026-12-15', today)).toEqual({
      valid: true,
      dateKey: '2026-12-15',
    });
    expect(validatePlatformActivityDateSelection('2026-12-10', today)).toEqual({
      valid: true,
      dateKey: '2026-12-10',
    });

    const futureRes = validatePlatformActivityDateSelection('2026-12-16', today);
    expect(futureRes.valid).toBe(false);

    const invalidCalendarRes = validatePlatformActivityDateSelection(
      '2026-02-30',
      today,
    );
    expect(invalidCalendarRes.valid).toBe(false);

    expect(shiftDateKey('2026-12-15', -1)).toBe('2026-12-14');
  });

  it('resolves context-aware back label and route for Likes Leaderboard', () => {
    expect(resolveLeaderboardBackTarget('dashboard', null)).toEqual({
      source: 'dashboard',
      label: 'Quay lại bảng điều khiển',
      path: ROUTES.ADMIN.DASHBOARD,
    });

    expect(resolveLeaderboardBackTarget('posts', null)).toEqual({
      source: 'posts',
      label: 'Quay lại quản lý bài viết',
      path: ROUTES.ADMIN.POSTS,
    });

    expect(resolveLeaderboardBackTarget(null, { from: 'posts' })).toEqual({
      source: 'posts',
      label: 'Quay lại quản lý bài viết',
      path: ROUTES.ADMIN.POSTS,
    });

    expect(resolveLeaderboardBackTarget(null, null)).toEqual({
      source: 'dashboard',
      label: 'Quay lại bảng điều khiển',
      path: ROUTES.ADMIN.DASHBOARD,
    });
  });
});
