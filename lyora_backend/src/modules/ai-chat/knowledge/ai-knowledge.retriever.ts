import { Injectable } from '@nestjs/common';
import { isAdminRole, UserRole } from '../../../common/enums/role.enum';
import { ADMIN_LYORA_GUIDES } from './guides/admin.guides';
import { CLIENT_LYORA_GUIDES } from './guides/client.guides';
import { COMMON_LYORA_GUIDES } from './guides/common.guides';
import type {
  LyoraGuideEntry,
  RetrievedKnowledgeBundle,
} from './knowledge.types';

const SYNONYM_REPLACEMENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bavt\b/g, 'anh dai dien'],
  [/\bavatar\b/g, 'anh dai dien'],
  [/\bcover\b/g, 'anh bia'],
  [/\bgroup\s*chat\b/g, 'nhom chat'],
  [/\bgr\b/g, 'nhom chat hoi nhom'],
  [/\bgroups?\b/g, 'hoi nhom nhom'],
  [/\bcommunity\b/g, 'hoi nhom cong dong'],
  [/\bpin\b/g, 'ghim'],
  [/\bowner\b/g, 'quan tri vien chinh truong nhom'],
  [/\bkick\b/g, 'xoa thanh vien moi ra khoi nhom'],
  [/\bban nick\b/g, 'khoa tai khoan'],
  [/\bkhoa acc\b/g, 'khoa tai khoan'],
  [/\bacc\b/g, 'tai khoan'],
  [/\binbox\b/g, 'nhan tin'],
  [/\bib\b/g, 'nhan tin'],
  [/\bmess\b/g, 'tin nhan'],
  [/\bcmt\b/g, 'binh luan'],
  [/\bcomment\b/g, 'binh luan'],
  [/\bshare\b/g, 'chia se'],
  [/\bpost\b/g, 'bai viet'],
  [/\bunfriend\b/g, 'huy ket ban'],
  [/\badd friend\b/g, 'ket ban'],
  [/\bdarkmode\b/g, 'dark mode che do toi'],
  [/\bdark mode\b/g, 'dark mode che do toi'],
  [/\bcall\b/g, 'goi dien goi video'],
  [/\bsupport\b/g, 'ho tro'],
  [/\blogin\b/g, 'dang nhap'],
  [/\blogout\b/g, 'dang xuat'],
  [/\bregister\b/g, 'dang ky'],
  [/\bprofile\b/g, 'ho so trang ca nhan'],
  [/\bhashtags?\b/g, 'hashtag chu de'],
  [/\bmentions?\b/g, 'mention nhac ten'],
  [/\btrending\b/g, 'chu de noi bat xu huong'],
  [/\bleaderboard\b/g, 'bang xep hang luot thich'],
  [/\btop\s*like\b/g, 'bang xep hang luot thich tuong tac bai viet'],
  [/\bconcurrent\b/g, 'truy cap dong thoi hoat dong nen tang'],
  [/\bccu\b/g, 'truy cap dong thoi hoat dong nen tang'],
  [/\bplaceholder\b/g, 'bang dieu khien dashboard'],
  [/\bblock\b/g, 'chan nguoi dung danh sach da chan'],
  [/\bunblock\b/g, 'bo chan danh sach da chan'],
  [/\breports?\b/g, 'bao cao vi pham'],
  [/\bto cao\b/g, 'bao cao vi pham'],
  [/\bbookmark\b/g, 'luu bai viet da luu lich su tuong tac'],
  [/\bsave post\b/g, 'luu bai viet da luu lich su tuong tac'],
  [/\bwarnings?\b/g, 'canh cao vi pham'],
  [/\bnearby\b/g, 'quanh day tim ban quanh day goi y ket ban'],
  [/\bgan day\b/g, 'quanh day tim ban quanh day goi y ket ban'],
  [/\bsummary\b/g, 'tom tat tin nhan ai'],
  [/\bsummarize\b/g, 'tom tat tin nhan ai'],
  [/\breact(?:ion)?s?\b/g, 'tha cam xuc bieu cam tin nhan'],
  [/\bemote\b/g, 'tha cam xuc bieu cam tin nhan'],
  [/\bpassword\b/g, 'doi mat khau bao mat tai khoan'],
  [/\bpass\b/g, 'doi mat khau bao mat tai khoan'],
  [/\bsessions?\b/g, 'phien dang nhap thiet bi'],
  [/\bdevices?\b/g, 'phien dang nhap thiet bi'],
  [/\bhealth\b/g, 'tinh trang he thong cai dat he thong'],
  [/\buptime\b/g, 'tinh trang he thong cai dat he thong'],
  [/\blimits?\b/g, 'gioi han noi dung khong gioi han cai dat he thong'],
  [/\bunlimited\b/g, 'gioi han noi dung khong gioi han cai dat he thong'],
  [/\bsuper\s*admin\b/g, 'quan tri cap cao'],
];

const STOP_WORDS = new Set([
  'la',
  'gi',
  'sao',
  'lam',
  'the',
  'nao',
  'de',
  'co',
  'khong',
  'duoc',
  'cho',
  'minh',
  'toi',
  'em',
  'anh',
  'chi',
  'ban',
  'voi',
  'tren',
  'trong',
  'cua',
  'va',
  'hay',
  'hoac',
  'mot',
  'nhung',
  'cac',
  'nay',
  'do',
  'kia',
  'oi',
  'nha',
  'nhe',
  'a',
  'ah',
  'ak',
  'vay',
  'thi',
  'ma',
  'bi',
  'muon',
  'can',
  'giup',
  'huong',
  'dan',
  'cach',
]);

export function foldVietnamese(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9/\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function expandQuerySynonyms(folded: string): string {
  let expanded = folded;
  for (const [pattern, replacement] of SYNONYM_REPLACEMENTS) {
    if (pattern.test(expanded)) {
      expanded = `${expanded} ${replacement}`;
    }
  }
  return expanded.replace(/\s+/g, ' ').trim();
}

function tokenizeMeaningful(folded: string): string[] {
  return [
    ...new Set(
      folded
        .split(' ')
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && !STOP_WORDS.has(t)),
    ),
  ];
}

interface IndexedGuide {
  entry: LyoraGuideEntry;
  foldedTitle: string;
  foldedEntryPoint: string;
  foldedRoute: string;
  foldedLabels: string[];
  foldedKeywords: string[];
  foldedBodyTokens: Set<string>;
}

@Injectable()
export class AiKnowledgeRetriever {
  private readonly allGuides: readonly LyoraGuideEntry[] = [
    ...COMMON_LYORA_GUIDES,
    ...CLIENT_LYORA_GUIDES,
    ...ADMIN_LYORA_GUIDES,
  ];

  private readonly indexedGuides: readonly IndexedGuide[];
  private readonly byId: ReadonlyMap<string, LyoraGuideEntry>;

  constructor() {
    this.byId = new Map(this.allGuides.map((g) => [g.id, g]));
    this.indexedGuides = this.allGuides.map((entry) => {
      const foldedTitle = foldVietnamese(entry.title);
      const foldedEntryPoint = foldVietnamese(entry.uiEntryPoint);
      const foldedRoute = entry.routePath
        ? foldVietnamese(entry.routePath)
        : '';
      const foldedLabels = entry.exactUiLabels.map((l) => foldVietnamese(l));
      const foldedKeywords = entry.keywords.map((k) => foldVietnamese(k));
      const bodyRaw = [
        foldedTitle,
        foldedEntryPoint,
        ...entry.steps.map((s) => foldVietnamese(s)),
        ...(entry.prerequisites ?? []).map((p) => foldVietnamese(p)),
        ...(entry.limitations ?? []).map((l) => foldVietnamese(l)),
      ].join(' ');
      return {
        entry,
        foldedTitle,
        foldedEntryPoint,
        foldedRoute,
        foldedLabels,
        foldedKeywords,
        foldedBodyTokens: new Set(tokenizeMeaningful(bodyRaw)),
      };
    });
  }

  getAllGuides(): readonly LyoraGuideEntry[] {
    return this.allGuides;
  }

  getAllowedGuidesForRole(role: UserRole): readonly LyoraGuideEntry[] {
    return this.allGuides.filter((g) => this.isAudienceAllowed(g, role));
  }

  retrieve(
    role: UserRole,
    rawQuery: string,
    options?: { maxGuides?: number; includeRelated?: boolean },
  ): RetrievedKnowledgeBundle {
    const maxGuides = Math.max(1, Math.min(8, options?.maxGuides ?? 5));
    const includeRelated = options?.includeRelated ?? true;

    const foldedBase = foldVietnamese(rawQuery);
    let expandedQuery = expandQuerySynonyms(foldedBase);
    if (/(?:^|[^\p{L}\p{N}_/#])#[\p{L}\p{N}_]+/u.test(rawQuery)) {
      expandedQuery = `${expandedQuery} hashtag chu de`.trim();
    }
    if (/(?:^|\s)@[\p{L}\p{N}_]+/u.test(rawQuery)) {
      expandedQuery = `${expandedQuery} mention nhac ten`.trim();
    }
    const queryTokens = tokenizeMeaningful(expandedQuery);

    // Lọc cứng theo role từ JWT TRƯỚC khi chấm điểm
    const allowedIndexed = this.indexedGuides.filter((item) =>
      this.isAudienceAllowed(item.entry, role),
    );

    const scored = allowedIndexed
      .map((item) => ({
        entry: item.entry,
        score: this.scoreGuide(item, expandedQuery, queryTokens),
      }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    const selected: LyoraGuideEntry[] = [];
    const selectedIds = new Set<string>();

    const pushIfAllowed = (guide: LyoraGuideEntry | undefined) => {
      if (!guide || selectedIds.has(guide.id)) return;
      if (!this.isAudienceAllowed(guide, role)) return;
      if (selected.length >= maxGuides) return;
      selected.push(guide);
      selectedIds.add(guide.id);
    };

    const primaryCount = Math.min(4, maxGuides);
    for (const item of scored.slice(0, primaryCount)) {
      pushIfAllowed(item.entry);
    }

    if (includeRelated && scored.length > 0) {
      const topRelated = scored[0].entry.relatedGuideIds ?? [];
      for (const relId of topRelated) {
        pushIfAllowed(this.byId.get(relId));
      }
    }

    for (const item of scored.slice(primaryCount)) {
      if (selected.length >= maxGuides) break;
      pushIfAllowed(item.entry);
    }

    const topScore = scored[0]?.score ?? 0;

    // Luôn bổ sung hướng dẫn các tính năng chưa hỗ trợ nếu câu hỏi khớp yếu hoặc không khớp
    if (topScore < 4 || selected.length === 0) {
      pushIfAllowed(this.byId.get('common-unsupported-features'));
      pushIfAllowed(this.byId.get('common-about-lyora-and-policy'));
      if (isAdminRole(role)) {
        pushIfAllowed(this.byId.get('admin-navigation-and-dashboard'));
      } else {
        pushIfAllowed(this.byId.get('client-navigation-overview'));
      }
    }

    return {
      guides: selected,
      topScore,
    };
  }

  private isAudienceAllowed(entry: LyoraGuideEntry, role: UserRole): boolean {
    if (entry.audience === 'COMMON') return true;
    if (entry.audience === 'CLIENT') return true;
    return isAdminRole(role);
  }

  private scoreGuide(
    item: IndexedGuide,
    expandedQuery: string,
    queryTokens: string[],
  ): number {
    if (!expandedQuery) return 0;
    let score = 0;

    if (
      item.foldedRoute &&
      item.foldedRoute.length > 1 &&
      expandedQuery.includes(item.foldedRoute)
    ) {
      score += 8;
    }

    for (const label of item.foldedLabels) {
      if (label.length >= 3 && expandedQuery.includes(label)) {
        score += 6;
      }
    }

    for (const keyword of item.foldedKeywords) {
      if (!keyword) continue;
      if (expandedQuery.includes(keyword)) {
        score += keyword.includes(' ') ? 5 : 3.5;
      } else {
        const kwTokens = tokenizeMeaningful(keyword);
        if (
          kwTokens.length >= 2 &&
          kwTokens.every((t) => queryTokens.includes(t))
        ) {
          score += 4;
        }
      }
    }

    for (const token of queryTokens) {
      if (item.foldedTitle.includes(token)) {
        score += 2;
      } else if (item.foldedBodyTokens.has(token)) {
        score += 1;
      }
    }

    return score;
  }
}
