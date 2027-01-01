import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  isApiError,
  toast,
  useAuthStore,
  webSocketService,
  type UserRole,
} from '@/core';
import {
  applyOptimisticMessageReaction,
  applyOptimisticMessageReactionRemove,
  createEmptyMessageReactionSummary,
  decrementPendingMessageReaction,
  formatLastMessagePreview,
  getMessageReactionsFromCache,
  hasPendingMessageReaction,
  incrementPendingMessageReaction,
  MAX_AUDIO_RECORDING_SECONDS,
  messageService,
  migrateConversationMessagesCache,
  normalizeSharedPostPath,
  sendTextMessageSchema,
  syncConversationLastMessageOnRecall,
  syncConversationMetaCaches,
  useConversationMessagesQuery,
  useMessagesCacheActions,
  useSendMessageRealtimeMutation,
  type ChatMessage,
  type ConversationUpdatedEvent,
  type MessageAttachment,
  type MessageConversationScope,
  type MessageReactionSummary,
  type MessageReactionType,
  type MessageReactionUpdatedEvent,
  type MessageRecalledEvent,
  type MessageReplyPreview,
  type MessageSharedPostPreview,
  type SendMessageRealtimePayload,
  type TypingUserEvent,
} from '@/features/messages';
import { messageKeys } from '@/features/messages/hooks/messages.keys';
import type { InfiniteData } from '@tanstack/react-query';
import type { PaginatedMessages } from '@/features/messages';
import {
  exceedsSizeLimit,
  getContentLimits,
  getFileSizeLimitMessage,
  getRemainingFileSlots,
} from '@/features/system';
import type {
  PendingChatFile,
  RecordedChatAudio,
} from './ChatComposerBar';
import type { ForwardTargetConversation } from './ChatForwardMessageModal';
import type {
  ChatMediaLightboxItem,
  ChatMediaLightboxState,
} from './ChatMediaLightboxModal';
import type { TypingUserBadge } from './ChatTypingIndicator';
import { buildComposerSendPlan } from './chatMessageHelpers';

export interface DraftConversationStartResult {
  tempConversationId: string;
  resolveRealConversationId: () => Promise<string | null>;
}

export interface UseRealtimeConversationChatOptions {
  scope: MessageConversationScope | null;
  conversationId: string | null;
  currentUserId: string | null;
  currentUser?: {
    id: string;
    fullName?: string | null;
    avatarUrl?: string | null;
    role?: UserRole;
  } | null;
  isLocked: boolean;
  isDraftMode?: boolean;
  beginDraftConversation?: () => DraftConversationStartResult | null;
  ensureConversationId?: () => Promise<string | null>;
  onOpenPost: (postId: string) => void;
}

const SENDER_TYPING_STOP_DELAY_MS = 3000;
const SENDER_TYPING_THROTTLE_MS = 2000;
const RECEIVER_TYPING_EXPIRE_MS = 5000;

function resolveRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function resolveAudioExtension(mimeType: string): string {
  if (mimeType.includes('mp4')) return 'm4a';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'webm';
}

function createClientMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useRealtimeConversationChat(
  options: UseRealtimeConversationChatOptions,
) {
  const {
    scope,
    conversationId,
    currentUserId,
    currentUser,
    isLocked,
    isDraftMode = false,
    beginDraftConversation,
    ensureConversationId,
    onOpenPost,
  } = options;
  const queryClient = useQueryClient();
  const prevConversationIdRef = useRef<string | null>(conversationId);
  const authUser = useAuthStore((s) => s.user);
  const resolvedSender = useMemo(
    () => ({
      id: currentUser?.id ?? currentUserId ?? authUser?.id ?? '',
      fullName: currentUser?.fullName ?? authUser?.fullName ?? 'Bạn',
      avatarUrl: currentUser?.avatarUrl ?? authUser?.avatarUrl ?? null,
      role: currentUser?.role ?? authUser?.role ?? ('CLIENT' as UserRole),
      isOnline: true,
    }),
    [authUser, currentUser, currentUserId],
  );

  const [composerText, setComposerText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<PendingChatFile[]>([]);
  const [recordedAudio, setRecordedAudio] = useState<RecordedChatAudio | null>(
    null,
  );
  const [pendingPost, setPendingPost] = useState<{
    post: MessageSharedPostPreview;
    url: string;
  } | null>(null);
  const [replyingMessage, setReplyingMessage] = useState<ChatMessage | null>(
    null,
  );
  const [forwardingMessage, setForwardingMessage] =
    useState<ChatMessage | null>(null);
  const [reactionsModalMessageId, setReactionsModalMessageId] = useState<
    string | null
  >(null);
  const [lightbox, setLightbox] = useState<ChatMediaLightboxState | null>(null);
  const [typingMap, setTypingMap] = useState<Record<string, TypingUserBadge>>(
    {},
  );

  // Audio recording states
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [recordingLevels, setRecordingLevels] = useState<number[]>([]);

  const typingStopTimerRef = useRef<number | null>(null);
  const lastTypingSentAtRef = useRef<number>(0);
  const isTypingActiveRef = useRef<boolean>(false);
  const receiverTimersRef = useRef<Record<string, number>>({});
  const pendingFilesRef = useRef<PendingChatFile[]>([]);
  const recordedAudioRef = useRef<RecordedChatAudio | null>(null);
  const optimisticBlobUrlsRef = useRef<Map<string, string[]>>(new Map());
  const reactionQueueRef = useRef<Map<string, Promise<void>>>(new Map());
  const failedJobsRef = useRef<
    Map<
      string,
      {
        scope: MessageConversationScope;
        conversationId: string;
        files?: File[];
        audioFile?: File;
        audioDuration?: number;
        payload: SendMessageRealtimePayload;
        draftStart?: DraftConversationStartResult;
      }
    >
  >(new Map());
  const activeTargetRef = useRef<{
    scope: MessageConversationScope | null;
    conversationId: string | null;
  }>({ scope, conversationId });

  // MediaRecorder refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const isStartingRecordingRef = useRef<boolean>(false);
  const recordingSessionRef = useRef<number>(0);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordDurationRef = useRef<number>(0);
  const cancelRecordingFlagRef = useRef<boolean>(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);

  pendingFilesRef.current = pendingFiles;
  recordedAudioRef.current = recordedAudio;
  activeTargetRef.current = { scope, conversationId };

  const messagesQuery = useConversationMessagesQuery(scope, conversationId);
  const sendMutation = useSendMessageRealtimeMutation();
  const {
    appendMessage,
    insertOptimisticMessage,
    updateOptimisticMessage,
    removeOptimisticMessage,
    updateMessageReactions,
    invalidateConversationMessages,
    invalidateConversationMedia,
  } = useMessagesCacheActions();

  const messages = useMemo<ChatMessage[]>(() => {
    const pages = messagesQuery.data?.pages ?? [];
    if (pages.length === 0) return [];
    // pages[0] là mới nhất, pages[1..] là các trang cũ hơn theo thứ tự tải ngược
    const orderedPages = [...pages].reverse();
    const seen = new Set<string>();
    const combined: ChatMessage[] = [];
    for (const page of orderedPages) {
      const pageItems = Array.isArray(page?.items) ? page.items : [];
      for (const item of pageItems) {
        if (!item || seen.has(item.id)) continue;
        seen.add(item.id);
        combined.push(item);
      }
    }
    return combined;
  }, [messagesQuery.data?.pages]);

  const stopRecordingResources = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (analyserRafRef.current !== null) {
      window.cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    isStartingRecordingRef.current = false;
    setIsRecordingAudio(false);
    setRecordingLevels([]);
  }, []);

  const stopTypingSignal = useCallback(
    (
      targetScope: MessageConversationScope | null = activeTargetRef.current.scope,
      targetConvId: string | null = activeTargetRef.current.conversationId,
    ) => {
      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      if (
        isTypingActiveRef.current &&
        targetScope &&
        targetConvId &&
        !targetConvId.startsWith('temp-')
      ) {
        messageService.emitTypingStop(targetScope, targetConvId);
      }
      isTypingActiveRef.current = false;
      lastTypingSentAtRef.current = 0;
    },
    [],
  );

  // Dọn dẹp toàn bộ bản nháp/file/timer khi chuyển sang hội thoại khác
  // (bỏ qua xóa nháp khi đang chuyển tiếp từ temp-* sang ID thật)
  useEffect(() => {
    const prevId = prevConversationIdRef.current;
    prevConversationIdRef.current = conversationId;
    const isTempPromotion =
      Boolean(prevId?.startsWith('temp-')) &&
      Boolean(conversationId && !conversationId.startsWith('temp-'));

    setTypingMap({});

    if (!isTempPromotion) {
      setComposerText('');
      setPendingPost(null);
      setReplyingMessage(null);
      setForwardingMessage(null);
      setReactionsModalMessageId(null);

      for (const f of pendingFilesRef.current) {
        if (f.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(f.previewUrl);
        }
      }
      setPendingFiles([]);

      if (recordedAudioRef.current?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(recordedAudioRef.current.previewUrl);
      }
      setRecordedAudio(null);

      recordingSessionRef.current += 1;
      isStartingRecordingRef.current = false;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        cancelRecordingFlagRef.current = true;
        mediaRecorderRef.current.stop();
      }
      stopRecordingResources();
    }

    return () => {
      stopTypingSignal(scope, conversationId);
      for (const t of Object.values(receiverTimersRef.current)) {
        window.clearTimeout(t);
      }
      receiverTimersRef.current = {};
    };
  }, [scope, conversationId, stopRecordingResources, stopTypingSignal]);

  // Cleanup khi unmount hoàn toàn
  useEffect(() => {
    return () => {
      for (const f of pendingFilesRef.current) {
        if (f.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(f.previewUrl);
        }
      }
      if (recordedAudioRef.current?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(recordedAudioRef.current.previewUrl);
      }
      for (const urls of optimisticBlobUrlsRef.current.values()) {
        for (const url of urls) {
          if (url.startsWith('blob:')) URL.revokeObjectURL(url);
        }
      }
      optimisticBlobUrlsRef.current.clear();
      recordingSessionRef.current += 1;
      isStartingRecordingRef.current = false;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        cancelRecordingFlagRef.current = true;
        mediaRecorderRef.current.stop();
      }
      stopRecordingResources();
    };
  }, [stopRecordingResources]);

  // Lắng nghe tin nhắn realtime (message.created) & trạng thái đang nhập (message.typing)
  useEffect(() => {
    const unsubscribeMessage = webSocketService.subscribe<{
      payload?: ChatMessage;
    }>('message.created', (event) => {
      const incoming = event?.payload;
      if (!incoming || !incoming.id || !incoming.conversationId) return;

      appendMessage(incoming);
      if (incoming.type !== 'TEXT' && incoming.type !== 'SYSTEM') {
        void invalidateConversationMedia(
          incoming.scope,
          incoming.conversationId,
        );
      }
      if (incoming.clientMessageId) {
        const urls = optimisticBlobUrlsRef.current.get(incoming.clientMessageId);
        if (urls) {
          for (const url of urls) {
            if (url.startsWith('blob:')) URL.revokeObjectURL(url);
          }
          optimisticBlobUrlsRef.current.delete(incoming.clientMessageId);
        }
        failedJobsRef.current.delete(incoming.clientMessageId);
      }

      const current = activeTargetRef.current;
      if (
        incoming.scope === current.scope &&
        incoming.conversationId === current.conversationId
      ) {
        setTypingMap((prev) => {
          if (!prev[incoming.senderId]) return prev;
          const next = { ...prev };
          delete next[incoming.senderId];
          return next;
        });
      }
    });

    const unsubscribeTyping = webSocketService.subscribe<{
      payload?: TypingUserEvent;
    }>('message.typing', (event) => {
      const payload = event?.payload;
      if (!payload || !payload.conversationId || !payload.userId) return;
      if (payload.userId === currentUserId) return;

      const current = activeTargetRef.current;
      if (
        payload.scope !== current.scope ||
        payload.conversationId !== current.conversationId
      ) {
        return;
      }

      const existingTimer = receiverTimersRef.current[payload.userId];
      if (existingTimer) {
        window.clearTimeout(existingTimer);
        delete receiverTimersRef.current[payload.userId];
      }

      if (!payload.isTyping) {
        setTypingMap((prev) => {
          if (!prev[payload.userId]) return prev;
          const next = { ...prev };
          delete next[payload.userId];
          return next;
        });
        return;
      }

      setTypingMap((prev) => ({
        ...prev,
        [payload.userId]: {
          userId: payload.userId,
          fullName: payload.fullName,
          avatarUrl: payload.avatarUrl,
        },
      }));

      receiverTimersRef.current[payload.userId] = window.setTimeout(() => {
        setTypingMap((prev) => {
          if (!prev[payload.userId]) return prev;
          const next = { ...prev };
          delete next[payload.userId];
          return next;
        });
        delete receiverTimersRef.current[payload.userId];
      }, RECEIVER_TYPING_EXPIRE_MS);
    });

    const unsubscribeReaction = webSocketService.subscribe<{
      payload?: MessageReactionUpdatedEvent;
    }>('message.reaction.updated', (event) => {
      const payload = event?.payload;
      if (
        !payload ||
        !payload.messageId ||
        !payload.conversationId ||
        !payload.scope ||
        !payload.reactions ||
        !Array.isArray(payload.reactions.reactors) ||
        !payload.reactions.breakdown
      ) {
        return;
      }
      if (
        payload.actorId === currentUserId &&
        hasPendingMessageReaction(payload.messageId)
      ) {
        return;
      }
      updateMessageReactions(
        payload.scope,
        payload.conversationId,
        payload.messageId,
        payload.reactions,
      );
    });

    let previousStatus = webSocketService.getStatus();
    const unsubscribeStatus = webSocketService.onStatusChange((nextStatus) => {
      const current = activeTargetRef.current;
      if (
        nextStatus === 'CONNECTED' &&
        previousStatus !== 'CONNECTED' &&
        current.scope &&
        current.conversationId &&
        !current.conversationId.startsWith('temp-')
      ) {
        void invalidateConversationMessages(
          current.scope,
          current.conversationId,
        );
      }
      previousStatus = nextStatus;
    });

    const unsubscribeConversationUpdated = webSocketService.subscribe<{
      payload?: ConversationUpdatedEvent;
    }>('conversation.updated', (event) => {
      const payload = event?.payload;
      if (!payload || !payload.conversationId || !payload.scope) return;
      syncConversationMetaCaches(queryClient, payload);
    });

    const unsubscribeRecalled = webSocketService.subscribe<{
      payload?: MessageRecalledEvent;
    }>('message.recalled', (event) => {
      const payload = event?.payload;
      if (!payload || !payload.messageId || !payload.conversationId || !payload.scope) {
        return;
      }
      queryClient.setQueryData<InfiniteData<PaginatedMessages>>(
        messageKeys.list(payload.scope, payload.conversationId),
        (prev) => {
          if (!prev || !Array.isArray(prev.pages)) return prev;
          return {
            ...prev,
            pages: prev.pages.map((page) => ({
              ...page,
              items: (Array.isArray(page?.items) ? page.items : []).map((msg) => {
                let next = msg;
                if (msg.id === payload.messageId) {
                  next = {
                    ...next,
                    isRecalled: true,
                    recalledAt: payload.recalledAt,
                    content: 'Tin nhắn đã được thu hồi',
                    attachments: [],
                    sharedPostId: null,
                    sharedPostUrl: null,
                    sharedPost: null,
                    replyToMessageId: null,
                    replyTo: null,
                    reactions: createEmptyMessageReactionSummary(),
                  };
                }
                if (next.replyTo?.id === payload.messageId) {
                  next = {
                    ...next,
                    replyTo: {
                      ...next.replyTo,
                      isRecalled: true,
                      content: 'Tin nhắn đã được thu hồi',
                      previewText: 'Tin nhắn đã được thu hồi',
                      attachments: [],
                      sharedPost: null,
                    },
                  };
                }
                return next;
              }),
            })),
          };
        },
      );
      syncConversationLastMessageOnRecall(
        queryClient,
        payload.scope,
        payload.conversationId,
        payload.messageId,
      );
      void invalidateConversationMedia(payload.scope, payload.conversationId);
    });

    return () => {
      unsubscribeMessage();
      unsubscribeTyping();
      unsubscribeReaction();
      unsubscribeConversationUpdated();
      unsubscribeRecalled();
      unsubscribeStatus();
    };
  }, [
    appendMessage,
    currentUserId,
    invalidateConversationMedia,
    invalidateConversationMessages,
    queryClient,
    updateMessageReactions,
  ]);

  const handleComposerTextChange = useCallback(
    (nextText: string) => {
      setComposerText(nextText);
      if (isLocked || !scope || !conversationId || conversationId.startsWith('temp-')) return;

      if (!nextText.trim()) {
        stopTypingSignal(scope, conversationId);
        return;
      }

      const now = Date.now();
      if (
        !isTypingActiveRef.current ||
        now - lastTypingSentAtRef.current >= SENDER_TYPING_THROTTLE_MS
      ) {
        messageService.emitTypingStart(scope, conversationId);
        isTypingActiveRef.current = true;
        lastTypingSentAtRef.current = now;
      }

      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
      }
      typingStopTimerRef.current = window.setTimeout(() => {
        stopTypingSignal(scope, conversationId);
      }, SENDER_TYPING_STOP_DELAY_MS);
    },
    [isLocked, scope, conversationId, stopTypingSignal],
  );

  const handlePickFiles = useCallback(
    (
      files: FileList | File[] | null,
      kind: 'IMAGE' | 'VIDEO' | 'FILE' | 'AUTO' = 'AUTO',
    ) => {
      if (!files || isLocked) return;

      const selected = Array.isArray(files) ? files : Array.from(files);
      if (selected.length === 0) return;

      const nextItems: PendingChatFile[] = [];

      for (const file of selected) {
        if (
          getRemainingFileSlots(
            'messageMaxFiles',
            pendingFilesRef.current.length + nextItems.length,
          ) === 0
        ) {
          toast.warning(`Mỗi lần chọn tối đa ${getContentLimits().messageMaxFiles} tệp.`);
          break;
        }
        if (exceedsSizeLimit(file, 'messageMaxFileSizeMb')) {
          toast.error(getFileSizeLimitMessage(file.name, 'messageMaxFileSizeMb'));
          continue;
        }

        const mime = file.type.toLowerCase();
        const isImageFile =
          mime.startsWith('image/') ||
          /\.(jpg|jpeg|png|webp|gif|bmp|avif)$/i.test(file.name);
        const isVideoFile =
          mime.startsWith('video/') ||
          /\.(mp4|webm|mov|m4v|mkv|avi)$/i.test(file.name);
        const isDocFile =
          /\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|zip)$/i.test(file.name) ||
          [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-powerpoint',
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'text/plain',
            'application/zip',
            'application/x-zip-compressed',
          ].includes(mime);

        let resolvedType: 'IMAGE' | 'VIDEO' | 'FILE' | null = null;
        if (kind === 'IMAGE') {
          if (!isImageFile) {
            toast.error(`Tệp "${file.name}" không phải hình ảnh hợp lệ.`);
            continue;
          }
          resolvedType = 'IMAGE';
        } else if (kind === 'VIDEO') {
          if (!isVideoFile) {
            toast.error(`Tệp "${file.name}" không phải video hợp lệ.`);
            continue;
          }
          resolvedType = 'VIDEO';
        } else if (kind === 'FILE') {
          if (!isDocFile) {
            toast.error(
              `Tệp "${file.name}" không thuộc định dạng hỗ trợ (PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, ZIP).`,
            );
            continue;
          }
          resolvedType = 'FILE';
        } else {
          if (isImageFile) resolvedType = 'IMAGE';
          else if (isVideoFile) resolvedType = 'VIDEO';
          else if (isDocFile) resolvedType = 'FILE';
          else {
            toast.error(
              `Tệp "${file.name}" không thuộc định dạng được hỗ trợ.`,
            );
            continue;
          }
        }

        nextItems.push({
          id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: resolvedType === 'FILE' ? '' : URL.createObjectURL(file),
          mediaType: resolvedType,
        });
      }

      if (nextItems.length === 0) return;

      setPendingFiles((prev) => [...prev, ...nextItems]);

      // Gỡ audio/post đính kèm khác loại nếu có
      if (recordedAudioRef.current) {
        if (recordedAudioRef.current.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(recordedAudioRef.current.previewUrl);
        }
        setRecordedAudio(null);
      }
      setPendingPost(null);
    },
    [isLocked],
  );

  const handleRemovePendingFile = useCallback((id: string) => {
    setPendingFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((f) => f.id !== id);
    });
  }, []);

  const handleClearRecordedAudio = useCallback(() => {
    if (recordedAudioRef.current?.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(recordedAudioRef.current.previewUrl);
    }
    setRecordedAudio(null);
  }, []);

  const handleSelectPost = useCallback(
    (post: MessageSharedPostPreview, rawUrl: string) => {
      // Gỡ các media đính kèm khác để giữ đúng 1 loại tin nhắn rõ ràng
      for (const f of pendingFilesRef.current) {
        if (f.previewUrl.startsWith('blob:')) URL.revokeObjectURL(f.previewUrl);
      }
      setPendingFiles([]);
      if (recordedAudioRef.current?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(recordedAudioRef.current.previewUrl);
      }
      setRecordedAudio(null);
      setPendingPost({
        post,
        url: rawUrl || `/post/${post.id}`,
      });
    },
    [],
  );

  const handleClearPendingPost = useCallback(() => {
    setPendingPost(null);
  }, []);

  const handleStartRecording = useCallback(async () => {
    if (isLocked || isRecordingAudio || isStartingRecordingRef.current) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      toast.error('Trình duyệt hiện tại không hỗ trợ thu âm trực tiếp.');
      return;
    }

    const sessionId = ++recordingSessionRef.current;
    isStartingRecordingRef.current = true;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (recordingSessionRef.current !== sessionId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      mediaStreamRef.current = stream;

      const mimeType = resolveRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      cancelRecordingFlagRef.current = false;
      recordDurationRef.current = 0;
      setRecordingDuration(0);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        cancelRecordingFlagRef.current = true;
        stopRecordingResources();
        toast.error('Đã xảy ra lỗi khi thu âm. Vui lòng thử lại.');
      };

      stream.getTracks().forEach((track) => {
        track.onended = () => {
          if (mediaStreamRef.current === stream) {
            if (
              mediaRecorderRef.current &&
              mediaRecorderRef.current.state !== 'inactive'
            ) {
              cancelRecordingFlagRef.current = true;
              mediaRecorderRef.current.stop();
            } else {
              stopRecordingResources();
            }
          }
        };
      });

      recorder.onstop = () => {
        const wasCancelled = cancelRecordingFlagRef.current;
        const chunks = audioChunksRef.current;
        const duration = recordDurationRef.current;
        const actualMime =
          recorder.mimeType || mimeType || 'audio/webm';

        stopRecordingResources();

        if (wasCancelled) return;
        if (chunks.length === 0 || duration < 1) {
          toast.warning('Bản ghi âm quá ngắn. Vui lòng giữ tối thiểu 1 giây.');
          return;
        }

        const blob = new Blob(chunks, { type: actualMime });
        const ext = resolveAudioExtension(actualMime);
        const file = new File([blob], `voice-${Date.now()}.${ext}`, {
          type: actualMime,
        });
        const previewUrl = URL.createObjectURL(blob);

        // Xóa file ảnh/video hoặc bài viết đính kèm khác trước khi gắn audio
        for (const f of pendingFilesRef.current) {
          if (f.previewUrl.startsWith('blob:')) URL.revokeObjectURL(f.previewUrl);
        }
        setPendingFiles([]);
        setPendingPost(null);
        if (recordedAudioRef.current?.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(recordedAudioRef.current.previewUrl);
        }

        setRecordedAudio({ file, previewUrl, duration });
      };

      // Phân tích sóng âm trực quan theo giọng nói nếu AudioContext khả dụng
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const tickLevels = () => {
            analyser.getByteFrequencyData(dataArray);
            const nextBars: number[] = [];
            for (let i = 0; i < 20; i += 1) {
              const val = dataArray[i % dataArray.length] ?? 0;
              nextBars.push(Math.round((val / 255) * 100));
            }
            setRecordingLevels(nextBars);
            analyserRafRef.current = window.requestAnimationFrame(tickLevels);
          };
          analyserRafRef.current = window.requestAnimationFrame(tickLevels);
        }
      } catch {
        // Bỏ qua nếu thiết bị hạn chế Web Audio API, UI tự dùng waveform mặc định
      }

      mediaRecorderRef.current = recorder;
      recorder.start(200);
      isStartingRecordingRef.current = false;
      setIsRecordingAudio(true);

      recordTimerRef.current = window.setInterval(() => {
        recordDurationRef.current += 1;
        setRecordingDuration(recordDurationRef.current);
        if (recordDurationRef.current >= MAX_AUDIO_RECORDING_SECONDS) {
          if (
            mediaRecorderRef.current &&
            mediaRecorderRef.current.state !== 'inactive'
          ) {
            mediaRecorderRef.current.stop();
          }
        }
      }, 1000);
    } catch {
      stopRecordingResources();
      toast.error(
        'Không thể truy cập micro. Vui lòng cấp quyền micro trong trình duyệt để thu âm.',
      );
    }
  }, [isLocked, isRecordingAudio, stopRecordingResources]);

  const handleStopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      cancelRecordingFlagRef.current = false;
      mediaRecorderRef.current.stop();
    }
  }, []);

  const handleCancelRecording = useCallback(() => {
    cancelRecordingFlagRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopRecordingResources();
    }
  }, [stopRecordingResources]);

  const cleanupOptimisticBlobs = useCallback((clientMessageId: string) => {
    const urls = optimisticBlobUrlsRef.current.get(clientMessageId);
    if (!urls) return;
    for (const url of urls) {
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    }
    optimisticBlobUrlsRef.current.delete(clientMessageId);
  }, []);

  const executeOptimisticSendJob = useCallback(
    async (job: {
      scope: MessageConversationScope;
      conversationId: string;
      files?: File[];
      audioFile?: File;
      audioDuration?: number;
      payload: SendMessageRealtimePayload;
    }) => {
      const clientMessageId = job.payload.clientMessageId ?? createClientMessageId();
      try {
        let nextPayload: SendMessageRealtimePayload = {
          ...job.payload,
          clientMessageId,
        };

        if (job.audioFile) {
          const uploaded = await messageService.uploadMedia([job.audioFile]);
          const audioAtt: MessageAttachment[] = uploaded.map((item) => ({
            ...item,
            duration: item.duration ?? job.audioDuration ?? null,
          }));
          nextPayload = {
            ...nextPayload,
            attachments: audioAtt,
          };
        } else if (job.files && job.files.length > 0) {
          const uploaded = await messageService.uploadMedia(job.files);
          nextPayload = {
            ...nextPayload,
            attachments: uploaded,
          };
        }

        const sentMessage = await sendMutation.mutateAsync(nextPayload);
        if (sentMessage.type !== 'TEXT') {
          void invalidateConversationMedia(
            sentMessage.scope,
            sentMessage.conversationId,
          );
        }
        failedJobsRef.current.delete(clientMessageId);
        cleanupOptimisticBlobs(clientMessageId);
      } catch (error: unknown) {
        const message = isApiError(error)
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Không thể gửi tin nhắn. Vui lòng thử lại.';
        failedJobsRef.current.set(clientMessageId, job);
        updateOptimisticMessage(job.scope, job.conversationId, clientMessageId, {
          deliveryStatus: 'FAILED',
          localErrorMessage: message,
        });
        toast.error(message);
      }
    },
    [
      cleanupOptimisticBlobs,
      invalidateConversationMedia,
      sendMutation,
      updateOptimisticMessage,
    ],
  );

  const handleSendMessage = useCallback(async () => {
    if (
      !scope ||
      (!conversationId && !isDraftMode) ||
      isLocked ||
      isRecordingAudio
    ) {
      return;
    }

    const trimmedText = composerText.trim();
    const localAudio = recordedAudio;
    const localFiles = pendingFiles;
    const localPost = pendingPost;
    const activeReply = replyingMessage;

    const sendPlan = buildComposerSendPlan({
      trimmedText,
      hasAudio: Boolean(localAudio),
      files: localFiles,
      hasPost: Boolean(localPost),
    });

    if (sendPlan.length === 0) {
      return;
    }

    const textStep = sendPlan.find(
      (step): step is { kind: 'TEXT'; content: string; attachReply: boolean } =>
        step.kind === 'TEXT',
    );
    if (textStep) {
      const parsed = sendTextMessageSchema.safeParse({ content: composerText });
      if (!parsed.success) {
        toast.error(
          parsed.error.issues[0]?.message ?? 'Nội dung tin nhắn không hợp lệ',
        );
        return;
      }
    }

    let targetConversationId = conversationId;
    let draftStart: DraftConversationStartResult | null = null;

    if (!targetConversationId) {
      if (beginDraftConversation) {
        draftStart = beginDraftConversation();
        if (!draftStart) return;
        targetConversationId = draftStart.tempConversationId;
      } else if (ensureConversationId) {
        try {
          targetConversationId = await ensureConversationId();
        } catch (error: unknown) {
          const msg = isApiError(error)
            ? error.message
            : error instanceof Error
              ? error.message
              : 'Không thể khởi tạo cuộc hội thoại. Vui lòng thử lại.';
          toast.error(msg);
          return;
        }
      } else {
        return;
      }
    }

    if (!targetConversationId) {
      return;
    }

    stopTypingSignal(scope, targetConversationId);

    // Xóa nháp ngay lập tức khi đã xác định được hội thoại đích
    setRecordedAudio(null);
    setPendingFiles([]);
    setPendingPost(null);
    setComposerText('');
    setReplyingMessage(null);

    const replyToPreview: MessageReplyPreview | null = activeReply
      ? {
          id: activeReply.id,
          senderId: activeReply.senderId,
          senderName: activeReply.sender?.fullName ?? 'Người dùng Lyora',
          type: activeReply.type,
          content: activeReply.content ?? '',
          previewText: formatLastMessagePreview(activeReply),
          attachments: (activeReply.attachments ?? []).slice(0, 4),
          sharedPost: activeReply.sharedPost ?? null,
        }
      : null;

    const queuedJobs: Array<{
      scope: MessageConversationScope;
      conversationId: string;
      files?: File[];
      audioFile?: File;
      audioDuration?: number;
      payload: SendMessageRealtimePayload;
    }> = [];

    const baseTimeMs = Date.now();

    sendPlan.forEach((step, idx) => {
      const clientMessageId = createClientMessageId();
      const stepIso = new Date(baseTimeMs + idx).toISOString();
      const stepReplyId = step.attachReply ? activeReply?.id : undefined;
      const stepReplyPreview = step.attachReply ? replyToPreview : null;

      if (step.kind === 'AUDIO' && localAudio) {
        const optimisticAttachments: MessageAttachment[] = [
          {
            id: `local-audio-${clientMessageId}`,
            type: 'AUDIO',
            url: localAudio.previewUrl,
            fileName: localAudio.file.name,
            mimeType: localAudio.file.type,
            size: localAudio.file.size,
            duration: localAudio.duration,
          },
        ];
        if (localAudio.previewUrl.startsWith('blob:')) {
          optimisticBlobUrlsRef.current.set(clientMessageId, [
            localAudio.previewUrl,
          ]);
        }

        insertOptimisticMessage({
          id: clientMessageId,
          scope,
          conversationId: targetConversationId,
          senderId: resolvedSender.id,
          sender: resolvedSender,
          type: 'AUDIO',
          content: '',
          attachments: optimisticAttachments,
          sharedPostId: null,
          sharedPostUrl: null,
          sharedPost: null,
          replyToMessageId: stepReplyId ?? null,
          replyTo: stepReplyPreview,
          clientMessageId,
          createdAt: stepIso,
          updatedAt: stepIso,
          deliveryStatus: 'SENDING',
        });

        queuedJobs.push({
          scope,
          conversationId: targetConversationId,
          audioFile: localAudio.file,
          audioDuration: localAudio.duration,
          payload: {
            scope,
            conversationId: targetConversationId,
            type: 'AUDIO',
            replyToMessageId: stepReplyId,
            clientMessageId,
          },
        });
        return;
      }

      if (step.kind === 'FILES') {
        const fileSet = new Set(step.fileIds);
        const groupFiles = localFiles.filter((item) => fileSet.has(item.id));
        if (groupFiles.length === 0) return;

        const blobUrls: string[] = [];
        const optimisticAttachments: MessageAttachment[] = groupFiles.map(
          (item) => {
            if (item.previewUrl.startsWith('blob:')) {
              blobUrls.push(item.previewUrl);
            }
            return {
              id: item.id,
              type: item.mediaType,
              url: item.previewUrl,
              fileName: item.file.name,
              mimeType: item.file.type,
              size: item.file.size,
            };
          },
        );
        if (blobUrls.length > 0) {
          optimisticBlobUrlsRef.current.set(clientMessageId, blobUrls);
        }

        insertOptimisticMessage({
          id: clientMessageId,
          scope,
          conversationId: targetConversationId,
          senderId: resolvedSender.id,
          sender: resolvedSender,
          type: step.mediaType,
          content: '',
          attachments: optimisticAttachments,
          sharedPostId: null,
          sharedPostUrl: null,
          sharedPost: null,
          replyToMessageId: stepReplyId ?? null,
          replyTo: stepReplyPreview,
          clientMessageId,
          createdAt: stepIso,
          updatedAt: stepIso,
          deliveryStatus: 'SENDING',
        });

        queuedJobs.push({
          scope,
          conversationId: targetConversationId,
          files: groupFiles.map((f) => f.file),
          payload: {
            scope,
            conversationId: targetConversationId,
            type: step.mediaType,
            replyToMessageId: stepReplyId,
            clientMessageId,
          },
        });
        return;
      }

      if (step.kind === 'POST' && localPost) {
        const normalizedPath = normalizeSharedPostPath(localPost.post.id);
        insertOptimisticMessage({
          id: clientMessageId,
          scope,
          conversationId: targetConversationId,
          senderId: resolvedSender.id,
          sender: resolvedSender,
          type: 'POST',
          content: '',
          attachments: [],
          sharedPostId: localPost.post.id,
          sharedPostUrl: normalizedPath,
          sharedPost: localPost.post,
          replyToMessageId: stepReplyId ?? null,
          replyTo: stepReplyPreview,
          clientMessageId,
          createdAt: stepIso,
          updatedAt: stepIso,
          deliveryStatus: 'SENDING',
        });

        queuedJobs.push({
          scope,
          conversationId: targetConversationId,
          payload: {
            scope,
            conversationId: targetConversationId,
            type: 'POST',
            sharedPostId: localPost.post.id,
            sharedPostUrl: normalizedPath,
            replyToMessageId: stepReplyId,
            clientMessageId,
          },
        });
        return;
      }

      if (step.kind === 'TEXT') {
        insertOptimisticMessage({
          id: clientMessageId,
          scope,
          conversationId: targetConversationId,
          senderId: resolvedSender.id,
          sender: resolvedSender,
          type: 'TEXT',
          content: step.content,
          attachments: [],
          sharedPostId: null,
          sharedPostUrl: null,
          sharedPost: null,
          replyToMessageId: stepReplyId ?? null,
          replyTo: stepReplyPreview,
          clientMessageId,
          createdAt: stepIso,
          updatedAt: stepIso,
          deliveryStatus: 'SENDING',
        });

        queuedJobs.push({
          scope,
          conversationId: targetConversationId,
          payload: {
            scope,
            conversationId: targetConversationId,
            type: 'TEXT',
            content: step.content,
            replyToMessageId: stepReplyId,
            clientMessageId,
          },
        });
      }
    });

    if (draftStart) {
      let realConversationId: string | null = null;
      try {
        realConversationId = await draftStart.resolveRealConversationId();
      } catch (error: unknown) {
        const msg = isApiError(error)
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Không thể khởi tạo cuộc hội thoại. Vui lòng thử lại.';
        for (const job of queuedJobs) {
          const clientMsgId = job.payload.clientMessageId;
          if (clientMsgId) {
            failedJobsRef.current.set(clientMsgId, { ...job, draftStart });
            updateOptimisticMessage(job.scope, job.conversationId, clientMsgId, {
              deliveryStatus: 'FAILED',
              localErrorMessage: msg,
            });
          }
        }
        toast.error(msg);
        return;
      }

      if (!realConversationId) {
        const fallbackMsg = 'Không thể khởi tạo cuộc hội thoại. Vui lòng thử lại.';
        for (const job of queuedJobs) {
          const clientMsgId = job.payload.clientMessageId;
          if (clientMsgId) {
            failedJobsRef.current.set(clientMsgId, { ...job, draftStart });
            updateOptimisticMessage(job.scope, job.conversationId, clientMsgId, {
              deliveryStatus: 'FAILED',
              localErrorMessage: fallbackMsg,
            });
          }
        }
        return;
      }

      migrateConversationMessagesCache(
        queryClient,
        scope,
        draftStart.tempConversationId,
        realConversationId,
      );
      for (const job of queuedJobs) {
        job.conversationId = realConversationId;
        job.payload = {
          ...job.payload,
          conversationId: realConversationId,
        };
      }
    }

    for (const job of queuedJobs) {
      await executeOptimisticSendJob(job);
    }
  }, [
    scope,
    conversationId,
    isDraftMode,
    beginDraftConversation,
    ensureConversationId,
    queryClient,
    isLocked,
    isRecordingAudio,
    composerText,
    replyingMessage,
    recordedAudio,
    pendingFiles,
    pendingPost,
    resolvedSender,
    stopTypingSignal,
    insertOptimisticMessage,
    updateOptimisticMessage,
    executeOptimisticSendJob,
  ]);

  const handleRetryFailedMessage = useCallback(
    async (failedMessage: ChatMessage) => {
      const clientMsgId = failedMessage.clientMessageId;
      if (!clientMsgId) return;
      const job = failedJobsRef.current.get(clientMsgId);
      if (!job) return;

      updateOptimisticMessage(
        job.scope,
        job.conversationId,
        clientMsgId,
        {
          deliveryStatus: 'SENDING',
          localErrorMessage: null,
        },
      );

      if (job.draftStart) {
        let realConversationId: string | null = null;
        try {
          realConversationId = await job.draftStart.resolveRealConversationId();
        } catch (error: unknown) {
          const msg = isApiError(error)
            ? error.message
            : error instanceof Error
              ? error.message
              : 'Không thể khởi tạo cuộc hội thoại. Vui lòng thử lại.';
          updateOptimisticMessage(job.scope, job.conversationId, clientMsgId, {
            deliveryStatus: 'FAILED',
            localErrorMessage: msg,
          });
          toast.error(msg);
          return;
        }
        if (!realConversationId) {
          updateOptimisticMessage(job.scope, job.conversationId, clientMsgId, {
            deliveryStatus: 'FAILED',
            localErrorMessage: 'Không thể khởi tạo cuộc hội thoại. Vui lòng thử lại.',
          });
          return;
        }
        migrateConversationMessagesCache(
          queryClient,
          job.scope,
          job.draftStart.tempConversationId,
          realConversationId,
        );
        job.conversationId = realConversationId;
        job.payload = {
          ...job.payload,
          conversationId: realConversationId,
        };
        delete job.draftStart;
      }

      await executeOptimisticSendJob(job);
    },
    [executeOptimisticSendJob, queryClient, updateOptimisticMessage],
  );

  const handleRemoveFailedMessage = useCallback(
    (failedMessage: ChatMessage) => {
      const clientMsgId = failedMessage.clientMessageId;
      if (!clientMsgId) return;
      cleanupOptimisticBlobs(clientMsgId);
      failedJobsRef.current.delete(clientMsgId);
      removeOptimisticMessage(
        failedMessage.scope,
        failedMessage.conversationId,
        clientMsgId,
      );
    },
    [cleanupOptimisticBlobs, removeOptimisticMessage],
  );

  const handleReplyMessage = useCallback((message: ChatMessage) => {
    setReplyingMessage(message);
  }, []);

  const handleCancelReply = useCallback(() => {
    setReplyingMessage(null);
  }, []);

  const handleOpenForwardModal = useCallback((message: ChatMessage) => {
    setForwardingMessage(message);
  }, []);

  const handleCloseForwardModal = useCallback(() => {
    setForwardingMessage(null);
  }, []);

  const reactionsModalMessage = useMemo(
    () =>
      reactionsModalMessageId
        ? (messages.find((m) => m.id === reactionsModalMessageId) ?? null)
        : null,
    [messages, reactionsModalMessageId],
  );

  const handleOpenMessageReactions = useCallback((message: ChatMessage) => {
    setReactionsModalMessageId(message.id);
  }, []);

  const handleCloseMessageReactions = useCallback(() => {
    setReactionsModalMessageId(null);
  }, []);

  const enqueueReactionMutation = useCallback(
    (
      message: ChatMessage,
      previousSummary: MessageReactionSummary,
      run: () => Promise<MessageReactionUpdatedEvent>,
      fallbackErrorMessage: string,
    ): Promise<void> => {
      const { scope: msgScope, conversationId: convId, id: msgId } = message;
      incrementPendingMessageReaction(msgId);

      const previousTask =
        reactionQueueRef.current.get(msgId) ?? Promise.resolve();
      const nextTask = previousTask
        .catch(() => {})
        .then(async () => {
          try {
            const result = await run();
            const remaining = decrementPendingMessageReaction(msgId);
            if (remaining === 0) {
              updateMessageReactions(
                result.scope,
                result.conversationId,
                result.messageId,
                result.reactions,
              );
            }
          } catch (error: unknown) {
            const remaining = decrementPendingMessageReaction(msgId);
            const errMsg = isApiError(error)
              ? error.message
              : error instanceof Error
                ? error.message
                : fallbackErrorMessage;
            toast.error(errMsg);
            if (remaining === 0) {
              try {
                const fresh = await messageService.getMessageReactions(msgId);
                updateMessageReactions(msgScope, convId, msgId, fresh);
              } catch {
                updateMessageReactions(msgScope, convId, msgId, previousSummary);
              }
            }
          }
        });

      const trackedTask = nextTask.finally(() => {
        if (reactionQueueRef.current.get(msgId) === trackedTask) {
          reactionQueueRef.current.delete(msgId);
        }
      });
      reactionQueueRef.current.set(msgId, trackedTask);
      return trackedTask;
    },
    [updateMessageReactions],
  );

  const handleReactMessage = useCallback(
    async (message: ChatMessage, type: MessageReactionType) => {
      if (
        isLocked ||
        !resolvedSender.id ||
        !message.id ||
        message.isAiAssistant ||
        message.deliveryStatus === 'SENDING' ||
        message.deliveryStatus === 'FAILED'
      ) {
        return;
      }

      const previousSummary =
        getMessageReactionsFromCache(
          queryClient,
          message.scope,
          message.conversationId,
          message.id,
        ) ??
        message.reactions ??
        createEmptyMessageReactionSummary();
      const optimisticSummary = applyOptimisticMessageReaction(
        previousSummary,
        resolvedSender,
        type,
      );

      updateMessageReactions(
        message.scope,
        message.conversationId,
        message.id,
        optimisticSummary,
      );

      await enqueueReactionMutation(
        message,
        previousSummary,
        () =>
          messageService.reactMessageRealtime({
            messageId: message.id,
            type,
          }),
        'Không thể thả cảm xúc cho tin nhắn.',
      );
    },
    [
      enqueueReactionMutation,
      isLocked,
      queryClient,
      resolvedSender,
      updateMessageReactions,
    ],
  );

  const handleRemoveMessageReaction = useCallback(
    async (message: ChatMessage, type?: MessageReactionType) => {
      if (
        isLocked ||
        !resolvedSender.id ||
        !message.id ||
        message.isAiAssistant ||
        message.deliveryStatus === 'SENDING' ||
        message.deliveryStatus === 'FAILED'
      ) {
        return;
      }

      const previousSummary =
        getMessageReactionsFromCache(
          queryClient,
          message.scope,
          message.conversationId,
          message.id,
        ) ??
        message.reactions ??
        createEmptyMessageReactionSummary();
      const optimisticSummary = applyOptimisticMessageReactionRemove(
        previousSummary,
        resolvedSender.id,
        type,
      );

      updateMessageReactions(
        message.scope,
        message.conversationId,
        message.id,
        optimisticSummary,
      );

      await enqueueReactionMutation(
        message,
        previousSummary,
        () =>
          messageService.removeMessageReactionRealtime({
            messageId: message.id,
            type,
          }),
        'Không thể gỡ cảm xúc của tin nhắn.',
      );
    },
    [
      enqueueReactionMutation,
      isLocked,
      queryClient,
      resolvedSender.id,
      updateMessageReactions,
    ],
  );

  const handleForwardMessageToTarget = useCallback(
    async (message: ChatMessage, target: ForwardTargetConversation) => {
      try {
        const cleanAttachments = (message.attachments ?? []).filter(
          (att) => Boolean(att.url) && !att.url.startsWith('blob:'),
        );
        await sendMutation.mutateAsync({
          scope: target.scope,
          conversationId: target.id,
          type: message.type,
          content: message.content?.trim() || undefined,
          attachments: cleanAttachments.length > 0 ? cleanAttachments : undefined,
          sharedPostId: message.sharedPostId ?? undefined,
          sharedPostUrl: message.sharedPostId
            ? normalizeSharedPostPath(message.sharedPostId)
            : undefined,
          clientMessageId: createClientMessageId(),
        });
        toast.success(`Đã chuyển tiếp tin nhắn tới ${target.title}`);
        return true;
      } catch (error: unknown) {
        const msg = isApiError(error)
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Không thể chuyển tiếp tin nhắn';
        toast.error(msg);
        return false;
      }
    },
    [sendMutation],
  );

  const handleRecallMessage = useCallback(
    async (message: ChatMessage) => {
      if (!message || message.isRecalled || message.id.startsWith('temp-')) return;
      try {
        const result = await messageService.recallMessage(message.id);
        queryClient.setQueryData<InfiniteData<PaginatedMessages>>(
          messageKeys.list(result.scope, result.conversationId),
          (prev) => {
            if (!prev || !Array.isArray(prev.pages)) return prev;
            return {
              ...prev,
              pages: prev.pages.map((page) => ({
                ...page,
                items: (Array.isArray(page?.items) ? page.items : []).map((msg) => {
                  let next = msg;
                  if (msg.id === result.messageId) {
                    next = {
                      ...next,
                      isRecalled: true,
                      recalledAt: result.recalledAt,
                      content: 'Tin nhắn đã được thu hồi',
                      attachments: [],
                      sharedPostId: null,
                      sharedPostUrl: null,
                      sharedPost: null,
                      replyToMessageId: null,
                      replyTo: null,
                      reactions: createEmptyMessageReactionSummary(),
                    };
                  }
                  if (next.replyTo?.id === result.messageId) {
                    next = {
                      ...next,
                      replyTo: {
                        ...next.replyTo,
                        isRecalled: true,
                        content: 'Tin nhắn đã được thu hồi',
                        previewText: 'Tin nhắn đã được thu hồi',
                        attachments: [],
                        sharedPost: null,
                      },
                    };
                  }
                  return next;
                }),
              })),
            };
          },
        );
        syncConversationLastMessageOnRecall(
          queryClient,
          result.scope,
          result.conversationId,
          result.messageId,
        );
        void invalidateConversationMedia(result.scope, result.conversationId);
        toast.info('Đã thu hồi tin nhắn');
      } catch (error: unknown) {
        const msg = isApiError(error)
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Không thể thu hồi tin nhắn lúc này';
        toast.error(msg);
      }
    },
    [invalidateConversationMedia, queryClient],
  );

  const handleComposerKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
        e.preventDefault();
        void handleSendMessage();
      }
    },
    [handleSendMessage],
  );

  const handleLoadOlderMessages = useCallback(() => {
    if (messagesQuery.hasNextPage && !messagesQuery.isFetchingNextPage) {
      void messagesQuery.fetchNextPage();
    }
  }, [messagesQuery]);

  const handleRetryMessages = useCallback(() => {
    void messagesQuery.refetch();
  }, [messagesQuery]);

  const handleOpenLightbox = useCallback(
    (items: ChatMediaLightboxItem[], index: number) => {
      if (items.length === 0) return;
      setLightbox({ items, index });
    },
    [],
  );

  const handleCloseLightbox = useCallback(() => {
    setLightbox(null);
  }, []);

  const handlePrevLightbox = useCallback(() => {
    setLightbox((prev) => {
      if (!prev || prev.items.length === 0) return null;
      return {
        ...prev,
        index: (prev.index - 1 + prev.items.length) % prev.items.length,
      };
    });
  }, []);

  const handleNextLightbox = useCallback(() => {
    setLightbox((prev) => {
      if (!prev || prev.items.length === 0) return null;
      return {
        ...prev,
        index: (prev.index + 1) % prev.items.length,
      };
    });
  }, []);

  const typingUsers = useMemo(
    () => Object.values(typingMap),
    [typingMap],
  );

  return {
    messages,
    isLoadingMessages: messagesQuery.isLoading,
    isMessagesError: messagesQuery.isError,
    hasMoreOlderMessages: Boolean(messagesQuery.hasNextPage),
    isLoadingOlderMessages: messagesQuery.isFetchingNextPage,
    typingUsers,
    composerText,
    pendingFiles,
    recordedAudio,
    pendingPost,
    replyingMessage,
    forwardingMessage,
    reactionsModalMessage,
    isRecordingAudio,
    recordingDuration,
    recordingLevels,
    isSendingMessage: false,
    lightbox,
    handleComposerTextChange,
    handleComposerKeyDown,
    handleSendMessage,
    handleRetryFailedMessage,
    handleRemoveFailedMessage,
    handleRecallMessage,
    handleReplyMessage,
    handleCancelReply,
    handleOpenForwardModal,
    handleCloseForwardModal,
    handleForwardMessageToTarget,
    handleReactMessage,
    handleRemoveMessageReaction,
    handleOpenMessageReactions,
    handleCloseMessageReactions,
    handlePickFiles,
    handleRemovePendingFile,
    handleStartRecording,
    handleStopRecording,
    handleCancelRecording,
    handleClearRecordedAudio,
    handleSelectPost,
    handleClearPendingPost,
    handleLoadOlderMessages,
    handleRetryMessages,
    handleOpenLightbox,
    handleCloseLightbox,
    handlePrevLightbox,
    handleNextLightbox,
    handleOpenPost: onOpenPost,
  };
}
