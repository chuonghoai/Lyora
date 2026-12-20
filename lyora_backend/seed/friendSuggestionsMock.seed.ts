import * as bcrypt from 'bcrypt';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { DataSource, In, IsNull, Like } from 'typeorm';
import { UserRole } from '../src/common/enums/role.enum';
import { parsePostgresConnectionConfig } from '../src/database/postgres-connection.util';
import { UserBlock } from '../src/modules/blocks/entities/user-block.entity';
import { ConversationMember } from '../src/modules/conversations/entities/conversation-member.entity';
import { Conversation } from '../src/modules/conversations/entities/conversation.entity';
import { ConversationMemberRole } from '../src/modules/conversations/enums/conversation-member-role.enum';
import { ConversationType } from '../src/modules/conversations/enums/conversation-type.enum';
import { FriendSuggestionFeedback } from '../src/modules/friends/entities/friend-suggestion-feedback.entity';
import { Friendship } from '../src/modules/friends/entities/friendship.entity';
import { FriendshipStatus } from '../src/modules/friends/enums/friendship-status.enum';
import { resolveCitySlug } from '../src/modules/friends/utils/vn-location.util';
import { Hashtag } from '../src/modules/hashtags/entities/hashtag.entity';
import { PostHashtag } from '../src/modules/hashtags/entities/post-hashtag.entity';
import { HashtagStatus } from '../src/modules/hashtags/enums/hashtag-status.enum';
import { PostComment } from '../src/modules/posts/entities/post-comment.entity';
import { PostReaction } from '../src/modules/posts/entities/post-reaction.entity';
import { Post } from '../src/modules/posts/entities/post.entity';
import {
  PostModerationStatus,
  PostReactionType,
  PostTopicsStatus,
  PostVisibility,
} from '../src/modules/posts/enums/post.enums';
import {
  User,
  UserProfileInterestStatus,
} from '../src/modules/users/entities/user.entity';
import { assertSafeEnvironment, SEED_ENTITIES } from './seed.config';
import { seedFriendships } from './friendships.seed';
import { seedUsers } from './users.seed';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const MOCK_EMAIL_DOMAIN = '@lyora.test';
const MOCK_PASSWORD = '123456';
const MOCK_GROUP_TITLE = 'CLB Nhiếp Ảnh & Công Nghệ Lyora (Mock Test)';
const MOCK_POST_MARKER = '[MOCK_SUGGESTION_TEST]';

interface MockSuggestionUserSpec {
  email: string;
  fullName: string;
  bio: string;
  location: string;
  hometown?: string | null;
  workplace?: string | null;
  education?: string | null;
  isOnline: boolean;
  isNearbyDiscoverable: boolean;
  geoLat?: number | null;
  geoLng?: number | null;
  profileInterestTopics?: string[];
  profileOrgTags?: string[];
  scenarioNote: string;
}

/**
 * Bộ 18 tài khoản mock chuyên dụng cho kiểm thử UI tính năng Gợi ý bạn bè.
 * - Tất cả dùng đuôi email `mock.suggest.*@lyora.test` (mật khẩu chung: `123456`).
 * - Mốc tọa độ viewer chuẩn để giả lập trên Chrome DevTools Sensors: TP.HCM (lat: 10.77, lng: 106.70).
 * - Bao phủ đầy đủ 4 tab (Tất cả / Quanh đây / Bạn chung / Điểm chung), 4 mức bán kính (5/15/25/50 km),
 *   fallback tỉnh/thành viết tắt, phân trang (> 12 thẻ) và các case loại trừ (BLOCKED, PENDING).
 */
export const MOCK_SUGGESTION_USERS: readonly MockSuggestionUserSpec[] = [
  // ===== 1. NHÓM QUANH ĐÂY THEO GPS OPT-IN (mốc viewer TP.HCM: 10.77, 106.70) =====
  {
    email: 'mock.suggest.01@lyora.test',
    fullName: 'Nguyễn Minh Khôi',
    bio: 'Thích chụp ảnh đường phố buổi sáng và cà phê Quận 1.',
    location: 'Quận 1, TP.HCM',
    hometown: 'Cần Thơ',
    workplace: 'Nhiếp ảnh gia tự do',
    education: 'Đại học Kiến trúc TP.HCM',
    isOnline: true,
    isNearbyDiscoverable: true,
    geoLat: 10.77,
    geoLng: 106.7,
    scenarioNote: 'GPS < 1 km — Hiện ở cả 5 / 15 / 25 / 50 km',
  },
  {
    email: 'mock.suggest.02@lyora.test',
    fullName: 'Trần Ngọc Hân',
    bio: 'Đam mê chạy bộ cuối tuần và khám phá quán sách nhỏ.',
    location: 'Bình Thạnh, TP.HCM',
    hometown: 'Khánh Hòa',
    workplace: 'Biên tập nội dung cộng đồng',
    education: 'Đại học Khoa học Xã hội và Nhân văn',
    isOnline: true,
    isNearbyDiscoverable: true,
    geoLat: 10.79,
    geoLng: 106.72,
    scenarioNote: 'GPS ~3 km — Hiện ở cả 5 / 15 / 25 / 50 km',
  },
  {
    email: 'mock.suggest.03@lyora.test',
    fullName: 'Lê Quốc Bảo',
    bio: 'Kỹ sư IoT và thích đạp xe xuyên thành phố.',
    location: 'Dĩ An, Bình Dương',
    hometown: 'Bình Định',
    workplace: 'Phòng thí nghiệm Hệ thống Nhúng',
    education: 'Đại học Quốc gia TP.HCM',
    isOnline: true,
    isNearbyDiscoverable: true,
    geoLat: 10.87,
    geoLng: 106.76,
    scenarioNote: 'GPS ~13 km (khác tỉnh) — Ẩn ở 5 km, hiện từ 15 / 25 / 50 km',
  },
  {
    email: 'mock.suggest.04@lyora.test',
    fullName: 'Phạm Gia Huy',
    bio: 'Sưu tầm bàn phím cơ và chia sẻ góc làm việc tối giản.',
    location: 'Thuận An, Bình Dương',
    hometown: 'Tiền Giang',
    workplace: 'Trung tâm Kỹ thuật Số',
    education: 'Đại học Công nghệ Thông tin',
    isOnline: false,
    isNearbyDiscoverable: true,
    geoLat: 10.94,
    geoLng: 106.7,
    scenarioNote: 'GPS ~19 km (khác tỉnh) — Ẩn ở 5 / 15 km, hiện ở 25 / 50 km',
  },
  {
    email: 'mock.suggest.05@lyora.test',
    fullName: 'Võ Thảo Vy',
    bio: 'Yêu âm nhạc acoustic, vẽ màu nước và du lịch bụi.',
    location: 'Biên Hòa, Đồng Nai',
    hometown: 'Đồng Nai',
    workplace: 'Câu lạc bộ Nghệ thuật Trẻ',
    education: 'Đại học Đồng Nai',
    isOnline: true,
    isNearbyDiscoverable: true,
    geoLat: 10.98,
    geoLng: 106.96,
    scenarioNote:
      'GPS ~37 km (khác tỉnh) — Ẩn ở 5 / 15 / 25 km, CHỈ hiện khi chọn 50 km',
  },

  // ===== 2. NHÓM QUANH ĐÂY FALLBACK VĂN BẢN (KHÔNG BẬT GPS — KHỚP ALIAS 63 TỈNH) =====
  {
    email: 'mock.suggest.06@lyora.test',
    fullName: 'Đặng Hoàng Nam',
    bio: 'Yêu ẩm thực đường phố và thích giao lưu kết bạn mới.',
    location: 'Sài Gòn',
    hometown: 'An Giang',
    workplace: 'Nhà sáng tạo nội dung ẩm thực',
    education: 'Đại học Mở TP.HCM',
    isOnline: true,
    isNearbyDiscoverable: false,
    scenarioNote:
      'Text Fallback — Alias "Sài Gòn" khớp "TP. Hồ Chí Minh" dù tắt GPS',
  },
  {
    email: 'mock.suggest.07@lyora.test',
    fullName: 'Bùi Khánh Linh',
    bio: 'Thích đọc sách lịch sử, chăm cây xanh và viết nhật ký.',
    location: 'Quận 7, TP.HCM',
    hometown: 'Bến Tre',
    workplace: 'Thư viện Cộng đồng Nam Sài Gòn',
    education: 'Đại học Tôn Đức Thắng',
    isOnline: false,
    isNearbyDiscoverable: false,
    scenarioNote:
      'Text Fallback — Alias "Quận 7, TP.HCM" khớp "TP. Hồ Chí Minh"',
  },

  // ===== 3. NHÓM BẠN CHUNG (ĐỒ THỊ 2-HOP ADAMIC-ADAR) =====
  {
    email: 'mock.suggest.08@lyora.test',
    fullName: 'Hoàng Đức Anh',
    bio: 'Đam mê leo núi, chạy trail và các hoạt động ngoài trời.',
    location: 'Đà Nẵng',
    hometown: 'Quảng Nam',
    workplace: 'Nhóm Cộng đồng Đà Nẵng',
    education: 'Đại học Bách Khoa Đà Nẵng',
    isOnline: true,
    isNearbyDiscoverable: false,
    scenarioNote:
      '3 bạn chung (friend1, friend2, friend3) — Đứng đầu tab Bạn chung',
  },
  {
    email: 'mock.suggest.09@lyora.test',
    fullName: 'Ngô Phương Thảo',
    bio: 'Yêu điện ảnh độc lập và thích trò chuyện về phim hay.',
    location: 'Hà Nội',
    hometown: 'Hải Dương',
    workplace: 'Câu lạc bộ Điện ảnh Trẻ',
    education: 'Đại học Ngoại thương',
    isOnline: true,
    isNearbyDiscoverable: false,
    scenarioNote: '2 bạn chung (friend1, friend2) — Tooltip gồm 2 người',
  },
  {
    email: 'mock.suggest.10@lyora.test',
    fullName: 'Đỗ Tuấn Kiệt',
    bio: 'Chơi cờ vua, nghe nhạc jazz và thích tìm hiểu thiên văn.',
    location: 'Huế',
    hometown: 'Thừa Thiên Huế',
    workplace: 'Trung tâm Văn hóa Cố đô',
    education: 'Đại học Huế',
    isOnline: false,
    isNearbyDiscoverable: false,
    scenarioNote: '1 bạn chung (friend3) — Tooltip "Bạn chung: Lê Hoàng Cường"',
  },

  // ===== 4. NHÓM ĐIỂM CHUNG (HỌC VẤN / NƠI LÀM VIỆC / QUÊ QUÁN / SỞ THÍCH / NHÓM / TƯƠNG TÁC) =====
  {
    email: 'mock.suggest.11@lyora.test',
    fullName: 'Vũ Thùy Trang',
    bio: 'Cựu sinh viên ngành Kỹ thuật Phần mềm, thích chia sẻ kinh nghiệm học tập.',
    location: 'Hà Nội',
    hometown: 'Nam Định',
    workplace: 'Viện Nghiên cứu Ứng dụng',
    education: 'Đại học Sư phạm Kỹ thuật TP.HCM',
    isOnline: true,
    isNearbyDiscoverable: false,
    scenarioNote: 'Cùng học vấn ("Đại học Sư phạm Kỹ thuật TP.HCM")',
  },
  {
    email: 'mock.suggest.12@lyora.test',
    fullName: 'Trương Quang Minh',
    bio: 'Thiết kế hệ thống giao diện và minh họa kỹ thuật số.',
    location: 'Đà Nẵng',
    hometown: 'Quảng Ngãi',
    workplace: 'Thiết kế sản phẩm tại Lyora',
    education: 'Đại học Duy Tân',
    isOnline: true,
    isNearbyDiscoverable: false,
    profileOrgTags: ['lyora'],
    scenarioNote:
      'Cùng nơi làm việc (khớp anchor "Lyora" với "Thành viên Cộng đồng Lyora")',
  },
  {
    email: 'mock.suggest.13@lyora.test',
    fullName: 'Phan Bảo Ngọc',
    bio: 'Yêu sương mù cao nguyên, trà ô long và nhiếp ảnh phong cảnh.',
    location: 'Cần Thơ',
    hometown: 'Bảo Lộc, Lâm Đồng',
    workplace: 'Vườn ươm Thực vật Tây Đô',
    education: 'Đại học Cần Thơ',
    isOnline: false,
    isNearbyDiscoverable: false,
    scenarioNote:
      'Cùng quê ("Lâm Đồng", sống khác tỉnh → hiện badge "Cùng quê Lâm Đồng")',
  },
  {
    email: 'mock.suggest.14@lyora.test',
    fullName: 'Huỳnh Nhật Tân',
    bio: 'Yêu thích công nghệ mới, ống kính film 35mm và nghệ thuật thị giác.',
    location: 'Nha Trang, Khánh Hòa',
    hometown: 'Phú Yên',
    workplace: 'Studio Sáng tạo Biển Xanh',
    education: 'Đại học Nha Trang',
    isOnline: true,
    isNearbyDiscoverable: false,
    profileInterestTopics: ['TECH', 'ART'],
    scenarioNote:
      'Cùng sở thích (TECH, ART + bài viết & hashtag #congnghe #nhiepanh)',
  },
  {
    email: 'mock.suggest.15@lyora.test',
    fullName: 'Mai Lan Anh',
    bio: 'Thích kết nối bạn mới qua các câu lạc bộ cộng đồng trực tuyến.',
    location: 'Hải Phòng',
    hometown: 'Thái Bình',
    workplace: 'Ban tổ chức Sự kiện Cộng đồng',
    education: 'Đại học Hàng hải Việt Nam',
    isOnline: true,
    isNearbyDiscoverable: false,
    scenarioNote:
      'Cùng tham gia nhóm chat GROUP với user@gmail.com (chưa kết bạn)',
  },
  {
    email: 'mock.suggest.16@lyora.test',
    fullName: 'Lý Gia Bảo',
    bio: 'Hay bình luận sôi nổi trên các bài viết chia sẻ công nghệ và ảnh đẹp.',
    location: 'Vũng Tàu',
    hometown: 'Bà Rịa - Vũng Tàu',
    workplace: 'Cộng đồng Chia sẻ Kiến thức',
    education: 'Đại học Bà Rịa - Vũng Tàu',
    isOnline: false,
    isNearbyDiscoverable: false,
    scenarioNote:
      'Từng tương tác (thả cảm xúc + bình luận) bài viết công khai của user@gmail.com',
  },

  // ===== 5. NHÓM LOẠI TRỪ BẢO MẬT (TUYỆT ĐỐI KHÔNG ĐƯỢC XUẤT HIỆN TRONG GỢI Ý) =====
  {
    email: 'mock.suggest.blocked@lyora.test',
    fullName: 'Nguyễn Văn Bị Chặn (Mock Blocked)',
    bio: 'Tài khoản kiểm thử loại trừ trạng thái BLOCKED.',
    location: 'Quận 1, TP.HCM',
    hometown: 'TP. Hồ Chí Minh',
    workplace: 'Kiểm thử Hệ thống tại Lyora',
    education: 'Đại học Sư phạm Kỹ thuật TP.HCM',
    isOnline: true,
    isNearbyDiscoverable: true,
    geoLat: 10.77,
    geoLng: 106.7,
    scenarioNote:
      'LOẠI TRỪ: Đang BLOCKED với user@gmail.com → TUYỆT ĐỐI không hiện trong Gợi ý',
  },
  {
    email: 'mock.suggest.pending@lyora.test',
    fullName: 'Trần Thị Chờ Duyệt (Mock Pending)',
    bio: 'Tài khoản kiểm thử loại trừ trạng thái PENDING (lời mời đã gửi đến viewer).',
    location: 'Quận 1, TP.HCM',
    hometown: 'TP. Hồ Chí Minh',
    workplace: 'Kiểm thử Hệ thống tại Lyora',
    education: 'Đại học Sư phạm Kỹ thuật TP.HCM',
    isOnline: true,
    isNearbyDiscoverable: true,
    geoLat: 10.77,
    geoLng: 106.7,
    scenarioNote:
      'LOẠI TRỪ: Đang PENDING → Hiện ở mục "Lời mời kết bạn", KHÔNG hiện ở "Gợi ý kết bạn"',
  },
];

function createMockSeedDataSource(): DataSource {
  const rawUrl =
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/lyora_db';
  const { url, ssl } = parsePostgresConnectionConfig(rawUrl);

  return new DataSource({
    type: 'postgres',
    url,
    ssl,
    entities: [
      ...SEED_ENTITIES,
      UserBlock,
      FriendSuggestionFeedback,
      Hashtag,
      PostHashtag,
    ],
    synchronize: false,
    logging: false,
    extra: {
      connectionTimeoutMillis: 20000,
    },
  });
}

async function ensureFriendship(
  dataSource: DataSource,
  userAId: string,
  userBId: string,
  status: FriendshipStatus,
): Promise<boolean> {
  const repo = dataSource.getRepository(Friendship);
  const existing = await repo
    .createQueryBuilder('f')
    .where(
      '(f.userId = :a AND f.friendId = :b) OR (f.userId = :b AND f.friendId = :a)',
      { a: userAId, b: userBId },
    )
    .getOne();

  if (existing) {
    return false;
  }

  await repo.save(
    repo.create({
      userId: userAId,
      friendId: userBId,
      status,
    }),
  );
  return true;
}

async function ensureHashtag(
  dataSource: DataSource,
  name: string,
  slug: string,
): Promise<Hashtag> {
  const repo = dataSource.getRepository(Hashtag);
  const normalizedName = slug.toLowerCase();
  const existing = await repo.findOne({ where: { normalizedName } });
  if (existing) return existing;

  return repo.save(
    repo.create({
      name,
      normalizedName,
      slug: normalizedName,
      status: HashtagStatus.ACTIVE,
      isFeatured: false,
    }),
  );
}

async function linkPostHashtag(
  dataSource: DataSource,
  postId: string,
  hashtagId: string,
): Promise<void> {
  const repo = dataSource.getRepository(PostHashtag);
  const existing = await repo.findOne({ where: { postId, hashtagId } });
  if (!existing) {
    await repo.save(repo.create({ postId, hashtagId }));
  }
}

async function cleanMockSuggestionData(dataSource: DataSource): Promise<void> {
  const userRepo = dataSource.getRepository(User);
  const convRepo = dataSource.getRepository(Conversation);
  const postRepo = dataSource.getRepository(Post);
  const feedbackRepo = dataSource.getRepository(FriendSuggestionFeedback);
  const blockRepo = dataSource.getRepository(UserBlock);

  const mockUsers = await userRepo.find({
    where: { email: Like(`%${MOCK_EMAIL_DOMAIN}`) },
    select: ['id', 'email'],
  });
  const mockUserIds = mockUsers.map((u) => u.id);

  // Xóa nhóm chat mock
  const mockGroups = await convRepo.find({
    where: { type: ConversationType.GROUP, title: MOCK_GROUP_TITLE },
  });
  if (mockGroups.length > 0) {
    await convRepo.remove(mockGroups);
  }

  // Xóa các bài viết mock gắn marker
  const mockPosts = await postRepo.find({
    where: { content: Like(`%${MOCK_POST_MARKER}%`) },
  });
  if (mockPosts.length > 0) {
    await postRepo.remove(mockPosts);
  }

  // Xóa feedback, user_blocks và tài khoản mock (cascade xóa friendships, comments, reactions liên quan)
  if (mockUserIds.length > 0) {
    await blockRepo.delete({ blockedId: In(mockUserIds) });
    await blockRepo.delete({ blockerId: In(mockUserIds) });
    await feedbackRepo.delete({ targetUserId: In(mockUserIds) });
    await feedbackRepo.delete({ userId: In(mockUserIds) });
    await userRepo.delete({ id: In(mockUserIds) });
  }

  console.log(
    `[CLEANUP] Đã dọn sạch dữ liệu mock gợi ý bạn bè: ${mockUserIds.length} tài khoản @lyora.test, ${mockGroups.length} nhóm chat mock, ${mockPosts.length} bài viết mock.`,
  );
}

async function run(): Promise<void> {
  assertSafeEnvironment();

  const isCleanMode = process.argv.includes('--clean');
  const dataSource = createMockSeedDataSource();

  await dataSource.initialize();
  try {
    if (isCleanMode) {
      await cleanMockSuggestionData(dataSource);
      return;
    }

    // 1. Đảm bảo bộ tài khoản & quan hệ nền (user@gmail.com, friend1..3) đã tồn tại (không ghi đè dữ liệu cũ)
    await seedUsers(dataSource);
    await seedFriendships(dataSource);

    const userRepo = dataSource.getRepository(User);
    const mainUser = await userRepo.findOne({
      where: { email: 'user@gmail.com' },
    });
    const friend1 = await userRepo.findOne({
      where: { email: 'friend1@gmail.com' },
    });
    const friend2 = await userRepo.findOne({
      where: { email: 'friend2@gmail.com' },
    });
    const friend3 = await userRepo.findOne({
      where: { email: 'friend3@gmail.com' },
    });

    if (!mainUser || !friend1 || !friend2 || !friend3) {
      throw new Error(
        'Không tìm thấy tài khoản nền (user@gmail.com / friend1..3@gmail.com). Vui lòng chạy seed:create trước.',
      );
    }

    // Chỉ bổ sung nhẹ các trường phụ trên user@gmail.com NẾU hiện đang rỗng (tuyệt đối không ghi đè dữ liệu cũ)
    const mainUserPatch: Partial<User> = {};
    if (!mainUser.geoCitySlug && mainUser.location) {
      mainUserPatch.geoCitySlug = resolveCitySlug(mainUser.location);
    }
    if (
      !Array.isArray(mainUser.profileInterestTopics) ||
      mainUser.profileInterestTopics.length === 0
    ) {
      mainUserPatch.profileInterestTopics = ['TECH', 'ART'];
      if (
        mainUser.profileInterestStatus === UserProfileInterestStatus.PENDING
      ) {
        mainUserPatch.profileInterestStatus = UserProfileInterestStatus.DONE;
      }
    }
    if (Object.keys(mainUserPatch).length > 0) {
      await userRepo.update(mainUser.id, mainUserPatch);
    }

    // 2. Tạo/bổ sung 18 tài khoản mock (@lyora.test) theo cơ chế idempotent
    const passwordHash = await bcrypt.hash(MOCK_PASSWORD, 10);
    const mockUsersByEmail = new Map<string, User>();
    let insertedUsers = 0;

    for (const spec of MOCK_SUGGESTION_USERS) {
      let user = await userRepo.findOne({ where: { email: spec.email } });
      if (!user) {
        user = await userRepo.save(
          userRepo.create({
            email: spec.email,
            passwordHash,
            fullName: spec.fullName,
            role: UserRole.CLIENT,
            isActive: true,
            isOnline: spec.isOnline,
            bio: spec.bio,
            location: spec.location,
            hometown: spec.hometown ?? null,
            workplace: spec.workplace ?? null,
            education: spec.education ?? null,
            geoCitySlug: resolveCitySlug(spec.location),
            isNearbyDiscoverable: spec.isNearbyDiscoverable,
            geoLat: spec.geoLat ?? null,
            geoLng: spec.geoLng ?? null,
            geoUpdatedAt:
              spec.isNearbyDiscoverable && typeof spec.geoLat === 'number'
                ? new Date()
                : null,
            profileInterestTopics: spec.profileInterestTopics ?? [],
            profileOrgTags: spec.profileOrgTags ?? [],
            profileInterestStatus: UserProfileInterestStatus.DONE,
          }),
        );
        insertedUsers++;
      }
      mockUsersByEmail.set(spec.email, user);
    }

    const mustGet = (email: string): User => {
      const found = mockUsersByEmail.get(email);
      if (!found) {
        throw new Error(`Thiếu tài khoản mock: ${email}`);
      }
      return found;
    };

    // 3. Tạo đồ thị bạn chung (2-hop) cho nhóm Mutual Friends
    let insertedFriendships = 0;
    const u08 = mustGet('mock.suggest.08@lyora.test'); // 3 bạn chung
    const u09 = mustGet('mock.suggest.09@lyora.test'); // 2 bạn chung
    const u10 = mustGet('mock.suggest.10@lyora.test'); // 1 bạn chung
    const uBlocked = mustGet('mock.suggest.blocked@lyora.test');
    const uPending = mustGet('mock.suggest.pending@lyora.test');

    const friendshipPairs: Array<[User, User, FriendshipStatus]> = [
      [friend1, u08, FriendshipStatus.ACCEPTED],
      [friend2, u08, FriendshipStatus.ACCEPTED],
      [friend3, u08, FriendshipStatus.ACCEPTED],
      [friend1, u09, FriendshipStatus.ACCEPTED],
      [friend2, u09, FriendshipStatus.ACCEPTED],
      [friend3, u10, FriendshipStatus.ACCEPTED],
      // Negative exclusion case (PENDING):
      [uPending, mainUser, FriendshipStatus.PENDING],
    ];

    for (const [a, b, status] of friendshipPairs) {
      if (await ensureFriendship(dataSource, a.id, b.id, status)) {
        insertedFriendships++;
      }
    }

    // Negative exclusion case (user_blocks):
    const blockRepo = dataSource.getRepository(UserBlock);
    const existingBlock = await blockRepo.findOne({
      where: { blockerId: mainUser.id, blockedId: uBlocked.id },
    });
    if (!existingBlock) {
      await blockRepo.save(
        blockRepo.create({
          blockerId: mainUser.id,
          blockedId: uBlocked.id,
        }),
      );
    }

    // 4. Tạo nhóm chat GROUP chung giữa user@gmail.com và mock.suggest.15 (chưa kết bạn)
    const convRepo = dataSource.getRepository(Conversation);
    const memberRepo = dataSource.getRepository(ConversationMember);
    const u15 = mustGet('mock.suggest.15@lyora.test');

    let mockGroup = await convRepo.findOne({
      where: {
        type: ConversationType.GROUP,
        title: MOCK_GROUP_TITLE,
        deletedAt: IsNull(),
      },
    });
    if (!mockGroup) {
      mockGroup = await convRepo.save(
        convRepo.create({
          type: ConversationType.GROUP,
          title: MOCK_GROUP_TITLE,
          directUserKey: null,
          creatorId: mainUser.id,
        }),
      );
    }

    for (const entry of [
      { userId: mainUser.id, role: ConversationMemberRole.OWNER },
      { userId: friend1.id, role: ConversationMemberRole.MEMBER },
      { userId: u15.id, role: ConversationMemberRole.MEMBER },
    ]) {
      const existingMember = await memberRepo.findOne({
        where: { conversationId: mockGroup.id, userId: entry.userId },
      });
      if (!existingMember) {
        await memberRepo.save(
          memberRepo.create({
            conversationId: mockGroup.id,
            userId: entry.userId,
            role: entry.role,
          }),
        );
      }
    }

    // 5. Tạo bài viết công khai + chủ đề (TECH, ART) + hashtags (#congnghe, #nhiepanh) + tương tác cho mock.suggest.14 & mock.suggest.16
    const postRepo = dataSource.getRepository(Post);
    const reactionRepo = dataSource.getRepository(PostReaction);
    const commentRepo = dataSource.getRepository(PostComment);
    const u14 = mustGet('mock.suggest.14@lyora.test');
    const u16 = mustGet('mock.suggest.16@lyora.test');

    const techTag = await ensureHashtag(dataSource, 'congnghe', 'congnghe');
    const photoTag = await ensureHashtag(dataSource, 'nhiepanh', 'nhiepanh');

    const viewerPostContent = `${MOCK_POST_MARKER} Cuối tuần thử nghiệm ống kính mới và chia sẻ góc nhìn công nghệ tại Sài Gòn cùng mọi người! #congnghe #nhiepanh`;
    let viewerPost = await postRepo.findOne({
      where: { authorId: mainUser.id, content: viewerPostContent },
    });
    if (!viewerPost) {
      viewerPost = await postRepo.save(
        postRepo.create({
          authorId: mainUser.id,
          content: viewerPostContent,
          visibility: PostVisibility.PUBLIC,
          moderationStatus: PostModerationStatus.ACTIVE,
          media: [],
          topics: ['TECH', 'ART'],
          topicsStatus: PostTopicsStatus.DONE,
          reactionsCount: 0,
          commentsCount: 0,
          sharesCount: 0,
        }),
      );
    }
    await linkPostHashtag(dataSource, viewerPost.id, techTag.id);
    await linkPostHashtag(dataSource, viewerPost.id, photoTag.id);

    const u14PostContent = `${MOCK_POST_MARKER} Bộ ảnh đường phố chụp bằng máy film và vài ghi chú về công nghệ cảm biến mới. #congnghe #nhiepanh`;
    let u14Post = await postRepo.findOne({
      where: { authorId: u14.id, content: u14PostContent },
    });
    if (!u14Post) {
      u14Post = await postRepo.save(
        postRepo.create({
          authorId: u14.id,
          content: u14PostContent,
          visibility: PostVisibility.PUBLIC,
          moderationStatus: PostModerationStatus.ACTIVE,
          media: [],
          topics: ['TECH', 'ART'],
          topicsStatus: PostTopicsStatus.DONE,
          reactionsCount: 0,
          commentsCount: 0,
          sharesCount: 0,
        }),
      );
    }
    await linkPostHashtag(dataSource, u14Post.id, techTag.id);
    await linkPostHashtag(dataSource, u14Post.id, photoTag.id);

    // Bài viết công khai thứ 2 của user@gmail.com (không gắn chủ đề) để mock.suggest.16 có lý do chính là "Từng tương tác bài viết cùng nhau"
    const viewerInteractionPostContent = `${MOCK_POST_MARKER} Cuối tuần thư giãn và trò chuyện cùng bạn bè trên cộng đồng Lyora!`;
    let viewerInteractionPost = await postRepo.findOne({
      where: { authorId: mainUser.id, content: viewerInteractionPostContent },
    });
    if (!viewerInteractionPost) {
      viewerInteractionPost = await postRepo.save(
        postRepo.create({
          authorId: mainUser.id,
          content: viewerInteractionPostContent,
          visibility: PostVisibility.PUBLIC,
          moderationStatus: PostModerationStatus.ACTIVE,
          media: [],
          topics: [],
          topicsStatus: PostTopicsStatus.DONE,
          reactionsCount: 1,
          commentsCount: 1,
          sharesCount: 0,
        }),
      );
    }

    // Tương tác trực tiếp từ mock.suggest.16 lên bài viết công khai của user@gmail.com
    const existingReaction = await reactionRepo.findOne({
      where: { postId: viewerInteractionPost.id, userId: u16.id },
    });
    if (!existingReaction) {
      await reactionRepo.save(
        reactionRepo.create({
          postId: viewerInteractionPost.id,
          userId: u16.id,
          type: PostReactionType.LOVE,
        }),
      );
    }

    const mockCommentText = `${MOCK_POST_MARKER} Cuối tuần vui vẻ nhé, hôm nào rảnh giao lưu nha!`;
    const existingComment = await commentRepo.findOne({
      where: {
        postId: viewerInteractionPost.id,
        authorId: u16.id,
        content: mockCommentText,
      },
    });
    if (!existingComment) {
      await commentRepo.save(
        commentRepo.create({
          postId: viewerInteractionPost.id,
          authorId: u16.id,
          content: mockCommentText,
          media: null,
          parentId: null,
        }),
      );
    }

    console.log('\n======================================================');
    console.log('  MOCK DATA GỢI Ý BẠN BÈ ĐÃ SẴN SÀNG CHO UI TESTING');
    console.log('======================================================');
    console.log(
      `- Tài khoản mock mới thêm: ${insertedUsers} / ${MOCK_SUGGESTION_USERS.length} (mật khẩu chung: ${MOCK_PASSWORD})`,
    );
    console.log(
      `- Quan hệ bạn chung / loại trừ mới thêm: ${insertedFriendships}`,
    );
    console.log(`- Nhóm chat chung mock: "${MOCK_GROUP_TITLE}"`);
    console.log('- Tài khoản đăng nhập test chính: user@gmail.com / 123456');
    console.log(
      '- Gợi ý giả lập GPS (Chrome DevTools → Sensors): Latitude = 10.77, Longitude = 106.70',
    );
    console.log(
      '- Lưu ý: Nếu Backend đang chạy sẵn trước khi seed, bấm nút "Làm mới gợi ý" trên /friends để nạp lại cache ngay lập tức.',
    );
    console.log(
      '- Khi test xong, chạy `npm --prefix lyora_backend run seed:mock-suggestions:clean` để dọn sạch dữ liệu mock.\n',
    );
  } finally {
    await dataSource.destroy();
  }
}

run().catch((err: unknown) => {
  console.error('[MOCK SEED ERROR]', err);
  process.exit(1);
});
