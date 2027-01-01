import { describe, it, expect, vi, afterEach } from 'vitest';
import { getSessionIdFromToken, getTokenExpiryMs, isTokenExpiringSoon } from '@/core';

function makeJwt(payload: Record<string, unknown>): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const body = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${header}.${body}.sig`;
}

describe('JWT utils', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('extracts expiry timestamp in ms from valid JWT', () => {
    const expSec = 1_800_000_000;
    const token = makeJwt({ sub: 'u-1', exp: expSec, sessionId: 'sess-1' });
    expect(getTokenExpiryMs(token)).toBe(expSec * 1000);
    expect(getSessionIdFromToken(token)).toBe('sess-1');
  });

  it('returns null for malformed, opaque, or missing exp tokens', () => {
    expect(getTokenExpiryMs(null)).toBeNull();
    expect(getTokenExpiryMs('')).toBeNull();
    expect(getTokenExpiryMs('opaque_token')).toBeNull();
    expect(getTokenExpiryMs(makeJwt({ sub: 'u-1' }))).toBeNull();
    expect(getTokenExpiryMs(makeJwt({ exp: 'not-a-number' }))).toBeNull();
  });

  it('classifies fresh, expiring-soon, expired, and opaque tokens properly', () => {
    vi.useFakeTimers();
    const now = new Date('2027-01-01T12:00:00.000Z');
    vi.setSystemTime(now);
    const nowSec = Math.floor(now.getTime() / 1000);

    const freshJwt = makeJwt({ exp: nowSec + 7 * 24 * 3600 });
    const expiringSoonJwt = makeJwt({ exp: nowSec + 10 * 60 });
    const expiredJwt = makeJwt({ exp: nowSec - 60 });

    expect(isTokenExpiringSoon(freshJwt)).toBe(false);
    expect(isTokenExpiringSoon(expiringSoonJwt)).toBe(true);
    expect(isTokenExpiringSoon(expiredJwt)).toBe(true);
    expect(isTokenExpiringSoon('opaque_token')).toBe(true);
    expect(isTokenExpiringSoon(null)).toBe(true);
  });
});
