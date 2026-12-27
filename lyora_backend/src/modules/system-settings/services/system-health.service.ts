import { HttpException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { RedisService } from '../../../redis/redis.service';
import { AiService } from '../../ai/ai.service';
import {
  AiActorRole,
  AiFeatureType,
  AiUsageStatus,
} from '../../ai/enums/ai-telemetry.enums';
import { AiUsageRecorderService } from '../../ai/services/ai-usage-recorder.service';
import { MailService } from '../../mail/mail.service';
import { CloudinaryService } from '../../posts/services/cloudinary.service';
import type {
  SystemHealthAssessment,
  SystemHealthFinding,
  SystemHealthReport,
  SystemOverallStatus,
  SystemServiceHealth,
  SystemServiceKey,
  SystemSpeedRating,
} from '../interfaces/system-health.interface';
import {
  measureTcpConnectMs,
  parseEndpoint,
  type TcpEndpoint,
} from '../utils/tcp-connect.util';

const PROBE_TIMEOUT_MS = 8000;
const MAX_FINDINGS = 6;

const SLOW_THRESHOLD_MS: Record<SystemServiceKey, number> = {
  DATABASE: 300,
  REDIS: 150,
  EMAIL: 4000,
  CLOUDINARY: 1500,
};

const OVERALL_RANK: Record<SystemOverallStatus, number> = {
  HEALTHY: 0,
  WARNING: 1,
  CRITICAL: 2,
};

const SERVICE_KEYS = Object.keys(SLOW_THRESHOLD_MS) as SystemServiceKey[];

const ASSESSMENT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    overallStatus: {
      type: 'string',
      enum: ['HEALTHY', 'WARNING', 'CRITICAL'],
    },
    summary: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          service: { type: 'string', enum: [...SERVICE_KEYS, 'SYSTEM'] },
          severity: { type: 'string', enum: ['INFO', 'WARNING', 'CRITICAL'] },
          title: { type: 'string' },
          detail: { type: 'string' },
          recommendation: { type: 'string' },
        },
        required: ['service', 'severity', 'title', 'detail', 'recommendation'],
      },
    },
  },
  required: ['overallStatus', 'summary', 'findings'],
};

const ASSESSMENT_INSTRUCTION = [
  'Bạn là kỹ sư vận hành của nền tảng cộng đồng Lyora. Hãy đánh giá tình trạng hệ thống từ số liệu đo được, viết bằng tiếng Việt rõ ràng, dễ hiểu với quản trị viên không chuyên kỹ thuật.',
  'Ý nghĩa số liệu: connectMs là thời gian mở kết nối mới; latencyMs là độ trễ phản hồi trung bình; slowThresholdMs là ngưỡng bị coi là chậm; đơn vị mili giây.',
  'Vai trò: DATABASE lưu toàn bộ dữ liệu; REDIS lưu phiên đăng nhập và bộ nhớ đệm, khi mất kết nối hệ thống tạm dùng bộ nhớ của tiến trình; EMAIL gửi mã OTP đăng ký và đặt lại mật khẩu; CLOUDINARY lưu ảnh, video, âm thanh.',
  'CHỈ kết luận dựa trên số liệu được cung cấp, KHÔNG bịa nguyên nhân hay con số. Khi suy đoán nguyên nhân phải nói rõ là khả năng.',
  'summary: 2-3 câu. findings: 1-6 mục, sắp theo mức nghiêm trọng giảm dần, mỗi mục nêu ảnh hưởng tới người dùng và một khuyến nghị cụ thể.',
].join('\n');

interface RawAssessment {
  overallStatus?: unknown;
  summary?: unknown;
  findings?: unknown;
}

interface ProbeDefinition {
  service: SystemServiceKey;
  isConfigured: boolean;
  notConfiguredMessage: string;
  endpoint: TcpEndpoint | null;
  samples: number;
  run: () => Promise<unknown>;
}

function toText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function resolveSpeed(latencyMs: number, slowMs: number): SystemSpeedRating {
  if (latencyMs > slowMs) return 'SLOW';
  if (latencyMs > slowMs * 0.6) return 'MODERATE';
  if (latencyMs > slowMs * 0.25) return 'FAST';
  return 'VERY_FAST';
}

/** Chỉ trả thông điệp an toàn; chi tiết lỗi gốc (có thể chứa host, tài khoản) nằm trong log máy chủ. */
function describeProbeError(error: unknown): string {
  const raw = error as { code?: unknown; http_code?: unknown } | null;
  const code = typeof raw?.code === 'string' ? raw.code : '';
  if (code === 'PROBE_TIMEOUT' || code === 'ETIMEDOUT') {
    return 'Quá thời gian chờ phản hồi.';
  }
  if (code === 'EAUTH' || code === '28P01' || raw?.http_code === 401) {
    return 'Thông tin xác thực bị từ chối. Kiểm tra lại cấu hình trên máy chủ.';
  }
  if (['ECONNREFUSED', 'ENOTFOUND', 'ECONNRESET', 'ESOCKET'].includes(code)) {
    return 'Không kết nối được tới máy chủ dịch vụ.';
  }
  return 'Dịch vụ không phản hồi đúng. Xem nhật ký máy chủ để biết chi tiết.';
}

async function withTimeout<T>(task: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              Object.assign(new Error('Probe timed out'), {
                code: 'PROBE_TIMEOUT',
              }),
            ),
          PROBE_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

@Injectable()
export class SystemHealthService {
  private readonly logger = new Logger(SystemHealthService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly redisService: RedisService,
    private readonly mailService: MailService,
    private readonly cloudinaryService: CloudinaryService,
    private readonly configService: ConfigService,
    private readonly aiService: AiService,
    private readonly aiUsageRecorderService: AiUsageRecorderService,
  ) {}

  async getReport(): Promise<SystemHealthReport> {
    const services = await Promise.all(
      this.buildProbes().map((probe) => this.runProbe(probe)),
    );
    return {
      checkedAt: new Date().toISOString(),
      overallStatus: this.resolveOverallStatus(services),
      uptimeSeconds: Math.floor(process.uptime()),
      memoryUsedMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      services,
    };
  }

  async assess(admin: AuthenticatedUser): Promise<SystemHealthAssessment> {
    const report = await this.getReport();
    const startedAt = Date.now();
    const baseLog = {
      feature: AiFeatureType.SYSTEM_HEALTH_ASSESSMENT,
      provider: this.aiService.providerName,
      userId: admin.id,
      actorRole: AiActorRole.ADMIN,
      targets: [{ type: 'SYSTEM_HEALTH' as const }],
    };

    try {
      const result =
        await this.aiService.generateStructuredWithMeta<RawAssessment>({
          systemInstruction: ASSESSMENT_INSTRUCTION,
          userPrompt: `Số liệu đo lúc ${report.checkedAt}:\n${JSON.stringify(report, null, 2)}`,
          responseSchema: ASSESSMENT_SCHEMA,
          maxOutputTokens: 2048,
          temperature: 0.2,
        });
      const summary = toText(result.data?.summary, 1000);
      if (!summary) {
        throw new HttpException('AI trả về kết quả đánh giá rỗng.', 502);
      }

      const overallStatus = this.mergeOverallStatus(
        result.data?.overallStatus,
        report.overallStatus,
      );
      void this.aiUsageRecorderService.record({
        ...baseLog,
        status: AiUsageStatus.SUCCESS,
        modelName: result.modelName,
        isFallback: result.modelName !== this.aiService.modelName,
        latencyMs: Date.now() - startedAt,
        usage: result.usage ?? null,
        metadata: { overallStatus },
      });

      return {
        assessedAt: new Date().toISOString(),
        overallStatus,
        summary,
        findings: this.sanitizeFindings(result.data?.findings),
        modelName: result.modelName,
        report,
      };
    } catch (error) {
      const status = error instanceof HttpException ? error.getStatus() : 502;
      void this.aiUsageRecorderService.record({
        ...baseLog,
        status:
          status === 429 ? AiUsageStatus.RATE_LIMITED : AiUsageStatus.ERROR,
        errorCode: status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
        modelName: this.aiService.modelName,
        latencyMs: Date.now() - startedAt,
      });
      const message =
        status === 503
          ? 'Dịch vụ AI chưa được cấu hình trên máy chủ.'
          : status === 429
            ? 'Hệ thống AI đang quá tải, vui lòng thử lại sau.'
            : 'AI chưa thể đánh giá hệ thống lúc này, vui lòng thử lại.';
      throw new HttpException(message, status);
    }
  }

  private buildProbes(): ProbeDefinition[] {
    const redisHost = this.configService.get<string>('redis.host');
    const mailHost = this.configService.get<string>('mail.host');
    return [
      {
        service: 'DATABASE',
        isConfigured: true,
        notConfiguredMessage: '',
        endpoint: parseEndpoint(
          this.configService.get<string>('database.url'),
          5432,
        ),
        samples: 3,
        run: () => this.dataSource.query('SELECT 1'),
      },
      {
        service: 'REDIS',
        isConfigured: this.redisService.isConfigured,
        notConfiguredMessage:
          'Chưa cấu hình Redis, hệ thống đang dùng bộ nhớ tạm của tiến trình.',
        endpoint:
          parseEndpoint(this.configService.get<string>('redis.url'), 6379) ??
          (redisHost
            ? {
                host: redisHost,
                port: this.configService.get<number>('redis.port', 6379),
              }
            : null),
        samples: 3,
        run: () => this.redisService.ping(),
      },
      {
        service: 'EMAIL',
        isConfigured: this.mailService.isConfigured,
        notConfiguredMessage:
          'Chưa cấu hình dịch vụ gửi email (SMTP hoặc Google Apps Script), không thể gửi mã OTP.',
        endpoint:
          this.mailService.getHealthEndpoint?.() ??
          (mailHost
            ? {
                host: mailHost,
                port: this.configService.get<number>('mail.port', 587),
              }
            : null),
        samples: 1,
        run: () => this.mailService.verifyConnection(),
      },
      {
        service: 'CLOUDINARY',
        isConfigured: this.cloudinaryService.isConfigured,
        notConfiguredMessage:
          'Chưa cấu hình Cloudinary, không thể tải ảnh và video lên.',
        endpoint: { host: 'api.cloudinary.com', port: 443 },
        samples: 1,
        run: () => this.cloudinaryService.ping(),
      },
    ];
  }

  private async runProbe(probe: ProbeDefinition): Promise<SystemServiceHealth> {
    const slowThresholdMs = SLOW_THRESHOLD_MS[probe.service];
    const base: SystemServiceHealth = {
      service: probe.service,
      status: 'NOT_CONFIGURED',
      connectMs: null,
      latencyMs: null,
      minLatencyMs: null,
      maxLatencyMs: null,
      sampleCount: 0,
      slowThresholdMs,
      speed: null,
      message: probe.notConfiguredMessage,
    };
    if (!probe.isConfigured) return base;

    const connectMs = probe.endpoint
      ? await measureTcpConnectMs(probe.endpoint)
      : null;
    const roundedConnectMs = connectMs === null ? null : Math.round(connectMs);

    const samples: number[] = [];
    try {
      for (let i = 0; i < probe.samples; i += 1) {
        const startedAt = performance.now();
        await withTimeout(probe.run());
        samples.push(performance.now() - startedAt);
      }
    } catch (error) {
      this.logger.warn(
        `Kiểm tra ${probe.service} thất bại: ${(error as Error)?.message ?? 'không rõ lỗi'}`,
      );
      return {
        ...base,
        status: 'DOWN',
        connectMs: roundedConnectMs,
        message: describeProbeError(error),
      };
    }

    const latencyMs = Math.max(
      1,
      Math.round(samples.reduce((sum, ms) => sum + ms, 0) / samples.length),
    );
    const speed = resolveSpeed(latencyMs, slowThresholdMs);
    return {
      ...base,
      status: speed === 'SLOW' ? 'SLOW' : 'OPERATIONAL',
      connectMs: roundedConnectMs,
      latencyMs,
      minLatencyMs: Math.max(1, Math.round(Math.min(...samples))),
      maxLatencyMs: Math.max(1, Math.round(Math.max(...samples))),
      sampleCount: samples.length,
      speed,
      message:
        speed === 'SLOW'
          ? 'Kết nối được nhưng phản hồi chậm hơn ngưỡng cho phép.'
          : 'Kết nối ổn định.',
    };
  }

  private resolveOverallStatus(
    services: SystemServiceHealth[],
  ): SystemOverallStatus {
    if (services.some((s) => s.service === 'DATABASE' && s.status === 'DOWN')) {
      return 'CRITICAL';
    }
    return services.every((s) => s.status === 'OPERATIONAL')
      ? 'HEALTHY'
      : 'WARNING';
  }

  /** AI không được đánh giá nhẹ hơn kết quả đo thực tế. */
  private mergeOverallStatus(
    raw: unknown,
    measured: SystemOverallStatus,
  ): SystemOverallStatus {
    const fromAi =
      typeof raw === 'string' && raw in OVERALL_RANK
        ? (raw as SystemOverallStatus)
        : measured;
    return OVERALL_RANK[fromAi] > OVERALL_RANK[measured] ? fromAi : measured;
  }

  private sanitizeFindings(raw: unknown): SystemHealthFinding[] {
    if (!Array.isArray(raw)) return [];
    return (raw as Array<Record<string, unknown> | null>)
      .map((item): SystemHealthFinding => ({
        service: SERVICE_KEYS.includes(item?.service as SystemServiceKey)
          ? (item?.service as SystemServiceKey)
          : 'SYSTEM',
        severity:
          item?.severity === 'CRITICAL' || item?.severity === 'WARNING'
            ? item.severity
            : 'INFO',
        title: toText(item?.title, 160),
        detail: toText(item?.detail, 600),
        recommendation: toText(item?.recommendation, 600),
      }))
      .filter((item) => item.title.length > 0)
      .slice(0, MAX_FINDINGS);
  }
}
