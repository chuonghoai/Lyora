import { z } from 'zod';
import type { FriendSuggestionMode } from '../types/friend.types';

export const FRIEND_SUGGESTION_MODE_OPTIONS: ReadonlyArray<{
  value: FriendSuggestionMode;
  label: string;
  description: string;
}> = [
  {
    value: 'ALL',
    label: 'Tất cả',
    description: 'Kết hợp bạn chung, khu vực gần bạn và điểm chung nổi bật.',
  },
  {
    value: 'NEARBY',
    label: 'Quanh đây',
    description: 'Ưu tiên thành viên gần vị trí của bạn hoặc cùng khu vực sinh sống.',
  },
  {
    value: 'MUTUAL',
    label: 'Bạn chung',
    description: 'Ưu tiên người có cùng vòng kết nối bạn bè thân thiết với bạn.',
  },
  {
    value: 'COMMON',
    label: 'Điểm chung',
    description: 'Cùng trường học, nơi làm việc, quê quán, sở thích hoặc nhóm trò chuyện.',
  },
] as const;

export const NEARBY_RADIUS_OPTIONS = [5, 15, 25, 50] as const;
export type NearbyRadiusOption = (typeof NEARBY_RADIUS_OPTIONS)[number];
export const DEFAULT_NEARBY_RADIUS_KM: NearbyRadiusOption = 25;

export const friendSuggestionModeSchema = z.enum([
  'ALL',
  'NEARBY',
  'MUTUAL',
  'COMMON',
]);

export const updateNearbyLocationSchema = z.object({
  latitude: z
    .number()
    .finite('Vĩ độ không hợp lệ')
    .min(-90, 'Vĩ độ không hợp lệ')
    .max(90, 'Vĩ độ không hợp lệ'),
  longitude: z
    .number()
    .finite('Kinh độ không hợp lệ')
    .min(-180, 'Kinh độ không hợp lệ')
    .max(180, 'Kinh độ không hợp lệ'),
  enabled: z.boolean().optional().default(true),
});

export function parseSuggestionModeParam(
  raw?: string | null,
): FriendSuggestionMode {
  if (!raw) return 'ALL';
  const normalized = raw.trim().toUpperCase();
  const parsed = friendSuggestionModeSchema.safeParse(normalized);
  return parsed.success ? parsed.data : 'ALL';
}
