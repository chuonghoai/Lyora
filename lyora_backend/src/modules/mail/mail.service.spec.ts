import type { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

const VALID_GAS_URL = 'https://script.google.com/macros/s/test-deploy-id/exec';
const TEST_SECRET = 'test-gas-secret-placeholder-123456';

function buildConfig(overrides: Record<string, unknown> = {}): ConfigService {
  const values: Record<string, unknown> = {
    'mail.transport': 'auto',
    'mail.host': 'smtp.gmail.com',
    'mail.port': 465,
    'mail.secure': true,
    'mail.user': 'sender@gmail.com',
    'mail.pass': 'app-password',
    'mail.from': 'Lyora <no-reply@lyora.com>',
    'mail.gasWebhookUrl': VALID_GAS_URL,
    'mail.gasSecret': TEST_SECRET,
    'mail.gasTimeoutMs': 5000,
    'mail.smtpCircuitCooldownMs': 600000,
    ...overrides,
  };
  return {
    get: jest.fn((key: string, defaultValue?: unknown) =>
      key in values ? values[key] : defaultValue,
    ),
  } as unknown as ConfigService;
}

describe('MailService', () => {
  const mockedCreateTransport =
    nodemailer.createTransport as jest.MockedFunction<
      typeof nodemailer.createTransport
    >;
  const sendMailMock = jest.fn();
  const verifyMock = jest.fn();
  const closeMock = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedCreateTransport.mockReturnValue({
      sendMail: sendMailMock,
      verify: verifyMock,
      close: closeMock,
    } as unknown as nodemailer.Transporter);
    sendMailMock.mockResolvedValue({ messageId: 'smtp-1' });
    verifyMock.mockResolvedValue(true);
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: jest
        .fn()
        .mockResolvedValue(
          JSON.stringify({ ok: true, mode: 'send', remainingQuota: 95 }),
        ),
    }) as typeof fetch;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('ưu tiên gửi qua SMTP ở chế độ auto khi SMTP hoạt động bình thường', async () => {
    const service = new MailService(buildConfig());
    await service.sendOtpEmail('user@example.com', '123456', 'REGISTER');

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'user@example.com',
        subject: '[Lyora] Mã xác thực đăng ký tài khoản',
        text: expect.stringContaining('123456') as string,
        html: expect.stringContaining('123456') as string,
      }),
    );
    expect(global.fetch).not.toHaveBeenCalled();
    expect(service.getHealthEndpoint()).toEqual({
      host: 'smtp.gmail.com',
      port: 465,
    });
  });

  it('tự động fallback sang Google Apps Script khi SMTP timeout và mở circuit breaker', async () => {
    sendMailMock.mockRejectedValue(
      Object.assign(new Error('Connection timeout'), { code: 'ETIMEDOUT' }),
    );
    const service = new MailService(buildConfig());

    await service.sendOtpEmail('user@example.com', '654321', 'FORGOT_PASSWORD');

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const fetchCalls = (global.fetch as jest.Mock).mock.calls as Array<
      [string, RequestInit]
    >;
    const [calledUrl, calledInit] = fetchCalls[0];
    expect(calledUrl).toBe(VALID_GAS_URL);
    expect(calledInit).toMatchObject({
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    });
    const parsedBody = JSON.parse(
      typeof calledInit.body === 'string' ? calledInit.body : '{}',
    ) as Record<string, unknown>;
    expect(parsedBody).toMatchObject({
      action: 'send',
      secret: TEST_SECRET,
      to: 'user@example.com',
      senderName: 'Lyora',
      subject: '[Lyora] Mã xác thực đặt lại mật khẩu',
    });
    expect(service.getHealthEndpoint()).toEqual({
      host: 'script.google.com',
      port: 443,
    });

    // Lần gọi thứ 2 phải bỏ qua SMTP nhờ circuit breaker
    await service.sendOtpEmail('user@example.com', '111222', 'REGISTER');
    expect(sendMailMock).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('chế độ gas bỏ qua khởi tạo SMTP và gửi trực tiếp qua script.google.com', async () => {
    const service = new MailService(buildConfig({ 'mail.transport': 'gas' }));
    service.onModuleInit();

    expect(mockedCreateTransport).not.toHaveBeenCalled();
    expect(service.isConfigured).toBe(true);
    expect(service.isSmtpConfigured).toBe(false);
    expect(service.isGasConfigured).toBe(true);
    expect(service.getHealthEndpoint()).toEqual({
      host: 'script.google.com',
      port: 443,
    });

    await service.sendOtpEmail('user@example.com', '999888', 'REGISTER');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('vô hiệu hóa GAS nếu URL không hợp lệ hoặc thiếu secret', () => {
    const badUrlService = new MailService(
      buildConfig({
        'mail.user': '',
        'mail.pass': '',
        'mail.gasWebhookUrl': 'https://evil.example.com/macros/s/abc/exec',
      }),
    );
    expect(badUrlService.isGasConfigured).toBe(false);
    expect(badUrlService.isConfigured).toBe(false);

    const missingSecretService = new MailService(
      buildConfig({
        'mail.user': '',
        'mail.pass': '',
        'mail.gasSecret': '',
      }),
    );
    expect(missingSecretService.isGasConfigured).toBe(false);
    expect(missingSecretService.isConfigured).toBe(false);
  });

  it('báo lỗi rõ ràng và không lộ secret/otp khi GAS trả HTML hoặc ok=false', async () => {
    const service = new MailService(buildConfig({ 'mail.transport': 'gas' }));

    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue('<html><body>Sign in</body></html>'),
    });
    await expect(
      service.sendOtpEmail('user@example.com', '777666', 'REGISTER'),
    ).rejects.toThrow(/Who has access: Anyone/);

    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: jest
        .fn()
        .mockResolvedValue(
          JSON.stringify({ ok: false, error: 'UNAUTHORIZED' }),
        ),
    });
    let errMessage = '';
    try {
      await service.sendOtpEmail('user@example.com', '777666', 'REGISTER');
    } catch (err) {
      errMessage = (err as Error).message;
    }
    expect(errMessage).toContain('từ chối xác thực');
    expect(errMessage).not.toContain(TEST_SECRET);
    expect(errMessage).not.toContain('777666');
  });

  it('verifyConnection hỗ trợ ping GAS trực tiếp và fallback từ SMTP ở chế độ auto', async () => {
    const gasService = new MailService(
      buildConfig({ 'mail.transport': 'gas' }),
    );
    await gasService.verifyConnection();
    const fetchCalls = (global.fetch as jest.Mock).mock.calls as Array<
      [string, RequestInit]
    >;
    const [, init] = fetchCalls[0];
    expect(
      JSON.parse(typeof init.body === 'string' ? init.body : '{}'),
    ).toMatchObject({
      action: 'ping',
      secret: TEST_SECRET,
    });

    verifyMock.mockRejectedValueOnce(
      Object.assign(new Error('ETIMEDOUT'), { code: 'ETIMEDOUT' }),
    );
    const autoService = new MailService(buildConfig());
    await autoService.verifyConnection();
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
});
