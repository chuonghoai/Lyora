import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import {
  REDIS_KEYS,
  REDIS_TTL,
} from '../../../common/constants/redis-keys.constant';
import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import { UserRole } from '../../../common/enums/role.enum';
import { RedisService } from '../../../redis/redis.service';
import { UserBlocksService } from '../../blocks/blocks.service';
import { ConversationMember } from '../../conversations/entities/conversation-member.entity';
import { ConversationType } from '../../conversations/enums/conversation-type.enum';
import { PostHashtag } from '../../hashtags/entities/post-hashtag.entity';
import {
  isPostTopic,
  POST_TOPICS,
  type PostTopic,
} from '../../posts/constants/post-topics.constant';
import { PostComment } from '../../posts/entities/post-comment.entity';
import { PostReaction } from '../../posts/entities/post-reaction.entity';
import { PostShare } from '../../posts/entities/post-share.entity';
import { Post } from '../../posts/entities/post.entity';
import {
  PostModerationStatus,
  PostVisibility,
} from '../../posts/enums/post.enums';
import { User } from '../../users/entities/user.entity';
import {
  FriendSuggestionItemDto,
  FriendSuggestionReasonDto,
  FriendSuggestionReasonType,
  FriendSuggestionsPageDto,
  FriendSuggestionsViewerContextDto,
  MutualFriendPreviewDto,
} from '../dto/friend-discovery-response.dto';
import {
  FriendSuggestionMode,
  FriendSuggestionsQueryDto,
} from '../dto/friend-suggestions-query.dto';
import { UpdateNearbyLocationDto } from '../dto/update-nearby-location.dto';
import {
  FriendSuggestionFeedback,
  FriendSuggestionFeedbackAction,
} from '../entities/friend-suggestion-feedback.entity';
import { Friendship } from '../entities/friendship.entity';
import { FriendshipStatus } from '../enums/friendship-status.enum';
import {
  computeHaversineDistanceKm,
  computeSetJaccard,
  computeTextFieldSimilarity,
  extractSubLocationTokens,
  formatApproxDistanceLabel,
  getCanonicalProvinceLabel,
  resolveCitySlug,
  roundCoordinateForPrivacy,
} from '../utils/vn-location.util';

const MAX_CANDIDATE_POOL = 400;
const MAX_MUTUAL_CANDIDATE_RECALL = 150;
const MAX_NEARBY_CANDIDATE_RECALL = 150;
const MAX_MUTUAL_GRAPH_ROWS = 5000;
const MAX_BEHAVIOR_SIGNAL_ROWS = 2000;
const REFRESH_COOLDOWN_MS = 10_000;
const POST_TOPIC_WINDOW_DAYS = 60;
const INTERACTION_WINDOW_DAYS = 30;
const RECENT_ACTIVITY_DAYS = 14;
const MAX_REASONS_PER_SUGGESTION = 2;
const MAX_MUTUAL_PREVIEWS = 3;

export interface ModeWeights {
  geo: number;
  graph: number;
  profile: number;
  interest: number;
  social: number;
}

export const SUGGESTION_MODE_WEIGHTS: Record<
  FriendSuggestionMode,
  ModeWeights
> = {
  ALL: { geo: 0.25, graph: 0.3, profile: 0.18, interest: 0.17, social: 0.1 },
  NEARBY: {
    geo: 0.65,
    graph: 0.12,
    profile: 0.1,
    interest: 0.08,
    social: 0.05,
  },
  MUTUAL: {
    geo: 0.08,
    graph: 0.7,
    profile: 0.08,
    interest: 0.06,
    social: 0.08,
  },
  COMMON: {
    geo: 0.08,
    graph: 0.07,
    profile: 0.35,
    interest: 0.35,
    social: 0.15,
  },
};

const TOPIC_SHORT_LABELS: Record<PostTopic, string> = {
  STUDY: 'Học tập',
  TECH: 'Công nghệ',
  GAMING: 'Game',
  MUSIC: 'Âm nhạc',
  MOVIES: 'Phim ảnh',
  SPORTS: 'Thể thao',
  FOOD: 'Ẩm thực',
  TRAVEL: 'Du lịch',
  FASHION: 'Thời trang',
  PETS: 'Thú cưng',
  FEELINGS: 'Tâm sự',
  HUMOR: 'Hài hước',
  NEWS: 'Tin tức',
  CAREER: 'Sự nghiệp',
  FINANCE: 'Tài chính',
  HEALTH: 'Sức khỏe',
  FAMILY: 'Gia đình',
  ART: 'Nghệ thuật',
  BOOKS: 'Sách',
  EVENTS: 'Sự kiện',
};

export interface ViewerScoringProfile {
  id: string;
  location: string | null;
  hometown: string | null;
  workplace: string | null;
  education: string | null;
  geoCitySlug: string | null;
  geoLat: number | null;
  geoLng: number | null;
  isNearbyDiscoverable: boolean;
  orgTags: ReadonlySet<string>;
  topicVector: ReadonlyMap<string, number>;
  hashtags: ReadonlySet<string>;
}

export interface CandidateScoringProfile {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  location: string | null;
  hometown: string | null;
  workplace: string | null;
  education: string | null;
  isOnline: boolean;
  isRecentlyActive: boolean;
  geoCitySlug: string | null;
  geoLat: number | null;
  geoLng: number | null;
  isNearbyDiscoverable: boolean;
  orgTags: ReadonlySet<string>;
  topicVector: ReadonlyMap<string, number>;
  hashtags: ReadonlySet<string>;
  mutualFriendDegrees: number[];
  mutualFriendPreviews: MutualFriendPreviewDto[];
  sharedGroupCount: number;
  directInteractionCount: number;
  coCommentedPostCount: number;
}

interface RankedSuggestionsSnapshot {
  builtAt: number;
  items: FriendSuggestionItemDto[];
}

export interface GeoMatchResult {
  score: number;
  distanceKm: number | null;
  matchedCityLabel: string | null;
  isGpsMatch: boolean;
  isSubLocationMatch: boolean;
}

export interface ProfileMatchResult {
  score: number;
  matchedEducation: string | null;
  matchedWorkplace: string | null;
  matchedHometown: string | null;
  matchedOrgTags: string[];
}

export interface ScoredCandidateResult {
  item: FriendSuggestionItemDto;
  primaryReasonType: FriendSuggestionReasonType | 'FALLBACK';
  geoScore: number;
  graphScore: number;
  profileScore: number;
  interestScore: number;
  socialScore: number;
}

/**
 * Adamic-Adar chuẩn hóa về [0, 1]: bạn chung ít kết nối (nhóm bạn thân/lớp học)
 * mang trọng số cao hơn bạn chung là tài khoản có rất nhiều bạn bè.
 */
export function computeAdamicAdarScore(mutualFriendDegrees: number[]): number {
  if (mutualFriendDegrees.length === 0) return 0;
  let aa = 0;
  for (const degree of mutualFriendDegrees) {
    const safeDeg = Math.max(1, degree);
    aa += 1 / Math.log(2 + safeDeg);
  }
  return Math.min(1, 1 - Math.exp(-0.55 * aa));
}

/**
 * Chấm điểm địa lý xung quanh G(u, v) trong [0, 1] từ GPS làm tròn (~1 km)
 * kết hợp fallback chuẩn hóa 63 tỉnh/thành Việt Nam.
 */
export function computeGeoScore(params: {
  viewer: Pick<
    ViewerScoringProfile,
    | 'geoLat'
    | 'geoLng'
    | 'isNearbyDiscoverable'
    | 'geoCitySlug'
    | 'location'
    | 'hometown'
  >;
  candidate: Pick<
    CandidateScoringProfile,
    | 'geoLat'
    | 'geoLng'
    | 'isNearbyDiscoverable'
    | 'geoCitySlug'
    | 'location'
    | 'hometown'
  >;
  radiusKm: number;
}): GeoMatchResult {
  const { viewer, candidate, radiusKm } = params;
  const safeRadius = Math.max(5, radiusKm);

  let gpsScore = 0;
  let distanceKm: number | null = null;
  let isGpsMatch = false;

  if (
    viewer.isNearbyDiscoverable &&
    candidate.isNearbyDiscoverable &&
    typeof viewer.geoLat === 'number' &&
    typeof viewer.geoLng === 'number' &&
    typeof candidate.geoLat === 'number' &&
    typeof candidate.geoLng === 'number'
  ) {
    const dist = computeHaversineDistanceKm(
      viewer.geoLat,
      viewer.geoLng,
      candidate.geoLat,
      candidate.geoLng,
    );
    distanceKm = dist;
    if (dist <= safeRadius) {
      gpsScore = Math.exp(-dist / (safeRadius / 2));
      isGpsMatch = true;
    }
  }

  let textScore = 0;
  let matchedCityLabel: string | null = null;
  let isSubLocationMatch = false;

  const viewerCity = viewer.geoCitySlug ?? resolveCitySlug(viewer.location);
  const candidateCity =
    candidate.geoCitySlug ?? resolveCitySlug(candidate.location);

  if (viewerCity && candidateCity && viewerCity === candidateCity) {
    matchedCityLabel =
      getCanonicalProvinceLabel(viewerCity) ??
      candidate.location?.trim() ??
      viewer.location?.trim() ??
      null;

    const viewerSubTokens = extractSubLocationTokens(viewer.location);
    const candidateSubTokens = extractSubLocationTokens(candidate.location);
    const subJaccard = computeSetJaccard(viewerSubTokens, candidateSubTokens);
    if (subJaccard.overlap.length >= 2 && subJaccard.score >= 0.45) {
      textScore = 0.75;
      isSubLocationMatch = true;
    } else {
      textScore = 0.55;
    }
  } else {
    const viewerHomeCity = resolveCitySlug(viewer.hometown);
    const candidateHomeCity = resolveCitySlug(candidate.hometown);
    if (
      viewerHomeCity &&
      candidateHomeCity &&
      viewerHomeCity === candidateHomeCity
    ) {
      textScore = 0.3;
      matchedCityLabel =
        getCanonicalProvinceLabel(viewerHomeCity) ??
        candidate.hometown?.trim() ??
        null;
    }
  }

  return {
    score: Math.max(gpsScore, textScore),
    distanceKm: isGpsMatch ? distanceKm : null,
    matchedCityLabel,
    isGpsMatch,
    isSubLocationMatch,
  };
}

/**
 * Chấm điểm điểm chung hồ sơ P(u, v) trong [0, 1] từ education, workplace, hometown và orgTags (AI).
 */
export function computeProfileScore(
  viewer: Pick<
    ViewerScoringProfile,
    'education' | 'workplace' | 'hometown' | 'orgTags'
  >,
  candidate: Pick<
    CandidateScoringProfile,
    'education' | 'workplace' | 'hometown' | 'orgTags'
  >,
): ProfileMatchResult {
  let sum = 0;
  let matchedEducation: string | null = null;
  let matchedWorkplace: string | null = null;
  let matchedHometown: string | null = null;

  const eduSim = computeTextFieldSimilarity(
    viewer.education,
    candidate.education,
  );
  if (eduSim > 0) {
    sum += 0.5 * eduSim;
    matchedEducation =
      candidate.education?.trim() || viewer.education?.trim() || null;
  }

  const workSim = computeTextFieldSimilarity(
    viewer.workplace,
    candidate.workplace,
  );
  if (workSim > 0) {
    sum += 0.4 * workSim;
    matchedWorkplace =
      candidate.workplace?.trim() || viewer.workplace?.trim() || null;
  }

  const viewerHomeSlug = resolveCitySlug(viewer.hometown);
  const candidateHomeSlug = resolveCitySlug(candidate.hometown);
  const homeMatched =
    (viewerHomeSlug &&
      candidateHomeSlug &&
      viewerHomeSlug === candidateHomeSlug) ||
    computeTextFieldSimilarity(viewer.hometown, candidate.hometown) > 0;
  if (homeMatched) {
    sum += 0.25;
    matchedHometown =
      getCanonicalProvinceLabel(viewerHomeSlug) ??
      candidate.hometown?.trim() ??
      viewer.hometown?.trim() ??
      null;
  }

  const orgOverlap = computeSetJaccard(viewer.orgTags, candidate.orgTags);
  if (orgOverlap.overlap.length > 0) {
    sum += Math.min(0.35, 0.25 + 0.1 * (orgOverlap.overlap.length - 1));
  }

  return {
    score: Math.min(1, sum),
    matchedEducation,
    matchedWorkplace,
    matchedHometown,
    matchedOrgTags: orgOverlap.overlap,
  };
}

/**
 * Tính Cosine Similarity giữa 2 vector sở thích trên 20 chủ đề cố định POST_TOPICS.
 */
export function computeTopicCosineSimilarity(
  vecA: ReadonlyMap<string, number>,
  vecB: ReadonlyMap<string, number>,
): { score: number; sharedTopics: PostTopic[] } {
  if (vecA.size === 0 || vecB.size === 0) {
    return { score: 0, sharedTopics: [] };
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;
  const sharedPairs: Array<{ topic: PostTopic; weight: number }> = [];

  for (const [topic, weightA] of vecA.entries()) {
    if (weightA <= 0) continue;
    normA += weightA * weightA;
    const weightB = vecB.get(topic) ?? 0;
    if (weightB > 0) {
      dot += weightA * weightB;
      if (isPostTopic(topic)) {
        sharedPairs.push({ topic, weight: weightA * weightB });
      }
    }
  }

  for (const weightB of vecB.values()) {
    if (weightB > 0) {
      normB += weightB * weightB;
    }
  }

  if (dot <= 0 || normA <= 0 || normB <= 0) {
    return { score: 0, sharedTopics: [] };
  }

  const score = Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB)));
  sharedPairs.sort((a, b) => b.weight - a.weight);

  return {
    score,
    sharedTopics: sharedPairs.slice(0, 3).map((item) => item.topic),
  };
}

function buildMatchReasons(params: {
  mode: FriendSuggestionMode;
  geo: GeoMatchResult;
  profile: ProfileMatchResult;
  mutualCount: number;
  mutualPreviews: MutualFriendPreviewDto[];
  sharedTopics: PostTopic[];
  sharedHashtags: string[];
  sharedGroupCount: number;
  directInteractionCount: number;
  coCommentedPostCount: number;
}): {
  reasons: FriendSuggestionReasonDto[];
  primaryReasonType: FriendSuggestionReasonType | 'FALLBACK';
} {
  const candidates: Array<{
    priority: number;
    reason: FriendSuggestionReasonDto;
  }> = [];

  const {
    mode,
    geo,
    profile,
    mutualCount,
    mutualPreviews,
    sharedTopics,
    sharedHashtags,
    sharedGroupCount,
    directInteractionCount,
    coCommentedPostCount,
  } = params;

  const emittedSameLocation =
    !geo.isGpsMatch && Boolean(geo.matchedCityLabel && geo.score >= 0.5);

  if (geo.isGpsMatch && geo.distanceKm !== null) {
    candidates.push({
      priority: mode === 'NEARBY' ? 100 : 88,
      reason: {
        type: 'NEARBY_DISTANCE',
        label: formatApproxDistanceLabel(geo.distanceKm),
      },
    });
  } else if (emittedSameLocation && geo.matchedCityLabel) {
    candidates.push({
      priority: mode === 'NEARBY' ? 95 : 70,
      reason: {
        type: 'SAME_LOCATION',
        label: `Cùng sống tại ${geo.matchedCityLabel}`,
      },
    });
  }

  if (mutualCount > 0) {
    const firstPreview = mutualPreviews[0]?.fullName;
    const detail =
      firstPreview && mutualCount > 1
        ? `Gồm ${firstPreview} và ${mutualCount - 1} người khác`
        : firstPreview
          ? `Bạn chung: ${firstPreview}`
          : undefined;
    candidates.push({
      priority: mode === 'MUTUAL' ? 100 : 92,
      reason: {
        type: 'MUTUAL_FRIENDS',
        label: `${mutualCount} bạn chung`,
        ...(detail ? { detail } : {}),
      },
    });
  }

  if (profile.matchedEducation) {
    candidates.push({
      priority: mode === 'COMMON' ? 94 : 78,
      reason: {
        type: 'SAME_EDUCATION',
        label: `Cùng học tại ${profile.matchedEducation}`,
      },
    });
  }

  if (profile.matchedWorkplace) {
    candidates.push({
      priority: mode === 'COMMON' ? 90 : 74,
      reason: {
        type: 'SAME_WORKPLACE',
        label: `Cùng làm việc tại ${profile.matchedWorkplace}`,
      },
    });
  }

  if (sharedTopics.length > 0 || sharedHashtags.length > 0) {
    const topicLabels = sharedTopics
      .slice(0, 2)
      .map((topic) => TOPIC_SHORT_LABELS[topic] ?? POST_TOPICS[topic]);
    const label =
      topicLabels.length > 0
        ? `Cùng quan tâm ${topicLabels.join(', ')}`
        : `Cùng chia sẻ #${sharedHashtags[0]}`;
    candidates.push({
      priority: mode === 'COMMON' ? 88 : 68,
      reason: {
        type: 'SHARED_INTERESTS',
        label,
      },
    });
  }

  if (sharedGroupCount > 0) {
    candidates.push({
      priority: mode === 'COMMON' ? 86 : 72,
      reason: {
        type: 'SHARED_GROUP',
        label:
          sharedGroupCount > 1
            ? `Cùng tham gia ${sharedGroupCount} nhóm chat`
            : 'Cùng tham gia nhóm chat',
      },
    });
  }

  if (directInteractionCount > 0 || coCommentedPostCount > 0) {
    candidates.push({
      priority: mode === 'COMMON' ? 82 : 64,
      reason: {
        type: 'RECENT_INTERACTION',
        label: 'Từng tương tác bài viết cùng nhau',
      },
    });
  }

  if (
    profile.matchedHometown &&
    !(emittedSameLocation && geo.matchedCityLabel === profile.matchedHometown)
  ) {
    candidates.push({
      priority: mode === 'COMMON' ? 76 : 58,
      reason: {
        type: 'SAME_HOMETOWN',
        label: `Cùng quê ${profile.matchedHometown}`,
      },
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  const picked = candidates.slice(0, MAX_REASONS_PER_SUGGESTION);

  return {
    reasons: picked.map((entry) => entry.reason),
    primaryReasonType: picked[0]?.reason.type ?? 'FALLBACK',
  };
}

/**
 * Chấm điểm tổng hợp một ứng viên gợi ý kết bạn theo công thức đa tín hiệu.
 */
export function scoreFriendSuggestionCandidate(params: {
  viewer: ViewerScoringProfile;
  candidate: CandidateScoringProfile;
  mode: FriendSuggestionMode;
  radiusKm: number;
}): ScoredCandidateResult {
  const { viewer, candidate, mode, radiusKm } = params;
  const weights = SUGGESTION_MODE_WEIGHTS[mode];

  const geo = computeGeoScore({ viewer, candidate, radiusKm });
  const graphScore = computeAdamicAdarScore(candidate.mutualFriendDegrees);
  const profile = computeProfileScore(viewer, candidate);
  const topicSim = computeTopicCosineSimilarity(
    viewer.topicVector,
    candidate.topicVector,
  );
  const hashtagSim = computeSetJaccard(viewer.hashtags, candidate.hashtags);
  const interestScore = Math.min(
    1,
    0.75 * topicSim.score + 0.25 * hashtagSim.score,
  );

  let socialScore = 0;
  if (candidate.sharedGroupCount > 0) socialScore += 0.6;
  if (candidate.directInteractionCount > 0) socialScore += 0.4;
  if (candidate.coCommentedPostCount > 0) socialScore += 0.25;
  socialScore = Math.min(1, socialScore);

  let activityFactor = 0.85;
  if (candidate.isOnline) {
    activityFactor = candidate.isRecentlyActive ? 1.15 : 1.1;
  } else if (candidate.isRecentlyActive) {
    activityFactor = 1.0;
  }

  const rawScore =
    (weights.geo * geo.score +
      weights.graph * graphScore +
      weights.profile * profile.score +
      weights.interest * interestScore +
      weights.social * socialScore) *
    activityFactor;

  const matchScore = Math.round(rawScore * 1000) / 1000;
  const { reasons, primaryReasonType } = buildMatchReasons({
    mode,
    geo,
    profile,
    mutualCount: candidate.mutualFriendDegrees.length,
    mutualPreviews: candidate.mutualFriendPreviews,
    sharedTopics: topicSim.sharedTopics,
    sharedHashtags: hashtagSim.overlap,
    sharedGroupCount: candidate.sharedGroupCount,
    directInteractionCount: candidate.directInteractionCount,
    coCommentedPostCount: candidate.coCommentedPostCount,
  });

  const item: FriendSuggestionItemDto = {
    id: candidate.id,
    fullName: candidate.fullName,
    avatarUrl: candidate.avatarUrl,
    workplace: candidate.workplace,
    location: candidate.location,
    education: candidate.education,
    hometown: candidate.hometown,
    friendshipStatus: 'NONE',
    mutualFriendsCount: candidate.mutualFriendDegrees.length,
    isOnline: candidate.isOnline,
    distanceKm:
      geo.distanceKm !== null ? Math.max(1, Math.round(geo.distanceKm)) : null,
    matchScore,
    reasons,
    sharedTopics: topicSim.sharedTopics,
    mutualFriendPreviews: candidate.mutualFriendPreviews.slice(
      0,
      MAX_MUTUAL_PREVIEWS,
    ),
  };

  return {
    item,
    primaryReasonType,
    geoScore: geo.score,
    graphScore,
    profileScore: profile.score,
    interestScore,
    socialScore,
  };
}

/**
 * Đa dạng hóa danh sách ở chế độ ALL: không để quá 3 thẻ liên tiếp có cùng 1 lý do chính
 * khi phía sau còn ứng viên điểm tương đương thuộc nhóm lý do khác.
 */
export function rerankWithDiversity(
  scored: ScoredCandidateResult[],
  mode: FriendSuggestionMode,
  maxConsecutiveSameReason = 3,
): ScoredCandidateResult[] {
  if (mode !== 'ALL' || scored.length <= maxConsecutiveSameReason) {
    return scored;
  }

  const remaining = [...scored];
  const result: ScoredCandidateResult[] = [];
  let streakType: string | null = null;
  let streakCount = 0;

  while (remaining.length > 0) {
    let pickIndex = 0;
    if (streakType !== null && streakCount >= maxConsecutiveSameReason) {
      const topScore = remaining[0].item.matchScore;
      const altIndex = remaining.findIndex(
        (entry, idx) =>
          idx > 0 &&
          entry.primaryReasonType !== streakType &&
          entry.item.matchScore >= topScore * 0.65,
      );
      if (altIndex !== -1) {
        pickIndex = altIndex;
      }
    }

    const [picked] = remaining.splice(pickIndex, 1);
    result.push(picked);

    if (picked.primaryReasonType === streakType) {
      streakCount += 1;
    } else {
      streakType = picked.primaryReasonType;
      streakCount = 1;
    }
  }

  return result;
}

@Injectable()
export class FriendSuggestionRankingService {
  private readonly logger = new Logger(FriendSuggestionRankingService.name);

  constructor(
    @InjectRepository(Friendship)
    private readonly friendshipRepository: Repository<Friendship>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @Optional()
    @InjectRepository(FriendSuggestionFeedback)
    private readonly feedbackRepository?: Repository<FriendSuggestionFeedback>,
    @Optional()
    @InjectRepository(Post)
    private readonly postRepository?: Repository<Post>,
    @Optional()
    @InjectRepository(PostReaction)
    private readonly postReactionRepository?: Repository<PostReaction>,
    @Optional()
    @InjectRepository(PostComment)
    private readonly postCommentRepository?: Repository<PostComment>,
    @Optional()
    @InjectRepository(PostShare)
    private readonly postShareRepository?: Repository<PostShare>,
    @Optional()
    @InjectRepository(PostHashtag)
    private readonly postHashtagRepository?: Repository<PostHashtag>,
    @Optional()
    @InjectRepository(ConversationMember)
    private readonly conversationMemberRepository?: Repository<ConversationMember>,
    @Optional()
    private readonly redisService?: RedisService,
    @Optional()
    private readonly configService?: ConfigService,
    @Optional()
    private readonly userBlocksService?: UserBlocksService,
  ) {}

  private get defaultRadiusKm(): number {
    return (
      this.configService?.get<number>(
        'friendSuggestions.defaultRadiusKm',
        25,
      ) ?? 25
    );
  }

  private get dismissDays(): number {
    return (
      this.configService?.get<number>('friendSuggestions.dismissDays', 30) ?? 30
    );
  }

  async invalidateCacheForUsers(userIds: string[]): Promise<void> {
    if (!this.redisService || userIds.length === 0) return;
    const unique = [...new Set(userIds.filter(Boolean))];
    const marker = String(Date.now());
    await Promise.all(
      unique.map((uid) =>
        this.redisService!.set(
          REDIS_KEYS.friendSuggestionsInvalidatedAt(uid),
          marker,
          REDIS_TTL.FRIEND_SUGGESTIONS_INVALIDATION_SECONDS,
        ),
      ),
    );
  }

  async updateNearbyLocation(
    userId: string,
    dto: UpdateNearbyLocationDto,
  ): Promise<{ isNearbyDiscoverable: boolean; updatedAt: string }> {
    const user = await this.userRepository.findOne({
      where: { id: userId, isActive: true },
      select: ['id', 'location', 'geoCitySlug'],
    });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng hiện tại');
    }

    const enabled = dto.enabled ?? true;
    const now = new Date();
    const roundedLat = roundCoordinateForPrivacy(dto.latitude);
    const roundedLng = roundCoordinateForPrivacy(dto.longitude);

    await this.userRepository.update(userId, {
      geoLat: roundedLat,
      geoLng: roundedLng,
      geoUpdatedAt: now,
      isNearbyDiscoverable: enabled,
      geoCitySlug: user.geoCitySlug ?? resolveCitySlug(user.location),
    });

    await this.invalidateCacheForUsers([userId]);

    return {
      isNearbyDiscoverable: enabled,
      updatedAt: now.toISOString(),
    };
  }

  async clearNearbyLocation(
    userId: string,
  ): Promise<{ isNearbyDiscoverable: boolean }> {
    await this.userRepository.update(userId, {
      geoLat: null,
      geoLng: null,
      geoUpdatedAt: null,
      isNearbyDiscoverable: false,
    });
    await this.invalidateCacheForUsers([userId]);
    return { isNearbyDiscoverable: false };
  }

  async dismissSuggestion(
    userId: string,
    targetUserId: string,
  ): Promise<{ dismissed: boolean }> {
    if (userId === targetUserId) {
      throw new BadRequestException('Không thể gỡ gợi ý của chính bạn');
    }
    const targetUser = await this.userRepository.findOne({
      where: { id: targetUserId, isActive: true },
      select: ['id'],
    });
    if (!targetUser) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
    if (!this.feedbackRepository) {
      return { dismissed: true };
    }

    const expiresAt = new Date(Date.now() + this.dismissDays * 24 * 3_600_000);
    await this.feedbackRepository.upsert(
      {
        userId,
        targetUserId,
        action: FriendSuggestionFeedbackAction.DISMISSED,
        expiresAt,
      },
      ['userId', 'targetUserId'],
    );

    await this.invalidateCacheForUsers([userId]);
    return { dismissed: true };
  }

  async restoreDismissedSuggestion(
    userId: string,
    targetUserId: string,
  ): Promise<{ restored: boolean }> {
    if (this.feedbackRepository) {
      await this.feedbackRepository.delete({ userId, targetUserId });
    }
    await this.invalidateCacheForUsers([userId]);
    return { restored: true };
  }

  async getSuggestions(
    viewerId: string,
    query: FriendSuggestionsQueryDto = {},
  ): Promise<FriendSuggestionsPageDto> {
    const mode: FriendSuggestionMode = query.mode ?? 'ALL';
    const radiusKm = query.radiusKm ?? this.defaultRadiusKm;
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(24, Math.max(1, query.limit ?? 12));
    const forceRefresh = Boolean(query.refresh);

    const viewer = await this.loadViewerWithGeo(viewerId);
    if (!viewer) {
      return {
        items: [],
        meta: new PaginationMetaDto(page, limit, 0),
        viewerContext: {
          hasNearbyLocation: false,
          isNearbyDiscoverable: false,
          locationLabel: null,
          geoCitySlug: null,
          radiusKm,
          geoUpdatedAt: null,
        },
      };
    }

    const viewerCitySlug =
      viewer.geoCitySlug ?? resolveCitySlug(viewer.location);
    const viewerContext: FriendSuggestionsViewerContextDto = {
      hasNearbyLocation:
        typeof viewer.geoLat === 'number' && typeof viewer.geoLng === 'number',
      isNearbyDiscoverable: Boolean(viewer.isNearbyDiscoverable),
      locationLabel:
        viewer.location?.trim() || getCanonicalProvinceLabel(viewerCitySlug),
      geoCitySlug: viewerCitySlug,
      radiusKm,
      geoUpdatedAt: viewer.geoUpdatedAt
        ? viewer.geoUpdatedAt.toISOString()
        : null,
    };

    const cacheKey = REDIS_KEYS.friendSuggestionsSnapshot(
      viewerId,
      mode,
      radiusKm,
    );

    let allRankedItems: FriendSuggestionItemDto[] | null = null;
    if (this.redisService) {
      const snapshot = await this.readValidSnapshot(viewerId, cacheKey);
      if (snapshot) {
        const isWithinRefreshCooldown =
          Date.now() - snapshot.builtAt < REFRESH_COOLDOWN_MS;
        if (!forceRefresh || isWithinRefreshCooldown) {
          allRankedItems = snapshot.items;
        }
      }
    }

    if (!allRankedItems) {
      allRankedItems = await this.computeRankedSuggestions(
        viewer,
        mode,
        radiusKm,
      );
      if (this.redisService) {
        const snapshot: RankedSuggestionsSnapshot = {
          builtAt: Date.now(),
          items: allRankedItems,
        };
        await this.redisService.set(
          cacheKey,
          JSON.stringify(snapshot),
          REDIS_TTL.FRIEND_SUGGESTIONS_SNAPSHOT_SECONDS,
        );
      }
    }

    const start = (page - 1) * limit;
    const pageItems = allRankedItems.slice(start, start + limit);

    return {
      items: pageItems,
      meta: new PaginationMetaDto(page, limit, allRankedItems.length),
      viewerContext,
    };
  }

  private async readValidSnapshot(
    viewerId: string,
    cacheKey: string,
  ): Promise<RankedSuggestionsSnapshot | null> {
    if (!this.redisService) return null;
    try {
      const [rawSnapshot, rawInvalidatedAt] = await Promise.all([
        this.redisService.get(cacheKey),
        this.redisService.get(
          REDIS_KEYS.friendSuggestionsInvalidatedAt(viewerId),
        ),
      ]);
      if (!rawSnapshot) return null;
      const parsed = JSON.parse(rawSnapshot) as RankedSuggestionsSnapshot;
      if (!Array.isArray(parsed?.items)) return null;
      const invalidatedAt = rawInvalidatedAt ? Number(rawInvalidatedAt) : 0;
      if (invalidatedAt > 0 && (parsed.builtAt ?? 0) <= invalidatedAt) {
        return null;
      }
      return {
        builtAt: typeof parsed.builtAt === 'number' ? parsed.builtAt : 0,
        items: parsed.items,
      };
    } catch (error) {
      this.logger.warn(
        `Không thể đọc snapshot gợi ý bạn bè từ Redis: ${(error as Error).message}`,
      );
      return null;
    }
  }

  private async loadViewerWithGeo(userId: string): Promise<User | null> {
    return this.userRepository
      .createQueryBuilder('u')
      .select([
        'u.id',
        'u.location',
        'u.hometown',
        'u.workplace',
        'u.education',
        'u.geoCitySlug',
        'u.geoUpdatedAt',
        'u.isNearbyDiscoverable',
        'u.profileInterestTopics',
        'u.profileOrgTags',
      ])
      .addSelect(['u.geoLat', 'u.geoLng'])
      .where('u.id = :userId', { userId })
      .andWhere('u.isActive = true')
      .getOne();
  }

  private async computeRankedSuggestions(
    viewer: User,
    mode: FriendSuggestionMode,
    radiusKm: number,
  ): Promise<FriendSuggestionItemDto[]> {
    const viewerId = viewer.id;
    const now = new Date();

    const [currentRelationships, dismissedRows, blockedRelationIds] =
      await Promise.all([
        this.friendshipRepository
          .createQueryBuilder('friendship')
          .where(
            '(friendship.userId = :viewerId OR friendship.friendId = :viewerId)',
            { viewerId },
          )
          .getMany(),
        this.feedbackRepository
          ? this.feedbackRepository.find({
              where: {
                userId: viewerId,
                expiresAt: MoreThan(now),
              },
              select: ['targetUserId'],
            })
          : Promise.resolve([]),
        this.userBlocksService
          ? this.userBlocksService.getAllBlockedRelationUserIds(viewerId)
          : Promise.resolve<string[]>([]),
      ]);

    const blockedSet = new Set<string>(blockedRelationIds);
    const excludedUserIds = new Set<string>([viewerId, ...blockedRelationIds]);
    const acceptedFriendIds = new Set<string>();

    for (const rel of currentRelationships) {
      const otherId = rel.userId === viewerId ? rel.friendId : rel.userId;
      excludedUserIds.add(otherId);
      if (
        rel.status === FriendshipStatus.ACCEPTED &&
        !blockedSet.has(otherId)
      ) {
        acceptedFriendIds.add(otherId);
      }
    }
    for (const row of dismissedRows) {
      excludedUserIds.add(row.targetUserId);
    }

    // 1. Đồ thị bạn chung 2-hop + bậc của từng bạn chung (Adamic-Adar)
    const { mutualFriendIdsByCandidate, friendDegreeMap, friendPreviewById } =
      await this.loadMutualGraphSignals(
        viewerId,
        acceptedFriendIds,
        excludedUserIds,
      );

    // 2. Nạp tập ứng viên hợp lệ ưu tiên bạn chung 2-hop, người quanh đây, sau đó mới bù theo hoạt động gần đây
    const candidates = await this.loadCandidatePool(
      viewer,
      excludedUserIds,
      mutualFriendIdsByCandidate,
    );
    if (candidates.length === 0) {
      return [];
    }

    const candidateIds = candidates.map((user) => user.id);
    const allInvolvedIds = [viewerId, ...candidateIds];

    // 3. Nạp tín hiệu sở thích (Post.topics, tương tác 30 ngày, hashtags) + nhóm chat + tương tác ẩn
    const [behaviorSignals, sharedGroupsByCandidate] = await Promise.all([
      this.loadBehaviorAndInterestSignals(viewerId, allInvolvedIds),
      this.loadSharedGroupCounts(viewerId, candidateIds),
    ]);

    // Ghép sở thích hồ sơ AI (`profileInterestTopics`) vào vector sở thích chủ đề
    const mergeProfileTopics = (
      userId: string,
      profileTopics?: string[] | null,
    ): Map<string, number> => {
      const map = new Map<string, number>(
        behaviorSignals.topicVectors.get(userId) ?? [],
      );
      if (Array.isArray(profileTopics)) {
        for (const topic of profileTopics) {
          if (isPostTopic(topic)) {
            map.set(topic, (map.get(topic) ?? 0) + 1.5);
          }
        }
      }
      return map;
    };

    const viewerProfile: ViewerScoringProfile = {
      id: viewerId,
      location: viewer.location ?? null,
      hometown: viewer.hometown ?? null,
      workplace: viewer.workplace ?? null,
      education: viewer.education ?? null,
      geoCitySlug: viewer.geoCitySlug ?? resolveCitySlug(viewer.location),
      geoLat: typeof viewer.geoLat === 'number' ? viewer.geoLat : null,
      geoLng: typeof viewer.geoLng === 'number' ? viewer.geoLng : null,
      isNearbyDiscoverable: Boolean(viewer.isNearbyDiscoverable),
      orgTags: new Set(viewer.profileOrgTags ?? []),
      topicVector: mergeProfileTopics(viewerId, viewer.profileInterestTopics),
      hashtags: behaviorSignals.hashtagsByUser.get(viewerId) ?? new Set(),
    };

    const scoredCandidates: ScoredCandidateResult[] = [];
    for (const candidate of candidates) {
      const mutualIds = mutualFriendIdsByCandidate.get(candidate.id) ?? [];
      const mutualDegrees = mutualIds.map(
        (fid) => friendDegreeMap.get(fid) ?? 1,
      );
      const mutualPreviews: MutualFriendPreviewDto[] = [];
      for (const fid of mutualIds) {
        const preview = friendPreviewById.get(fid);
        if (preview) {
          mutualPreviews.push(preview);
          if (mutualPreviews.length >= MAX_MUTUAL_PREVIEWS) break;
        }
      }

      const candidateProfile: CandidateScoringProfile = {
        id: candidate.id,
        fullName: candidate.fullName,
        avatarUrl: candidate.avatarUrl ?? null,
        location: candidate.location ?? null,
        hometown: candidate.hometown ?? null,
        workplace: candidate.workplace ?? null,
        education: candidate.education ?? null,
        isOnline: Boolean(candidate.isOnline),
        isRecentlyActive: behaviorSignals.recentlyActiveUsers.has(candidate.id),
        geoCitySlug:
          candidate.geoCitySlug ?? resolveCitySlug(candidate.location),
        geoLat: typeof candidate.geoLat === 'number' ? candidate.geoLat : null,
        geoLng: typeof candidate.geoLng === 'number' ? candidate.geoLng : null,
        isNearbyDiscoverable: Boolean(candidate.isNearbyDiscoverable),
        orgTags: new Set(candidate.profileOrgTags ?? []),
        topicVector: mergeProfileTopics(
          candidate.id,
          candidate.profileInterestTopics,
        ),
        hashtags: behaviorSignals.hashtagsByUser.get(candidate.id) ?? new Set(),
        mutualFriendDegrees: mutualDegrees,
        mutualFriendPreviews: mutualPreviews,
        sharedGroupCount: sharedGroupsByCandidate.get(candidate.id) ?? 0,
        directInteractionCount:
          behaviorSignals.directInteractionsWithViewer.get(candidate.id) ?? 0,
        coCommentedPostCount:
          behaviorSignals.coCommentedPostsWithViewer.get(candidate.id) ?? 0,
      };

      const scored = scoreFriendSuggestionCandidate({
        viewer: viewerProfile,
        candidate: candidateProfile,
        mode,
        radiusKm,
      });

      if (this.matchesModeFilter(scored, mode)) {
        scoredCandidates.push(scored);
      }
    }

    scoredCandidates.sort((a, b) => {
      if (b.item.matchScore !== a.item.matchScore) {
        return b.item.matchScore - a.item.matchScore;
      }
      if (mode === 'NEARBY') {
        const distA = a.item.distanceKm ?? Number.POSITIVE_INFINITY;
        const distB = b.item.distanceKm ?? Number.POSITIVE_INFINITY;
        if (distA !== distB) return distA - distB;
      }
      if (b.item.mutualFriendsCount !== a.item.mutualFriendsCount) {
        return b.item.mutualFriendsCount - a.item.mutualFriendsCount;
      }
      if (Number(b.item.isOnline) !== Number(a.item.isOnline)) {
        return Number(b.item.isOnline) - Number(a.item.isOnline);
      }
      return a.item.fullName.localeCompare(b.item.fullName, 'vi');
    });

    const diversified = rerankWithDiversity(scoredCandidates, mode);
    return diversified.map((entry) => entry.item);
  }

  private matchesModeFilter(
    scored: ScoredCandidateResult,
    mode: FriendSuggestionMode,
  ): boolean {
    if (mode === 'NEARBY') {
      return scored.geoScore >= 0.5;
    }
    if (mode === 'MUTUAL') {
      return scored.item.mutualFriendsCount > 0;
    }
    if (mode === 'COMMON') {
      return (
        scored.profileScore > 0 ||
        scored.interestScore > 0 ||
        scored.socialScore > 0
      );
    }
    return true;
  }

  private async loadMutualGraphSignals(
    viewerId: string,
    acceptedFriendIds: ReadonlySet<string>,
    excludedUserIds: ReadonlySet<string>,
  ): Promise<{
    mutualFriendIdsByCandidate: Map<string, string[]>;
    friendDegreeMap: Map<string, number>;
    friendPreviewById: Map<string, MutualFriendPreviewDto>;
  }> {
    const mutualFriendIdsByCandidate = new Map<string, string[]>();
    const friendDegreeMap = new Map<string, number>();
    const friendPreviewById = new Map<string, MutualFriendPreviewDto>();

    if (acceptedFriendIds.size === 0) {
      return { mutualFriendIdsByCandidate, friendDegreeMap, friendPreviewById };
    }

    const friendIds = [...acceptedFriendIds];
    const [friendRelationships, friendUsers] = await Promise.all([
      this.friendshipRepository
        .createQueryBuilder('f')
        .select(['f.userId', 'f.friendId'])
        .where('f.status = :status', { status: FriendshipStatus.ACCEPTED })
        .andWhere(
          '(f.userId IN (:...friendIds) OR f.friendId IN (:...friendIds))',
          {
            friendIds,
          },
        )
        .take(MAX_MUTUAL_GRAPH_ROWS)
        .getMany(),
      this.userRepository.find({
        where: { id: In(friendIds), isActive: true },
        select: ['id', 'fullName', 'avatarUrl'],
      }),
    ]);

    for (const user of friendUsers) {
      friendPreviewById.set(user.id, {
        id: user.id,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl ?? null,
      });
    }

    const candidateSetByMutual = new Map<string, Set<string>>();
    for (const rel of friendRelationships) {
      const userIsFriend = acceptedFriendIds.has(rel.userId);
      const friendIsFriend = acceptedFriendIds.has(rel.friendId);

      if (userIsFriend) {
        friendDegreeMap.set(
          rel.userId,
          (friendDegreeMap.get(rel.userId) ?? 0) + 1,
        );
      }
      if (friendIsFriend) {
        friendDegreeMap.set(
          rel.friendId,
          (friendDegreeMap.get(rel.friendId) ?? 0) + 1,
        );
      }

      if (userIsFriend && !friendIsFriend) {
        const candidateId = rel.friendId;
        if (candidateId !== viewerId && !excludedUserIds.has(candidateId)) {
          const set =
            candidateSetByMutual.get(candidateId) ?? new Set<string>();
          set.add(rel.userId);
          candidateSetByMutual.set(candidateId, set);
        }
      } else if (friendIsFriend && !userIsFriend) {
        const candidateId = rel.userId;
        if (candidateId !== viewerId && !excludedUserIds.has(candidateId)) {
          const set =
            candidateSetByMutual.get(candidateId) ?? new Set<string>();
          set.add(rel.friendId);
          candidateSetByMutual.set(candidateId, set);
        }
      }
    }

    for (const [candidateId, mutualSet] of candidateSetByMutual.entries()) {
      mutualFriendIdsByCandidate.set(candidateId, [...mutualSet]);
    }

    return { mutualFriendIdsByCandidate, friendDegreeMap, friendPreviewById };
  }

  private createCandidateBaseQuery(excludedIds: ReadonlySet<string>) {
    const qb = this.userRepository
      .createQueryBuilder('u')
      .select([
        'u.id',
        'u.fullName',
        'u.avatarUrl',
        'u.location',
        'u.hometown',
        'u.workplace',
        'u.education',
        'u.isOnline',
        'u.geoCitySlug',
        'u.isNearbyDiscoverable',
        'u.profileInterestTopics',
        'u.profileOrgTags',
        'u.updatedAt',
      ])
      .addSelect(['u.geoLat', 'u.geoLng'])
      .where('u.isActive = true')
      .andWhere('u.role = :clientRole', { clientRole: UserRole.CLIENT });

    if (excludedIds.size > 0) {
      qb.andWhere('u.id NOT IN (:...excludedList)', {
        excludedList: [...excludedIds],
      });
    }

    return qb;
  }

  private async loadCandidatePool(
    viewer: User,
    excludedUserIds: ReadonlySet<string>,
    mutualFriendIdsByCandidate: ReadonlyMap<string, string[]>,
  ): Promise<User[]> {
    const picked = new Map<string, User>();
    const skipIds = new Set<string>(excludedUserIds);

    const addPicked = (users: User[]) => {
      for (const user of users) {
        if (picked.size >= MAX_CANDIDATE_POOL) break;
        if (!picked.has(user.id) && !skipIds.has(user.id)) {
          picked.set(user.id, user);
          skipIds.add(user.id);
        }
      }
    };

    // 1. Ưu tiên ứng viên có bạn chung 2-hop (tối đa 150)
    const mutualCandidateIds = [...mutualFriendIdsByCandidate.entries()]
      .filter(([id]) => !skipIds.has(id))
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, MAX_MUTUAL_CANDIDATE_RECALL)
      .map(([id]) => id);

    if (mutualCandidateIds.length > 0) {
      const mutualUsers = await this.createCandidateBaseQuery(skipIds)
        .andWhere('u.id IN (:...mutualCandidateIds)', { mutualCandidateIds })
        .take(MAX_MUTUAL_CANDIDATE_RECALL)
        .getMany();
      addPicked(mutualUsers);
    }

    // 2. Ưu tiên ứng viên cùng tỉnh/thành hoặc đang bật tìm quanh đây (tối đa 150)
    const viewerCitySlug =
      viewer.geoCitySlug ?? resolveCitySlug(viewer.location);
    const hasViewerNearby = Boolean(viewer.isNearbyDiscoverable);
    if (
      picked.size < MAX_CANDIDATE_POOL &&
      (viewerCitySlug || hasViewerNearby)
    ) {
      const nearbyRemaining = Math.min(
        MAX_NEARBY_CANDIDATE_RECALL,
        MAX_CANDIDATE_POOL - picked.size,
      );
      const nearbyQb = this.createCandidateBaseQuery(skipIds);
      if (viewerCitySlug && hasViewerNearby) {
        nearbyQb.andWhere(
          '(u.geoCitySlug = :viewerCitySlug OR u.isNearbyDiscoverable = true)',
          { viewerCitySlug },
        );
      } else if (viewerCitySlug) {
        nearbyQb.andWhere('u.geoCitySlug = :viewerCitySlug', {
          viewerCitySlug,
        });
      } else {
        nearbyQb.andWhere('u.isNearbyDiscoverable = true');
      }
      const nearbyUsers = await nearbyQb
        .orderBy('u.isOnline', 'DESC')
        .addOrderBy('u.updatedAt', 'DESC')
        .take(nearbyRemaining)
        .getMany();
      addPicked(nearbyUsers);
    }

    // 3. Bù phần còn lại tới MAX_CANDIDATE_POOL bằng người đang online / cập nhật gần đây
    if (picked.size < MAX_CANDIDATE_POOL) {
      const fillUsers = await this.createCandidateBaseQuery(skipIds)
        .orderBy('u.isOnline', 'DESC')
        .addOrderBy('u.updatedAt', 'DESC')
        .take(MAX_CANDIDATE_POOL - picked.size)
        .getMany();
      addPicked(fillUsers);
    }

    return [...picked.values()];
  }

  private async loadBehaviorAndInterestSignals(
    viewerId: string,
    involvedUserIds: string[],
  ): Promise<{
    topicVectors: Map<string, Map<string, number>>;
    hashtagsByUser: Map<string, Set<string>>;
    recentlyActiveUsers: Set<string>;
    directInteractionsWithViewer: Map<string, number>;
    coCommentedPostsWithViewer: Map<string, number>;
  }> {
    const topicVectors = new Map<string, Map<string, number>>();
    const hashtagsByUser = new Map<string, Set<string>>();
    const recentlyActiveUsers = new Set<string>();
    const directInteractionsWithViewer = new Map<string, number>();
    const coCommentedPostsWithViewer = new Map<string, number>();

    if (involvedUserIds.length === 0) {
      return {
        topicVectors,
        hashtagsByUser,
        recentlyActiveUsers,
        directInteractionsWithViewer,
        coCommentedPostsWithViewer,
      };
    }

    const addTopicWeight = (
      userId: string,
      topics: string[] | null | undefined,
      weight: number,
    ) => {
      if (!topics || topics.length === 0) return;
      const vec = topicVectors.get(userId) ?? new Map<string, number>();
      for (const topic of topics) {
        if (isPostTopic(topic)) {
          vec.set(topic, (vec.get(topic) ?? 0) + weight);
        }
      }
      topicVectors.set(userId, vec);
    };

    const topicSince = new Date(
      Date.now() - POST_TOPIC_WINDOW_DAYS * 24 * 3_600_000,
    );
    const interactionSince = new Date(
      Date.now() - INTERACTION_WINDOW_DAYS * 24 * 3_600_000,
    );
    const recentSince = new Date(
      Date.now() - RECENT_ACTIVITY_DAYS * 24 * 3_600_000,
    );

    const [posts, reactions, comments, shares, postHashtagRows] =
      await Promise.all([
        this.postRepository
          ? this.postRepository
              .createQueryBuilder('p')
              .select(['p.id', 'p.authorId', 'p.topics', 'p.createdAt'])
              .where('p.authorId IN (:...involvedUserIds)', { involvedUserIds })
              .andWhere('p.groupId IS NULL')
              .andWhere('p.visibility = :pub', { pub: PostVisibility.PUBLIC })
              .andWhere('p.moderationStatus = :active', {
                active: PostModerationStatus.ACTIVE,
              })
              .andWhere('p.createdAt >= :topicSince', { topicSince })
              .orderBy('p.createdAt', 'DESC')
              .take(MAX_BEHAVIOR_SIGNAL_ROWS)
              .getMany()
          : Promise.resolve([]),
        this.postReactionRepository
          ? this.postReactionRepository
              .createQueryBuilder('r')
              .innerJoin('r.post', 'p')
              .select('r.userId', 'userId')
              .addSelect('p.authorId', 'postAuthorId')
              .addSelect('p.topics', 'postTopics')
              .addSelect('r.createdAt', 'createdAt')
              .where('r.userId IN (:...involvedUserIds)', { involvedUserIds })
              .andWhere('p.groupId IS NULL')
              .andWhere('p.visibility = :pub', { pub: PostVisibility.PUBLIC })
              .andWhere('p.moderationStatus = :active', {
                active: PostModerationStatus.ACTIVE,
              })
              .andWhere('r.createdAt >= :interactionSince', {
                interactionSince,
              })
              .orderBy('r.createdAt', 'DESC')
              .limit(MAX_BEHAVIOR_SIGNAL_ROWS)
              .getRawMany<{
                userId: string;
                postAuthorId: string;
                postTopics: string[] | null;
                createdAt: Date | string;
              }>()
          : Promise.resolve([]),
        this.postCommentRepository
          ? this.postCommentRepository
              .createQueryBuilder('c')
              .innerJoin('c.post', 'p')
              .select('c.authorId', 'userId')
              .addSelect('c.postId', 'postId')
              .addSelect('p.authorId', 'postAuthorId')
              .addSelect('p.topics', 'postTopics')
              .addSelect('c.createdAt', 'createdAt')
              .where('c.authorId IN (:...involvedUserIds)', { involvedUserIds })
              .andWhere('p.groupId IS NULL')
              .andWhere('p.visibility = :pub', { pub: PostVisibility.PUBLIC })
              .andWhere('p.moderationStatus = :active', {
                active: PostModerationStatus.ACTIVE,
              })
              .andWhere('c.createdAt >= :interactionSince', {
                interactionSince,
              })
              .orderBy('c.createdAt', 'DESC')
              .limit(MAX_BEHAVIOR_SIGNAL_ROWS)
              .getRawMany<{
                userId: string;
                postId: string;
                postAuthorId: string;
                postTopics: string[] | null;
                createdAt: Date | string;
              }>()
          : Promise.resolve([]),
        this.postShareRepository
          ? this.postShareRepository
              .createQueryBuilder('s')
              .innerJoin('s.post', 'p')
              .select('s.userId', 'userId')
              .addSelect('p.topics', 'postTopics')
              .addSelect('s.createdAt', 'createdAt')
              .where('s.userId IN (:...involvedUserIds)', { involvedUserIds })
              .andWhere('p.groupId IS NULL')
              .andWhere('p.visibility = :pub', { pub: PostVisibility.PUBLIC })
              .andWhere('p.moderationStatus = :active', {
                active: PostModerationStatus.ACTIVE,
              })
              .andWhere('s.createdAt >= :interactionSince', {
                interactionSince,
              })
              .orderBy('s.createdAt', 'DESC')
              .limit(MAX_BEHAVIOR_SIGNAL_ROWS)
              .getRawMany<{
                userId: string;
                postTopics: string[] | null;
                createdAt: Date | string;
              }>()
          : Promise.resolve([]),
        this.postHashtagRepository
          ? this.postHashtagRepository
              .createQueryBuilder('ph')
              .innerJoin('ph.post', 'p')
              .innerJoin('ph.hashtag', 'h')
              .select('p.authorId', 'userId')
              .addSelect('h.slug', 'slug')
              .where('p.authorId IN (:...involvedUserIds)', { involvedUserIds })
              .andWhere('p.groupId IS NULL')
              .andWhere('p.visibility = :pub', { pub: PostVisibility.PUBLIC })
              .andWhere('p.moderationStatus = :active', {
                active: PostModerationStatus.ACTIVE,
              })
              .andWhere('ph.createdAt >= :topicSince', { topicSince })
              .orderBy('ph.createdAt', 'DESC')
              .limit(MAX_BEHAVIOR_SIGNAL_ROWS)
              .getRawMany<{ userId: string; slug: string }>()
          : Promise.resolve([]),
      ]);

    const recentCutoffMs = recentSince.getTime();
    for (const post of posts) {
      addTopicWeight(post.authorId, post.topics, 2.0);
      if (
        post.createdAt &&
        new Date(post.createdAt).getTime() >= recentCutoffMs
      ) {
        recentlyActiveUsers.add(post.authorId);
      }
    }

    for (const row of reactions) {
      addTopicWeight(row.userId, row.postTopics, 1.0);
      if (new Date(row.createdAt).getTime() >= recentCutoffMs) {
        recentlyActiveUsers.add(row.userId);
      }
      if (row.userId === viewerId && row.postAuthorId !== viewerId) {
        directInteractionsWithViewer.set(
          row.postAuthorId,
          (directInteractionsWithViewer.get(row.postAuthorId) ?? 0) + 1,
        );
      } else if (row.postAuthorId === viewerId && row.userId !== viewerId) {
        directInteractionsWithViewer.set(
          row.userId,
          (directInteractionsWithViewer.get(row.userId) ?? 0) + 1,
        );
      }
    }

    const viewerCommentedPosts = new Set<string>();
    const candidateCommentedPosts = new Map<string, Set<string>>();

    for (const row of comments) {
      addTopicWeight(row.userId, row.postTopics, 2.0);
      if (new Date(row.createdAt).getTime() >= recentCutoffMs) {
        recentlyActiveUsers.add(row.userId);
      }
      if (row.userId === viewerId) {
        viewerCommentedPosts.add(row.postId);
        if (row.postAuthorId !== viewerId) {
          directInteractionsWithViewer.set(
            row.postAuthorId,
            (directInteractionsWithViewer.get(row.postAuthorId) ?? 0) + 2,
          );
        }
      } else {
        const set =
          candidateCommentedPosts.get(row.userId) ?? new Set<string>();
        set.add(row.postId);
        candidateCommentedPosts.set(row.userId, set);
        if (row.postAuthorId === viewerId) {
          directInteractionsWithViewer.set(
            row.userId,
            (directInteractionsWithViewer.get(row.userId) ?? 0) + 2,
          );
        }
      }
    }

    if (viewerCommentedPosts.size > 0) {
      for (const [candidateId, postSet] of candidateCommentedPosts.entries()) {
        let overlap = 0;
        for (const postId of postSet) {
          if (viewerCommentedPosts.has(postId)) overlap += 1;
        }
        if (overlap > 0) {
          coCommentedPostsWithViewer.set(candidateId, overlap);
        }
      }
    }

    for (const row of shares) {
      addTopicWeight(row.userId, row.postTopics, 3.0);
      if (new Date(row.createdAt).getTime() >= recentCutoffMs) {
        recentlyActiveUsers.add(row.userId);
      }
    }

    for (const row of postHashtagRows) {
      if (!row.slug) continue;
      const set = hashtagsByUser.get(row.userId) ?? new Set<string>();
      set.add(row.slug);
      hashtagsByUser.set(row.userId, set);
    }

    return {
      topicVectors,
      hashtagsByUser,
      recentlyActiveUsers,
      directInteractionsWithViewer,
      coCommentedPostsWithViewer,
    };
  }

  private async loadSharedGroupCounts(
    viewerId: string,
    candidateIds: string[],
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (!this.conversationMemberRepository || candidateIds.length === 0) {
      return counts;
    }

    const viewerGroups = await this.conversationMemberRepository
      .createQueryBuilder('cm')
      .innerJoin('cm.conversation', 'c')
      .select('cm.conversationId', 'conversationId')
      .where('cm.userId = :viewerId', { viewerId })
      .andWhere('c.type = :groupType', { groupType: ConversationType.GROUP })
      .getRawMany<{ conversationId: string }>();

    if (viewerGroups.length === 0) {
      return counts;
    }

    const groupIds = viewerGroups.map((g) => g.conversationId);
    const sharedMembers = await this.conversationMemberRepository
      .createQueryBuilder('cm')
      .select('cm.userId', 'userId')
      .addSelect('COUNT(DISTINCT cm.conversationId)', 'groupCount')
      .where('cm.conversationId IN (:...groupIds)', { groupIds })
      .andWhere('cm.userId IN (:...candidateIds)', { candidateIds })
      .groupBy('cm.userId')
      .getRawMany<{ userId: string; groupCount: string }>();

    for (const row of sharedMembers) {
      const parsed = Number(row.groupCount);
      if (Number.isFinite(parsed) && parsed > 0) {
        counts.set(row.userId, parsed);
      }
    }

    return counts;
  }
}
