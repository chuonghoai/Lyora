import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isApiError, toast, webSocketService } from '@/core';
import {
  MAX_AUDIO_RECORDING_SECONDS,
  MAX_MESSAGE_FILES,
  MAX_MESSAGE_FILE_SIZE,
  messageService,
  sendTextMessageSchema,
  useConversationMessagesQuery,
  useMessagesCacheActions,
  useSendMessageRealtimeMutation,
  useUploadMessageMediaMutation,
  type ChatMessage,
  type MessageAttachment,
  type MessageConversationScope,
  type MessageSharedPostPreview,
  type TypingUserEvent,
} from '@/features/messages';
import type {
  PendingChatFile,
  RecordedChatAudio,
} from './ChatComposerBar';
import type { ChatMediaLightboxState } from './ChatMediaLightboxModal';
import type { TypingUserBadge } from './ChatTypingIndicator';

export interface UseRealtimeConversationChatOptions {
  scope: MessageConversationScope | null;
  conversationId: string | null;
  currentUserId: string | null;
  isLocked: boolean;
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
  const { scope, conversationId, currentUserId, isLocked, onOpenPost } = options;

  const [composerText, setComposerText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<PendingChatFile[]>([]);
  const [recordedAudio, setRecordedAudio] = useState<RecordedChatAudio | null>(
    null,
  );
  const [pendingPost, setPendingPost] = useState<{
    post: MessageSharedPostPreview;
    url: string;
  } | null>(null);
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
  const activeTargetRef = useRef<{
    scope: MessageConversationScope | null;
    conversationId: string | null;
  }>({ scope, conversationId });

  // MediaRecorder refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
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
  const uploadMutation = useUploadMessageMediaMutation();
  const sendMutation = useSendMessageRealtimeMutation();
  const { appendMessage, invalidateConversationMessages } =
    useMessagesCacheActions();

  const messages = useMemo<ChatMessage[]>(() => {
    const pages = messagesQuery.data?.pages ?? [];
    if (pages.length === 0) return [];
    // pages[0] là mới nhất, pages[1..] là các trang cũ hơn theo thứ tự tải ngược
    const orderedPages = [...pages].reverse();
    const seen = new Set<string>();
    const combined: ChatMessage[] = [];
    for (const page of orderedPages) {
      for (const item of page.items) {
        if (seen.has(item.id)) continue;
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
      if (isTypingActiveRef.current && targetScope && targetConvId) {
        messageService.emitTypingStop(targetScope, targetConvId);
      }
      isTypingActiveRef.current = false;
      lastTypingSentAtRef.current = 0;
    },
    [],
  );

  // Dọn dẹp toàn bộ bản nháp/file/timer khi chuyển sang hội thoại khác
  useEffect(() => {
    setComposerText('');
    setPendingPost(null);
    setTypingMap({});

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

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      cancelRecordingFlagRef.current = true;
      mediaRecorderRef.current.stop();
    }
    stopRecordingResources();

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

    let previousStatus = webSocketService.getStatus();
    const unsubscribeStatus = webSocketService.onStatusChange((nextStatus) => {
      const current = activeTargetRef.current;
      if (
        nextStatus === 'CONNECTED' &&
        previousStatus !== 'CONNECTED' &&
        current.scope &&
        current.conversationId
      ) {
        void invalidateConversationMessages(
          current.scope,
          current.conversationId,
        );
      }
      previousStatus = nextStatus;
    });

    return () => {
      unsubscribeMessage();
      unsubscribeTyping();
      unsubscribeStatus();
    };
  }, [appendMessage, currentUserId, invalidateConversationMessages]);

  const handleComposerTextChange = useCallback(
    (nextText: string) => {
      setComposerText(nextText);
      if (isLocked || !scope || !conversationId) return;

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
    (files: FileList | null, kind: 'IMAGE' | 'VIDEO') => {
      if (!files || files.length === 0 || isLocked) return;

      const selected = Array.from(files);
      const nextItems: PendingChatFile[] = [];

      for (const file of selected) {
        if (pendingFilesRef.current.length + nextItems.length >= MAX_MESSAGE_FILES) {
          toast.warning(`Mỗi lần gửi tối đa ${MAX_MESSAGE_FILES} tệp.`);
          break;
        }
        if (file.size > MAX_MESSAGE_FILE_SIZE) {
          toast.error(`Tệp "${file.name}" vượt quá dung lượng tối đa 25MB.`);
          continue;
        }

        const expectedPrefix = kind === 'IMAGE' ? 'image/' : 'video/';
        if (!file.type.startsWith(expectedPrefix)) {
          toast.error(
            kind === 'IMAGE'
              ? `Tệp "${file.name}" không phải hình ảnh hợp lệ.`
              : `Tệp "${file.name}" không phải video hợp lệ.`,
          );
          continue;
        }

        nextItems.push({
          id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: URL.createObjectURL(file),
          mediaType: kind,
        });
      }

      if (nextItems.length === 0) return;

      // Bảo đảm mỗi tin nhắn chỉ chứa cùng một loại phương tiện (Ảnh hoặc Video)
      const hasDifferentType = pendingFilesRef.current.some(
        (item) => item.mediaType !== kind,
      );
      if (hasDifferentType) {
        for (const f of pendingFilesRef.current) {
          if (f.previewUrl.startsWith('blob:')) URL.revokeObjectURL(f.previewUrl);
        }
        setPendingFiles(nextItems);
      } else {
        setPendingFiles((prev) => [...prev, ...nextItems]);
      }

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
    if (isLocked || isRecordingAudio) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      toast.error('Trình duyệt hiện tại không hỗ trợ thu âm trực tiếp.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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

  const handleSendMessage = useCallback(async () => {
    if (
      !scope ||
      !conversationId ||
      isLocked ||
      isRecordingAudio ||
      uploadMutation.isPending ||
      sendMutation.isPending
    ) {
      return;
    }

    const trimmedText = composerText.trim();
    const clientMessageId = createClientMessageId();

    try {
      if (recordedAudio) {
        stopTypingSignal(scope, conversationId);
        const uploaded = await uploadMutation.mutateAsync([recordedAudio.file]);
        const audioAtt: MessageAttachment[] = uploaded.map((item) => ({
          ...item,
          duration: item.duration ?? recordedAudio.duration,
        }));
        await sendMutation.mutateAsync({
          scope,
          conversationId,
          type: 'AUDIO',
          content: trimmedText || undefined,
          attachments: audioAtt,
          clientMessageId,
        });
        if (recordedAudio.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(recordedAudio.previewUrl);
        }
        setRecordedAudio(null);
        setComposerText('');
        return;
      }

      if (pendingFiles.length > 0) {
        stopTypingSignal(scope, conversationId);
        const filesToUpload = pendingFiles.map((f) => f.file);
        const mediaKind = pendingFiles[0].mediaType;
        const uploaded = await uploadMutation.mutateAsync(filesToUpload);
        await sendMutation.mutateAsync({
          scope,
          conversationId,
          type: mediaKind,
          content: trimmedText || undefined,
          attachments: uploaded,
          clientMessageId,
        });
        for (const f of pendingFiles) {
          if (f.previewUrl.startsWith('blob:')) URL.revokeObjectURL(f.previewUrl);
        }
        setPendingFiles([]);
        setComposerText('');
        return;
      }

      if (pendingPost) {
        stopTypingSignal(scope, conversationId);
        await sendMutation.mutateAsync({
          scope,
          conversationId,
          type: 'POST',
          content: trimmedText || undefined,
          sharedPostId: pendingPost.post.id,
          sharedPostUrl: pendingPost.url,
          clientMessageId,
        });
        setPendingPost(null);
        setComposerText('');
        return;
      }

      const parsed = sendTextMessageSchema.safeParse({ content: composerText });
      if (!parsed.success) {
        if (trimmedText.length > 0) {
          toast.error(
            parsed.error.issues[0]?.message ?? 'Nội dung tin nhắn không hợp lệ',
          );
        }
        return;
      }

      stopTypingSignal(scope, conversationId);
      await sendMutation.mutateAsync({
        scope,
        conversationId,
        type: 'TEXT',
        content: parsed.data.content,
        clientMessageId,
      });
      setComposerText('');
    } catch (error: unknown) {
      if (isApiError(error)) {
        toast.error(error.message);
      } else if (error instanceof Error) {
        toast.error(error.message);
      } else {
        toast.error('Không thể gửi tin nhắn. Vui lòng thử lại.');
      }
    }
  }, [
    scope,
    conversationId,
    isLocked,
    isRecordingAudio,
    uploadMutation,
    sendMutation,
    composerText,
    recordedAudio,
    pendingFiles,
    pendingPost,
    stopTypingSignal,
  ]);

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
    (items: MessageAttachment[], index: number) => {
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
    isRecordingAudio,
    recordingDuration,
    recordingLevels,
    isSendingMessage: uploadMutation.isPending || sendMutation.isPending,
    lightbox,
    handleComposerTextChange,
    handleComposerKeyDown,
    handleSendMessage,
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
