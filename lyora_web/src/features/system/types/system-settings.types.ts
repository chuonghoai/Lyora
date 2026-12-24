/** Giới hạn đang áp dụng; `null` nghĩa là không giới hạn. */
export interface ContentLimits {
  postMaxFiles: number | null;
  postMaxFileSizeMb: number | null;
  messageMaxFiles: number | null;
  messageMaxFileSizeMb: number | null;
  profileImageMaxSizeMb: number | null;
  groupImageMaxSizeMb: number | null;
  postMaxCharacters: number | null;
  commentMaxCharacters: number | null;
  messageMaxCharacters: number | null;
}

export type ContentLimitKey = keyof ContentLimits;
export type ContentLimitValues = Record<ContentLimitKey, number>;

export interface ContentLimitSettings {
  isUnlimited: boolean;
  values: ContentLimitValues;
  effective: ContentLimits;
  defaults: ContentLimitValues;
  updatedAt: string | null;
  updatedByName: string | null;
}

export type UpdateContentLimitsPayload = Partial<ContentLimitValues> & {
  isUnlimited?: boolean;
};

export type SystemServiceKey = 'DATABASE' | 'REDIS' | 'EMAIL' | 'CLOUDINARY';
export type SystemServiceStatus =
  | 'OPERATIONAL'
  | 'SLOW'
  | 'DOWN'
  | 'NOT_CONFIGURED';
export type SystemSpeedRating = 'VERY_FAST' | 'FAST' | 'MODERATE' | 'SLOW';
export type SystemOverallStatus = 'HEALTHY' | 'WARNING' | 'CRITICAL';
export type SystemFindingSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface SystemServiceHealth {
  service: SystemServiceKey;
  status: SystemServiceStatus;
  connectMs: number | null;
  latencyMs: number | null;
  minLatencyMs: number | null;
  maxLatencyMs: number | null;
  sampleCount: number;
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
  severity: SystemFindingSeverity;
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
