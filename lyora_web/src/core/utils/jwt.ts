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
