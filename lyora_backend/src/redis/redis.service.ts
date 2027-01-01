import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_KEYS, REDIS_TTL } from '../common/constants/redis-keys.constant';

interface MemoryEntry {
  value: string;
  expiresAt: number | null;
}

interface MemoryThrottleHitEntry {
  totalHits: number;
  expiresAt: number;
}

export interface ThrottleHitResult {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

export interface StoredSessionMetadata {
  userAgent?: string | null;
  ip?: string | null;
  createdAt?: string;
  lastActiveAt?: string;
  previousRefreshToken?: string | null;
  previousRotatedAt?: string | null;
}

export interface StoredSessionRecord {
  refreshToken: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastActiveAt: string;
  previousRefreshToken?: string | null;
  previousRotatedAt?: string | null;
}

export interface ActiveSessionEntry extends StoredSessionRecord {
  sessionId: string;
}

export type SessionEndReason = 'LOGOUT' | 'REVOKED' | 'EXPIRED';

interface SessionHistoryRecord {
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  endedAt: string | null;
  endReason: SessionEndReason | null;
}

export interface EndedSessionEntry {
  sessionId: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastActiveAt: string;
  endedAt: string;
  endReason: SessionEndReason;
}

const SESSION_HISTORY_MAX_ITEMS = 20;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private readonly memoryStore = new Map<string, MemoryEntry>();
  private readonly memorySessionSets = new Map<string, Set<string>>();
  private readonly memorySessionHistory = new Map<
    string,
    Map<string, SessionHistoryRecord>
  >();
  private readonly memoryThrottleHits = new Map<
    string,
    MemoryThrottleHitEntry
  >();
  private readonly memoryThrottleBlocks = new Map<string, number>();
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit(): void {
    const redisUrl = this.configService.get<string>('redis.url');
    const redisHost = this.configService.get<string>('redis.host');

    const baseOptions = {
      lazyConnect: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 10000,
      commandTimeout: 8000,
      keepAlive: 15000,
      enableOfflineQueue: false,
    };

    if (redisUrl) {
      const isTls = redisUrl.startsWith('rediss://');
      this.client = new Redis(redisUrl, {
        ...baseOptions,
        tls: isTls ? { rejectUnauthorized: false } : undefined,
      });
    } else if (redisHost) {
      this.client = new Redis({
        ...baseOptions,
        host: redisHost,
        port: this.configService.get<number>('redis.port', 6379),
        password: this.configService.get<string>('redis.password'),
      });
    }

    if (this.client) {
      this.client.on('error', (err: Error) => {
        this.logger.warn(
          `Redis connection warning (fallback to in-memory store): ${err.message}`,
        );
      });
    } else {
      this.logger.log(
        'REDIS_URL chưa được cấu hình — Sử dụng In-Memory TTL Store cho phiên làm việc cục bộ',
      );
    }

    this.cleanupTimer = setInterval(() => {
      this.pruneExpiredMemoryEntries();
    }, 60_000);
    this.cleanupTimer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
    this.memoryStore.clear();
    this.memorySessionSets.clear();
    this.memorySessionHistory.clear();
    this.memoryThrottleHits.clear();
    this.memoryThrottleBlocks.clear();
  }

  private pruneExpiredMemoryEntries(): void {
    const now = Date.now();
    for (const [key, entry] of this.memoryStore.entries()) {
      if (entry.expiresAt !== null && now > entry.expiresAt) {
        this.memoryStore.delete(key);
      }
    }
    for (const [key, entry] of this.memoryThrottleHits.entries()) {
      if (now >= entry.expiresAt) {
        this.memoryThrottleHits.delete(key);
      }
    }
    for (const [key, blockUntil] of this.memoryThrottleBlocks.entries()) {
      if (now >= blockUntil) {
        this.memoryThrottleBlocks.delete(key);
      }
    }
  }

  private async execClient<T>(
    op: string,
    fn: (client: Redis) => Promise<T>,
  ): Promise<{ ok: true; value: T } | { ok: false }> {
    if (!this.client || this.client.status !== 'ready') {
      return { ok: false };
    }
    try {
      return { ok: true, value: await fn(this.client) };
    } catch (err) {
      this.logger.warn(
        `Redis ${op} failed, falling back to memory store: ${(err as Error).message}`,
      );
      return { ok: false };
    }
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  /** Ping trực tiếp Redis, không dùng bộ nhớ dự phòng, để đo tình trạng kết nối thật. */
  async ping(): Promise<void> {
    if (!this.client || this.client.status !== 'ready') {
      throw Object.assign(new Error('Redis client is not ready'), {
        code: 'ECONNREFUSED',
      });
    }
    await this.client.ping();
  }

  async get(key: string): Promise<string | null> {
    const res = await this.execClient('GET', (client) => client.get(key));
    if (res.ok) {
      return res.value;
    }
    const entry = this.memoryStore.get(key);
    if (!entry) {
      return null;
    }
    if (entry.expiresAt !== null && Date.now() > entry.expiresAt) {
      this.memoryStore.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    const res = await this.execClient('SET', (client) =>
      ttlSeconds && ttlSeconds > 0
        ? client.set(key, value, 'EX', ttlSeconds)
        : client.set(key, value),
    );
    if (res.ok) {
      return;
    }

    const expiresAt =
      ttlSeconds && ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null;
    this.memoryStore.set(key, { value, expiresAt });
  }

  /**
   * Đặt khóa chỉ khi chưa tồn tại (SET NX EX). Trả về true nếu lấy được khóa.
   * Dùng làm khóa phân tán đơn giản cho job nền chạy trên nhiều instance.
   */
  async setIfAbsent(
    key: string,
    value: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    const res = await this.execClient('SETNX', (client) =>
      client.set(key, value, 'EX', ttlSeconds, 'NX'),
    );
    if (res.ok) {
      return res.value === 'OK';
    }
    const existing = await this.get(key);
    if (existing !== null) {
      return false;
    }
    this.memoryStore.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
    return true;
  }

  async del(key: string): Promise<void> {
    const res = await this.execClient('DEL', (client) => client.del(key));
    if (res.ok) {
      return;
    }
    this.memoryStore.delete(key);
  }

  async blacklistToken(
    token: string,
    ttlSeconds: number = REDIS_TTL.DEFAULT_ACCESS_TOKEN_SECONDS,
  ): Promise<void> {
    await this.set(
      REDIS_KEYS.tokenBlacklist(token),
      'revoked',
      Math.max(1, ttlSeconds),
    );
  }

  async isTokenBlacklisted(token: string): Promise<boolean> {
    const val = await this.get(REDIS_KEYS.tokenBlacklist(token));
    return val !== null;
  }

  private parseSessionRecord(raw: string): StoredSessionRecord {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed === 'object' &&
        'refreshToken' in parsed &&
        typeof (parsed as { refreshToken?: unknown }).refreshToken === 'string'
      ) {
        const record = parsed as {
          refreshToken: string;
          userAgent?: unknown;
          ip?: unknown;
          createdAt?: unknown;
          lastActiveAt?: unknown;
          previousRefreshToken?: unknown;
          previousRotatedAt?: unknown;
        };
        const fallbackIso = new Date().toISOString();
        return {
          refreshToken: record.refreshToken,
          userAgent:
            typeof record.userAgent === 'string' ? record.userAgent : null,
          ip: typeof record.ip === 'string' ? record.ip : null,
          createdAt:
            typeof record.createdAt === 'string'
              ? record.createdAt
              : fallbackIso,
          lastActiveAt:
            typeof record.lastActiveAt === 'string'
              ? record.lastActiveAt
              : fallbackIso,
          previousRefreshToken:
            typeof record.previousRefreshToken === 'string'
              ? record.previousRefreshToken
              : null,
          previousRotatedAt:
            typeof record.previousRotatedAt === 'string'
              ? record.previousRotatedAt
              : null,
        };
      }
    } catch {
      // Hỗ trợ đọc ngược định dạng refresh token chuỗi thuần cũ
    }

    const legacyIso = new Date(0).toISOString();
    return {
      refreshToken: raw,
      userAgent: null,
      ip: null,
      createdAt: legacyIso,
      lastActiveAt: legacyIso,
    };
  }

  private async getSessionIndexIds(userId: string): Promise<string[]> {
    const indexKey = REDIS_KEYS.userSessionIndex(userId);
    const res = await this.execClient('SMEMBERS', (client) =>
      client.smembers(indexKey),
    );
    const redisIds = res.ok ? res.value : [];
    const memoryIds = Array.from(this.memorySessionSets.get(userId) ?? []);
    return Array.from(new Set([...redisIds, ...memoryIds]));
  }

  private async removeSessionFromIndex(
    userId: string,
    sessionId: string,
  ): Promise<void> {
    const indexKey = REDIS_KEYS.userSessionIndex(userId);
    const res = await this.execClient('SREM', (client) =>
      client.srem(indexKey, sessionId),
    );
    if (!res.ok) {
      this.memorySessionSets.get(userId)?.delete(sessionId);
    }
  }

  private async readSessionHistory(
    userId: string,
  ): Promise<Map<string, SessionHistoryRecord>> {
    const history = new Map(this.memorySessionHistory.get(userId) ?? []);
    const res = await this.execClient('HGETALL', (client) =>
      client.hgetall(REDIS_KEYS.userSessionHistory(userId)),
    );
    if (res.ok) {
      for (const [sessionId, raw] of Object.entries(res.value)) {
        try {
          history.set(sessionId, JSON.parse(raw) as SessionHistoryRecord);
        } catch {
          // Bỏ qua bản ghi lịch sử hỏng
        }
      }
    }
    return history;
  }

  private async writeSessionHistory(
    userId: string,
    sessionId: string,
    record: SessionHistoryRecord,
  ): Promise<void> {
    const key = REDIS_KEYS.userSessionHistory(userId);
    const res = await this.execClient('HSET', async (client) => {
      await client.hset(key, sessionId, JSON.stringify(record));
      await client.expire(key, REDIS_TTL.SESSION_HISTORY_KEY_SECONDS);
    });
    if (!res.ok) {
      const entries =
        this.memorySessionHistory.get(userId) ??
        new Map<string, SessionHistoryRecord>();
      entries.set(sessionId, record);
      this.memorySessionHistory.set(userId, entries);
    }
  }

  private async removeSessionHistory(
    userId: string,
    sessionIds: string[],
  ): Promise<void> {
    if (sessionIds.length === 0) {
      return;
    }
    await this.execClient('HDEL', (client) =>
      client.hdel(REDIS_KEYS.userSessionHistory(userId), ...sessionIds),
    );
    const entries = this.memorySessionHistory.get(userId);
    sessionIds.forEach((sessionId) => entries?.delete(sessionId));
  }

  async saveSession(
    userId: string,
    sessionId: string,
    refreshToken: string,
    ttlSeconds: number = REDIS_TTL.DEFAULT_REFRESH_TOKEN_SECONDS,
    metadata?: StoredSessionMetadata,
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const record: StoredSessionRecord = {
      refreshToken,
      userAgent: metadata?.userAgent ?? null,
      ip: metadata?.ip ?? null,
      createdAt: metadata?.createdAt ?? nowIso,
      lastActiveAt: metadata?.lastActiveAt ?? nowIso,
      previousRefreshToken: metadata?.previousRefreshToken ?? null,
      previousRotatedAt: metadata?.previousRotatedAt ?? null,
    };

    await this.set(
      REDIS_KEYS.userSession(userId, sessionId),
      JSON.stringify(record),
      ttlSeconds,
    );

    const indexKey = REDIS_KEYS.userSessionIndex(userId);
    const res = await this.execClient('SADD', async (client) => {
      await client.sadd(indexKey, sessionId);
      await client.expire(indexKey, ttlSeconds);
    });
    if (!res.ok) {
      const set = this.memorySessionSets.get(userId) ?? new Set<string>();
      set.add(sessionId);
      this.memorySessionSets.set(userId, set);
    }

    await this.writeSessionHistory(userId, sessionId, {
      userAgent: record.userAgent,
      ip: record.ip,
      createdAt: record.createdAt,
      lastActiveAt: record.lastActiveAt,
      expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      endedAt: null,
      endReason: null,
    });
  }

  async getSessionRecord(
    userId: string,
    sessionId: string,
  ): Promise<StoredSessionRecord | null> {
    const raw = await this.get(REDIS_KEYS.userSession(userId, sessionId));
    return raw !== null ? this.parseSessionRecord(raw) : null;
  }

  /**
   * Đọc phiên trực tiếp từ Redis khi đã cấu hình, không fallback sang memoryStore rỗng
   * để tránh nhầm lỗi kết nối/timeout Redis thành phiên bị thu hồi (401).
   */
  async getSessionRecordStrict(
    userId: string,
    sessionId: string,
  ): Promise<StoredSessionRecord | null> {
    if (!this.client) {
      return this.getSessionRecord(userId, sessionId);
    }
    const key = REDIS_KEYS.userSession(userId, sessionId);
    const res = await this.execClient('GET', (client) => client.get(key));
    if (!res.ok) {
      throw Object.assign(new Error('Redis session store unavailable'), {
        code: 'REDIS_UNAVAILABLE',
      });
    }
    return res.value !== null ? this.parseSessionRecord(res.value) : null;
  }

  async getSession(userId: string, sessionId: string): Promise<string | null> {
    const record = await this.getSessionRecord(userId, sessionId);
    return record?.refreshToken ?? null;
  }

  async listUserSessions(userId: string): Promise<ActiveSessionEntry[]> {
    const allIds = await this.getSessionIndexIds(userId);
    if (allIds.length === 0) {
      return [];
    }

    const history = await this.readSessionHistory(userId);
    const entries = await Promise.all(
      allIds.map(async (sessionId) => {
        const record = await this.getSessionRecord(userId, sessionId);
        if (!record) {
          await this.removeSessionFromIndex(userId, sessionId);
          return null;
        }
        const seenAt = history.get(sessionId)?.lastActiveAt;
        return {
          sessionId,
          ...record,
          lastActiveAt:
            seenAt && seenAt > record.lastActiveAt
              ? seenAt
              : record.lastActiveAt,
        };
      }),
    );

    return entries.filter((item): item is ActiveSessionEntry => item !== null);
  }

  /**
   * Lịch sử các phiên đã kết thúc (mới nhất trước). Phiên chưa có mốc kết thúc
   * nhưng không còn trong danh sách hoạt động được xem là đã hết hạn.
   */
  async listEndedSessions(
    userId: string,
    activeSessionIds: string[],
  ): Promise<EndedSessionEntry[]> {
    const activeIds = new Set(activeSessionIds);
    const nowIso = new Date().toISOString();
    const cutoffIso = new Date(
      Date.now() - REDIS_TTL.SESSION_HISTORY_RETENTION_SECONDS * 1000,
    ).toISOString();

    const ended: EndedSessionEntry[] = [];
    for (const [sessionId, item] of await this.readSessionHistory(userId)) {
      if (activeIds.has(sessionId)) {
        continue;
      }
      ended.push({
        sessionId,
        userAgent: item.userAgent,
        ip: item.ip,
        createdAt: item.createdAt,
        lastActiveAt: item.lastActiveAt,
        endedAt:
          item.endedAt ??
          (item.expiresAt < nowIso ? item.expiresAt : item.lastActiveAt),
        endReason: item.endReason ?? 'EXPIRED',
      });
    }
    ended.sort((a, b) => b.endedAt.localeCompare(a.endedAt));

    const kept = ended
      .filter((item) => item.endedAt >= cutoffIso)
      .slice(0, SESSION_HISTORY_MAX_ITEMS);
    const keptIds = new Set(kept.map((item) => item.sessionId));
    await this.removeSessionHistory(
      userId,
      ended
        .map((item) => item.sessionId)
        .filter((sessionId) => !keptIds.has(sessionId)),
    );
    return kept;
  }

  /**
   * Cập nhật mốc hoạt động gần nhất. Chỉ ghi vào lịch sử, không ghi đè bản ghi
   * chứa refresh token để tránh xung đột với thao tác refresh/thu hồi song song.
   */
  async touchSessionActivity(userId: string, sessionId: string): Promise<void> {
    const item = (await this.readSessionHistory(userId)).get(sessionId);
    if (!item || item.endedAt) {
      return;
    }
    await this.writeSessionHistory(userId, sessionId, {
      ...item,
      lastActiveAt: new Date().toISOString(),
    });
  }

  /** Access token của phiên đã thu hồi phải bị từ chối ngay dù JWT chưa hết hạn. */
  async isSessionRevoked(sessionId: string): Promise<boolean> {
    return (await this.get(REDIS_KEYS.revokedSession(sessionId))) !== null;
  }

  async touchSession(userId: string, sessionId: string): Promise<void> {
    const key = REDIS_KEYS.userSession(userId, sessionId);
    const raw = await this.get(key);
    if (raw === null) {
      return;
    }

    const record = this.parseSessionRecord(raw);
    const updated: StoredSessionRecord = {
      ...record,
      lastActiveAt: new Date().toISOString(),
    };

    let ttlSeconds = REDIS_TTL.DEFAULT_REFRESH_TOKEN_SECONDS;
    const ttlRes = await this.execClient('TTL', (client) => client.ttl(key));
    if (ttlRes.ok && ttlRes.value > 0) {
      ttlSeconds = ttlRes.value;
    } else if (!ttlRes.ok) {
      const memEntry = this.memoryStore.get(key);
      if (memEntry?.expiresAt !== null && memEntry?.expiresAt !== undefined) {
        ttlSeconds = Math.max(
          1,
          Math.ceil((memEntry.expiresAt - Date.now()) / 1000),
        );
      }
    }

    await this.set(key, JSON.stringify(updated), ttlSeconds);
  }

  async revokeSession(
    userId: string,
    sessionId: string,
    reason: SessionEndReason = 'REVOKED',
  ): Promise<void> {
    await this.set(
      REDIS_KEYS.revokedSession(sessionId),
      reason,
      REDIS_TTL.DEFAULT_ACCESS_TOKEN_SECONDS,
    );
    const [record, history] = await Promise.all([
      this.getSessionRecord(userId, sessionId),
      this.readSessionHistory(userId),
    ]);
    await this.del(REDIS_KEYS.userSession(userId, sessionId));
    await this.removeSessionFromIndex(userId, sessionId);

    const known = history.get(sessionId) ?? record;
    if (record && known) {
      const nowIso = new Date().toISOString();
      await this.writeSessionHistory(userId, sessionId, {
        userAgent: known.userAgent,
        ip: known.ip,
        createdAt: known.createdAt,
        lastActiveAt: known.lastActiveAt,
        expiresAt: nowIso,
        endedAt: nowIso,
        endReason: reason,
      });
    }
  }

  async revokeOtherUserSessions(
    userId: string,
    keepSessionId?: string,
  ): Promise<string[]> {
    const allIds = await this.getSessionIndexIds(userId);
    const targetIds = allIds.filter((id) => id !== keepSessionId);
    const revokedIds: string[] = [];
    await Promise.all(
      targetIds.map(async (sessionId) => {
        const existing = await this.get(
          REDIS_KEYS.userSession(userId, sessionId),
        );
        await this.revokeSession(userId, sessionId);
        if (existing !== null) {
          revokedIds.push(sessionId);
        }
      }),
    );

    return revokedIds;
  }

  async revokeAllUserSessions(userId: string): Promise<string[]> {
    const revokedIds = await this.revokeOtherUserSessions(userId);
    await this.del(REDIS_KEYS.userSessionIndex(userId));
    this.memorySessionSets.delete(userId);
    return revokedIds;
  }

  async setOtp(
    action: string,
    identifier: string,
    otp: string,
    ttlSeconds: number = REDIS_TTL.OTP_SECONDS,
  ): Promise<void> {
    await Promise.all([
      this.set(REDIS_KEYS.otp(action, identifier), otp, ttlSeconds),
      this.del(REDIS_KEYS.otpAttempts(action, identifier)),
      this.set(
        REDIS_KEYS.otpCooldown(action, identifier),
        '1',
        REDIS_TTL.OTP_COOLDOWN_SECONDS,
      ),
    ]);
  }

  async getOtp(action: string, identifier: string): Promise<string | null> {
    return this.get(REDIS_KEYS.otp(action, identifier));
  }

  async delOtp(action: string, identifier: string): Promise<void> {
    await Promise.all([
      this.del(REDIS_KEYS.otp(action, identifier)),
      this.del(REDIS_KEYS.otpAttempts(action, identifier)),
    ]);
  }

  async incrementOtpAttempts(
    action: string,
    identifier: string,
    ttlSeconds: number = REDIS_TTL.OTP_SECONDS,
  ): Promise<number> {
    const key = REDIS_KEYS.otpAttempts(action, identifier);
    const res = await this.execClient('INCR', async (client) => {
      const count = await client.incr(key);
      if (count === 1) {
        await client.expire(key, ttlSeconds);
      }
      return count;
    });
    if (res.ok) {
      return res.value;
    }

    const now = Date.now();
    const existing = this.memoryStore.get(key);
    const isValid =
      existing !== undefined &&
      (existing.expiresAt === null || now <= existing.expiresAt);
    const nextCount = isValid ? (parseInt(existing.value, 10) || 0) + 1 : 1;
    const expiresAt = isValid ? existing.expiresAt : now + ttlSeconds * 1000;
    this.memoryStore.set(key, { value: String(nextCount), expiresAt });
    return nextCount;
  }

  async delOtpCooldown(action: string, identifier: string): Promise<void> {
    await this.del(REDIS_KEYS.otpCooldown(action, identifier));
  }

  async isOtpInCooldown(action: string, identifier: string): Promise<boolean> {
    const val = await this.get(REDIS_KEYS.otpCooldown(action, identifier));
    return val !== null;
  }

  async setResetToken(
    email: string,
    token: string,
    ttlSeconds: number = REDIS_TTL.RESET_PASSWORD_TOKEN_SECONDS,
  ): Promise<void> {
    await this.set(REDIS_KEYS.resetPasswordToken(email), token, ttlSeconds);
  }

  async getResetToken(email: string): Promise<string | null> {
    return this.get(REDIS_KEYS.resetPasswordToken(email));
  }

  async delResetToken(email: string): Promise<void> {
    await this.del(REDIS_KEYS.resetPasswordToken(email));
  }

  async incrementCounter(key: string, ttlSeconds: number): Promise<number> {
    const res = await this.execClient('INCR', async (client) => {
      const count = await client.incr(key);
      if (count === 1 && ttlSeconds > 0) {
        await client.expire(key, ttlSeconds);
      }
      return count;
    });
    if (res.ok) {
      return res.value;
    }

    const now = Date.now();
    const existing = this.memoryStore.get(key);
    const isValid =
      existing !== undefined &&
      (existing.expiresAt === null || now <= existing.expiresAt);
    const nextCount = isValid ? (parseInt(existing.value, 10) || 0) + 1 : 1;
    const expiresAt = isValid
      ? existing.expiresAt
      : ttlSeconds > 0
        ? now + ttlSeconds * 1000
        : null;
    this.memoryStore.set(key, { value: String(nextCount), expiresAt });
    return nextCount;
  }

  async decrementCounter(key: string): Promise<void> {
    const res = await this.execClient('DECR', async (client) => {
      const count = await client.decr(key);
      if (count <= 0) {
        await client.del(key);
      }
      return count;
    });
    if (res.ok) {
      return;
    }

    const now = Date.now();
    const existing = this.memoryStore.get(key);
    const isValid =
      existing !== undefined &&
      (existing.expiresAt === null || now <= existing.expiresAt);
    if (!isValid) {
      this.memoryStore.delete(key);
      return;
    }

    const nextCount = (parseInt(existing.value, 10) || 0) - 1;
    if (nextCount <= 0) {
      this.memoryStore.delete(key);
      return;
    }
    this.memoryStore.set(key, {
      value: String(nextCount),
      expiresAt: existing.expiresAt,
    });
  }

  async incrementThrottleHit(
    key: string,
    ttlMs: number,
    limit: number,
    blockDurationMs: number,
  ): Promise<ThrottleHitResult> {
    const safeTtlMs = Math.max(1000, ttlMs);
    const safeBlockMs = Math.max(0, blockDurationMs);
    const blockKey = `${key}:block`;

    const res = await this.execClient('THROTTLE_INCR', async (client) => {
      const existingBlockPttl = await client.pttl(blockKey);
      if (existingBlockPttl > 0) {
        const hitPttl = await client.pttl(key);
        return {
          totalHits: limit + 1,
          timeToExpire: Math.max(
            1,
            Math.ceil((hitPttl > 0 ? hitPttl : existingBlockPttl) / 1000),
          ),
          isBlocked: true,
          timeToBlockExpire: Math.max(1, Math.ceil(existingBlockPttl / 1000)),
        };
      }

      const totalHits = await client.incr(key);
      let hitPttl = await client.pttl(key);
      if (totalHits === 1 || hitPttl < 0) {
        await client.pexpire(key, safeTtlMs);
        hitPttl = safeTtlMs;
      }

      const timeToExpire = Math.max(1, Math.ceil(hitPttl / 1000));
      if (totalHits > limit) {
        if (safeBlockMs > 0) {
          await client.set(blockKey, '1', 'PX', safeBlockMs);
        }
        return {
          totalHits,
          timeToExpire,
          isBlocked: true,
          timeToBlockExpire:
            safeBlockMs > 0
              ? Math.max(1, Math.ceil(safeBlockMs / 1000))
              : timeToExpire,
        };
      }

      return {
        totalHits,
        timeToExpire,
        isBlocked: false,
        timeToBlockExpire: 0,
      };
    });

    if (res.ok) {
      return res.value;
    }

    const now = Date.now();
    const blockedUntil = this.memoryThrottleBlocks.get(key);
    if (blockedUntil !== undefined) {
      if (now < blockedUntil) {
        const hitEntry = this.memoryThrottleHits.get(key);
        const remainingHitMs =
          hitEntry && hitEntry.expiresAt > now
            ? hitEntry.expiresAt - now
            : blockedUntil - now;
        return {
          totalHits: limit + 1,
          timeToExpire: Math.max(1, Math.ceil(remainingHitMs / 1000)),
          isBlocked: true,
          timeToBlockExpire: Math.max(
            1,
            Math.ceil((blockedUntil - now) / 1000),
          ),
        };
      }
      this.memoryThrottleBlocks.delete(key);
    }

    const existing = this.memoryThrottleHits.get(key);
    const isHitWindowActive =
      existing !== undefined && now < existing.expiresAt;
    const nextHits = isHitWindowActive ? existing.totalHits + 1 : 1;
    const expiresAt = isHitWindowActive ? existing.expiresAt : now + safeTtlMs;
    this.memoryThrottleHits.set(key, { totalHits: nextHits, expiresAt });

    const timeToExpire = Math.max(1, Math.ceil((expiresAt - now) / 1000));
    if (nextHits > limit) {
      if (safeBlockMs > 0) {
        this.memoryThrottleBlocks.set(key, now + safeBlockMs);
      }
      return {
        totalHits: nextHits,
        timeToExpire,
        isBlocked: true,
        timeToBlockExpire:
          safeBlockMs > 0
            ? Math.max(1, Math.ceil(safeBlockMs / 1000))
            : timeToExpire,
      };
    }

    return {
      totalHits: nextHits,
      timeToExpire,
      isBlocked: false,
      timeToBlockExpire: 0,
    };
  }
}
