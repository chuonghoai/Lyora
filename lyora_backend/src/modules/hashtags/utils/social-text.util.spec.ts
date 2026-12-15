import { BadRequestException } from '@nestjs/common';
import {
  cleanHashtagDisplayName,
  extractHashtags,
  foldVietnameseSlug,
  isValidHashtagToken,
  MAX_HASHTAGS_PER_POST,
  normalizeHashtagName,
  stripBlockedHashtagsFromText,
  validateAndNormalizeMentions,
} from './social-text.util';

describe('social-text.util', () => {
  describe('normalizeHashtagName & foldVietnameseSlug', () => {
    it('chỉ chuẩn hóa chữ thường và bỏ dấu # đầu, giữ nguyên dấu tiếng Việt', () => {
      expect(normalizeHashtagName('#CôngNghệ')).toBe('côngnghệ');
      expect(normalizeHashtagName('##Lyora2026')).toBe('lyora2026');
      expect(normalizeHashtagName('#CongNghe')).toBe('congnghe');
      expect(normalizeHashtagName('#CôngNghệ')).not.toBe(
        normalizeHashtagName('#CongNghe'),
      );
      expect(cleanHashtagDisplayName('##CôngNghệ')).toBe('CôngNghệ');
    });

    it('chuyển đổi slug không dấu tiếng Việt gồm cả chữ đ/Đ', () => {
      expect(foldVietnameseSlug('CôngNghệ')).toBe('congnghe');
      expect(foldVietnameseSlug('ĐàNẵng_2026')).toBe('danang_2026');
    });
  });

  describe('extractHashtags & isValidHashtagToken', () => {
    it('trích xuất hashtag duy nhất theo hoa/thường và giữ dấu tiếng Việt', () => {
      const items = extractHashtags(
        'Khám phá #CôngNghệ và #côngnghệ cùng #CongNghe tại #Lyora_2026!',
      );
      expect(items).toEqual([
        { name: 'CôngNghệ', normalizedName: 'côngnghệ', slug: 'congnghe' },
        { name: 'CongNghe', normalizedName: 'congnghe', slug: 'congnghe' },
        {
          name: 'Lyora_2026',
          normalizedName: 'lyora_2026',
          slug: 'lyora_2026',
        },
      ]);
    });

    it('loại bỏ URL fragment, mã màu hex và thẻ chỉ chứa số', () => {
      const items = extractHashtags(
        'Xem https://lyora.vn/docs#section và màu #ff00aa hay số #123456 nhé #HợpLệ',
      );
      expect(isValidHashtagToken('123456')).toBe(false);
      expect(isValidHashtagToken('HợpLệ')).toBe(true);
      expect(items.map((x) => x.name)).toContain('HợpLệ');
      expect(items.map((x) => x.normalizedName)).not.toContain('section');
      expect(items.map((x) => x.normalizedName)).not.toContain('123456');
    });

    it(`giới hạn tối đa ${MAX_HASHTAGS_PER_POST} hashtag mỗi bài viết`, () => {
      const many = Array.from({ length: 25 }, (_, i) => `#ChuDe${i + 1}`).join(
        ' ',
      );
      const items = extractHashtags(many);
      expect(items).toHaveLength(MAX_HASHTAGS_PER_POST);
      expect(items[0].name).toBe('ChuDe1');
      expect(items[MAX_HASHTAGS_PER_POST - 1].name).toBe(
        `ChuDe${MAX_HASHTAGS_PER_POST}`,
      );
    });
  });

  describe('stripBlockedHashtagsFromText', () => {
    it('xóa các hashtag bị cấm khỏi nội dung mà giữ lại thẻ hợp lệ', () => {
      const result = stripBlockedHashtagsFromText(
        'Chia sẻ mẹo hay #CôngNghệ cùng #CamSuDung hôm nay',
        new Set(['camsudung']),
      );
      expect(result).toBe('Chia sẻ mẹo hay #CôngNghệ cùng hôm nay');
    });
  });

  describe('validateAndNormalizeMentions', () => {
    it('giữ các mention khớp vị trí và loại bỏ span sai lệch hoặc chồng lấn', () => {
      const content = 'Xin chào @Nguyễn Văn An và @Minh Anh!';
      const valid = validateAndNormalizeMentions(
        content,
        [
          {
            userId: 'u-1',
            displayName: 'Nguyễn Văn An',
            offset: 9,
            length: 14,
          },
          {
            userId: 'u-2',
            displayName: 'Sai Lệch',
            offset: 27,
            length: 9,
          },
          {
            userId: 'u-3',
            displayName: 'Minh Anh',
            offset: 27,
            length: 9,
          },
        ],
        5,
      );

      expect(valid).toEqual([
        {
          userId: 'u-1',
          displayName: 'Nguyễn Văn An',
          offset: 9,
          length: 14,
        },
        {
          userId: 'u-3',
          displayName: 'Minh Anh',
          offset: 27,
          length: 9,
        },
      ]);
    });

    it('ném BadRequestException khi vượt quá số lượng mention tối đa', () => {
      expect(() =>
        validateAndNormalizeMentions(
          '@A @B',
          [
            { userId: '1', displayName: 'A', offset: 0, length: 2 },
            { userId: '2', displayName: 'B', offset: 3, length: 2 },
          ],
          1,
        ),
      ).toThrow(BadRequestException);
    });
  });
});
