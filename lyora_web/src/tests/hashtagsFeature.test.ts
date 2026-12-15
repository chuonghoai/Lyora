import { describe, expect, it, vi } from 'vitest';
import {
  hashtagKeys,
  HashtagService,
  moderateHashtagSchema,
  type AdminHashtagItem,
  type IHashtagRepository,
} from '@/features/hashtags';
import {
  getClientHashtagPath,
  isClientProfilePathname,
} from '@/routes/paths';

const MOCK_ADMIN_HASHTAG: AdminHashtagItem = {
  id: 'tag-1',
  name: 'CôngNghệ',
  normalizedName: 'côngnghệ',
  slug: 'congnghe',
  status: 'ACTIVE',
  isFeatured: true,
  moderationReason: null,
  moderatedAt: null,
  moderatedById: null,
  totalPostsCount: 15,
  publicPostsCount: 12,
  recent7dPostsCount: 6,
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
};

describe('Hashtags Feature, Routing & Moderation Schema', () => {
  it('moderateHashtagSchema bắt buộc lý do tối thiểu 5 ký tự khi cấm (BLOCKED)', () => {
    const blockedWithoutReason = moderateHashtagSchema.safeParse({
      status: 'BLOCKED',
      reason: 'abc',
    });
    expect(blockedWithoutReason.success).toBe(false);

    const blockedValid = moderateHashtagSchema.safeParse({
      status: 'BLOCKED',
      reason: 'Hashtag chứa nội dung lừa đảo',
    });
    expect(blockedValid.success).toBe(true);

    const mutedWithoutReason = moderateHashtagSchema.safeParse({
      status: 'MUTED',
    });
    expect(mutedWithoutReason.success).toBe(true);
  });

  it('hashtagKeys tạo query keys chuẩn xác và ổn định', () => {
    expect(hashtagKeys.trending(7)).toEqual(['hashtags', 'trending', 7]);
    expect(hashtagKeys.detail('#CôngNghệ')).toEqual([
      'hashtags',
      'detail',
      '#côngnghệ',
    ]);
    expect(hashtagKeys.adminList({ status: 'ACTIVE', page: 2 })).toEqual([
      'hashtags',
      'admin',
      'list',
      { status: 'ACTIVE', page: 2 },
    ]);
  });

  it('HashtagService chuẩn hóa tham số #tag và ánh xạ dữ liệu repository', async () => {
    const mockRepo: Partial<IHashtagRepository> = {
      getTrending: vi.fn().mockResolvedValue({ data: [] }),
      getDetail: vi.fn().mockResolvedValue({
        data: {
          id: 'tag-1',
          name: 'CôngNghệ',
          normalizedName: 'côngnghệ',
          slug: 'congnghe',
          status: 'ACTIVE',
          isFeatured: true,
          postsCount: 12,
          moderationReason: null,
        },
      }),
      getAdminHashtags: vi.fn().mockResolvedValue({
        data: [MOCK_ADMIN_HASHTAG],
        meta: {
          page: 1,
          limit: 10,
          totalItems: 1,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      }),
    };

    const service = new HashtagService(mockRepo as IHashtagRepository);
    const detail = await service.getDetail('#CôngNghệ');
    expect(mockRepo.getDetail).toHaveBeenCalledWith('CôngNghệ');
    expect(detail.postsCount).toBe(12);

    const adminList = await service.getAdminHashtags({
      status: 'ALL',
      page: 1,
      limit: 10,
    });
    expect(adminList.items).toHaveLength(1);
    expect(mockRepo.getAdminHashtags).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
    });
  });

  it('getClientHashtagPath và isClientProfilePathname phân biệt route /hashtag với /:userId', () => {
    expect(getClientHashtagPath('#CôngNghệ')).toBe(
      '/hashtag/C%C3%B4ngNgh%E1%BB%87',
    );
    expect(isClientProfilePathname('/hashtag')).toBe(false);
    expect(isClientProfilePathname('/hashtag/Lyora')).toBe(false);
    expect(isClientProfilePathname('/user-123')).toBe(true);
  });
});
