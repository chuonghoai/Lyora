import { describe, expect, it } from 'vitest';
import type {
  TextMentionInput,
  TextMentionItem,
} from '@/features/hashtags/types/hashtag.types';
import {
  adjustMentionsOnTextChange,
  detectActiveSocialTrigger,
  insertSocialSuggestion,
  parseSocialTextSegments,
  truncateSocialTextSafely,
} from '@/ui/shared/socialTextParser';

describe('socialTextParser', () => {
  it('tách chuẩn xác text thuần, #hashtag tiếng Việt có dấu và @mention theo span', () => {
    const content =
      'Chúc mừng @Nguyễn Văn An ra mắt #CôngNghệ trên https://lyora.vn/docs#top số #123456';
    const mentions: TextMentionItem[] = [
      {
        userId: 'user-1',
        displayName: 'Nguyễn Văn An',
        fullName: 'Nguyễn Văn An',
        offset: 10,
        length: 14,
      },
    ];

    const segments = parseSocialTextSegments(content, mentions);

    expect(segments).toEqual([
      { type: 'text', value: 'Chúc mừng ' },
      {
        type: 'mention',
        value: '@Nguyễn Văn An',
        userId: 'user-1',
        displayName: 'Nguyễn Văn An',
      },
      { type: 'text', value: ' ra mắt ' },
      { type: 'hashtag', value: '#CôngNghệ', tag: 'CôngNghệ' },
      {
        type: 'text',
        value: ' trên https://lyora.vn/docs#top số #123456',
      },
    ]);
  });

  it('cắt ngắn nội dung mà không làm rách token #hashtag hoặc @mention', () => {
    const content = 'Xin mời @Nguyễn Văn An tham gia #CongNgheMoi';
    const mentions: TextMentionItem[] = [
      {
        userId: 'user-1',
        displayName: 'Nguyễn Văn An',
        fullName: 'Nguyễn Văn An',
        offset: 8,
        length: 14,
      },
    ];

    // Cut ngay giữa "@Nguyễn Văn An" (offset 8..22)
    const cutInMention = truncateSocialTextSafely(content, mentions, 15);
    expect(cutInMention.truncated).toBe(true);
    expect(cutInMention.text).toBe('Xin mời...');
    expect(cutInMention.mentions).toEqual([]);

    // Cut ngay giữa "#CongNgheMoi" (offset 32..44)
    const cutInHashtag = truncateSocialTextSafely(content, mentions, 37);
    expect(cutInHashtag.truncated).toBe(true);
    expect(cutInHashtag.text).toBe('Xin mời @Nguyễn Văn An tham gia...');
    expect(cutInHashtag.mentions).toHaveLength(1);
  });

  it('cập nhật offset hoặc gỡ bỏ mention khi thêm/xóa ký tự trong textarea', () => {
    const prevText = 'Chào @Minh Anh hôm nay';
    const prevMentions: TextMentionInput[] = [
      { userId: 'u-1', displayName: 'Minh Anh', offset: 5, length: 9 },
    ];

    // Gõ thêm phía trước -> offset dịch chuyển +4
    const afterPrefixEdit = adjustMentionsOnTextChange(
      prevText,
      'Xin Chào @Minh Anh hôm nay',
      prevMentions,
    );
    expect(afterPrefixEdit).toEqual([
      { userId: 'u-1', displayName: 'Minh Anh', offset: 9, length: 9 },
    ]);

    // Sửa trực tiếp bên trong token -> gỡ bỏ mention
    const afterInnerEdit = adjustMentionsOnTextChange(
      prevText,
      'Chào @Minh1 Anh hôm nay',
      prevMentions,
    );
    expect(afterInnerEdit).toEqual([]);
  });

  it('nhận diện trigger # / @ và chèn gợi ý đúng vị trí', () => {
    const text = 'Cùng xem #CôngN';
    const trigger = detectActiveSocialTrigger(text, text.length, {
      enableHashtag: true,
      enableMention: true,
    });
    expect(trigger).toEqual({
      type: 'hashtag',
      query: 'CôngN',
      triggerStart: 9,
      cursorPos: 15,
    });

    const insertedTag = insertSocialSuggestion(text, [], trigger!, {
      type: 'hashtag',
      name: 'CôngNghệ',
    });
    expect(insertedTag.nextText).toBe('Cùng xem #CôngNghệ ');
    expect(insertedTag.nextCursorPos).toBe('Cùng xem #CôngNghệ '.length);

    const mentionText = 'Cảm ơn @An';
    const mentionTrigger = detectActiveSocialTrigger(
      mentionText,
      mentionText.length,
      {
        enableHashtag: true,
        enableMention: true,
      },
    );
    expect(mentionTrigger).toEqual({
      type: 'mention',
      query: 'An',
      triggerStart: 7,
      cursorPos: 10,
    });

    const insertedMention = insertSocialSuggestion(
      mentionText,
      [],
      mentionTrigger!,
      {
        type: 'mention',
        userId: 'u-an',
        fullName: 'Nguyễn An',
      },
    );
    expect(insertedMention.nextText).toBe('Cảm ơn @Nguyễn An ');
    expect(insertedMention.nextMentions).toEqual([
      {
        userId: 'u-an',
        displayName: 'Nguyễn An',
        offset: 7,
        length: 10,
      },
    ]);
  });
});
