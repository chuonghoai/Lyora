import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { RedisService } from '../../../redis/redis.service';
import type { UserBlocksService } from '../../blocks/blocks.service';
import { User } from '../../users/entities/user.entity';
import { FriendSuggestionFeedback } from '../entities/friend-suggestion-feedback.entity';
import { Friendship } from '../entities/friendship.entity';
import { FriendshipStatus } from '../enums/friendship-status.enum';
import {
  computeHaversineDistanceKm,
  computeTextFieldSimilarity,
  extractOrganizationAnchor,
  formatApproxDistanceLabel,
  resolveCitySlug,
  roundCoordinateForPrivacy,
} from '../utils/vn-location.util';
import {
  CandidateScoringProfile,
  computeAdamicAdarScore,
  computeGeoScore,
  computeProfileScore,
  computeTopicCosineSimilarity,
  FriendSuggestionRankingService,
  rerankWithDiversity,
  scoreFriendSuggestionCandidate,
  ViewerScoringProfile,
} from './friend-suggestion-ranking.service';

function makeViewer(
  overrides: Partial<ViewerScoringProfile> = {},
): ViewerScoringProfile {
  return {
    id: 'viewer-1',
    location: 'Quận 7, TP.HCM',
    hometown: 'Đà Lạt, Lâm Đồng',
    workplace: 'Kỹ sư phần mềm tại Lyora',
    education: 'Đại học Bách Khoa TP.HCM',
    geoCitySlug: 'ho-chi-minh',
    geoLat: 10.73,
    geoLng: 106.72,
    isNearbyDiscoverable: true,
    orgTags: new Set(['lyora', 'bach-khoa']),
    topicVector: new Map([
      ['TECH', 4],
      ['SPORTS', 2],
    ]),
    hashtags: new Set(['laptrinh', 'chaybo']),
    ...overrides,
  };
}

function makeCandidate(
  overrides: Partial<CandidateScoringProfile> = {},
): CandidateScoringProfile {
  return {
    id: 'cand-1',
    fullName: 'Trần Minh Khôi',
    avatarUrl: null,
    location: null,
    hometown: null,
    workplace: null,
    education: null,
    isOnline: true,
    isRecentlyActive: true,
    geoCitySlug: null,
    geoLat: null,
    geoLng: null,
    isNearbyDiscoverable: false,
    orgTags: new Set(),
    topicVector: new Map(),
    hashtags: new Set(),
    mutualFriendDegrees: [],
    mutualFriendPreviews: [],
    sharedGroupCount: 0,
    directInteractionCount: 0,
    coCommentedPostCount: 0,
    ...overrides,
  };
}

describe('vn-location.util & FriendSuggestionRankingService helpers', () => {
  it('chuẩn hóa chính xác các cách viết tỉnh/thành Việt Nam khác nhau về cùng slug', () => {
    expect(resolveCitySlug('Quận 1, TP.HCM')).toBe('ho-chi-minh');
    expect(resolveCitySlug('Sài Gòn')).toBe('ho-chi-minh');
    expect(resolveCitySlug('Thành phố Hồ Chí Minh')).toBe('ho-chi-minh');
    expect(resolveCitySlug('Cầu Giấy, HN')).toBe('ha-noi');
    expect(resolveCitySlug('Đà Lạt, Lâm Đồng')).toBe('lam-dong');
    expect(resolveCitySlug('Hải Châu, Đà Nẵng')).toBe('da-nang');
  });

  it('làm mờ tọa độ về lưới 0.01 độ (~1,1 km) để bảo vệ quyền riêng tư và tính Haversine chính xác', () => {
    expect(roundCoordinateForPrivacy(10.776889)).toBe(10.78);
    expect(roundCoordinateForPrivacy(106.700806)).toBe(106.7);

    // TP.HCM (10.78, 106.70) tới Thủ Đức (10.85, 106.77) ~10.9 km
    const dist = computeHaversineDistanceKm(10.78, 106.7, 10.85, 106.77);
    expect(dist).toBeGreaterThan(8);
    expect(dist).toBeLessThan(14);

    expect(formatApproxDistanceLabel(0.6)).toBe('Cách bạn dưới 1 km');
    expect(formatApproxDistanceLabel(3.4)).toBe('Cách bạn ~3 km');
  });

  it('Adamic-Adar chấm điểm bạn chung có ít bạn (nhóm thân) cao hơn bạn chung có rất nhiều bạn (hub)', () => {
    const closeCircleScore = computeAdamicAdarScore([5, 8]);
    const megaHubScore = computeAdamicAdarScore([500, 800]);
    expect(closeCircleScore).toBeGreaterThan(megaHubScore);
    expect(computeAdamicAdarScore([])).toBe(0);
  });

  it('computeGeoScore ưu tiên khoảng cách GPS opt-in và fallback mượt sang khớp tỉnh/thành văn bản', () => {
    const viewer = makeViewer();
    const nearGps = computeGeoScore({
      viewer,
      candidate: makeCandidate({
        geoLat: 10.75,
        geoLng: 106.73,
        isNearbyDiscoverable: true,
        location: 'TP. Hồ Chí Minh',
        geoCitySlug: 'ho-chi-minh',
      }),
      radiusKm: 25,
    });
    expect(nearGps.isGpsMatch).toBe(true);
    expect(nearGps.distanceKm).not.toBeNull();
    expect(nearGps.score).toBeGreaterThan(0.7);

    // Ứng viên không bật GPS nhưng ở cùng TP. Hồ Chí Minh (viết khác định dạng)
    const fallbackSameCity = computeGeoScore({
      viewer: makeViewer({ isNearbyDiscoverable: false }),
      candidate: makeCandidate({
        location: 'Thành phố Hồ Chí Minh',
        geoCitySlug: null,
        isNearbyDiscoverable: false,
      }),
      radiusKm: 25,
    });
    expect(fallbackSameCity.isGpsMatch).toBe(false);
    expect(fallbackSameCity.distanceKm).toBeNull();
    expect(fallbackSameCity.score).toBeGreaterThanOrEqual(0.55);
    expect(fallbackSameCity.matchedCityLabel).toBe('TP. Hồ Chí Minh');
  });

  it('computeTextFieldSimilarity & computeProfileScore khớp cùng trường học, nơi làm việc và orgTags AI', () => {
    expect(
      computeTextFieldSimilarity(
        'Đại học Bách Khoa TP.HCM',
        'Trường ĐH Bách Khoa TP.HCM',
      ),
    ).toBeGreaterThan(0.5);

    const prof = computeProfileScore(
      makeViewer(),
      makeCandidate({
        education: 'Đại học Bách Khoa TP.HCM',
        workplace: 'Lập trình viên tại Lyora',
        hometown: 'Lâm Đồng',
        orgTags: new Set(['lyora']),
      }),
    );
    expect(prof.score).toBeGreaterThan(0.8);
    expect(prof.matchedEducation).toContain('Bách Khoa');
    expect(prof.matchedWorkplace).toContain('Lyora');
    expect(prof.matchedHometown).toBe('Lâm Đồng');
  });

  it('computeTopicCosineSimilarity tính đúng độ tương đồng vector sở thích và trả về chủ đề chung nổi bật', () => {
    const sim = computeTopicCosineSimilarity(
      new Map([
        ['TECH', 4],
        ['SPORTS', 2],
        ['MUSIC', 1],
      ]),
      new Map([
        ['TECH', 5],
        ['SPORTS', 1],
        ['TRAVEL', 3],
      ]),
    );
    expect(sim.score).toBeGreaterThan(0.6);
    expect(sim.sharedTopics[0]).toBe('TECH');
    expect(sim.sharedTopics).toContain('SPORTS');
  });

  it('scoreFriendSuggestionCandidate sinh đúng lý do minh bạch theo từng mode (NEARBY, MUTUAL, COMMON)', () => {
    const viewer = makeViewer();
    const nearbyCand = makeCandidate({
      id: 'near-1',
      geoLat: 10.74,
      geoLng: 106.72,
      isNearbyDiscoverable: true,
      location: 'Quận 7, TP.HCM',
      geoCitySlug: 'ho-chi-minh',
    });
    const mutualCand = makeCandidate({
      id: 'mut-1',
      mutualFriendDegrees: [6, 10, 12],
      mutualFriendPreviews: [
        { id: 'f1', fullName: 'Minh Anh', avatarUrl: null },
      ],
    });
    const commonCand = makeCandidate({
      id: 'com-1',
      education: 'Đại học Bách Khoa TP.HCM',
      topicVector: new Map([
        ['TECH', 5],
        ['SPORTS', 3],
      ]),
      sharedGroupCount: 1,
    });

    const nearScored = scoreFriendSuggestionCandidate({
      viewer,
      candidate: nearbyCand,
      mode: 'NEARBY',
      radiusKm: 25,
    });
    const mutScored = scoreFriendSuggestionCandidate({
      viewer,
      candidate: mutualCand,
      mode: 'MUTUAL',
      radiusKm: 25,
    });
    const comScored = scoreFriendSuggestionCandidate({
      viewer,
      candidate: commonCand,
      mode: 'COMMON',
      radiusKm: 25,
    });

    expect(nearScored.item.reasons[0]?.type).toBe('NEARBY_DISTANCE');
    expect(mutScored.item.reasons[0]?.type).toBe('MUTUAL_FRIENDS');
    expect(mutScored.item.reasons[0]?.label).toBe('3 bạn chung');
    expect(comScored.item.reasons.length).toBeGreaterThanOrEqual(2);
    expect(comScored.item.sharedTopics).toContain('TECH');

    const hometownOnlyCand = makeCandidate({
      id: 'home-1',
      location: 'Hà Nội',
      geoCitySlug: 'ha-noi',
      hometown: 'Bảo Lộc, Lâm Đồng',
    });
    const homeScored = scoreFriendSuggestionCandidate({
      viewer,
      candidate: hometownOnlyCand,
      mode: 'COMMON',
      radiusKm: 25,
    });
    expect(homeScored.item.reasons).toContainEqual({
      type: 'SAME_HOMETOWN',
      label: 'Cùng quê Lâm Đồng',
    });
  });

  it('rerankWithDiversity ngăn chuỗi quá 3 gợi ý cùng lý do chính ở chế độ ALL khi ứng viên khác điểm gần tương đương', () => {
    const viewer = makeViewer();
    const makeScored = (
      id: string,
      reasonType: 'MUTUAL_FRIENDS' | 'NEARBY_DISTANCE',
      score: number,
    ) => {
      const base = scoreFriendSuggestionCandidate({
        viewer,
        candidate: makeCandidate({ id }),
        mode: 'ALL',
        radiusKm: 25,
      });
      return {
        ...base,
        primaryReasonType: reasonType,
        item: { ...base.item, matchScore: score },
      };
    };

    const input = [
      makeScored('m1', 'MUTUAL_FRIENDS', 0.9),
      makeScored('m2', 'MUTUAL_FRIENDS', 0.88),
      makeScored('m3', 'MUTUAL_FRIENDS', 0.86),
      makeScored('m4', 'MUTUAL_FRIENDS', 0.84),
      makeScored('g1', 'NEARBY_DISTANCE', 0.78),
    ];

    const reranked = rerankWithDiversity(input, 'ALL', 3);
    expect(reranked[3].item.id).toBe('g1');
  });
});

describe('FriendSuggestionRankingService mutations & privacy', () => {
  let service: FriendSuggestionRankingService;
  let userRepo: jest.Mocked<Partial<Repository<User>>>;
  let friendshipRepo: jest.Mocked<Partial<Repository<Friendship>>>;
  let feedbackRepo: jest.Mocked<Partial<Repository<FriendSuggestionFeedback>>>;
  let redisService: jest.Mocked<Pick<RedisService, 'get' | 'set' | 'del'>>;
  let userBlocksService: jest.Mocked<
    Pick<UserBlocksService, 'getAllBlockedRelationUserIds'>
  >;

  beforeEach(() => {
    userRepo = {
      findOne: jest.fn(),
      update: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      createQueryBuilder: jest.fn(),
    };
    friendshipRepo = {
      createQueryBuilder: jest.fn(),
    };
    feedbackRepo = {
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((data) => data as FriendSuggestionFeedback),
      save: jest.fn(),
      upsert: jest.fn().mockResolvedValue(undefined),
      delete: jest.fn(),
    };
    redisService = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
    };
    userBlocksService = {
      getAllBlockedRelationUserIds: jest.fn().mockResolvedValue([]),
    };

    service = new FriendSuggestionRankingService(
      friendshipRepo as Repository<Friendship>,
      userRepo as Repository<User>,
      feedbackRepo as Repository<FriendSuggestionFeedback>,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      redisService as unknown as RedisService,
      undefined,
      userBlocksService as unknown as UserBlocksService,
    );
  });

  it('updateNearbyLocation làm tròn tọa độ ~1 km trước khi lưu và vô hiệu hóa cache Redis', async () => {
    (userRepo.findOne as jest.Mock).mockResolvedValue({
      id: 'user-1',
      location: 'TP.HCM',
      geoCitySlug: null,
    });

    const result = await service.updateNearbyLocation('user-1', {
      latitude: 10.776889,
      longitude: 106.700806,
      enabled: true,
    });

    expect(result.isNearbyDiscoverable).toBe(true);
    expect(userRepo.update).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({
        geoLat: 10.78,
        geoLng: 106.7,
        isNearbyDiscoverable: true,
        geoCitySlug: 'ho-chi-minh',
      }),
    );
    expect(redisService.set).toHaveBeenCalled();
  });

  it('clearNearbyLocation xóa sạch tọa độ và tắt trạng thái khám phá quanh đây', async () => {
    const result = await service.clearNearbyLocation('user-1');

    expect(result).toEqual({ isNearbyDiscoverable: false });
    expect(userRepo.update).toHaveBeenCalledWith('user-1', {
      geoLat: null,
      geoLng: null,
      geoUpdatedAt: null,
      isNearbyDiscoverable: false,
    });
  });

  it('dismissSuggestion và restoreDismissedSuggestion cập nhật bảng feedback (upsert) và xóa cache gợi ý', async () => {
    (userRepo.findOne as jest.Mock).mockResolvedValue({ id: 'user-2' });

    const dismissed = await service.dismissSuggestion('user-1', 'user-2');
    expect(dismissed).toEqual({ dismissed: true });
    expect(feedbackRepo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        targetUserId: 'user-2',
      }),
      ['userId', 'targetUserId'],
    );

    const restored = await service.restoreDismissedSuggestion(
      'user-1',
      'user-2',
    );
    expect(restored).toEqual({ restored: true });
    expect(feedbackRepo.delete).toHaveBeenCalledWith({
      userId: 'user-1',
      targetUserId: 'user-2',
    });
  });

  it('dismissSuggestion ném NotFoundException nếu targetUserId không tồn tại', async () => {
    (userRepo.findOne as jest.Mock).mockResolvedValue(null);

    await expect(
      service.dismissSuggestion('user-1', 'missing-user'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(feedbackRepo.upsert).not.toHaveBeenCalled();
  });

  it('resolveCitySlug phân biệt đúng Trà Vinh, Vĩnh Long, Vĩnh Phúc với TP Vinh (Nghệ An)', () => {
    expect(resolveCitySlug('Trà Vinh')).toBe('tra-vinh');
    expect(resolveCitySlug('Vĩnh Long')).toBe('vinh-long');
    expect(resolveCitySlug('Vĩnh Phúc')).toBe('vinh-phuc');
    expect(resolveCitySlug('TP Vinh, Nghệ An')).toBe('nghe-an');
  });

  it('extractOrganizationAnchor khớp được giới từ tiếng Việt "ở"', () => {
    expect(extractOrganizationAnchor('Kỹ sư phần mềm ở Lyora')).toBe('lyora');
    expect(extractOrganizationAnchor('Lập trình viên tại FPT Software')).toBe(
      'fpt software',
    );
  });

  it('getSuggestions loại trừ người dùng bị chặn từ UserBlocksService và bỏ qua hometown-only ở chế độ NEARBY', async () => {
    const mockViewer = {
      id: 'viewer-1',
      location: 'Quận 1, TP.HCM',
      hometown: 'Đà Lạt, Lâm Đồng',
      workplace: null,
      education: null,
      geoCitySlug: 'ho-chi-minh',
      geoLat: null,
      geoLng: null,
      isNearbyDiscoverable: false,
      geoUpdatedAt: null,
      profileInterestTopics: [],
      profileOrgTags: [],
    };
    const hometownOnlyCandidate = {
      id: 'cand-far',
      fullName: 'Người Cùng Quê Xa',
      avatarUrl: null,
      location: 'Hà Nội',
      hometown: 'Đà Lạt, Lâm Đồng',
      workplace: null,
      education: null,
      isOnline: true,
      geoCitySlug: 'ha-noi',
      geoLat: null,
      geoLng: null,
      isNearbyDiscoverable: false,
      profileInterestTopics: [],
      profileOrgTags: [],
    };
    const sameCityCandidate = {
      id: 'cand-near',
      fullName: 'Người Cùng Thành Phố',
      avatarUrl: null,
      location: 'Quận 3, TP.HCM',
      hometown: null,
      workplace: null,
      education: null,
      isOnline: true,
      geoCitySlug: 'ho-chi-minh',
      geoLat: null,
      geoLng: null,
      isNearbyDiscoverable: false,
      profileInterestTopics: [],
      profileOrgTags: [],
    };

    const capturedNotIn: string[][] = [];
    const viewerQb = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(mockViewer),
    };
    const makeCandidateQb = (rows: unknown[]) => ({
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest
        .fn()
        .mockImplementation(
          (sql: string, params?: { excludedList?: string[] }) => {
            if (sql.includes('NOT IN') && params?.excludedList) {
              capturedNotIn.push(params.excludedList);
            }
            return candidateQbCurrent;
          },
        ),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(rows),
    });
    let candidateQbCurrent = makeCandidateQb([
      hometownOnlyCandidate,
      sameCityCandidate,
    ]);
    let qbCall = 0;
    (userRepo.createQueryBuilder as jest.Mock).mockImplementation(() => {
      qbCall += 1;
      if (qbCall === 1) return viewerQb;
      if (qbCall === 2) {
        candidateQbCurrent = makeCandidateQb([
          hometownOnlyCandidate,
          sameCityCandidate,
        ]);
        return candidateQbCurrent;
      }
      candidateQbCurrent = makeCandidateQb([]);
      return candidateQbCurrent;
    });

    (friendshipRepo.createQueryBuilder as jest.Mock).mockReturnValue({
      where: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    });
    userBlocksService.getAllBlockedRelationUserIds.mockResolvedValue([
      'blocked-user-99',
    ]);

    const nearby = await service.getSuggestions('viewer-1', {
      mode: 'NEARBY',
      radiusKm: 25,
      page: 1,
      limit: 12,
    });

    expect(capturedNotIn.some((list) => list.includes('blocked-user-99'))).toBe(
      true,
    );
    expect(nearby.items.map((item) => item.id)).toEqual(['cand-near']);
  });

  it('getSuggestions giữ lại bạn chung không bị chặn để truy vấn đồ thị 2-hop và loại bỏ bạn bị chặn', async () => {
    const mockViewer = {
      id: 'viewer-1',
      location: 'TP.HCM',
      hometown: null,
      workplace: null,
      education: null,
      geoCitySlug: 'ho-chi-minh',
      geoLat: null,
      geoLng: null,
      isNearbyDiscoverable: false,
      geoUpdatedAt: null,
      profileInterestTopics: [],
      profileOrgTags: [],
    };
    const capturedFriendIds: string[][] = [];
    const viewerQb = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(mockViewer),
    };
    const emptyCandidateQb = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };
    let userQbCall = 0;
    (userRepo.createQueryBuilder as jest.Mock).mockImplementation(() => {
      userQbCall += 1;
      return userQbCall === 1 ? viewerQb : emptyCandidateQb;
    });

    let friendshipQbCall = 0;
    (friendshipRepo.createQueryBuilder as jest.Mock).mockImplementation(() => {
      friendshipQbCall += 1;
      if (friendshipQbCall === 1) {
        return {
          where: jest.fn().mockReturnThis(),
          getMany: jest.fn().mockResolvedValue([
            {
              userId: 'viewer-1',
              friendId: 'friend-ok',
              status: FriendshipStatus.ACCEPTED,
            },
            {
              userId: 'viewer-1',
              friendId: 'friend-blocked',
              status: FriendshipStatus.ACCEPTED,
            },
          ]),
        };
      }
      return {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest
          .fn()
          .mockImplementation(
            (_sql: string, params?: { friendIds?: string[] }) => {
              if (params?.friendIds) {
                capturedFriendIds.push(params.friendIds);
              }
              return {
                take: jest.fn().mockReturnThis(),
                getMany: jest.fn().mockResolvedValue([]),
              };
            },
          ),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
    });

    userBlocksService.getAllBlockedRelationUserIds.mockResolvedValue([
      'friend-blocked',
    ]);

    await service.getSuggestions('viewer-1', {
      mode: 'MUTUAL',
      radiusKm: 25,
      page: 1,
      limit: 12,
    });

    expect(capturedFriendIds).toEqual([['friend-ok']]);
  });
});
