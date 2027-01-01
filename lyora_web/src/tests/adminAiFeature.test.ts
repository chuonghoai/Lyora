import { describe, expect, it } from 'vitest';
import {
  adminAiKeys,
  formatAiLatency,
  formatShortViDate,
  getAiCategoryLabel,
  getAiErrorCodeLabel,
  getAiFeatureLabel,
  getAiToneLabel,
  getAiTopicLabel,
  getAiUsageStatusLabel,
  updateAiSettingsSchema,
} from '@/features/admin-ai';
import { computeNiceTicks } from '@/ui/admin/analytics/AdminAnalyticsCharts';

describe('admin-ai feature models, query keys & chart helpers', () => {
  it('validates runtime AI settings bounds with Vietnamese error messages', () => {
    const valid = updateAiSettingsSchema.safeParse({
      aiChatEnabled: true,
      aiChatHistoryLimit: 14,
      aiChatMaxOutputTokens: 1536,
      postSuggestionEnabled: true,
      postSuggestionDailyQuotaPerUser: 30,
      postModerationEnabled: true,
      postModerationFailMode: 'FAIL_CLOSED',
      postTaggingEnabled: true,
      postTaggingBatchSize: 20,
      feedRankingEnabled: true,
      messageSummaryEnabled: true,
      updatedNote: 'Cấu hình mặc định',
    });
    expect(valid.success).toBe(true);

    const invalid = updateAiSettingsSchema.safeParse({
      aiChatEnabled: true,
      aiChatHistoryLimit: 2,
      aiChatMaxOutputTokens: 128,
      postSuggestionEnabled: true,
      postSuggestionDailyQuotaPerUser: 500,
      postModerationEnabled: true,
      postModerationFailMode: 'FAIL_CLOSED',
      postTaggingEnabled: true,
      postTaggingBatchSize: 2,
      feedRankingEnabled: true,
      messageSummaryEnabled: true,
    });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      const messages = invalid.error.issues.map((i) => i.message);
      expect(messages.some((m) => m.includes('Tối thiểu 4'))).toBe(true);
      expect(messages.some((m) => m.includes('Tối đa 200'))).toBe(true);
      expect(messages.some((m) => m.includes('Tối thiểu 5 bài'))).toBe(true);
    }
  });

  it('produces deterministic hierarchical query keys', () => {
    expect(adminAiKeys.all).toEqual(['admin-ai']);
    expect(adminAiKeys.overview('30d')).toEqual(['admin-ai', 'overview', '30d']);
    expect(adminAiKeys.analytics('7d', 'POST_MODERATION')).toEqual([
      'admin-ai',
      'analytics',
      '7d',
      'POST_MODERATION',
    ]);
    expect(adminAiKeys.settings()).toEqual(['admin-ai', 'settings']);
    expect(adminAiKeys.reportSummary('90d', 'ALL')).toEqual([
      'admin-ai',
      'reports',
      'summary',
      '90d',
      'ALL',
    ]);
  });

  it('formats Vietnamese labels, latency values, and dates cleanly', () => {
    expect(getAiFeatureLabel('AI_CHAT')).toBe('Trợ lý Lyora AI');
    expect(getAiFeatureLabel('MESSAGE_SUMMARY')).toBe('AI Tóm tắt tin nhắn');
    expect(getAiUsageStatusLabel('RATE_LIMITED')).toBe('Vượt hạn mức / Quá tải');
    expect(getAiErrorCodeLabel('DAILY_QUOTA_EXCEEDED')).toBe(
      'Vượt hạn mức ngày',
    );
    expect(getAiErrorCodeLabel(null)).toBe('—');
    expect(getAiCategoryLabel('SPAM_COMMERCIAL')).toBe(
      'Quảng cáo & spam thương mại',
    );
    expect(getAiTopicLabel('TECH')).toBe('Công nghệ & lập trình');
    expect(getAiToneLabel('CONCISE')).toBe('Ngắn gọn');

    expect(formatAiLatency(null)).toBe('—');
    expect(formatAiLatency(420)).toBe('420 ms');
    expect(formatAiLatency(1450)).toContain('s');
    expect(formatShortViDate('2026-12-14')).toBe('14/12');
  });

  it('computes clean round Y-axis ticks starting at zero and above max', () => {
    expect(computeNiceTicks(0)).toEqual([0, 1, 2, 3, 4]);
    const ticks = computeNiceTicks(83, 4);
    expect(ticks[0]).toBe(0);
    expect(ticks[ticks.length - 1]).toBeGreaterThan(83);
  });
});
