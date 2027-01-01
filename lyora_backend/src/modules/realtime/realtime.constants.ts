import { UserRole } from '../../common/enums/role.enum';

export const REALTIME_FRIENDS_SERVICE = 'REALTIME_FRIENDS_SERVICE';
export const REALTIME_MESSAGES_SERVICE = 'REALTIME_MESSAGES_SERVICE';
export const REALTIME_AI_CHAT_SERVICE = 'REALTIME_AI_CHAT_SERVICE';

export interface RealtimeFriendsService {
  sendRequest(currentUserId: string, targetUserId: string): Promise<void>;
  acceptRequest(currentUserId: string, requesterId: string): Promise<void>;
  removeRequest(currentUserId: string, targetUserId: string): Promise<void>;
  unfriend(currentUserId: string, targetUserId: string): Promise<void>;
}

export interface RealtimeMessagesActor {
  id: string;
  role: UserRole;
}

export interface RealtimeMessagesService {
  sendMessageRealtime(
    user: RealtimeMessagesActor,
    payload: unknown,
  ): Promise<unknown>;
  handleTypingEvent(
    user: RealtimeMessagesActor,
    payload: unknown,
    isTyping: boolean,
  ): Promise<void>;
  reactMessageRealtime(
    user: RealtimeMessagesActor,
    payload: unknown,
  ): Promise<unknown>;
  removeMessageReactionRealtime(
    user: RealtimeMessagesActor,
    payload: unknown,
  ): Promise<unknown>;
  recallMessageRealtime?(
    user: RealtimeMessagesActor,
    payload: unknown,
  ): Promise<unknown>;
}

export interface RealtimeAiChatService {
  sendMessageRealtime(
    user: RealtimeMessagesActor,
    payload: unknown,
  ): Promise<unknown>;
  stopActiveStream(
    user: RealtimeMessagesActor,
    payload: unknown,
  ): Promise<unknown>;
  retryFromUserMessage(
    user: RealtimeMessagesActor,
    payload: unknown,
  ): Promise<unknown>;
}
