/**
 * Đọc `sessionId` từ payload của access token. Chỉ dùng để nhận diện phiên trên giao diện,
 * không thay thế việc xác thực chữ ký ở máy chủ.
 */
export function getSessionIdFromToken(token?: string | null): string | null {
  const payload = token?.split('.')[1];
  if (!payload) return null;
  try {
    const decoded: unknown = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    if (decoded && typeof decoded === 'object' && 'sessionId' in decoded) {
      return typeof decoded.sessionId === 'string' ? decoded.sessionId : null;
    }
  } catch {
    // Token không đúng định dạng JWT
  }
  return null;
}
