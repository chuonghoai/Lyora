import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'net';
import type { Server } from 'http';
import { io, type Socket } from 'socket.io-client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RedisModule } from '../../redis/redis.module';
import { RedisService } from '../../redis/redis.service';
import { MailService } from '../mail/mail.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { RealtimeModule } from '../realtime/realtime.module';
import { UsersService } from '../users/users.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';

const user = {
  id: 'user-1',
  email: 'user@lyora.com',
  fullName: 'Người Dùng',
  role: UserRole.CLIENT,
  isActive: true,
};

@Controller('probe')
class ProbeController {
  @Get()
  get(@CurrentUser() current: AuthenticatedUser) {
    return { sessionId: current.sessionId };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      load: [
        () => ({ jwt: { accessSecret: 'access', refreshSecret: 'refresh' } }),
      ],
    }),
    RedisModule,
    RealtimeModule,
    JwtModule.register({}),
  ],
  controllers: [AuthController, ProbeController],
  providers: [
    AuthService,
    JwtStrategy,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: MailService, useValue: {} },
    {
      provide: UsersService,
      useValue: {
        findById: () => Promise.resolve(user),
        setOnlineStatus: () => Promise.resolve(),
      },
    },
  ],
})
class TestModule {}

describe('Thu hồi phiên đăng nhập (HTTP + Socket.IO thật, Redis in-memory)', () => {
  let app: INestApplication;
  let baseUrl: string;
  let redis: RedisService;
  const sockets: Socket[] = [];

  const createSession = async (sessionId: string) => {
    const jwt = app.get(JwtService);
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      sessionId,
    };
    const accessToken = await jwt.signAsync(payload, {
      secret: 'access',
      expiresIn: 600,
    });
    const refreshToken = await jwt.signAsync(payload, {
      secret: 'refresh',
      expiresIn: 600,
    });
    await redis.saveSession(user.id, sessionId, refreshToken);
    return { accessToken, refreshToken };
  };
  const call = (method: string, path: string, token: string) =>
    fetch(`${baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}` },
    });
  const openSocket = (token: string) => {
    const socket = io(`${baseUrl}/realtime`, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    return socket;
  };
  const once = <T>(socket: Socket, event: string) =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Không nhận được ${event}`)),
        2000,
      );
      socket.once(event, (data: T) => {
        clearTimeout(timer);
        resolve(data);
      });
    });
  const waitForRoom = async (sessionId: string) => {
    const gateway = app.get<{
      server: { in(room: string): { fetchSockets(): Promise<unknown[]> } };
    }>(RealtimeGateway);
    for (let i = 0; i < 100; i += 1) {
      const joined = await gateway.server
        .in(`session:${sessionId}`)
        .fetchSockets();
      if (joined.length > 0) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('Socket chưa vào room phiên');
  };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TestModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
    redis = app.get(RedisService);
  });

  afterEach(async () => {
    sockets.splice(0).forEach((socket) => socket.disconnect());
    await app.close();
  });

  it('đẩy session.revoked rồi ngắt đúng thiết bị bị thu hồi, chặn access token cũ và ghi lịch sử', async () => {
    const mine = await createSession('sess-mine');
    const other = await createSession('sess-other');
    const mySocket = openSocket(mine.accessToken);
    const otherSocket = openSocket(other.accessToken);
    await Promise.all([waitForRoom('sess-mine'), waitForRoom('sess-other')]);
    expect((await call('GET', '/probe', other.accessToken)).status).toBe(200);

    const mineRevoked = jest.fn();
    mySocket.on('session.revoked', mineRevoked);
    const revoked = once<{ payload: { sessionId: string } }>(
      otherSocket,
      'session.revoked',
    );
    const disconnected = once(otherSocket, 'disconnect');
    const updated = once(mySocket, 'session.updated');

    const res = await call(
      'DELETE',
      '/auth/sessions/sess-other',
      mine.accessToken,
    );
    expect(res.status).toBe(200);
    expect((await revoked).payload.sessionId).toBe('sess-other');
    await Promise.all([disconnected, updated]);
    expect(mineRevoked).not.toHaveBeenCalled();
    expect(mySocket.connected).toBe(true);

    expect((await call('GET', '/probe', other.accessToken)).status).toBe(401);
    expect((await call('GET', '/probe', mine.accessToken)).status).toBe(200);

    const list = (await (
      await call('GET', '/auth/sessions', mine.accessToken)
    ).json()) as Array<Record<string, unknown>>;
    expect(list.map((s) => [s.sessionId, s.status, s.endReason])).toEqual([
      ['sess-mine', 'CURRENT', null],
      ['sess-other', 'ENDED', 'REVOKED'],
    ]);
  });

  it('thiết bị offline lúc bị thu hồi vẫn nhận session.revoked khi kết nối lại', async () => {
    const other = await createSession('sess-offline');
    await redis.revokeSession(user.id, 'sess-offline');
    const socket = openSocket(other.accessToken);
    await expect(once(socket, 'session.revoked')).resolves.toMatchObject({
      payload: { sessionId: 'sess-offline' },
    });
  });

  it('khóa tài khoản: mọi thiết bị đang mở nhận lý do ACCOUNT_LOCKED và bị chặn', async () => {
    const a = await createSession('sess-a');
    const b = await createSession('sess-b');
    const socketA = openSocket(a.accessToken);
    const socketB = openSocket(b.accessToken);
    await Promise.all([waitForRoom('sess-a'), waitForRoom('sess-b')]);
    const events = Promise.all(
      [socketA, socketB].map((socket) =>
        once<{ payload: { reason: string } }>(socket, 'session.revoked'),
      ),
    );

    const target = { ...user, isOnline: true };
    const users = new UsersService(
      {
        findOne: () => Promise.resolve(target),
        save: (entity: unknown) => Promise.resolve(entity),
      } as never,
      undefined,
      redis,
      undefined,
      undefined,
      app.get(RealtimeGateway),
    );
    await users.lockUser(
      { id: 'admin-1', email: 'admin@lyora.com', role: UserRole.ADMIN },
      user.id,
      { reason: 'Vi phạm quy định cộng đồng' },
    );

    expect((await events).map((event) => event.payload.reason)).toEqual([
      'ACCOUNT_LOCKED',
      'ACCOUNT_LOCKED',
    ]);
    expect((await call('GET', '/probe', a.accessToken)).status).toBe(401);
    expect((await call('GET', '/probe', b.accessToken)).status).toBe(401);
  });

  it('refresh giữ nguyên phiên, không sinh lịch sử giả; phiên hết hạn chuyển sang ENDED', async () => {
    const { refreshToken } = await createSession('sess-keep');
    const service = app.get(AuthService);
    const tokens = await service.refreshTokens({ refreshToken });
    const decoded = app
      .get(JwtService)
      .decode<{ sessionId: string }>(tokens.accessToken);
    expect(decoded.sessionId).toBe('sess-keep');
    expect(
      (await service.getSessions(user.id, 'sess-keep')).map((s) => s.status),
    ).toEqual(['CURRENT']);

    await redis.del('session:user-1:sess-keep');
    const [expired] = await service.getSessions(user.id, 'sess-new');
    expect([expired.status, expired.endReason]).toEqual(['ENDED', 'EXPIRED']);
  });

  it('retry refresh token cũ trong grace window trả về RT mới và vẫn chặn ngay khi phiên bị thu hồi', async () => {
    const { refreshToken: rt1 } = await createSession('sess-grace');
    const service = app.get(AuthService);

    const first = await service.refreshTokens({ refreshToken: rt1 });
    expect(first.refreshToken).toBeDefined();

    // Retry RT1 ngay sau khi xoay vòng -> nhận lại đúng RT2
    const retry = await service.refreshTokens({ refreshToken: rt1 });
    expect(retry.refreshToken).toBe(first.refreshToken);
    expect(
      app
        .get(JwtService)
        .decode<{ sessionId: string }>(retry.accessToken).sessionId,
    ).toBe('sess-grace');

    // Thu hồi phiên -> cả RT1 và RT2 đều bị từ chối 401
    await redis.revokeSession(user.id, 'sess-grace');
    await expect(
      service.refreshTokens({ refreshToken: rt1 }),
    ).rejects.toThrow();
    await expect(
      service.refreshTokens({ refreshToken: first.refreshToken }),
    ).rejects.toThrow();
  });

  it('đăng xuất tất cả thiết bị khác chỉ giữ lại phiên hiện tại', async () => {
    const mine = await createSession('sess-mine');
    const a = await createSession('sess-a');
    const b = await createSession('sess-b');
    const res = await call('DELETE', '/auth/sessions', mine.accessToken);
    expect(await res.json()).toEqual({ revokedCount: 2 });
    const statuses = await Promise.all(
      [mine, a, b].map(
        async (s) => (await call('GET', '/probe', s.accessToken)).status,
      ),
    );
    expect(statuses).toEqual([200, 401, 401]);
  });
});
