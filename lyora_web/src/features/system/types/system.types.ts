export interface HealthStatus {
  status: 'ok' | 'error';
  timestamp: string;
}

export interface PlatformActivityCurrent {
  concurrentUsers: number;
  concurrentConnections: number;
  onlineClients: number;
  onlineAdmins: number;
  inFlightHttpRequests: number;
}

export interface PlatformActivitySummary {
  peakConcurrentUsers: number;
  peakConcurrentHour: number | null;
  totalRequestsToday: number;
  totalRealtimeEventsToday: number;
  uniqueActiveUsersToday: number;
  avgRequestsPerActiveHour: number;
}

export interface PlatformActivityHourlyPoint {
  hour: number;
  label: string;
  peakConcurrentUsers: number;
  peakConcurrentConnections: number;
  totalRequests: number;
  realtimeEvents: number;
  uniqueActiveUsers: number;
  isCurrentHour: boolean;
  isFutureHour: boolean;
}

export interface AdminPlatformActivity {
  date: string;
  timezone: 'Asia/Ho_Chi_Minh';
  sampledAt: string;
  current: PlatformActivityCurrent;
  todaySummary: PlatformActivitySummary;
  hourlySeries: PlatformActivityHourlyPoint[];
}

