export type SystemServiceKey = 'DATABASE' | 'REDIS' | 'EMAIL' | 'CLOUDINARY';
export type SystemServiceStatus =
  'OPERATIONAL' | 'SLOW' | 'DOWN' | 'NOT_CONFIGURED';
export type SystemSpeedRating = 'VERY_FAST' | 'FAST' | 'MODERATE' | 'SLOW';
export type SystemOverallStatus = 'HEALTHY' | 'WARNING' | 'CRITICAL';

export interface SystemServiceHealth {
  service: SystemServiceKey;
  status: SystemServiceStatus;
  /** Thời gian mở kết nối TCP mới tới máy chủ dịch vụ. */
  connectMs: number | null;
  /** Độ trễ phản hồi trung bình / nhanh nhất / chậm nhất của các lần đo. */
  latencyMs: number | null;
  minLatencyMs: number | null;
  maxLatencyMs: number | null;
  sampleCount: number;
  /** Ngưỡng độ trễ mà từ đó dịch vụ bị coi là chậm. */
  slowThresholdMs: number;
  speed: SystemSpeedRating | null;
  message: string;
}

export interface SystemHealthReport {
  checkedAt: string;
  overallStatus: SystemOverallStatus;
  uptimeSeconds: number;
  memoryUsedMb: number;
  services: SystemServiceHealth[];
}

export interface SystemHealthFinding {
  service: SystemServiceKey | 'SYSTEM';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  detail: string;
  recommendation: string;
}

export interface SystemHealthAssessment {
  assessedAt: string;
  overallStatus: SystemOverallStatus;
  summary: string;
  findings: SystemHealthFinding[];
  modelName: string | null;
  report: SystemHealthReport;
}
