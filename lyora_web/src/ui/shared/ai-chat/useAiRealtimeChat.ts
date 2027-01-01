import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isApiError,
  toast,
  useAuthStore,
  webSocketService,
} from '@/core';
import {
  aiChatService,
  INITIAL_AI_STREAM_STATE,
  mapAiMessageToChatMessage,
  MAX_AI_CHAT_IMAGES,
  useAiChatCacheActions,
  useAiConversationQuery,
  useAiMessagesQuery,
  useClearAiHistoryMutation,
  useSendAiChatMutation,
  type AiChatMessage,
  type AiStreamDeltaEvent,
  type AiStreamEndEvent,
  type AiStreamErrorEvent,
  type AiStreamStartEvent,
  type AiStreamUiState,
  type SendAiChatPayload,
} from '@/features/ai-chat';
import {
  MAX_AUDIO_RECORDING_SECONDS,
  messageService,
  normalizeSharedPostPath,
  type ChatMessage,
  type MessageAttachment,
  type MessageSharedPostPreview,
} from '@/features/messages';
import { exceedsSizeLimit, getFileSizeLimitMessage } from '@/features/system';
import type {
  PendingChatFile,
  RecordedChatAudio,
} from '../ChatComposerBar';
import type {
  ChatMediaLightboxItem,
  ChatMediaLightboxState,
} from '../ChatMediaLightboxModal';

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
  return `ai-msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface FailedAiSendJob {
  files?: File[];
  audioFile?: File;
  audioDuration?: number;
  payload: SendAiChatPayload;
}

export interface UseAiRealtimeChatOptions {
  enabled: boolean;
}

export function useAiRealtimeChat(options: UseAiRealtimeChatOptions) {
  const { enabled } = options;
  const currentUser = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const conversationQuery = useAiConversationQuery({
    enabled: Boolean(isAuthenticated && currentUser?.id),
  });
  const messagesQuery = useAiMessagesQuery({
    enabled: Boolean(enabled && isAuthenticated && currentUser?.id),
  });
  const sendMutation = useSendAiChatMutation();
  const clearHistoryMutation = useClearAiHistoryMutation();
  const {
    appendMessage,
    insertOptimisticMessage,
    updateOptimisticMessage,
    removeOptimisticMessage,
    invalidateMessages,
    invalidateMedia,
  } = useAiChatCacheActions();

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
  const [lightbox, setLightbox] = useState<ChatMediaLightboxState | null>(null);
  const [streamState, setStreamState] = useState<AiStreamUiState>(
    INITIAL_AI_STREAM_STATE,
  );

  // Audio recording states
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [recordingLevels, setRecordingLevels] = useState<number[]>([]);

  const pendingFilesRef = useRef<PendingChatFile[]>([]);
  const recordedAudioRef = useRef<RecordedChatAudio | null>(null);
  const optimisticBlobUrlsRef = useRef<Map<string, string[]>>(new Map());
  const failedJobsRef = useRef<Map<string, FailedAiSendJob>>(new Map());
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
  const streamStateRef = useRef<AiStreamUiState>(INITIAL_AI_STREAM_STATE);

  pendingFilesRef.current = pendingFiles;
  recordedAudioRef.current = recordedAudio;
  streamStateRef.current = streamState;

  const rawAiMessages = useMemo<AiChatMessage[]>(() => {
    const pages = messagesQuery.data?.pages ?? [];
    if (pages.length === 0) return [];
    const orderedPages = [...pages].reverse();
    const seen = new Set<string>();
    const combined: AiChatMessage[] = [];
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

  const messages = useMemo<ChatMessage[]>(
    () => rawAiMessages.map((msg) => mapAiMessageToChatMessage(msg, currentUser)),
    [rawAiMessages, currentUser],
  );

  const isStreaming =
    streamState.phase === 'THINKING' || streamState.phase === 'STREAMING';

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

  useEffect(() => {
    return () => {
      for (const f of pendingFilesRef.current) {
        if (f.previewUrl.startsWith('blob:')) URL.revokeObjectURL(f.previewUrl);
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
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        cancelRecordingFlagRef.current = true;
        mediaRecorderRef.current.stop();
      }
      stopRecordingResources();
    };
  }, [stopRecordingResources]);

  const cleanupOptimisticBlobs = useCallback((clientMessageId: string) => {
    const urls = optimisticBlobUrlsRef.current.get(clientMessageId);
    if (!urls) return;
    for (const url of urls) {
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    }
    optimisticBlobUrlsRef.current.delete(clientMessageId);
  }, []);

  // Lắng nghe các sự kiện realtime của kênh Lyora AI
  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) return;

    const unsubCreated = webSocketService.subscribe<{
      payload?: AiChatMessage;
    }>('ai.chat.message.created', (event) => {
      const incoming = event?.payload;
      if (!incoming || !incoming.id) return;
      appendMessage(incoming);
      if (incoming.type !== 'TEXT') {
        void invalidateMedia();
      }
      if (incoming.clientMessageId) {
        cleanupOptimisticBlobs(incoming.clientMessageId);
        failedJobsRef.current.delete(incoming.clientMessageId);
      }
    });

    const unsubStart = webSocketService.subscribe<{
      payload?: AiStreamStartEvent;
    }>('ai.chat.stream.start', (event) => {
      const payload = event?.payload;
      if (!payload?.streamId) return;
      setStreamState({
        phase: 'THINKING',
        streamId: payload.streamId,
        userMessageId: payload.userMessageId,
        text: '',
        lastSeq: 0,
        errorMessage: null,
        retryable: false,
      });
    });

    const unsubDelta = webSocketService.subscribe<{
      payload?: AiStreamDeltaEvent;
    }>('ai.chat.stream.delta', (event) => {
      const payload = event?.payload;
      if (!payload?.streamId || !payload.delta) return;
      setStreamState((prev) => {
        if (prev.streamId && prev.streamId !== payload.streamId) {
          return prev;
        }
        if (payload.seq <= prev.lastSeq) {
          return prev;
        }
        return {
          ...prev,
          phase: 'STREAMING',
          streamId: payload.streamId,
          text: prev.text + payload.delta,
          lastSeq: payload.seq,
          errorMessage: null,
        };
      });
    });

    const unsubEnd = webSocketService.subscribe<{
      payload?: AiStreamEndEvent;
    }>('ai.chat.stream.end', (event) => {
      const payload = event?.payload;
      if (!payload?.streamId) return;
      if (payload.message) {
        appendMessage(payload.message);
      }
      setStreamState((prev) => {
        if (prev.streamId && prev.streamId !== payload.streamId) {
          return prev;
        }
        return INITIAL_AI_STREAM_STATE;
      });
    });

    const unsubError = webSocketService.subscribe<{
      payload?: AiStreamErrorEvent;
    }>('ai.chat.stream.error', (event) => {
      const payload = event?.payload;
      if (!payload?.streamId) return;
      setStreamState((prev) => {
        if (prev.streamId && prev.streamId !== payload.streamId) {
          return prev;
        }
        return {
          phase: 'ERROR',
          streamId: payload.streamId,
          userMessageId: payload.userMessageId,
          text: prev.text,
          lastSeq: prev.lastSeq,
          errorMessage:
            payload.errorMessage ||
            'Không thể nhận phản hồi từ Lyora AI lúc này.',
          retryable: Boolean(payload.retryable),
        };
      });
    });

    let previousStatus = webSocketService.getStatus();
    const unsubStatus = webSocketService.onStatusChange((nextStatus) => {
      if (nextStatus === 'CONNECTED' && previousStatus !== 'CONNECTED') {
        void invalidateMessages();
        if (
          streamStateRef.current.phase === 'THINKING' ||
          streamStateRef.current.phase === 'STREAMING'
        ) {
          setStreamState(INITIAL_AI_STREAM_STATE);
        }
      }
      previousStatus = nextStatus;
    });

    return () => {
      unsubCreated();
      unsubStart();
      unsubDelta();
      unsubEnd();
      unsubError();
      unsubStatus();
    };
  }, [
    appendMessage,
    cleanupOptimisticBlobs,
    currentUser?.id,
    invalidateMedia,
    invalidateMessages,
    isAuthenticated,
  ]);

  const handlePickFiles = useCallback(
    (
      files: FileList | File[] | null,
      kind: 'IMAGE' | 'VIDEO' | 'FILE' | 'AUTO' = 'IMAGE',
    ) => {
      if (!files || isStreaming) return;
      if (kind === 'VIDEO' || kind === 'FILE') {
        toast.info(
          'Kênh Lyora AI hỗ trợ văn bản, hình ảnh, tin nhắn thoại và bài viết Lyora.',
        );
        return;
      }

      const selected = Array.isArray(files) ? files : Array.from(files);
      if (selected.length === 0) return;

      const nextItems: PendingChatFile[] = [];

      for (const file of selected) {
        if (
          pendingFilesRef.current.length + nextItems.length >=
          MAX_AI_CHAT_IMAGES
        ) {
          toast.warning(
            `Mỗi lần gửi cho Lyora AI tối đa ${MAX_AI_CHAT_IMAGES} hình ảnh.`,
          );
          break;
        }
        if (exceedsSizeLimit(file, 'messageMaxFileSizeMb')) {
          toast.error(getFileSizeLimitMessage(file.name, 'messageMaxFileSizeMb'));
          continue;
        }

        const mime = file.type.toLowerCase();
        const isImageFile =
          mime.startsWith('image/') ||
          /\.(jpg|jpeg|png|webp|gif)$/i.test(file.name);

        if (!isImageFile) {
          toast.warning(
            `Kênh Lyora AI chỉ hỗ trợ đính kèm hình ảnh (JPG, PNG, WEBP, GIF). Tệp "${file.name}" đã được bỏ qua.`,
          );
          continue;
        }

        nextItems.push({
          id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: URL.createObjectURL(file),
          mediaType: 'IMAGE',
        });
      }

      if (nextItems.length === 0) return;

      setPendingFiles((prev) => [...prev, ...nextItems]);

      if (recordedAudioRef.current) {
        if (recordedAudioRef.current.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(recordedAudioRef.current.previewUrl);
        }
        setRecordedAudio(null);
      }
      setPendingPost(null);
    },
    [isStreaming],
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
    if (isStreaming || isRecordingAudio || isStartingRecordingRef.current) return;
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
        const actualMime = recorder.mimeType || mimeType || 'audio/webm';

        stopRecordingResources();

        if (wasCancelled) return;
        if (chunks.length === 0 || duration < 1) {
          toast.warning('Bản ghi âm quá ngắn. Vui lòng giữ tối thiểu 1 giây.');
          return;
        }

        const blob = new Blob(chunks, { type: actualMime });
        const ext = resolveAudioExtension(actualMime);
        const file = new File([blob], `voice-ai-${Date.now()}.${ext}`, {
          type: actualMime,
        });
        const previewUrl = URL.createObjectURL(blob);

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
        // Fallback waveform mặc định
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
  }, [isRecordingAudio, isStreaming, stopRecordingResources]);

  const handleStopRecording = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      cancelRecordingFlagRef.current = false;
      mediaRecorderRef.current.stop();
    }
  }, []);

  const handleCancelRecording = useCallback(() => {
    cancelRecordingFlagRef.current = true;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    } else {
      stopRecordingResources();
    }
  }, [stopRecordingResources]);

  const executeSendJob = useCallback(
    async (job: FailedAiSendJob) => {
      const clientMessageId =
        job.payload.clientMessageId ?? createClientMessageId();
      try {
        let nextPayload: SendAiChatPayload = {
          ...job.payload,
          clientMessageId,
        };

        if (job.audioFile) {
          const uploaded = await messageService.uploadMedia([job.audioFile]);
          const audioAtt: MessageAttachment[] = uploaded.map((item) => ({
            ...item,
            duration: item.duration ?? job.audioDuration ?? null,
          }));
          nextPayload = { ...nextPayload, attachments: audioAtt };
        } else if (job.files && job.files.length > 0) {
          const uploaded = await messageService.uploadMedia(job.files);
          nextPayload = { ...nextPayload, attachments: uploaded };
        }

        const ack = await sendMutation.mutateAsync(nextPayload);
        appendMessage(ack.userMessage);
        if (ack.userMessage.type !== 'TEXT') {
          void invalidateMedia();
        }
        failedJobsRef.current.delete(clientMessageId);
        cleanupOptimisticBlobs(clientMessageId);

        if (ack.streamId) {
          setStreamState((prev) =>
            prev.streamId === ack.streamId
              ? prev
              : {
                  phase: 'THINKING',
                  streamId: ack.streamId,
                  userMessageId: ack.userMessage.id,
                  text: '',
                  lastSeq: 0,
                  errorMessage: null,
                  retryable: false,
                },
          );
        }
      } catch (error: unknown) {
        const message = isApiError(error)
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Không thể gửi tin nhắn tới Lyora AI. Vui lòng thử lại.';
        failedJobsRef.current.set(clientMessageId, job);
        updateOptimisticMessage(clientMessageId, {
          deliveryStatus: 'FAILED',
          localErrorMessage: message,
        });
        setStreamState(INITIAL_AI_STREAM_STATE);
        toast.error(message);
      }
    },
    [
      appendMessage,
      cleanupOptimisticBlobs,
      invalidateMedia,
      sendMutation,
      updateOptimisticMessage,
    ],
  );

  const handleSendMessage = useCallback(
    async (overrideText?: string) => {
      if (isStreaming || isRecordingAudio) return;

      const isQuickPrompt = typeof overrideText === 'string';
      const trimmedText = (isQuickPrompt ? overrideText : composerText).trim();
      const filesToSend = isQuickPrompt ? [] : pendingFilesRef.current;
      const audioToSend = isQuickPrompt ? null : recordedAudioRef.current;
      const postToSend = isQuickPrompt ? null : pendingPost;
      const replyTo = isQuickPrompt ? null : replyingMessage;

      if (
        !trimmedText &&
        filesToSend.length === 0 &&
        !audioToSend &&
        !postToSend
      ) {
        return;
      }

      if (trimmedText.length > 4000) {
        toast.error('Nội dung câu hỏi không được vượt quá 4000 ký tự.');
        return;
      }

      const convId = conversationQuery.data?.id ?? 'ai-conversation';
      const clientMessageId = createClientMessageId();
      const nowIso = new Date().toISOString();

      let msgType: AiChatMessage['type'] = 'TEXT';
      let optimisticAttachments: MessageAttachment[] = [];
      const blobUrlsToTrack: string[] = [];

      if (audioToSend) {
        msgType = 'AUDIO';
        optimisticAttachments = [
          {
            id: `local-audio-${clientMessageId}`,
            type: 'AUDIO',
            url: audioToSend.previewUrl,
            fileName: audioToSend.file.name,
            mimeType: audioToSend.file.type || 'audio/webm',
            size: audioToSend.file.size,
            duration: audioToSend.duration,
          },
        ];
        if (audioToSend.previewUrl.startsWith('blob:')) {
          blobUrlsToTrack.push(audioToSend.previewUrl);
        }
      } else if (filesToSend.length > 0) {
        msgType = 'IMAGE';
        optimisticAttachments = filesToSend.map((f) => {
          if (f.previewUrl.startsWith('blob:')) {
            blobUrlsToTrack.push(f.previewUrl);
          }
          return {
            id: f.id,
            type: 'IMAGE',
            url: f.previewUrl,
            fileName: f.file.name,
            mimeType: f.file.type || 'image/jpeg',
            size: f.file.size,
          };
        });
      } else if (postToSend) {
        msgType = 'POST';
      }

      if (blobUrlsToTrack.length > 0) {
        optimisticBlobUrlsRef.current.set(clientMessageId, blobUrlsToTrack);
      }

      const optimisticMsg: AiChatMessage = {
        id: clientMessageId,
        conversationId: convId,
        senderRole: 'USER',
        type: msgType,
        content: trimmedText,
        attachments: optimisticAttachments,
        sharedPostId: postToSend?.post.id ?? null,
        sharedPostUrl: postToSend
          ? normalizeSharedPostPath(postToSend.post.id)
          : null,
        sharedPost: postToSend?.post ?? null,
        replyToMessageId: replyTo?.id ?? null,
        replyTo: replyTo
          ? {
              id: replyTo.id,
              senderRole: replyTo.isAiAssistant ? 'ASSISTANT' : 'USER',
              senderName: replyTo.isAiAssistant ? 'Lyora AI' : 'Bạn',
              type:
                replyTo.type === 'VIDEO'
                  ? 'TEXT'
                  : (replyTo.type as AiChatMessage['type']),
              content: replyTo.content ?? '',
              previewText: replyTo.content?.trim() || 'Tin nhắn',
              attachments: replyTo.attachments,
              sharedPost: replyTo.sharedPost ?? null,
            }
          : null,
        clientMessageId,
        status: 'COMPLETED',
        modelName: null,
        latencyMs: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        deliveryStatus: 'SENDING',
        localErrorMessage: null,
      };

      insertOptimisticMessage(optimisticMsg);
      setStreamState({
        phase: 'THINKING',
        streamId: null,
        userMessageId: clientMessageId,
        text: '',
        lastSeq: 0,
        errorMessage: null,
        retryable: false,
      });

      if (!isQuickPrompt) {
        setComposerText('');
        setPendingFiles([]);
        setRecordedAudio(null);
        setPendingPost(null);
        setReplyingMessage(null);
      }

      const payload: SendAiChatPayload = {
        type: msgType,
        content: trimmedText || undefined,
        sharedPostId: postToSend?.post.id,
        sharedPostUrl: postToSend
          ? normalizeSharedPostPath(postToSend.post.id)
          : undefined,
        replyToMessageId: replyTo?.id,
        clientMessageId,
      };

      await executeSendJob({
        files: filesToSend.length > 0 ? filesToSend.map((f) => f.file) : undefined,
        audioFile: audioToSend?.file,
        audioDuration: audioToSend?.duration,
        payload,
      });
    },
    [
      composerText,
      conversationQuery.data?.id,
      executeSendJob,
      insertOptimisticMessage,
      isRecordingAudio,
      isStreaming,
      pendingPost,
      replyingMessage,
    ],
  );

  const handleComposerKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!isStreaming) {
          void handleSendMessage();
        }
      }
    },
    [handleSendMessage, isStreaming],
  );

  const handleStopStreaming = useCallback(async () => {
    const activeId = streamStateRef.current.streamId;
    if (!activeId) return;
    try {
      await aiChatService.stopStreamRealtime(activeId);
    } catch {
      setStreamState(INITIAL_AI_STREAM_STATE);
    }
  }, []);

  const handleRetryStream = useCallback(async () => {
    const failedUserMessageId = streamStateRef.current.userMessageId;
    if (!failedUserMessageId) return;
    setStreamState({
      phase: 'THINKING',
      streamId: null,
      userMessageId: failedUserMessageId,
      text: '',
      lastSeq: 0,
      errorMessage: null,
      retryable: false,
    });
    try {
      const ack = await aiChatService.retryMessageRealtime(failedUserMessageId);
      setStreamState((prev) =>
        prev.streamId === ack.streamId
          ? prev
          : {
              phase: 'THINKING',
              streamId: ack.streamId,
              userMessageId: failedUserMessageId,
              text: '',
              lastSeq: 0,
              errorMessage: null,
              retryable: false,
            },
      );
    } catch (error: unknown) {
      const msg = isApiError(error)
        ? error.message
        : error instanceof Error
          ? error.message
          : 'Không thể thử lại câu hỏi lúc này.';
      setStreamState({
        phase: 'ERROR',
        streamId: null,
        userMessageId: failedUserMessageId,
        text: '',
        lastSeq: 0,
        errorMessage: msg,
        retryable: true,
      });
      toast.error(msg);
    }
  }, []);

  const handleRetryFailedMessage = useCallback(
    async (msg: ChatMessage) => {
      const key = msg.clientMessageId ?? msg.id;
      const job = failedJobsRef.current.get(key);
      if (!job) return;
      updateOptimisticMessage(key, {
        deliveryStatus: 'SENDING',
        localErrorMessage: null,
      });
      await executeSendJob(job);
    },
    [executeSendJob, updateOptimisticMessage],
  );

  const handleRemoveFailedMessage = useCallback(
    (msg: ChatMessage) => {
      const key = msg.clientMessageId ?? msg.id;
      failedJobsRef.current.delete(key);
      cleanupOptimisticBlobs(key);
      removeOptimisticMessage(key);
    },
    [cleanupOptimisticBlobs, removeOptimisticMessage],
  );

  const handleClearHistory = useCallback(async () => {
    try {
      await clearHistoryMutation.mutateAsync();
      setStreamState(INITIAL_AI_STREAM_STATE);
      setReplyingMessage(null);
      toast.success('Đã xóa lịch sử trò chuyện với Lyora AI');
    } catch (error: unknown) {
      const msg = isApiError(error)
        ? error.message
        : 'Không thể xóa lịch sử trò chuyện. Vui lòng thử lại.';
      toast.error(msg);
    }
  }, [clearHistoryMutation]);

  const handleLoadOlderMessages = useCallback(() => {
    if (messagesQuery.hasNextPage && !messagesQuery.isFetchingNextPage) {
      void messagesQuery.fetchNextPage();
    }
  }, [messagesQuery]);

  const handleOpenLightbox = useCallback(
    (items: ChatMediaLightboxItem[], index: number) => {
      if (items.length === 0) return;
      setLightbox({ items, index });
    },
    [],
  );

  const handleCloseLightbox = useCallback(() => setLightbox(null), []);
  const handlePrevLightbox = useCallback(() => {
    setLightbox((prev) =>
      prev
        ? {
            ...prev,
            index: (prev.index - 1 + prev.items.length) % prev.items.length,
          }
        : null,
    );
  }, []);
  const handleNextLightbox = useCallback(() => {
    setLightbox((prev) =>
      prev
        ? {
            ...prev,
            index: (prev.index + 1) % prev.items.length,
          }
        : null,
    );
  }, []);

  return {
    currentUser,
    conversation: conversationQuery.data ?? null,
    isLoadingConversation: conversationQuery.isLoading,
    isConversationError: conversationQuery.isError,
    handleRetryConversation: () => void conversationQuery.refetch(),
    messages,
    isLoadingMessages: messagesQuery.isLoading,
    isMessagesError: messagesQuery.isError,
    handleRetryMessages: () => void messagesQuery.refetch(),
    hasMoreOlderMessages: Boolean(messagesQuery.hasNextPage),
    isLoadingOlderMessages: messagesQuery.isFetchingNextPage,
    handleLoadOlderMessages,
    streamState,
    isStreaming,
    composerText,
    setComposerText,
    handleComposerKeyDown,
    handleSendMessage,
    handleStopStreaming,
    handleRetryStream,
    pendingFiles,
    handlePickFiles,
    handleRemovePendingFile,
    recordedAudio,
    handleClearRecordedAudio,
    isRecordingAudio,
    recordingDuration,
    recordingLevels,
    handleStartRecording,
    handleStopRecording,
    handleCancelRecording,
    pendingPost,
    handleSelectPost,
    handleClearPendingPost,
    replyingMessage,
    handleReplyMessage: setReplyingMessage,
    handleCancelReply: () => setReplyingMessage(null),
    isSendingMessage: sendMutation.isPending,
    handleRetryFailedMessage,
    handleRemoveFailedMessage,
    handleClearHistory,
    isClearingHistory: clearHistoryMutation.isPending,
    lightbox,
    handleOpenLightbox,
    handleCloseLightbox,
    handlePrevLightbox,
    handleNextLightbox,
  };
}

export type AiRealtimeChatController = ReturnType<typeof useAiRealtimeChat>;
