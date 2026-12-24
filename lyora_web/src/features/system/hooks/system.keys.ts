/**
 * Query Key Factory for System Feature
 */
export const systemKeys = {
  all: ['system'] as const,
  health: () => [...systemKeys.all, 'health'] as const,
  healthReport: () => [...systemKeys.all, 'health-report'] as const,
  contentLimits: () => [...systemKeys.all, 'content-limits'] as const,
  contentLimitSettings: () =>
    [...systemKeys.all, 'content-limit-settings'] as const,
  platformActivity: (date?: string) =>
    [...systemKeys.all, 'platform-activity', date ?? 'today'] as const,
};

