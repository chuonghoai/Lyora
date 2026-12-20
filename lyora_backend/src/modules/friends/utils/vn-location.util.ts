import { createHash } from 'crypto';
import { foldVietnameseSlug } from '../../hashtags/utils/social-text.util';

export interface CanonicalProvince {
  slug: string;
  label: string;
  aliases: readonly string[];
}

/**
 * Từ điển chuẩn hóa 63 tỉnh/thành phố Việt Nam cùng các cách viết tắt phổ biến
 * giúp so khớp khu vực văn bản chính xác ngay cả khi người dùng gõ khác nhau
 * (ví dụ: "TP.HCM", "Sài Gòn", "Quận 7, TP. Hồ Chí Minh" -> "ho-chi-minh").
 */
const VN_PROVINCES: readonly CanonicalProvince[] = [
  {
    slug: 'ho-chi-minh',
    label: 'TP. Hồ Chí Minh',
    aliases: [
      'ho chi minh',
      'tp hcm',
      'tphcm',
      'hcm',
      'sai gon',
      'saigon',
      'sg',
      'thu duc',
    ],
  },
  {
    slug: 'ha-noi',
    label: 'Hà Nội',
    aliases: ['ha noi', 'hanoi', 'tp ha noi', 'hn'],
  },
  {
    slug: 'da-nang',
    label: 'Đà Nẵng',
    aliases: ['da nang', 'danang', 'tp da nang', 'dn'],
  },
  {
    slug: 'hai-phong',
    label: 'Hải Phòng',
    aliases: ['hai phong', 'haiphong', 'tp hai phong'],
  },
  {
    slug: 'can-tho',
    label: 'Cần Thơ',
    aliases: ['can tho', 'cantho', 'tp can tho'],
  },
  {
    slug: 'an-giang',
    label: 'An Giang',
    aliases: ['an giang', 'long xuyen', 'chau doc'],
  },
  {
    slug: 'ba-ria-vung-tau',
    label: 'Bà Rịa - Vũng Tàu',
    aliases: ['ba ria vung tau', 'vung tau', 'ba ria'],
  },
  { slug: 'bac-giang', label: 'Bắc Giang', aliases: ['bac giang'] },
  { slug: 'bac-kan', label: 'Bắc Kạn', aliases: ['bac kan'] },
  { slug: 'bac-lieu', label: 'Bạc Liêu', aliases: ['bac lieu'] },
  { slug: 'bac-ninh', label: 'Bắc Ninh', aliases: ['bac ninh'] },
  { slug: 'ben-tre', label: 'Bến Tre', aliases: ['ben tre'] },
  { slug: 'binh-dinh', label: 'Bình Định', aliases: ['binh dinh', 'quy nhon'] },
  {
    slug: 'binh-duong',
    label: 'Bình Dương',
    aliases: ['binh duong', 'thu dau mot', 'di an', 'thuan an'],
  },
  {
    slug: 'binh-phuoc',
    label: 'Bình Phước',
    aliases: ['binh phuoc', 'dong xoai'],
  },
  {
    slug: 'binh-thuan',
    label: 'Bình Thuận',
    aliases: ['binh thuan', 'phan thiet'],
  },
  { slug: 'ca-mau', label: 'Cà Mau', aliases: ['ca mau'] },
  { slug: 'cao-bang', label: 'Cao Bằng', aliases: ['cao bang'] },
  {
    slug: 'dak-lak',
    label: 'Đắk Lắk',
    aliases: ['dak lak', 'daklak', 'buon ma thuot'],
  },
  { slug: 'dak-nong', label: 'Đắk Nông', aliases: ['dak nong', 'gia nghia'] },
  {
    slug: 'dien-bien',
    label: 'Điện Biên',
    aliases: ['dien bien', 'dien bien phu'],
  },
  {
    slug: 'dong-nai',
    label: 'Đồng Nai',
    aliases: ['dong nai', 'bien hoa', 'long khanh'],
  },
  {
    slug: 'dong-thap',
    label: 'Đồng Tháp',
    aliases: ['dong thap', 'cao lanh', 'sa dec'],
  },
  { slug: 'gia-lai', label: 'Gia Lai', aliases: ['gia lai', 'pleiku'] },
  { slug: 'ha-giang', label: 'Hà Giang', aliases: ['ha giang'] },
  { slug: 'ha-nam', label: 'Hà Nam', aliases: ['ha nam', 'phu ly'] },
  { slug: 'ha-tinh', label: 'Hà Tĩnh', aliases: ['ha tinh'] },
  { slug: 'hai-duong', label: 'Hải Dương', aliases: ['hai duong'] },
  { slug: 'hau-giang', label: 'Hậu Giang', aliases: ['hau giang', 'vi thanh'] },
  { slug: 'hoa-binh', label: 'Hòa Bình', aliases: ['hoa binh'] },
  { slug: 'hung-yen', label: 'Hưng Yên', aliases: ['hung yen'] },
  {
    slug: 'khanh-hoa',
    label: 'Khánh Hòa',
    aliases: ['khanh hoa', 'nha trang', 'cam ranh'],
  },
  {
    slug: 'kien-giang',
    label: 'Kiên Giang',
    aliases: ['kien giang', 'rach gia', 'phu quoc'],
  },
  { slug: 'kon-tum', label: 'Kon Tum', aliases: ['kon tum'] },
  { slug: 'lai-chau', label: 'Lai Châu', aliases: ['lai chau'] },
  {
    slug: 'lam-dong',
    label: 'Lâm Đồng',
    aliases: ['lam dong', 'da lat', 'dalat', 'bao loc'],
  },
  { slug: 'lang-son', label: 'Lạng Sơn', aliases: ['lang son'] },
  { slug: 'lao-cai', label: 'Lào Cai', aliases: ['lao cai', 'sa pa', 'sapa'] },
  { slug: 'long-an', label: 'Long An', aliases: ['long an', 'tan an'] },
  { slug: 'nam-dinh', label: 'Nam Định', aliases: ['nam dinh'] },
  {
    slug: 'nghe-an',
    label: 'Nghệ An',
    aliases: ['nghe an', 'tp vinh', 'thanh pho vinh'],
  },
  { slug: 'ninh-binh', label: 'Ninh Bình', aliases: ['ninh binh', 'tam diep'] },
  {
    slug: 'ninh-thuan',
    label: 'Ninh Thuận',
    aliases: ['ninh thuan', 'phan rang'],
  },
  { slug: 'phu-tho', label: 'Phú Thọ', aliases: ['phu tho', 'viet tri'] },
  { slug: 'phu-yen', label: 'Phú Yên', aliases: ['phu yen', 'tuy hoa'] },
  {
    slug: 'quang-binh',
    label: 'Quảng Bình',
    aliases: ['quang binh', 'dong hoi'],
  },
  {
    slug: 'quang-nam',
    label: 'Quảng Nam',
    aliases: ['quang nam', 'hoi an', 'tam ky'],
  },
  { slug: 'quang-ngai', label: 'Quảng Ngãi', aliases: ['quang ngai'] },
  {
    slug: 'quang-ninh',
    label: 'Quảng Ninh',
    aliases: ['quang ninh', 'ha long', 'cam pha', 'uong bi', 'mong cai'],
  },
  { slug: 'quang-tri', label: 'Quảng Trị', aliases: ['quang tri', 'dong ha'] },
  { slug: 'soc-trang', label: 'Sóc Trăng', aliases: ['soc trang'] },
  { slug: 'son-la', label: 'Sơn La', aliases: ['son la'] },
  { slug: 'tay-ninh', label: 'Tây Ninh', aliases: ['tay ninh'] },
  { slug: 'thai-binh', label: 'Thái Bình', aliases: ['thai binh'] },
  { slug: 'thai-nguyen', label: 'Thái Nguyên', aliases: ['thai nguyen'] },
  { slug: 'thanh-hoa', label: 'Thanh Hóa', aliases: ['thanh hoa', 'sam son'] },
  {
    slug: 'thua-thien-hue',
    label: 'Thừa Thiên Huế',
    aliases: ['thua thien hue', 'tp hue', 'hue'],
  },
  {
    slug: 'tien-giang',
    label: 'Tiền Giang',
    aliases: ['tien giang', 'my tho'],
  },
  { slug: 'tra-vinh', label: 'Trà Vinh', aliases: ['tra vinh'] },
  { slug: 'tuyen-quang', label: 'Tuyên Quang', aliases: ['tuyen quang'] },
  { slug: 'vinh-long', label: 'Vĩnh Long', aliases: ['vinh long'] },
  {
    slug: 'vinh-phuc',
    label: 'Vĩnh Phúc',
    aliases: ['vinh phuc', 'vinh yen', 'phuc yen'],
  },
  { slug: 'yen-bai', label: 'Yên Bái', aliases: ['yen bai'] },
];

const PROVINCE_BY_SLUG = new Map<string, CanonicalProvince>(
  VN_PROVINCES.map((province) => [province.slug, province]),
);

const SORTED_PROVINCE_ALIASES: Array<{ alias: string; slug: string }> =
  VN_PROVINCES.flatMap((province) =>
    province.aliases.map((alias) => ({ alias, slug: province.slug })),
  ).sort((a, b) => b.alias.length - a.alias.length);

const STOPWORDS = new Set([
  'tai',
  'o',
  'va',
  'cua',
  'cho',
  'la',
  'trong',
  'tren',
  'tu',
  'den',
  'cong',
  'ty',
  'tnhh',
  'co',
  'phan',
  'cp',
  'truong',
  'dai',
  'hoc',
  'cao',
  'dang',
  'thpt',
  'thcs',
  'tp',
  'thanh',
  'pho',
  'tinh',
  'quan',
  'huyen',
  'phuong',
  'xa',
  'viet',
  'nam',
  'vn',
  'the',
  'at',
  'in',
  'of',
  'and',
  'inc',
  'ltd',
  'corp',
  'company',
  'university',
  'college',
  'school',
]);

/** Chuẩn hóa văn bản tiếng Việt sang chữ thường không dấu, chỉ giữ chữ-số cách bằng dấu cách. */
export function normalizeVietnameseText(raw?: string | null): string {
  if (!raw) return '';
  return foldVietnameseSlug(raw)
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Chuẩn hóa chuỗi địa điểm về mã tỉnh/thành chuẩn của Việt Nam (nếu nhận diện được).
 * Trả về slug chuẩn (VD: "ho-chi-minh") hoặc slug tổng quát nếu là địa điểm ngoài danh sách.
 */
export function resolveCitySlug(raw?: string | null): string | null {
  const normalized = normalizeVietnameseText(raw);
  if (!normalized) return null;

  const padded = ` ${normalized} `;
  for (const entry of SORTED_PROVINCE_ALIASES) {
    if (padded.includes(` ${entry.alias} `)) {
      return entry.slug;
    }
  }

  // Fallback lấy phần cuối sau dấu phẩy (thường là thành phố/tỉnh) nếu không thuộc 63 tỉnh VN
  const segments = (raw ?? '')
    .split(',')
    .map((part) => normalizeVietnameseText(part))
    .filter(Boolean);
  const lastSegment = segments[segments.length - 1] ?? normalized;
  return lastSegment ? lastSegment.replace(/\s+/g, '-').slice(0, 80) : null;
}

export function getCanonicalProvinceLabel(slug?: string | null): string | null {
  if (!slug) return null;
  return PROVINCE_BY_SLUG.get(slug)?.label ?? null;
}

/**
 * Tách phần quận/huyện (phần đứng trước tỉnh/thành) để phát hiện khớp địa chỉ chi tiết hơn.
 */
export function extractSubLocationTokens(raw?: string | null): Set<string> {
  if (!raw) return new Set();
  const normalized = normalizeVietnameseText(raw);
  if (!normalized) return new Set();
  const tokens = normalized
    .split(' ')
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
  return new Set(tokens);
}

/**
 * Làm mờ tọa độ GPS về lưới 0.01 độ (~1,1 km) nhằm bảo vệ quyền riêng tư:
 * hệ thống không bao giờ lưu hay trả về vị trí chính xác của người dùng.
 */
export function roundCoordinateForPrivacy(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Tính khoảng cách đường chim bay (km) giữa 2 điểm tọa độ bằng công thức Haversine.
 */
export function computeHaversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const rawKm = earthRadiusKm * c;
  return Math.round(rawKm * 10) / 10;
}

/** Làm tròn khoảng cách hiển thị thân thiện và giữ tính riêng tư (bội số 1 km, tối thiểu < 1 km). */
export function formatApproxDistanceLabel(distanceKm: number): string {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    return 'Gần khu vực của bạn';
  }
  if (distanceKm < 1.2) {
    return 'Cách bạn dưới 1 km';
  }
  return `Cách bạn ~${Math.round(distanceKm)} km`;
}

/**
 * Tách từ khóa có nghĩa từ trường hồ sơ (`workplace`, `education`, `hometown`).
 */
export function tokenizeProfileField(raw?: string | null): Set<string> {
  const normalized = normalizeVietnameseText(raw);
  if (!normalized) return new Set();
  const tokens = normalized
    .split(' ')
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
  return new Set(tokens);
}

/**
 * Trích phần tên tổ chức/công ty/trường sau các từ nối phổ biến ("tại", "ở", "@", " - ")
 * để khớp chính xác hai người làm cùng công ty nhưng khác chức danh
 * (VD: "Kỹ sư phần mềm tại Lyora" và "Lập trình viên tại Lyora").
 */
export function extractOrganizationAnchor(raw?: string | null): string | null {
  if (!raw) return null;
  const match = raw.match(
    /(?:(?:^|[\s,(])(?:tại|ở|at)\s+|@|\s+-\s+|\s+\|\s+)(.+)$/iu,
  );
  if (!match?.[1]) return null;
  const anchor = normalizeVietnameseText(match[1]);
  return anchor.length >= 2 ? anchor : null;
}

/**
 * Tính độ tương đồng giữa 2 giá trị hồ sơ văn bản tiếng Việt trong [0, 1].
 * Trả về 1.0 nếu khớp hoàn toàn sau chuẩn hóa, ưu tiên khớp phần tên tổ chức sau "tại/@",
 * hoặc Jaccard trên token có nghĩa.
 */
export function computeTextFieldSimilarity(
  first?: string | null,
  second?: string | null,
): number {
  const normA = normalizeVietnameseText(first);
  const normB = normalizeVietnameseText(second);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const anchorA = extractOrganizationAnchor(first);
  const anchorB = extractOrganizationAnchor(second);
  let anchorScore = 0;
  if (anchorA && anchorB) {
    if (anchorA === anchorB) {
      anchorScore = 0.9;
    } else if (
      (anchorA.length >= 4 && anchorB.includes(anchorA)) ||
      (anchorB.length >= 4 && anchorA.includes(anchorB))
    ) {
      anchorScore = 0.75;
    }
  } else if (anchorA && anchorA.length >= 4 && normB.includes(anchorA)) {
    anchorScore = 0.75;
  } else if (anchorB && anchorB.length >= 4 && normA.includes(anchorB)) {
    anchorScore = 0.75;
  }

  const tokensA = tokenizeProfileField(first);
  const tokensB = tokenizeProfileField(second);
  if (tokensA.size === 0 || tokensB.size === 0) return anchorScore;

  let overlap = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) overlap += 1;
  }
  if (overlap === 0) return anchorScore;

  // Khớp tối thiểu 1 token đặc trưng (>= 3 ký tự) hoặc >= 2 token
  const hasDistinctiveOverlap = [...tokensA].some(
    (token) => tokensB.has(token) && token.length >= 3,
  );
  if (overlap === 1 && !hasDistinctiveOverlap) return anchorScore;

  const union = tokensA.size + tokensB.size - overlap;
  const jaccard = union > 0 ? overlap / union : 0;
  // Chỉ coi là cùng nơi làm việc/trường học nếu độ khớp đủ tin cậy
  const tokenScore = jaccard >= 0.34 ? Math.min(1, jaccard * 1.25) : 0;
  return Math.max(anchorScore, tokenScore);
}

/**
 * Tính độ tương đồng Jaccard giữa 2 tập chuỗi chuẩn hóa (ví dụ orgTags hoặc hashtags).
 */
export function computeSetJaccard(
  setA: ReadonlySet<string>,
  setB: ReadonlySet<string>,
): { score: number; overlap: string[] } {
  if (setA.size === 0 || setB.size === 0) {
    return { score: 0, overlap: [] };
  }
  const overlap: string[] = [];
  for (const item of setA) {
    if (setB.has(item)) overlap.push(item);
  }
  if (overlap.length === 0) {
    return { score: 0, overlap: [] };
  }
  const union = setA.size + setB.size - overlap.length;
  return {
    score: union > 0 ? overlap.length / union : 0,
    overlap,
  };
}

/**
 * Băm SHA-256 cho nội dung hồ sơ dùng bởi AI nền (bio, workplace, education)
 * để tránh gọi lại AI khi thông tin hồ sơ không đổi.
 */
export function computeProfileInterestHash(fields: {
  bio?: string | null;
  workplace?: string | null;
  education?: string | null;
}): string {
  const payload = [
    fields.bio?.trim() ?? '',
    fields.workplace?.trim() ?? '',
    fields.education?.trim() ?? '',
  ].join('\n|\n');
  return createHash('sha256').update(payload).digest('hex');
}

export function hasTaggableProfileContent(fields: {
  bio?: string | null;
  workplace?: string | null;
  education?: string | null;
}): boolean {
  const combinedLength =
    (fields.bio?.trim().length ?? 0) +
    (fields.workplace?.trim().length ?? 0) +
    (fields.education?.trim().length ?? 0);
  return combinedLength >= 6;
}
