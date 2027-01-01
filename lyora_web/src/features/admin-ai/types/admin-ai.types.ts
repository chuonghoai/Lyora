import type { PaginationMeta, UserRole } from '@/core';

export type AdminAiRange = '7d' | '30d' | '90d';

export type AiFeatureType =
  | 'AI_CHAT'
  | 'POST_MODERATION'
  | 'POST_SUGGESTION'
  | 'POST_TAGGING'
  | 'FRIEND_PROFILE_TAGGING'
  | 'MESSAGE_SUMMARY'
  | 'HEALTH_CHECK'
  | 'SYSTEM_HEALTH_ASSESSMENT';

export type CoreAiFeatureType =
  | 'AI_CHAT'
  | 'POST_MODERATION'
  | 'POST_SUGGESTION'
  | 'POST_TAGGING'
  | 'MESSAGE_SUMMARY';

export type AdminAiFeatureFilter = 'ALL' | CoreAiFeatureType;
export type AdminAiLogFeatureFilter = 'ALL' | AiFeatureType;

export type AiUsageStatus =
  | 'SUCCESS'
  | 'STOPPED'
  | 'BLOCKED_SAFETY'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'ERROR';

export type AdminAiLogStatusFilter = 'ALL' | AiUsageStatus;
export type AiActorRole = 'CLIENT' | 'ADMIN' | 'SYSTEM';
export type PostModerationFailMode = 'FAIL_CLOSED' | 'FAIL_OPEN';
export type AdminAiExportType = 'summary' | 'logs';

export interface AdminAiInfrastructureInfo {
  provider: string;
  isApiKeyConfigured: boolean;
  primaryModel: string;
  fallbackModel: string;
  requestTimeoutMs: number;
  chatStreamTimeoutMs: number;
}

export interface EffectiveAiSettings {
  aiChatEnabled: boolean;
  aiChatHistoryLimit: number;
  aiChatMaxOutputTokens: number;
  postSuggestionEnabled: boolean;
  postSuggestionDailyQuotaPerUser: number;
  postModerationEnabled: boolean;
  postModerationFailMode: PostModerationFailMode;
  postTaggingEnabled: boolean;
  postTaggingBatchSize: number;
  feedRankingEnabled: boolean;
  messageSummaryEnabled: boolean;
  updatedAt: string | null;
  updatedById: string | null;
  updatedByName: string | null;
  updatedByEmail: string | null;
  updatedNote: string | null;
}

export interface UpdateAiSettingsPayload {
  aiChatEnabled?: boolean;
  aiChatHistoryLimit?: number;
  aiChatMaxOutputTokens?: number;
  postSuggestionEnabled?: boolean;
  postSuggestionDailyQuotaPerUser?: number;
  postModerationEnabled?: boolean;
  postModerationFailMode?: PostModerationFailMode;
  postTaggingEnabled?: boolean;
  postTaggingBatchSize?: number;
  feedRankingEnabled?: boolean;
  messageSummaryEnabled?: boolean;
  updatedNote?: string;
}

export interface AdminAiSettingsResponse {
  runtime: EffectiveAiSettings;
  infrastructure: AdminAiInfrastructureInfo;
}

export interface AdminAiFeatureStatusItem {
  feature: CoreAiFeatureType;
  enabled: boolean;
  callsInRange: number;
  successRatePct: number | null;
  avgLatencyMs: number | null;
}

export interface AdminAiOverviewKpis {
  totalCalls: number;
  previousPeriodCalls: number;
  callsChangePct: number | null;
  successCalls: number;
  errorCalls: number;
  fallbackCalls: number;
  successRatePct: number | null;
  fallbackRatePct: number | null;
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
  previousAvgLatencyMs: number | null;
  totalTokens: number | null;
  activeAiUsers: number;
}

export interface AdminAiOverview {
  range: AdminAiRange;
  generatedAt: string;
  infrastructure: AdminAiInfrastructureInfo;
  activeFeaturesCount: number;
  totalFeaturesCount: number;
  feedRankingEnabled: boolean;
  topFinding: string;
  kpis: AdminAiOverviewKpis;
  queues: {
    pendingAiReviewsCount: number;
    pendingTaggingPostsCount: number;
    failedTaggingPostsCount: number;
  };
  featureStatuses: AdminAiFeatureStatusItem[];
}

export interface AdminAiDailySeriesPoint {
  date: string;
  totalCalls: number;
  successCalls: number;
  errorCalls: number;
  fallbackCalls: number;
  avgLatencyMs: number | null;
  byFeature: Record<CoreAiFeatureType, number>;
}

export interface AdminAiFeatureBreakdownItem {
  feature: CoreAiFeatureType;
  totalCalls: number;
  successCalls: number;
  errorCalls: number;
  fallbackCalls: number;
  successRatePct: number | null;
  avgLatencyMs: number | null;
  uniqueUsers: number;
  sharePct: number;
}

export interface AdminAiChatAnalytics {
  totalConversations: number;
  userMessagesCount: number;
  assistantMessagesCount: number;
  byRole: Array<{ role: UserRole; count: number; sharePct: number }>;
  byMessageType: Array<{
    type: 'TEXT' | 'IMAGE' | 'AUDIO' | 'POST';
    count: number;
    sharePct: number;
  }>;
  byStatus: Array<{
    status: 'COMPLETED' | 'STOPPED' | 'ERROR';
    count: number;
    sharePct: number;
  }>;
  avgLatencyMs: number | null;
}

export interface AdminAiSuggestionAnalytics {
  totalCalls: number;
  successCalls: number;
  quotaBlockedCalls: number;
  withMediaCount: number;
  withMediaPct: number | null;
  byTone: Array<{ tone: string; count: number; sharePct: number }>;
}

export interface AdminAiTaggingAnalytics {
  totalActivePosts: number;
  statusCounts: {
    DONE: number;
    PENDING: number;
    SKIPPED: number;
    FAILED: number;
  };
  coveragePct: number | null;
  topTopics: Array<{ topicKey: string; count: number; sharePct: number }>;
  hiddenFeedbackCount: number;
  batchRunsCount: number;
  avgBatchLatencyMs: number | null;
}

export interface AdminAiAnalytics {
  range: AdminAiRange;
  featureFilter: AdminAiFeatureFilter;
  generatedAt: string;
  dailySeries: AdminAiDailySeriesPoint[];
  featureBreakdown: AdminAiFeatureBreakdownItem[];
  chatAnalytics: AdminAiChatAnalytics;
  suggestionAnalytics: AdminAiSuggestionAnalytics;
  taggingAnalytics: AdminAiTaggingAnalytics;
}

export interface AdminAiHealthCheckResult {
  ok: boolean;
  provider: string;
  modelName: string | null;
  isFallback: boolean;
  latencyMs: number;
  errorCode?: string;
  checkedAt: string;
  message: string;
}

export interface AdminAiTaggingRunResult {
  processed: number;
  tagged: number;
  retried: number;
  failed: number;
  remainingPending: number;
  busy?: boolean;
}

export interface AdminAiTaggingRetryResult {
  resetCount: number;
}

export interface AdminAiActivityTarget {
  type: 'POST' | 'POST_REVIEW' | 'USER' | 'AI_SETTINGS' | 'SYSTEM_HEALTH';
  id: string | null;
  label: string;
  isAvailable: boolean;
}

export interface AdminAiUsageLogItem {
  id: string;
  createdAt: string;
  feature: AiFeatureType;
  status: AiUsageStatus;
  errorCode: string | null;
  provider: string;
  modelName: string | null;
  isFallback: boolean;
  latencyMs: number | null;
  promptTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  actorRole: AiActorRole | null;
  user: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
  } | null;
  targets?: AdminAiActivityTarget[];
  metadata: Record<string, unknown>;
}

export interface PaginatedAdminAiLogs {
  items: AdminAiUsageLogItem[];
  meta: PaginationMeta;
}

export interface AdminAiLogsQueryParams {
  page?: number;
  limit?: number;
  range?: AdminAiRange;
  feature?: AdminAiLogFeatureFilter;
  status?: AdminAiLogStatusFilter;
  model?: string;
  search?: string;
}

export interface AdminAiReportSummaryRow {
  date: string;
  feature: CoreAiFeatureType;
  totalCalls: number;
  successCalls: number;
  errorCalls: number;
  fallbackCalls: number;
  successRatePct: number | null;
  avgLatencyMs: number | null;
  totalTokens: number | null;
}

export interface AdminAiReportSummary {
  range: AdminAiRange;
  featureFilter: AdminAiFeatureFilter;
  generatedAt: string;
  totals: {
    totalCalls: number;
    successCalls: number;
    errorCalls: number;
    fallbackCalls: number;
    successRatePct: number | null;
    avgLatencyMs: number | null;
    totalTokens: number | null;
  };
  rows: AdminAiReportSummaryRow[];
}

export interface AdminAiCsvExportResult {
  filename: string;
  mimeType: string;
  generatedAt: string;
  rowCount: number;
  csvContent: string;
}
