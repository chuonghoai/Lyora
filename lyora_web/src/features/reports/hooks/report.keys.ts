import type {
  AdminAccountAppealsQueryParams,
  AdminReportsQueryParams,
  ReportTargetType,
  ViolationWarningsQueryParams,
} from '../types/report.types';

export const reportKeys = {
  all: ['reports'] as const,
  admin: () => [...reportKeys.all, 'admin'] as const,
  adminCases: (params: AdminReportsQueryParams = {}) =>
    [...reportKeys.admin(), 'cases', params] as const,
  adminCase: (targetType: ReportTargetType, targetId: string) =>
    [...reportKeys.admin(), 'case', targetType, targetId] as const,
  adminStatistics: () => [...reportKeys.admin(), 'statistics'] as const,
  adminAccountAppeals: (params: AdminAccountAppealsQueryParams = {}) =>
    [...reportKeys.admin(), 'account-appeals', params] as const,
  adminPendingCount: () => [...reportKeys.admin(), 'pending-count'] as const,
  warnings: () => [...reportKeys.all, 'warnings'] as const,
  warningList: (params: ViolationWarningsQueryParams = {}) =>
    [...reportKeys.warnings(), 'list', params] as const,
  warningUnreadCount: () => [...reportKeys.warnings(), 'unread-count'] as const,
};
