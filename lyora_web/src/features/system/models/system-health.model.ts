import type {
  SystemFindingSeverity,
  SystemOverallStatus,
  SystemServiceHealth,
  SystemServiceKey,
  SystemServiceStatus,
  SystemSpeedRating,
} from '../types/system-settings.types';

export const SYSTEM_SERVICE_META: Record<
  SystemServiceKey,
  { label: string; role: string }
> = {
  DATABASE: { label: 'Cơ sở dữ liệu', role: 'Lưu bài viết, tài khoản, tin nhắn' },
  REDIS: { label: 'Redis', role: 'Phiên đăng nhập và bộ nhớ đệm' },
  EMAIL: { label: 'Email', role: 'Gửi mã xác thực OTP' },
  CLOUDINARY: { label: 'Cloudinary', role: 'Lưu ảnh, video, âm thanh' },
};

export const SYSTEM_SERVICE_STATUS_LABELS: Record<SystemServiceStatus, string> = {
  OPERATIONAL: 'Hoạt động tốt',
  SLOW: 'Phản hồi chậm',
  DOWN: 'Mất kết nối',
  NOT_CONFIGURED: 'Chưa cấu hình',
};

export const SYSTEM_SPEED_LABELS: Record<SystemSpeedRating, string> = {
  VERY_FAST: 'Rất nhanh',
  FAST: 'Nhanh',
  MODERATE: 'Trung bình',
  SLOW: 'Chậm',
};

export const SYSTEM_OVERALL_LABELS: Record<SystemOverallStatus, string> = {
  HEALTHY: 'Hệ thống ổn định',
  WARNING: 'Cần chú ý',
  CRITICAL: 'Sự cố nghiêm trọng',
};

export const SYSTEM_FINDING_SEVERITY_LABELS: Record<SystemFindingSeverity, string> = {
  INFO: 'Thông tin',
  WARNING: 'Cần chú ý',
  CRITICAL: 'Nghiêm trọng',
};

export function formatMs(value: number | null): string {
  return value === null ? '—' : `${value.toLocaleString('vi-VN')} ms`;
}

export function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (days > 0) return `${days} ngày ${hours} giờ`;
  if (hours > 0) return `${hours} giờ ${minutes} phút`;
  return `${minutes} phút`;
}

/** Tỷ lệ độ trễ so với ngưỡng bị coi là chậm, để vẽ thanh đo (tối đa 100%). */
export function getLatencyLoadPct(service: SystemServiceHealth): number {
  if (service.latencyMs === null) return 0;
  return Math.min(
    100,
    Math.max(3, Math.round((service.latencyMs / service.slowThresholdMs) * 100)),
  );
}
