import type { Request } from 'express';

export interface ParsedDeviceInfo {
  browser: string;
  os: string;
  deviceLabel: string;
}

export interface RequestSessionMeta {
  userAgent: string | null;
  ip: string | null;
}

export function extractRequestSessionMeta(req: Request): RequestSessionMeta {
  const rawUa = req.headers['user-agent'];
  const userAgent =
    typeof rawUa === 'string' && rawUa.trim().length > 0
      ? rawUa.trim().slice(0, 512)
      : null;

  const forwardedFor = req.headers['x-forwarded-for'];
  let ip: string | null = null;
  if (typeof forwardedFor === 'string' && forwardedFor.trim().length > 0) {
    ip = forwardedFor.split(',')[0]?.trim() || null;
  } else if (Array.isArray(forwardedFor) && forwardedFor.length > 0) {
    ip = forwardedFor[0]?.split(',')[0]?.trim() || null;
  } else if (typeof req.ip === 'string' && req.ip.trim().length > 0) {
    ip = req.ip.trim();
  } else if (req.socket?.remoteAddress) {
    ip = req.socket.remoteAddress.trim();
  }

  return { userAgent, ip };
}

export function parseUserAgent(userAgent?: string | null): ParsedDeviceInfo {
  const ua = userAgent?.trim() ?? '';
  if (!ua) {
    return {
      browser: 'Trình duyệt không xác định',
      os: 'Thiết bị không xác định',
      deviceLabel: 'Thiết bị không xác định',
    };
  }

  let browser = 'Trình duyệt không xác định';
  if (/Edg\//i.test(ua)) {
    browser = 'Microsoft Edge';
  } else if (/OPR\/|Opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/SamsungBrowser\//i.test(ua)) {
    browser = 'Samsung Internet';
  } else if (/Chrome\/|CriOS\//i.test(ua)) {
    browser = 'Google Chrome';
  } else if (/Firefox\/|FxiOS\//i.test(ua)) {
    browser = 'Mozilla Firefox';
  } else if (/Safari\//i.test(ua)) {
    browser = 'Safari';
  } else if (/PostmanRuntime/i.test(ua)) {
    browser = 'Postman';
  } else if (/curl\//i.test(ua)) {
    browser = 'curl';
  }

  let os = 'Hệ điều hành không xác định';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    os = /iPad/i.test(ua) ? 'iPadOS' : 'iOS';
  } else if (/Android/i.test(ua)) {
    os = 'Android';
  } else if (/Windows NT/i.test(ua)) {
    os = 'Windows';
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    os = 'macOS';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  return {
    browser,
    os,
    deviceLabel: `${browser} trên ${os}`,
  };
}

export function maskIpAddress(ip?: string | null): string | null {
  const trimmed = ip?.trim();
  if (!trimmed) {
    return null;
  }

  const normalized = trimmed.replace(/^::ffff:/i, '');
  const ipv4Parts = normalized.split('.');
  if (ipv4Parts.length === 4 && ipv4Parts.every((p) => /^\d{1,3}$/.test(p))) {
    return `${ipv4Parts[0]}.${ipv4Parts[1]}.${ipv4Parts[2]}.***`;
  }

  if (normalized.includes(':')) {
    if (normalized === '::1') {
      return '::***';
    }
    const ipv6Parts = normalized.split(':').filter((part) => part.length > 0);
    if (ipv6Parts.length >= 2) {
      return `${ipv6Parts.slice(0, 2).join(':')}:****:****`;
    }
    return '****:****';
  }

  return '***';
}
