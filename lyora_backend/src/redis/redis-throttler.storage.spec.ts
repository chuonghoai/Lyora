import { ConfigService } from '@nestjs/config';
import { RedisService } from './redis.service';
import { RedisThrottlerStorage } from './redis-throttler.storage';

describe('RedisThrottlerStorage (In-Memory Fallback)', () => {
  let redisService: RedisService;
  let storage: RedisThrottlerStorage;

  beforeEach(() => {
    const configService = {
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;
    redisService = new RedisService(configService);
    redisService.onModuleInit();
    storage = new RedisThrottlerStorage(redisService);
  });

  afterEach(async () => {
    await redisService.onModuleDestroy();
  });

  it('đếm số lần gọi trong cửa sổ TTL và chặn khi vượt giới hạn limit', async () => {
    const first = await storage.increment('ip-1', 60_000, 2, 30_000, 'default');
    expect(first.totalHits).toBe(1);
    expect(first.isBlocked).toBe(false);
    expect(first.timeToExpire).toBeGreaterThan(0);

    const second = await storage.increment(
      'ip-1',
      60_000,
      2,
      30_000,
      'default',
    );
    expect(second.totalHits).toBe(2);
    expect(second.isBlocked).toBe(false);

    const third = await storage.increment('ip-1', 60_000, 2, 30_000, 'default');
    expect(third.totalHits).toBe(3);
    expect(third.isBlocked).toBe(true);
    expect(third.timeToBlockExpire).toBe(30);

    const blockedFollowUp = await storage.increment(
      'ip-1',
      60_000,
      2,
      30_000,
      'default',
    );
    expect(blockedFollowUp.isBlocked).toBe(true);
    expect(blockedFollowUp.timeToBlockExpire).toBeGreaterThan(0);
  });

  it('tách biệt key theo throttlerName', async () => {
    const defaultHit = await storage.increment(
      'ip-2',
      60_000,
      1,
      10_000,
      'default',
    );
    const shortHit = await storage.increment('ip-2', 1_000, 1, 10_000, 'short');

    expect(defaultHit.totalHits).toBe(1);
    expect(defaultHit.isBlocked).toBe(false);
    expect(shortHit.totalHits).toBe(1);
    expect(shortHit.isBlocked).toBe(false);
  });
});
