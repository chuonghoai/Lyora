import { HttpException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import type { RedisService } from '../../redis/redis.service';
import type { AiService } from '../ai/ai.service';
import type { AiUsageRecorderService } from '../ai/services/ai-usage-recorder.service';
import type { MailService } from '../mail/mail.service';
import type { CloudinaryService } from '../posts/services/cloudinary.service';
import { SystemHealthService } from './services/system-health.service';

jest.mock('./utils/tcp-connect.util', () => ({
  ...jest.requireActual<object>('./utils/tcp-connect.util'),
  measureTcpConnectMs: jest.fn().mockResolvedValue(12.4),
}));

const admin = { id: 'admin-1', role: UserRole.ADMIN } as AuthenticatedUser;

function setup() {
  const query = jest.fn().mockResolvedValue([]);
  const ping = jest.fn().mockResolvedValue(undefined);
  const generate = jest.fn();
  const record = jest.fn().mockResolvedValue(undefined);
  const mail = { isConfigured: true, verifyConnection: jest.fn() };
  const service = new SystemHealthService(
    { query } as unknown as DataSource,
    { isConfigured: true, ping } as unknown as RedisService,
    mail as unknown as MailService,
    { isConfigured: true, ping: jest.fn() } as unknown as CloudinaryService,
    { get: jest.fn() } as unknown as ConfigService,
    {
      providerName: 'gemini',
      modelName: 'model-a',
      generateStructuredWithMeta: generate,
    } as unknown as AiService,
    { record } as unknown as AiUsageRecorderService,
  );
  return { service, query, ping, generate, record, mail };
}

describe('SystemHealthService', () => {
  it('đo nhiều lần và báo ổn định khi mọi dịch vụ phản hồi nhanh', async () => {
    const { service, query } = setup();
    const report = await service.getReport();

    expect(report.overallStatus).toBe('HEALTHY');
    expect(query).toHaveBeenCalledTimes(3);
    expect(report.services[0]).toMatchObject({
      service: 'DATABASE',
      status: 'OPERATIONAL',
      sampleCount: 3,
      speed: 'VERY_FAST',
    });
    expect(report.services[3].connectMs).toBe(12);
  });

  it('báo chậm khi độ trễ vượt ngưỡng', async () => {
    const { service, ping } = setup();
    ping.mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 200)),
    );
    const report = await service.getReport();
    expect(report.services[1]).toMatchObject({ status: 'SLOW', speed: 'SLOW' });
    expect(report.overallStatus).toBe('WARNING');
  });

  it('không làm lộ chi tiết lỗi gốc khi dịch vụ hỏng', async () => {
    const { service, query, mail } = setup();
    query.mockRejectedValue(new Error('connect db.secret-host.local'));
    mail.isConfigured = false;
    const report = await service.getReport();

    expect(report.overallStatus).toBe('CRITICAL');
    expect(report.services[0].status).toBe('DOWN');
    expect(report.services[2].status).toBe('NOT_CONFIGURED');
    expect(JSON.stringify(report)).not.toContain('secret-host');
  });

  it('AI không được đánh giá nhẹ hơn số liệu đo và kết quả được ghi nhật ký', async () => {
    const { service, query, generate, record } = setup();
    query.mockRejectedValue(new Error('down'));
    generate.mockResolvedValue({
      data: {
        overallStatus: 'HEALTHY',
        summary: 'Mọi thứ ổn.',
        findings: [
          { service: 'LẠ', severity: 'X', title: 'Mục 1' },
          { title: '' },
        ],
      },
      modelName: 'model-a',
    });
    const result = await service.assess(admin);

    expect(result.overallStatus).toBe('CRITICAL');
    expect(result.findings).toEqual([
      {
        service: 'SYSTEM',
        severity: 'INFO',
        title: 'Mục 1',
        detail: '',
        recommendation: '',
      },
    ]);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: 'SYSTEM_HEALTH_ASSESSMENT',
        status: 'SUCCESS',
        targets: [{ type: 'SYSTEM_HEALTH' }],
      }),
    );
  });

  it('trả thông báo dễ hiểu khi AI quá tải', async () => {
    const { service, generate, record } = setup();
    generate.mockRejectedValue(new HttpException('x', 429));
    await expect(service.assess(admin)).rejects.toThrow(
      'Hệ thống AI đang quá tải, vui lòng thử lại sau.',
    );
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'RATE_LIMITED' }),
    );
  });
});
