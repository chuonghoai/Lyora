/**
 * Danh sách chủ đề cố định AI được phép gắn cho bài viết (tối đa 3 chủ đề / bài).
 * Thêm/bớt chủ đề chỉ cần sửa ở đây; bài đã gắn chủ đề cũ không còn trong danh sách
 * sẽ đơn giản là không được tính điểm sở thích cho chủ đề đó.
 */
export const POST_TOPICS = {
  STUDY: 'Học tập, thi cử, kiến thức',
  TECH: 'Công nghệ, lập trình, thiết bị',
  GAMING: 'Game, esports',
  MUSIC: 'Âm nhạc',
  MOVIES: 'Phim ảnh, truyền hình, anime',
  SPORTS: 'Thể thao, tập luyện',
  FOOD: 'Ẩm thực, nấu ăn, quán xá',
  TRAVEL: 'Du lịch, khám phá',
  FASHION: 'Thời trang, làm đẹp',
  PETS: 'Thú cưng, động vật',
  FEELINGS: 'Tâm sự, cảm xúc, chuyện cá nhân',
  HUMOR: 'Hài hước, meme',
  NEWS: 'Tin tức, thời sự, xã hội',
  CAREER: 'Việc làm, sự nghiệp',
  FINANCE: 'Kinh doanh, tài chính, đầu tư',
  HEALTH: 'Sức khỏe, tinh thần',
  FAMILY: 'Gia đình, tình yêu, bạn bè',
  ART: 'Nghệ thuật, nhiếp ảnh, sáng tạo',
  BOOKS: 'Sách, văn học',
  EVENTS: 'Sự kiện, lễ hội, kỷ niệm',
} as const;

export type PostTopic = keyof typeof POST_TOPICS;

export const POST_TOPIC_KEYS = Object.keys(POST_TOPICS) as PostTopic[];

export const MAX_TOPICS_PER_POST = 3;

/** Bài có nội dung ngắn hơn ngưỡng này (chỉ ảnh/emoji) không gửi cho AI. */
export const MIN_TAGGABLE_CONTENT_LENGTH = 15;

export function isPostTopic(value: unknown): value is PostTopic {
  return (
    typeof value === 'string' && (POST_TOPIC_KEYS as string[]).includes(value)
  );
}
