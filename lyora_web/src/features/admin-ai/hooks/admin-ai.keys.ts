import type {
  AdminAiFeatureFilter,
  AdminAiLogsQueryParams,
  AdminAiRange,
} from '../types/admin-ai.types';

export const adminAiKeys = {
  all: ['admin-ai'] as const,
  overviews: () => [...adminAiKeys.all, 'overview'] as const,
  overview: (range: AdminAiRange) => [...adminAiKeys.overviews(), range] as const,
  analyticsRoot: () => [...adminAiKeys.all, 'analytics'] as const,
  analytics: (range: AdminAiRange, feature: AdminAiFeatureFilter) =>
    [...adminAiKeys.analyticsRoot(), range, feature] as const,
  settings: () => [...adminAiKeys.all, 'settings'] as const,
  logsRoot: () => [...adminAiKeys.all, 'logs'] as const,
  logs: (params: AdminAiLogsQueryParams) =>
    [...adminAiKeys.logsRoot(), params] as const,
  reportsRoot: () => [...adminAiKeys.all, 'reports'] as const,
  reportSummary: (range: AdminAiRange, feature: AdminAiFeatureFilter) =>
    [...adminAiKeys.reportsRoot(), 'summary', range, feature] as const,
};
