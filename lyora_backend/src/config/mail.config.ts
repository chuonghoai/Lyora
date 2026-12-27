import { registerAs } from '@nestjs/config';

export type MailTransportMode = 'auto' | 'smtp' | 'gas';

function parseTransportMode(raw?: string): MailTransportMode {
  const normalized = raw?.trim().toLowerCase();
  if (normalized === 'smtp' || normalized === 'gas' || normalized === 'auto') {
    return normalized;
  }
  return 'auto';
}

function stripQuotes(raw?: string): string {
  return raw?.trim().replace(/^["']|["']$/g, '') ?? '';
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export default registerAs('mail', () => ({
  transport: parseTransportMode(process.env.MAIL_TRANSPORT),
  host: process.env.SMTP_HOST ?? 'smtp.gmail.com',
  port: parsePositiveInt(process.env.SMTP_PORT, 465),
  secure: process.env.SMTP_SECURE === 'true' || process.env.SMTP_PORT === '465',
  user: process.env.SMTP_USER ?? '',
  pass: stripQuotes(process.env.SMTP_PASS),
  from: process.env.SMTP_FROM ?? 'Lyora <no-reply@lyora.com>',
  gasWebhookUrl: stripQuotes(process.env.MAIL_GAS_WEBHOOK_URL),
  gasSecret: stripQuotes(process.env.MAIL_GAS_SECRET),
  gasTimeoutMs: parsePositiveInt(process.env.MAIL_GAS_TIMEOUT_MS, 12000),
  smtpCircuitCooldownMs: parsePositiveInt(
    process.env.MAIL_SMTP_CIRCUIT_COOLDOWN_MS,
    10 * 60 * 1000,
  ),
}));
