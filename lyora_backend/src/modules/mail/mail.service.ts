import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { MailTransportMode } from '../../config/mail.config';

const SMTP_CONNECTION_ERROR_CODES = new Set([
  'ETIMEDOUT',
  'ECONNREFUSED',
  'ENOTFOUND',
  'ECONNRESET',
  'ESOCKET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
]);

const DEFAULT_GAS_TIMEOUT_MS = 12000;
const DEFAULT_CIRCUIT_COOLDOWN_MS = 10 * 60 * 1000;
const LOW_QUOTA_WARNING_THRESHOLD = 15;

interface GasWebhookConfig {
  url: string;
  maskedUrl: string;
  secret: string;
  timeoutMs: number;
}

interface GasWebhookResponse {
  ok?: boolean;
  mode?: string;
  error?: string;
  message?: string;
  remainingQuota?: number;
}

interface EmailMessagePayload {
  from: string;
  senderName: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

function isValidGasWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.startsWith('/macros/s/')
    );
  } catch {
    return false;
  }
}

function maskGasWebhookUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}/macros/s/***/exec`;
  } catch {
    return '[invalid-gas-url]';
  }
}

function extractSenderName(from?: string): string {
  if (!from) return 'Lyora';
  const match = from.match(/^\s*"?([^"<]+?)"?\s*<[^>]+>\s*$/);
  return match?.[1]?.trim() || 'Lyora';
}

function isSmtpConnectionError(error: unknown): boolean {
  const err = error as { code?: unknown; message?: unknown } | null;
  const code = typeof err?.code === 'string' ? err.code.toUpperCase() : '';
  if (SMTP_CONNECTION_ERROR_CODES.has(code)) {
    return true;
  }
  const message =
    typeof err?.message === 'string' ? err.message.toLowerCase() : '';
  return (
    message.includes('timeout') ||
    message.includes('connection closed') ||
    message.includes('econnrefused') ||
    message.includes('etimedout') ||
    message.includes('enetunreach')
  );
}

@Injectable()
export class MailService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MailService.name);
  private readonly transportMode: MailTransportMode;
  private readonly smtpHost: string;
  private readonly smtpPort: number;
  private readonly smtpCircuitCooldownMs: number;
  private transporter: nodemailer.Transporter | null = null;
  private gasConfig: GasWebhookConfig | null = null;
  private smtpDisabledUntil = 0;

  constructor(private readonly configService: ConfigService) {
    const rawMode = this.configService
      .get<string>('mail.transport', 'auto')
      ?.trim()
      .toLowerCase();
    this.transportMode =
      rawMode === 'smtp' || rawMode === 'gas' ? rawMode : 'auto';

    this.smtpHost =
      this.configService.get<string>('mail.host') ?? 'smtp.gmail.com';
    this.smtpPort = this.configService.get<number>('mail.port') ?? 465;
    this.smtpCircuitCooldownMs =
      this.configService.get<number>('mail.smtpCircuitCooldownMs') ??
      DEFAULT_CIRCUIT_COOLDOWN_MS;

    const rawGasUrl =
      this.configService.get<string>('mail.gasWebhookUrl')?.trim() ?? '';
    const rawGasSecret =
      this.configService.get<string>('mail.gasSecret')?.trim() ?? '';
    const gasTimeoutMs =
      this.configService.get<number>('mail.gasTimeoutMs') ??
      DEFAULT_GAS_TIMEOUT_MS;

    if (rawGasUrl || rawGasSecret) {
      if (!rawGasUrl || !rawGasSecret) {
        this.logger.warn(
          'Google Apps Script mail fallback bị tắt vì thiếu MAIL_GAS_WEBHOOK_URL hoặc MAIL_GAS_SECRET.',
        );
      } else if (!isValidGasWebhookUrl(rawGasUrl)) {
        this.logger.warn(
          'Google Apps Script mail fallback bị tắt vì MAIL_GAS_WEBHOOK_URL không hợp lệ (chỉ chấp nhận https://script.google.com/macros/s/...).',
        );
      } else {
        this.gasConfig = {
          url: rawGasUrl,
          maskedUrl: maskGasWebhookUrl(rawGasUrl),
          secret: rawGasSecret,
          timeoutMs: gasTimeoutMs,
        };
      }
    }

    const secure = this.configService.get<boolean>('mail.secure');
    const user = this.configService.get<string>('mail.user');
    const pass = this.configService.get<string>('mail.pass');

    if (this.transportMode !== 'gas' && user && pass) {
      const hasGasFallback = this.gasConfig !== null;
      this.transporter = nodemailer.createTransport({
        pool: true,
        maxConnections: 3,
        maxMessages: 100,
        host: this.smtpHost,
        port: this.smtpPort,
        secure,
        connectionTimeout: hasGasFallback ? 8000 : 15000,
        greetingTimeout: hasGasFallback ? 8000 : 15000,
        socketTimeout: hasGasFallback ? 12000 : 20000,
        auth: {
          user,
          pass,
        },
      });
    }
  }

  onModuleInit(): void {
    if (!this.transporter || this.transportMode === 'gas') {
      if (this.transportMode === 'gas' && this.gasConfig) {
        this.logger.log(
          `Đang sử dụng kênh gửi email Google Apps Script (${this.gasConfig.maskedUrl}).`,
        );
      }
      return;
    }

    void this.transporter.verify().catch((err: Error) => {
      if (
        this.transportMode === 'auto' &&
        this.gasConfig &&
        isSmtpConnectionError(err)
      ) {
        this.tripSmtpCircuitBreaker(err.message);
        return;
      }
      this.logger.warn(`SMTP warm-up verify failed: ${err.message}`);
    });
  }

  onModuleDestroy(): void {
    this.transporter?.close();
  }

  get isSmtpConfigured(): boolean {
    return this.transporter !== null;
  }

  get isGasConfigured(): boolean {
    return this.gasConfig !== null;
  }

  get isConfigured(): boolean {
    if (this.transportMode === 'gas') return this.isGasConfigured;
    if (this.transportMode === 'smtp') return this.isSmtpConfigured;
    return this.isSmtpConfigured || this.isGasConfigured;
  }

  private isSmtpCircuitOpen(): boolean {
    return Date.now() < this.smtpDisabledUntil;
  }

  private tripSmtpCircuitBreaker(reason: string): void {
    this.smtpDisabledUntil = Date.now() + this.smtpCircuitCooldownMs;
    const minutes = Math.round(this.smtpCircuitCooldownMs / 60000);
    this.logger.warn(
      `SMTP không khả dụng (${reason}). Tạm ưu tiên fallback qua Google Apps Script trong ${minutes} phút.`,
    );
  }

  /** Endpoint thực tế dùng cho phép đo TCP trong SystemHealthService. */
  getHealthEndpoint(): { host: string; port: number } | null {
    const preferGas =
      this.transportMode === 'gas' ||
      (this.transportMode === 'auto' &&
        this.isGasConfigured &&
        (!this.isSmtpConfigured || this.isSmtpCircuitOpen()));

    if (preferGas && this.gasConfig) {
      return { host: 'script.google.com', port: 443 };
    }
    if (this.isSmtpConfigured && this.smtpHost) {
      return { host: this.smtpHost, port: this.smtpPort };
    }
    if (this.gasConfig) {
      return { host: 'script.google.com', port: 443 };
    }
    return null;
  }

  /** Kiểm tra kết nối dịch vụ email (không gửi thư thật). */
  async verifyConnection(): Promise<void> {
    if (this.transportMode === 'gas') {
      await this.pingGasWebhook();
      return;
    }

    if (this.transportMode === 'smtp') {
      if (!this.transporter) {
        throw new Error('SMTP chưa được cấu hình');
      }
      await this.transporter.verify();
      return;
    }

    // Chế độ auto
    if (this.transporter && !this.isSmtpCircuitOpen()) {
      try {
        await this.transporter.verify();
        this.smtpDisabledUntil = 0;
        return;
      } catch (err) {
        if (!this.gasConfig) {
          throw err;
        }
        if (isSmtpConnectionError(err)) {
          this.tripSmtpCircuitBreaker((err as Error)?.message ?? 'SMTP error');
        } else {
          this.logger.warn(
            `SMTP verify thất bại (${(err as Error)?.message ?? 'không rõ lỗi'}), chuyển sang kiểm tra Google Apps Script.`,
          );
        }
      }
    }

    if (this.gasConfig) {
      await this.pingGasWebhook();
      return;
    }

    throw new Error('Hệ thống gửi thư điện tử chưa được cấu hình');
  }

  async sendOtpEmail(
    to: string,
    otp: string,
    purpose: 'REGISTER' | 'FORGOT_PASSWORD',
  ): Promise<void> {
    if (!this.isConfigured) {
      throw new Error('Hệ thống gửi thư điện tử chưa được cấu hình');
    }

    const from =
      this.configService.get<string>('mail.from') ??
      'Lyora <no-reply@lyora.com>';
    const isRegister = purpose === 'REGISTER';
    const subject = isRegister
      ? '[Lyora] Mã xác thực đăng ký tài khoản'
      : '[Lyora] Mã xác thực đặt lại mật khẩu';

    const actionText = isRegister
      ? 'hoàn tất đăng ký tài khoản trên mạng xã hội Lyora'
      : 'yêu cầu đặt lại mật khẩu tài khoản Lyora của bạn';

    const text = [
      'Xin chào,',
      '',
      `Bạn nhận được email này vì đã có yêu cầu ${actionText}.`,
      `Mã xác thực OTP của bạn là: ${otp}`,
      '',
      'Mã OTP này có hiệu lực trong vòng 5 phút. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.',
      'Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email hoặc liên hệ bộ phận hỗ trợ Lyora.',
    ].join('\n');

    const html = `
      <div style="font-family: 'Be Vietnam Pro', Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #E5E7EB; border-radius: 12px; background-color: #FFFFFF;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h1 style="color: #2563EB; font-size: 28px; margin: 0; font-weight: 700; letter-spacing: -0.5px;">Lyora</h1>
          <p style="color: #6B7280; font-size: 14px; margin: 4px 0 0;">Cộng đồng số — Đăng bài, Chia sẻ &amp; Nhắn tin</p>
        </div>
        <div style="padding: 20px 0; border-top: 1px solid #E5E7EB; border-bottom: 1px solid #E5E7EB;">
          <p style="color: #111827; font-size: 15px; line-height: 1.6; margin: 0 0 16px;">Xin chào,</p>
          <p style="color: #111827; font-size: 15px; line-height: 1.6; margin: 0 0 20px;">
            Bạn nhận được email này vì đã có yêu cầu ${actionText}. Vui lòng nhập mã xác thực OTP bên dưới để tiếp tục:
          </p>
          <div style="text-align: center; margin: 24px 0;">
            <div style="display: inline-block; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #2563EB; background-color: #DBEAFE; padding: 12px 28px; border-radius: 8px; border: 1px dashed #93C5FD;">
              ${otp}
            </div>
          </div>
          <p style="color: #6B7280; font-size: 13px; line-height: 1.5; margin: 0; text-align: center;">
            Mã OTP này có hiệu lực trong vòng <strong>5 phút</strong>. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.
          </p>
        </div>
        <div style="margin-top: 20px; text-align: center;">
          <p style="color: #6B7280; font-size: 12px; margin: 0;">
            Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email hoặc liên hệ bộ phận hỗ trợ Lyora.
          </p>
        </div>
      </div>
    `;

    const payload: EmailMessagePayload = {
      from,
      senderName: extractSenderName(from),
      to,
      subject,
      html,
      text,
    };

    if (this.transportMode === 'gas') {
      await this.sendViaGas(payload);
      return;
    }

    if (this.transportMode === 'smtp') {
      await this.sendViaSmtp(payload);
      return;
    }

    // Chế độ auto: ưu tiên SMTP, lỗi tự fallback sang Google Apps Script
    if (this.transporter && !this.isSmtpCircuitOpen()) {
      try {
        await this.sendViaSmtp(payload);
        this.smtpDisabledUntil = 0;
        return;
      } catch (err) {
        if (!this.gasConfig) {
          throw err;
        }
        const message = (err as Error)?.message ?? 'không rõ lỗi';
        if (isSmtpConnectionError(err)) {
          this.tripSmtpCircuitBreaker(message);
        } else {
          this.logger.warn(
            `Gửi email qua SMTP thất bại (${message}), đang fallback sang Google Apps Script.`,
          );
        }
      }
    }

    if (!this.gasConfig) {
      throw new Error('Không có kênh gửi email khả dụng');
    }

    await this.sendViaGas(payload);
  }

  private async sendViaSmtp(payload: EmailMessagePayload): Promise<void> {
    if (!this.transporter) {
      throw new Error('SMTP chưa được cấu hình');
    }
    await this.transporter.sendMail({
      from: payload.from,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
  }

  private async sendViaGas(payload: EmailMessagePayload): Promise<void> {
    const result = await this.callGasWebhook({
      action: 'send',
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
      senderName: payload.senderName,
    });
    this.logger.log(
      `Đã gửi email qua Google Apps Script (${this.gasConfig?.maskedUrl})${
        typeof result.remainingQuota === 'number'
          ? ` [quota còn lại: ${result.remainingQuota}]`
          : ''
      }.`,
    );
  }

  private async pingGasWebhook(): Promise<void> {
    await this.callGasWebhook({ action: 'ping' });
  }

  private async callGasWebhook(
    body: Record<string, unknown>,
  ): Promise<GasWebhookResponse> {
    if (!this.gasConfig) {
      throw new Error('Google Apps Script mail fallback chưa được cấu hình');
    }

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      this.gasConfig.timeoutMs,
    );

    try {
      const response = await fetch(this.gasConfig.url, {
        method: 'POST',
        redirect: 'follow',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({
          ...body,
          secret: this.gasConfig.secret,
        }),
        signal: controller.signal,
      });

      const rawText = await response.text();

      if (!response.ok) {
        throw new Error(`Google Apps Script trả mã HTTP ${response.status}`);
      }

      let parsed: GasWebhookResponse;
      try {
        parsed = JSON.parse(rawText) as GasWebhookResponse;
      } catch {
        throw new Error(
          'Google Apps Script không trả JSON hợp lệ (kiểm tra quyền deploy "Who has access: Anyone").',
        );
      }

      if (!parsed || parsed.ok !== true) {
        const errorCode =
          typeof parsed?.error === 'string' && parsed.error
            ? parsed.error
            : 'GAS_UNKNOWN_ERROR';
        const errorDetail =
          typeof parsed?.message === 'string' && parsed.message
            ? `: ${parsed.message}`
            : '';
        if (errorCode === 'UNAUTHORIZED') {
          throw Object.assign(
            new Error(
              'Google Apps Script từ chối xác thực (MAIL_GAS_SECRET không khớp).',
            ),
            { code: 'EAUTH' },
          );
        }
        throw new Error(
          `Google Apps Script báo lỗi ${errorCode}${errorDetail}`,
        );
      }

      if (
        typeof parsed.remainingQuota === 'number' &&
        parsed.remainingQuota <= LOW_QUOTA_WARNING_THRESHOLD
      ) {
        this.logger.warn(
          `Quota gửi email Google Apps Script sắp hết: còn ${parsed.remainingQuota} lượt/ngày.`,
        );
      }

      return parsed;
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') {
        throw Object.assign(
          new Error(
            `Google Apps Script quá thời gian chờ (${this.gasConfig.timeoutMs}ms).`,
          ),
          { code: 'ETIMEDOUT' },
        );
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}
