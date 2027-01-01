/**
 * Đọc `sessionId` từ payload của access token. Chỉ dùng để nhận diện phiên trên giao diện,
 * không thay thế việc xác thực chữ ký ở máy chủ.
 */
function decodeBase64UrlUtf8(segment: string): string {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const binary = atob(padded);

  if (typeof TextDecoder === 'function') {
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  return binary;
}

const DEFAULT_PROACTIVE_REFRESH_THRESHOLD_MS = 15 * 60 * 1000;

export function getTokenExpiryMs(token?: string | null): number | null {
  if (typeof token !== 'string') return null;
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const decoded: unknown = JSON.parse(decodeBase64UrlUtf8(payload));
    if (decoded && typeof decoded === 'object' && 'exp' in decoded) {
      const exp = (decoded as { exp?: unknown }).exp;
      if (typeof exp === 'number' && Number.isFinite(exp)) {
        return exp * 1000;
      }
    }
  } catch {
    // Token không đúng định dạng JWT
  }
  return null;
}

export function isTokenExpiringSoon(
  token?: string | null,
  thresholdMs: number = DEFAULT_PROACTIVE_REFRESH_THRESHOLD_MS,
): boolean {
  if (typeof token !== 'string' || !token.trim()) return true;
  const expMs = getTokenExpiryMs(token);
  if (expMs === null) return true;
  return expMs - Date.now() <= thresholdMs;
}

export function getSessionIdFromToken(token?: string | null): string | null {
  if (typeof token !== 'string') return null;
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const decoded: unknown = JSON.parse(decodeBase64UrlUtf8(payload));
    if (decoded && typeof decoded === 'object' && 'sessionId' in decoded) {
      return typeof decoded.sessionId === 'string' ? decoded.sessionId : null;
    }
  } catch {
    // Token không đúng định dạng JWT
  }
  return null;
}
