import type { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import type { UserRole } from '../../../common/enums/role.enum';
import type {
  AiActorRole,
  AiFeatureType,
  AiUsageStatus,
} from '../../ai/enums/ai-telemetry.enums';
import type { EffectiveAiSettings } from '../../ai/services/ai-runtime-config.service';

export type AdminAiRange = '7d' | '30d' | '90d';

export type CoreAiFeatureType =
  | AiFeatureType.AI_CHAT
  | AiFeatureType.POST_MODERATION
  | AiFeatureType.POST_SUGGESTION
  | AiFeatureType.POST_TAGGING
  | AiFeatureType.MESSAGE_SUMMARY;

export type AdminAiFeatureFilter = 'ALL' | CoreAiFeatureType;

export interface AdminAiInfrastructureInfo {
  provider: string;
  isApiKeyConfigured: boolean;
  primaryModel: string;
  fallbackModel: string;
  requestTimeoutMs: number;
  chatStreamTimeoutMs: number;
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

export interface AdminAiOverviewResponse {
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
  byRole: Array<{ role: 'CLIENT' | 'ADMIN'; count: number; sharePct: number }>;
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

export interface AdminAiAnalyticsResponse {
  range: AdminAiRange;
  featureFilter: AdminAiFeatureFilter;
  generatedAt: string;
  dailySeries: AdminAiDailySeriesPoint[];
  featureBreakdown: AdminAiFeatureBreakdownItem[];
  chatAnalytics: AdminAiChatAnalytics;
  suggestionAnalytics: AdminAiSuggestionAnalytics;
  taggingAnalytics: AdminAiTaggingAnalytics;
}

export interface AdminAiSettingsResponse {
  runtime: EffectiveAiSettings;
  infrastructure: AdminAiInfrastructureInfo;
}

export interface AdminAiHealthCheckResponse {
  ok: boolean;
  provider: string;
  modelName: string | null;
  isFallback: boolean;
  latencyMs: number;
  errorCode?: string;
  checkedAt: string;
  message: string;
}

export interface AdminAiTaggingRunResponse {
  processed: number;
  tagged: number;
  retried: number;
  failed: number;
  remainingPending: number;
  busy?: boolean;
}

export interface AdminAiTaggingRetryResponse {
  resetCount: number;
}

export interface AdminAiActivityTarget {
  type: 'POST' | 'POST_REVIEW' | 'USER' | 'AI_SETTINGS' | 'SYSTEM_HEALTH';
  id: string | null;
  label: string;
  /** false khi nội dung đã bị xóa nên không còn màn hình để mở. */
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
  targets: AdminAiActivityTarget[];
  metadata: Record<string, unknown>;
}

export interface PaginatedAdminAiLogsResponse {
  items: AdminAiUsageLogItem[];
  meta: PaginationMetaDto;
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

export interface AdminAiReportSummaryResponse {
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

export interface AdminAiCsvExportResponse {
  filename: string;
  mimeType: string;
  generatedAt: string;
  rowCount: number;
  csvContent: string;
}
