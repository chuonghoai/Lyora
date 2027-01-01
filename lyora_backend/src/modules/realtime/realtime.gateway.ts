import {
  HttpException,
  Logger,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleRef } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { JwtPayload } from '../../common/interfaces/authenticated-user.interface';
import { isAdminRole, UserRole } from '../../common/enums/role.enum';
import { RedisService } from '../../redis/redis.service';
import { PlatformActivityService } from '../platform-activity/platform-activity.service';
import {
  REALTIME_AI_CHAT_SERVICE,
  REALTIME_FRIENDS_SERVICE,
  REALTIME_MESSAGES_SERVICE,
  type RealtimeAiChatService,
  type RealtimeFriendsService,
  type RealtimeMessagesService,
} from './realtime.constants';

export interface RealtimeEvent<T = unknown> {
  type: string;
  payload: T;
  timestamp: string;
}

interface FriendActionPayload {
  userId: string;
}

interface SocketActionResponse {
  success: boolean;
  message?: string;
  data?: unknown;
}

type SocketAcknowledgement = (response: SocketActionResponse) => void;

export type SessionTerminationReason =
  'REVOKED' | 'ACCOUNT_LOCKED' | 'ACCOUNT_DELETED';

interface RealtimeClientData {
  userId?: string;
  role?: UserRole;
  sessionId?: string;
}

const ADMINS_ROOM = 'role:admins';
const SESSION_REVOKED_EVENT = 'session.revoked';
const LOCAL_DEV_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const MESSAGE_SEND_RATE_LIMIT_MAX = 30;
const MESSAGE_SEND_RATE_LIMIT_WINDOW_MS = 10_000;
const MESSAGE_REACT_RATE_LIMIT_MAX = 60;
const MESSAGE_REACT_RATE_LIMIT_WINDOW_MS = 10_000;
const TYPING_RATE_LIMIT_MAX = 20;
const TYPING_RATE_LIMIT_WINDOW_MS = 10_000;
const AI_CHAT_SEND_BURST_LIMIT_MAX = 15;
const AI_CHAT_SEND_BURST_WINDOW_MS = 60_000;

function resolveAllowedRealtimeOrigins(): string[] {
  const raw = process.env.CORS_ORIGIN ?? '';
  const parsed = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return parsed.length > 0
    ? parsed
    : [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:5174',
        'http://127.0.0.1:5174',
      ];
}

function validateRealtimeCorsOrigin(
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
): void {
  if (!origin) {
    callback(null, true);
    return;
  }
  const nodeEnv = (process.env.NODE_ENV ?? 'dev').toLowerCase();
  const isDev =
    nodeEnv === 'dev' || nodeEnv === 'development' || nodeEnv === 'test';
  const allowedOrigins = resolveAllowedRealtimeOrigins();

  if (
    allowedOrigins.includes(origin) ||
    (isDev && LOCAL_DEV_ORIGIN_PATTERN.test(origin))
  ) {
    callback(null, true);
    return;
  }
  callback(
    new Error(`Origin không được phép kết nối WebSocket: ${origin}`),
    false,
  );
}

@WebSocketGateway({
  namespace: '/realtime',
  cors: {
    origin: validateRealtimeCorsOrigin,
    credentials: true,
  },
})
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly sendRateTimestamps = new Map<string, number[]>();
  private readonly reactRateTimestamps = new Map<string, number[]>();
  private readonly typingRateTimestamps = new Map<string, number[]>();
  private readonly aiChatRateTimestamps = new Map<string, number[]>();

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly moduleRef: ModuleRef,
    @Optional()
    private readonly platformActivityService?: PlatformActivityService,
    @Optional()
    private readonly redisService?: RedisService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    const auth = client.handshake.auth as { token?: unknown };
    const token = auth.token;
    if (typeof token !== 'string' || token.trim().length === 0) {
      client.disconnect(true);
      return;
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.configService.get<string>('jwt.accessSecret'),
      });
      if (
        !payload.sub ||
        (payload.role !== UserRole.CLIENT && !isAdminRole(payload.role))
      ) {
        throw new UnauthorizedException();
      }
      const clientData = client.data as RealtimeClientData;
      clientData.userId = payload.sub;
      clientData.role = payload.role;
      if (payload.sessionId) {
        clientData.sessionId = payload.sessionId;
        await client.join(this.sessionRoom(payload.sessionId));
      }
      await client.join(this.userRoom(payload.sub));
      if (isAdminRole(payload.role)) {
        await client.join(ADMINS_ROOM);
      }
      this.platformActivityService?.registerConnection(
        client.id,
        payload.sub,
        payload.role,
      );
      this.registerMessageActionHandlers(client, payload.sub, payload.role);
      this.registerAiChatActionHandlers(client, payload.sub, payload.role);
      if (payload.role === UserRole.CLIENT) {
        this.registerFriendActionHandlers(client, payload.sub);
      }
      // Kiểm tra sau khi gắn handler để không làm rơi event client gửi ngay khi vừa kết nối.
      if (
        payload.sessionId &&
        (await this.redisService?.isSessionRevoked(payload.sessionId))
      ) {
        client.emit(
          SESSION_REVOKED_EVENT,
          this.buildSessionRevokedEvent(payload.sessionId),
        );
        client.disconnect(true);
        return;
      }
      this.touchSession(client);
    } catch {
      this.logger.warn(`Từ chối kết nối realtime không hợp lệ: ${client.id}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    this.platformActivityService?.unregisterConnection(client.id);
    this.touchSession(client);
  }

  /** Báo cho mọi tab/thiết bị của các phiên bị thu hồi tự đăng xuất rồi ngắt socket. */
  terminateSessions(
    sessionIds: string[],
    reason: SessionTerminationReason = 'REVOKED',
  ): void {
    if (!this.server) return;
    for (const sessionId of new Set(sessionIds)) {
      const room = this.sessionRoom(sessionId);
      this.server
        .to(room)
        .emit(
          SESSION_REVOKED_EVENT,
          this.buildSessionRevokedEvent(sessionId, reason),
        );
      this.server.in(room).disconnectSockets(true);
    }
  }

  private buildSessionRevokedEvent(
    sessionId: string,
    reason: SessionTerminationReason = 'REVOKED',
  ): RealtimeEvent<{ sessionId: string; reason: SessionTerminationReason }> {
    return {
      type: SESSION_REVOKED_EVENT,
      payload: { sessionId, reason },
      timestamp: new Date().toISOString(),
    };
  }

  private touchSession(client: Socket): void {
    const { userId, sessionId } = (client.data ?? {}) as RealtimeClientData;
    if (!userId || !sessionId || !this.redisService) return;
    void this.redisService
      .touchSessionActivity(userId, sessionId)
      .catch(() => undefined);
  }

  emitToUser<T>(userId: string, event: string, payload: T): void {
    if (!this.server) return;
    this.server.to(this.userRoom(userId)).emit(event, {
      type: event,
      payload,
      timestamp: new Date().toISOString(),
    } satisfies RealtimeEvent<T>);
  }

  emitToUsers<T>(userIds: string[], event: string, payload: T): void {
    for (const userId of new Set(userIds)) {
      this.emitToUser(userId, event, payload);
    }
  }

  /** Gửi sự kiện tới mọi Quản trị viên đang kết nối (ADMIN và SUPER_ADMIN). */
  emitToAdmins<T>(event: string, payload: T): void {
    if (!this.server) return;
    this.server.to(ADMINS_ROOM).emit(event, {
      type: event,
      payload,
      timestamp: new Date().toISOString(),
    } satisfies RealtimeEvent<T>);
  }

  /** Gửi sự kiện tới toàn bộ socket đang kết nối trên namespace /realtime. */
  emitToAll<T>(event: string, payload: T): void {
    if (!this.server) return;
    this.server.emit(event, {
      type: event,
      payload,
      timestamp: new Date().toISOString(),
    } satisfies RealtimeEvent<T>);
  }

  private sessionRoom(sessionId: string): string {
    return `session:${sessionId}`;
  }

  private userRoom(userId: string): string {
    return `user:${userId}`;
  }

  private registerMessageActionHandlers(
    client: Socket,
    currentUserId: string,
    role: UserRole,
  ): void {
    client.on(
      'message.send',
      (payload: unknown, acknowledge?: unknown) =>
        void this.handleMessageSend(currentUserId, role, payload, acknowledge),
    );
    client.on('message.typing.start', (payload: unknown) => {
      void this.handleTypingAction(currentUserId, role, payload, true);
    });
    client.on('message.typing.stop', (payload: unknown) => {
      void this.handleTypingAction(currentUserId, role, payload, false);
    });
    client.on(
      'message.react',
      (payload: unknown, acknowledge?: unknown) =>
        void this.handleMessageReact(currentUserId, role, payload, acknowledge),
    );
    client.on(
      'message.reaction.remove',
      (payload: unknown, acknowledge?: unknown) =>
        void this.handleMessageReactionRemove(
          currentUserId,
          role,
          payload,
          acknowledge,
        ),
    );
    client.on(
      'message.recall',
      (payload: unknown, acknowledge?: unknown) =>
        void this.handleMessageRecall(
          currentUserId,
          role,
          payload,
          acknowledge,
        ),
    );
  }

  private async handleMessageRecall(
    currentUserId: string,
    role: UserRole,
    payload: unknown,
    acknowledge: unknown,
  ): Promise<void> {
    const respond = this.toAcknowledgement(acknowledge);
    try {
      const messagesService = this.moduleRef.get<RealtimeMessagesService>(
        REALTIME_MESSAGES_SERVICE,
        { strict: false },
      );
      if (!messagesService.recallMessageRealtime) {
        throw new Error('Tính năng thu hồi tin nhắn chưa sẵn sàng.');
      }
      const data = await messagesService.recallMessageRealtime(
        { id: currentUserId, role },
        payload,
      );
      respond?.({ success: true, data });
    } catch (error) {
      respond?.({
        success: false,
        message: this.getErrorMessage(
          error,
          'Không thể thu hồi tin nhắn lúc này.',
        ),
      });
    }
  }

  private async handleMessageReact(
    currentUserId: string,
    role: UserRole,
    payload: unknown,
    acknowledge: unknown,
  ): Promise<void> {
    const respond = this.toAcknowledgement(acknowledge);
    if (
      !this.consumeRateLimit(
        this.reactRateTimestamps,
        currentUserId,
        MESSAGE_REACT_RATE_LIMIT_MAX,
        MESSAGE_REACT_RATE_LIMIT_WINDOW_MS,
      )
    ) {
      respond?.({
        success: false,
        message:
          'Bạn đang thả cảm xúc quá nhanh. Vui lòng thử lại sau ít giây.',
      });
      return;
    }

    try {
      const messagesService = this.moduleRef.get<RealtimeMessagesService>(
        REALTIME_MESSAGES_SERVICE,
        { strict: false },
      );
      const data = await messagesService.reactMessageRealtime(
        { id: currentUserId, role },
        payload,
      );
      this.platformActivityService?.recordRealtimeEvent(currentUserId);
      respond?.({ success: true, data });
    } catch (error) {
      respond?.({
        success: false,
        message: this.getErrorMessage(
          error,
          'Không thể thả cảm xúc cho tin nhắn lúc này.',
        ),
      });
    }
  }

  private async handleMessageReactionRemove(
    currentUserId: string,
    role: UserRole,
    payload: unknown,
    acknowledge: unknown,
  ): Promise<void> {
    const respond = this.toAcknowledgement(acknowledge);
    try {
      const messagesService = this.moduleRef.get<RealtimeMessagesService>(
        REALTIME_MESSAGES_SERVICE,
        { strict: false },
      );
      const data = await messagesService.removeMessageReactionRealtime(
        { id: currentUserId, role },
        payload,
      );
      respond?.({ success: true, data });
    } catch (error) {
      respond?.({
        success: false,
        message: this.getErrorMessage(
          error,
          'Không thể gỡ cảm xúc cho tin nhắn lúc này.',
        ),
      });
    }
  }

  private registerAiChatActionHandlers(
    client: Socket,
    currentUserId: string,
    role: UserRole,
  ): void {
    client.on('ai.chat.send', (payload: unknown, acknowledge?: unknown) => {
      void this.handleAiChatSend(currentUserId, role, payload, acknowledge);
    });
    client.on('ai.chat.stop', (payload: unknown, acknowledge?: unknown) => {
      void this.handleAiChatStop(currentUserId, role, payload, acknowledge);
    });
    client.on('ai.chat.retry', (payload: unknown, acknowledge?: unknown) => {
      void this.handleAiChatRetry(currentUserId, role, payload, acknowledge);
    });
  }

  private async handleAiChatSend(
    currentUserId: string,
    role: UserRole,
    payload: unknown,
    acknowledge: unknown,
  ): Promise<void> {
    const respond = this.toAcknowledgement(acknowledge);
    if (
      !this.consumeRateLimit(
        this.aiChatRateTimestamps,
        currentUserId,
        AI_CHAT_SEND_BURST_LIMIT_MAX,
        AI_CHAT_SEND_BURST_WINDOW_MS,
      )
    ) {
      respond?.({
        success: false,
        message:
          'Bạn đang gửi câu hỏi cho Lyora AI quá nhanh. Vui lòng đợi ít giây rồi thử lại.',
      });
      return;
    }

    try {
      const aiChatService = this.moduleRef.get<RealtimeAiChatService>(
        REALTIME_AI_CHAT_SERVICE,
        { strict: false },
      );
      const data = await aiChatService.sendMessageRealtime(
        { id: currentUserId, role },
        payload,
      );
      this.platformActivityService?.recordRealtimeEvent(currentUserId);
      respond?.({ success: true, data });
    } catch (error) {
      respond?.({
        success: false,
        message: this.getErrorMessage(
          error,
          'Không thể gửi tin nhắn cho Lyora AI. Vui lòng thử lại.',
        ),
      });
    }
  }

  private async handleAiChatStop(
    currentUserId: string,
    role: UserRole,
    payload: unknown,
    acknowledge: unknown,
  ): Promise<void> {
    const respond = this.toAcknowledgement(acknowledge);
    try {
      const aiChatService = this.moduleRef.get<RealtimeAiChatService>(
        REALTIME_AI_CHAT_SERVICE,
        { strict: false },
      );
      const data = await aiChatService.stopActiveStream(
        { id: currentUserId, role },
        payload,
      );
      respond?.({ success: true, data });
    } catch (error) {
      respond?.({
        success: false,
        message: this.getErrorMessage(
          error,
          'Không thể dừng phản hồi của Lyora AI lúc này.',
        ),
      });
    }
  }

  private async handleAiChatRetry(
    currentUserId: string,
    role: UserRole,
    payload: unknown,
    acknowledge: unknown,
  ): Promise<void> {
    const respond = this.toAcknowledgement(acknowledge);
    if (
      !this.consumeRateLimit(
        this.aiChatRateTimestamps,
        currentUserId,
        AI_CHAT_SEND_BURST_LIMIT_MAX,
        AI_CHAT_SEND_BURST_WINDOW_MS,
      )
    ) {
      respond?.({
        success: false,
        message:
          'Bạn đang thử lại quá nhanh. Vui lòng đợi ít giây rồi thử lại.',
      });
      return;
    }

    try {
      const aiChatService = this.moduleRef.get<RealtimeAiChatService>(
        REALTIME_AI_CHAT_SERVICE,
        { strict: false },
      );
      const data = await aiChatService.retryFromUserMessage(
        { id: currentUserId, role },
        payload,
      );
      this.platformActivityService?.recordRealtimeEvent(currentUserId);
      respond?.({ success: true, data });
    } catch (error) {
      respond?.({
        success: false,
        message: this.getErrorMessage(
          error,
          'Không thể thử lại câu hỏi lúc này. Vui lòng thử lại.',
        ),
      });
    }
  }

  private consumeRateLimit(
    bucket: Map<string, number[]>,
    key: string,
    maxRequests: number,
    windowMs: number,
  ): boolean {
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (bucket.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      bucket.set(key, recent);
      return false;
    }
    recent.push(now);
    bucket.set(key, recent);

    if (bucket.size > 1000) {
      for (const [k, list] of bucket.entries()) {
        const active = list.filter((ts) => ts > cutoff);
        if (active.length === 0) {
          bucket.delete(k);
        } else {
          bucket.set(k, active);
        }
      }
    }
    return true;
  }

  private async handleMessageSend(
    currentUserId: string,
    role: UserRole,
    payload: unknown,
    acknowledge: unknown,
  ): Promise<void> {
    const respond = this.toAcknowledgement(acknowledge);
    if (
      !this.consumeRateLimit(
        this.sendRateTimestamps,
        currentUserId,
        MESSAGE_SEND_RATE_LIMIT_MAX,
        MESSAGE_SEND_RATE_LIMIT_WINDOW_MS,
      )
    ) {
      respond?.({
        success: false,
        message:
          'Bạn đang gửi tin nhắn quá nhanh. Vui lòng thử lại sau ít giây.',
      });
      return;
    }

    try {
      const messagesService = this.moduleRef.get<RealtimeMessagesService>(
        REALTIME_MESSAGES_SERVICE,
        { strict: false },
      );
      const data = await messagesService.sendMessageRealtime(
        { id: currentUserId, role },
        payload,
      );
      this.platformActivityService?.recordRealtimeEvent(currentUserId);
      respond?.({ success: true, data });
    } catch (error) {
      respond?.({
        success: false,
        message: this.getErrorMessage(
          error,
          'Không thể gửi tin nhắn thời gian thực. Vui lòng thử lại.',
        ),
      });
    }
  }

  private async handleTypingAction(
    currentUserId: string,
    role: UserRole,
    payload: unknown,
    isTyping: boolean,
  ): Promise<void> {
    if (
      !this.consumeRateLimit(
        this.typingRateTimestamps,
        currentUserId,
        TYPING_RATE_LIMIT_MAX,
        TYPING_RATE_LIMIT_WINDOW_MS,
      )
    ) {
      return;
    }
    try {
      const messagesService = this.moduleRef.get<RealtimeMessagesService>(
        REALTIME_MESSAGES_SERVICE,
        { strict: false },
      );
      await messagesService.handleTypingEvent(
        { id: currentUserId, role },
        payload,
        isTyping,
      );
    } catch {
      // Bỏ qua lặng lẽ nếu typing event không hợp lệ hoặc phòng đã đóng
    }
  }

  private registerFriendActionHandlers(
    client: Socket,
    currentUserId: string,
  ): void {
    client.on(
      'friend.request.send',
      (payload: unknown, acknowledge?: unknown) =>
        void this.handleFriendAction(
          currentUserId,
          payload,
          acknowledge,
          (friends, targetUserId) =>
            friends.sendRequest(currentUserId, targetUserId),
        ),
    );
    client.on(
      'friend.request.accept',
      (payload: unknown, acknowledge?: unknown) =>
        void this.handleFriendAction(
          currentUserId,
          payload,
          acknowledge,
          (friends, targetUserId) =>
            friends.acceptRequest(currentUserId, targetUserId),
        ),
    );
    client.on(
      'friend.request.remove',
      (payload: unknown, acknowledge?: unknown) =>
        void this.handleFriendAction(
          currentUserId,
          payload,
          acknowledge,
          (friends, targetUserId) =>
            friends.removeRequest(currentUserId, targetUserId),
        ),
    );
    client.on(
      'friend.remove',
      (payload: unknown, acknowledge?: unknown) =>
        void this.handleFriendAction(
          currentUserId,
          payload,
          acknowledge,
          (friends, targetUserId) =>
            friends.unfriend(currentUserId, targetUserId),
        ),
    );
  }

  private async handleFriendAction(
    currentUserId: string,
    payload: unknown,
    acknowledge: unknown,
    action: (
      friends: RealtimeFriendsService,
      targetUserId: string,
    ) => Promise<void>,
  ): Promise<void> {
    const respond = this.toAcknowledgement(acknowledge);
    try {
      const targetUserId = this.getTargetUserId(payload);
      const friends = this.moduleRef.get<RealtimeFriendsService>(
        REALTIME_FRIENDS_SERVICE,
        { strict: false },
      );
      await action(friends, targetUserId);
      this.platformActivityService?.recordRealtimeEvent(currentUserId);
      respond?.({ success: true });
    } catch (error) {
      respond?.({
        success: false,
        message: this.getErrorMessage(
          error,
          'Không thể hoàn tất thao tác bạn bè.',
        ),
      });
    }
  }

  private getTargetUserId(payload: unknown): string {
    if (
      !payload ||
      typeof payload !== 'object' ||
      !('userId' in payload) ||
      typeof (payload as FriendActionPayload).userId !== 'string' ||
      !(payload as FriendActionPayload).userId.trim()
    ) {
      throw new UnauthorizedException('Dữ liệu thao tác bạn bè không hợp lệ');
    }
    return (payload as FriendActionPayload).userId;
  }

  private toAcknowledgement(value: unknown): SocketAcknowledgement | undefined {
    return typeof value === 'function'
      ? (value as SocketAcknowledgement)
      : undefined;
  }

  private getErrorMessage(
    error: unknown,
    fallback = 'Đã xảy ra lỗi thao tác thời gian thực.',
  ): string {
    if (error instanceof HttpException) {
      const response = error.getResponse();
      if (typeof response === 'string') return response;
      if (typeof response === 'object' && response && 'message' in response) {
        const message = response.message;
        return Array.isArray(message) ? message.join(', ') : String(message);
      }
    }
    if (error instanceof Error && error.message.trim().length > 0) {
      return error.message;
    }
    return fallback;
  }
}
