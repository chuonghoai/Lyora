export interface VideoPipSessionMeta {
  postId: string;
  clipIndex: number;
}

export interface VideoPipReturnPayload {
  postId: string;
  clipIndex: number;
  currentTime: number;
  shouldResumePlay: boolean;
}

export interface PipLeaveDecisionInput {
  wasPlayingBeforeLeave: boolean;
  isPausedAfterLeave: boolean;
  pauseDeltaMs: number;
  isDocumentHidden: boolean;
}

interface PendingPipResume extends VideoPipReturnPayload {
  expiresAt: number;
}

const PIP_CLOSE_PAUSE_WINDOW_MS = 300;
const PIP_RESUME_TTL_MS = 10_000;
const PIP_LEAVE_SETTLE_DELAY_MS = 40;

type PipReturnListener = (payload: VideoPipReturnPayload) => void;
type ActivePipListener = (postId: string | null) => void;

const returnListeners = new Set<PipReturnListener>();
const activePipListeners = new Set<ActivePipListener>();

let activePipPostId: string | null = null;
let pendingPipResume: PendingPipResume | null = null;
let cleanupActiveListeners: (() => void) | null = null;

function notifyActivePipPostId(postId: string | null): void {
  activePipPostId = postId;
  activePipListeners.forEach((listener) => listener(postId));
}

/**
 * Phân biệt nút "Quay lại tab" (Back to tab) với nút "×" (Đóng PiP) trên trình duyệt Chromium:
 * - Khi đang phát mà bấm "×": trình duyệt bắn sự kiện `pause` ngay sát `leavepictureinpicture`.
 * - Khi đang phát mà bấm "Quay lại tab": trình duyệt giữ nguyên trạng thái đang phát (`isPausedAfterLeave === false`).
 * - Khi đang tạm dừng trước đó (> 300ms) và bấm "Quay lại tab": tab ở trạng thái hiển thị (`!isDocumentHidden`) và không phải `pause` vừa bị kích hoạt bởi nút "×".
 */
export function shouldReturnFromPipLeave(input: PipLeaveDecisionInput): boolean {
  const closedWhilePlaying =
    input.wasPlayingBeforeLeave &&
    input.isPausedAfterLeave &&
    input.pauseDeltaMs <= PIP_CLOSE_PAUSE_WINDOW_MS;

  if (closedWhilePlaying) {
    return false;
  }

  return !input.isDocumentHidden || !input.isPausedAfterLeave;
}

export function getActivePipPostId(): string | null {
  return activePipPostId;
}

export function subscribeActivePipPostId(listener: ActivePipListener): () => void {
  activePipListeners.add(listener);
  return () => {
    activePipListeners.delete(listener);
  };
}

export function subscribeVideoPipReturn(listener: PipReturnListener): () => void {
  returnListeners.add(listener);
  return () => {
    returnListeners.delete(listener);
  };
}

export function peekPendingPipResume(): VideoPipReturnPayload | null {
  if (!pendingPipResume) return null;
  if (Date.now() > pendingPipResume.expiresAt) {
    pendingPipResume = null;
    return null;
  }
  const { postId, clipIndex, currentTime, shouldResumePlay } = pendingPipResume;
  return { postId, clipIndex, currentTime, shouldResumePlay };
}

export function consumePendingPipResume(
  postId: string,
  clipIndex: number,
): VideoPipReturnPayload | null {
  const current = peekPendingPipResume();
  if (!current) return null;
  if (current.postId !== postId || current.clipIndex !== clipIndex) {
    return null;
  }
  pendingPipResume = null;
  return current;
}

export function setPendingPipResumeForTest(payload: VideoPipReturnPayload | null): void {
  pendingPipResume = payload
    ? { ...payload, expiresAt: Date.now() + PIP_RESUME_TTL_MS }
    : null;
}

export function registerVideoPipSession(
  videoEl: HTMLVideoElement,
  meta: VideoPipSessionMeta,
): void {
  if (cleanupActiveListeners) {
    cleanupActiveListeners();
    cleanupActiveListeners = null;
  }

  let wasPlayingBeforeLeave = !videoEl.paused;
  let lastPauseAt = 0;

  const handlePlay = () => {
    wasPlayingBeforeLeave = true;
  };

  const handlePause = () => {
    lastPauseAt = Date.now();
  };

  const detach = () => {
    videoEl.removeEventListener('play', handlePlay);
    videoEl.removeEventListener('pause', handlePause);
    videoEl.removeEventListener('leavepictureinpicture', handleLeave);
  };

  const handleLeave = () => {
    const capturedTime = Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : 0;
    const playingSnapshot = wasPlayingBeforeLeave;

    detach();
    if (cleanupActiveListeners === detach) {
      cleanupActiveListeners = null;
    }
    notifyActivePipPostId(null);

    globalThis.setTimeout(() => {
      const isPausedAfterLeave = videoEl.paused;
      const pauseDeltaMs =
        lastPauseAt > 0 ? Date.now() - lastPauseAt : Number.POSITIVE_INFINITY;
      const shouldReturn = shouldReturnFromPipLeave({
        wasPlayingBeforeLeave: playingSnapshot,
        isPausedAfterLeave,
        pauseDeltaMs,
        isDocumentHidden: typeof document !== 'undefined' ? document.hidden : false,
      });

      const resumeTime = Number.isFinite(videoEl.currentTime)
        ? videoEl.currentTime
        : capturedTime;
      const shouldResumePlay = !isPausedAfterLeave;

      // Dừng phần tử <video> đã bị unmount khỏi DOM để tránh phát âm thanh chạy ngầm trùng lặp
      if (!videoEl.isConnected && !videoEl.paused) {
        videoEl.pause();
      }

      if (!shouldReturn) {
        return;
      }

      const payload: VideoPipReturnPayload = {
        postId: meta.postId,
        clipIndex: meta.clipIndex,
        currentTime: resumeTime,
        shouldResumePlay,
      };

      if (!videoEl.isConnected) {
        pendingPipResume = {
          ...payload,
          expiresAt: Date.now() + PIP_RESUME_TTL_MS,
        };
      }

      returnListeners.forEach((listener) => listener(payload));
    }, PIP_LEAVE_SETTLE_DELAY_MS);
  };

  videoEl.addEventListener('play', handlePlay);
  videoEl.addEventListener('pause', handlePause);
  videoEl.addEventListener('leavepictureinpicture', handleLeave);
  cleanupActiveListeners = detach;
  notifyActivePipPostId(meta.postId);
}
