import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  contentLimitValuesSchema,
  DEFAULT_CONTENT_LIMITS,
  exceedsSizeLimit,
  getLatencyLoadPct,
  getRemainingFileSlots,
  setContentLimits,
  SystemSettingsService,
  type ContentLimits,
  type ISystemSettingsRepository,
} from '@/features/system';
import { createCommentSchema } from '@/features/posts';
import {
  describeAiActivity,
  type AdminAiActivityTarget,
} from '@/features/admin-ai';
import { getAiActivityTargetPath } from '@/ui/admin/settings/aiActivityLinks';
import { getAllAdminNavItems } from '@/ui/admin/adminNav';

const UNLIMITED = Object.fromEntries(
  Object.keys(DEFAULT_CONTENT_LIMITS).map((key) => [key, null]),
) as unknown as ContentLimits;

const target = (
  overrides: Partial<AdminAiActivityTarget>,
): AdminAiActivityTarget => ({
  type: 'POST',
  id: 'id-1',
  label: 'Nội dung',
  isAvailable: true,
  ...overrides,
});

afterEach(() => setContentLimits(DEFAULT_CONTENT_LIMITS));

describe('Giới hạn nội dung động', () => {
  it('áp dụng giới hạn mới cho schema và tệp ngay khi admin thay đổi', () => {
    const comment = { content: 'a'.repeat(60) };
    expect(createCommentSchema.safeParse(comment).success).toBe(true);

    setContentLimits({
      ...DEFAULT_CONTENT_LIMITS,
      commentMaxCharacters: 50,
      postMaxFiles: 3,
      postMaxFileSizeMb: 1,
    });
    const result = createCommentSchema.safeParse(comment);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toContain('50');
    expect(getRemainingFileSlots('postMaxFiles', 2)).toBe(1);
    expect(getRemainingFileSlots('postMaxFiles', 9)).toBe(0);
    expect(
      exceedsSizeLimit({ size: 1024 * 1024 + 1 }, 'postMaxFileSizeMb'),
    ).toBe(true);
  });

  it('gỡ mọi giới hạn khi giá trị là null', () => {
    setContentLimits(UNLIMITED);
    expect(
      createCommentSchema.safeParse({ content: 'a'.repeat(30000) }).success,
    ).toBe(true);
    expect(getRemainingFileSlots('postMaxFiles', 500)).toBe(Infinity);
    expect(exceedsSizeLimit({ size: 1e12 }, 'postMaxFileSizeMb')).toBe(false);
  });

  it('từ chối giá trị ngoài khoảng hoặc không phải số', () => {
    const parse = (postMaxFiles: number) =>
      contentLimitValuesSchema.safeParse({
        ...DEFAULT_CONTENT_LIMITS,
        postMaxFiles,
      }).success;
    expect(parse(50)).toBe(true);
    expect([0, 51, 1.5, Number.NaN].map(parse)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it('gửi đúng dữ liệu cập nhật tới repository', async () => {
    const updateContentLimitSettings = vi
      .fn()
      .mockResolvedValue({ data: { isUnlimited: true } });
    const service = new SystemSettingsService({
      updateContentLimitSettings,
    } as unknown as ISystemSettingsRepository);
    await expect(
      service.updateContentLimitSettings({ isUnlimited: true }),
    ).resolves.toEqual({ isUnlimited: true });
    expect(updateContentLimitSettings).toHaveBeenCalledWith({
      isUnlimited: true,
    });
  });
});

describe('Nhật ký hoạt động AI', () => {
  it('dẫn từng loại nội dung tới đúng màn hình quản trị', () => {
    expect(getAiActivityTargetPath(target({}))).toBe('/admin/posts?postId=id-1');
    expect(getAiActivityTargetPath(target({ type: 'POST_REVIEW' }))).toBe(
      '/admin/posts?tab=ai-reviews&reviewId=id-1',
    );
    expect(getAiActivityTargetPath(target({ type: 'USER' }))).toBe(
      '/admin/users/id-1',
    );
    expect(
      getAiActivityTargetPath(target({ type: 'AI_SETTINGS', id: null })),
    ).toBe('/admin/ai');
    expect(
      getAiActivityTargetPath(target({ type: 'SYSTEM_HEALTH', id: null })),
    ).toBe('/admin/settings?tab=health');
  });

  it('không tạo đường dẫn cho nội dung đã bị xóa', () => {
    expect(getAiActivityTargetPath(target({ isAvailable: false }))).toBeNull();
    expect(getAiActivityTargetPath(target({ id: null }))).toBeNull();
  });

  it('mô tả kết quả kiểm duyệt và lượt chưa hoàn tất', () => {
    expect(
      describeAiActivity({
        feature: 'POST_MODERATION',
        status: 'SUCCESS',
        metadata: { allowed: false, categories: ['HATE_SPEECH'] },
      }),
    ).toBe('Chặn bài viết: Ngôn từ thù ghét');
    expect(
      describeAiActivity({
        feature: 'MESSAGE_SUMMARY',
        status: 'ERROR',
        metadata: {},
      }),
    ).toContain('chưa hoàn tất');
  });
});

describe('Cài đặt hệ thống', () => {
  it('bỏ Quản lý bình luận và mở trang cài đặt trong sidebar', () => {
    const items = getAllAdminNavItems();
    expect(items.some((item) => item.label === 'Quản lý bình luận')).toBe(false);
    expect(items.find((item) => item.id === 'settings')).toMatchObject({
      path: '/admin/settings',
      implemented: true,
    });
  });

  it('giữ thanh đo độ trễ trong khoảng 0 đến 100%', () => {
    const base = {
      service: 'REDIS' as const,
      status: 'OPERATIONAL' as const,
      connectMs: 1,
      minLatencyMs: 1,
      maxLatencyMs: 1,
      sampleCount: 1,
      slowThresholdMs: 100,
      speed: null,
      message: '',
    };
    expect(getLatencyLoadPct({ ...base, latencyMs: null })).toBe(0);
    expect(getLatencyLoadPct({ ...base, latencyMs: 50 })).toBe(50);
    expect(getLatencyLoadPct({ ...base, latencyMs: 900 })).toBe(100);
  });
});
