export interface PlatformActivityCurrentResponse {
  concurrentUsers: number;
  concurrentConnections: number;
  onlineClients: number;
  onlineAdmins: number;
  inFlightHttpRequests: number;
}

export interface PlatformActivitySummaryResponse {
  peakConcurrentUsers: number;
  peakConcurrentHour: number | null;
  totalRequestsToday: number;
  totalRealtimeEventsToday: number;
  uniqueActiveUsersToday: number;
  avgRequestsPerActiveHour: number;
}

export interface PlatformActivityHourlyPointResponse {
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

export interface AdminPlatformActivityResponse {
  date: string;
  timezone: 'Asia/Ho_Chi_Minh';
  sampledAt: string;
  current: PlatformActivityCurrentResponse;
  todaySummary: PlatformActivitySummaryResponse;
  hourlySeries: PlatformActivityHourlyPointResponse[];
}
