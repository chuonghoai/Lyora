import type { AdminAiActivityTarget } from '@/features/admin-ai';
import { getAdminUserDetailPath, ROUTES } from '@/routes/paths';

/** Đường dẫn tới màn hình quản trị chứa nội dung AI đã xử lý; null khi không mở được. */
export function getAiActivityTargetPath(
  target: AdminAiActivityTarget,
): string | null {
  if (!target.isAvailable) return null;
  switch (target.type) {
    case 'POST':
      return target.id
        ? `${ROUTES.ADMIN.POSTS}?postId=${encodeURIComponent(target.id)}`
        : null;
    case 'POST_REVIEW':
      return target.id
        ? `${ROUTES.ADMIN.POSTS}?tab=ai-reviews&reviewId=${encodeURIComponent(target.id)}`
        : null;
    case 'USER':
      return target.id ? getAdminUserDetailPath(target.id) : null;
    case 'AI_SETTINGS':
      return ROUTES.ADMIN.AI;
    case 'SYSTEM_HEALTH':
      return `${ROUTES.ADMIN.SETTINGS}?tab=health`;
    default:
      return null;
  }
}
