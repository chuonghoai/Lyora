import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Post } from '@/features/posts';
import { isClientProfilePathname, ROUTES } from '@/routes/paths';
import {
  consumePendingPipResume,
  peekPendingPipResume,
  registerVideoPipSession,
  setPendingPipResumeForTest,
  shouldReturnFromPipLeave,
  subscribeVideoPipReturn,
} from '@/ui/client/videos/video-pip-session';
import {
  DEFAULT_VIDEO_MUTED,
  DEFAULT_VIDEO_PLAYBACK_RATE,
  extractPostAuxiliaryMedia,
  extractPostVideos,
  formatVideoDuration,
  getNextClipIndex,
  mergeFocusedVideoPost,
  resolveVideoEndedAction,
  shouldIgnoreVideoStageWheel,
  VIDEO_PLAYBACK_RATES,
} from '@/ui/client/videos/videos.controller';

function makePost(overrides: Partial<Post> = {}): Post {
  return {
    id: 'post-1',
    author: {
      id: 'user-1',
      fullName: 'Trịnh Đại Nghĩa',
      avatarUrl: null,
    },
    content: 'Video cộng đồng Lyora',
    visibility: 'PUBLIC',
    media: [
      {
        id: 'vid-1',
        type: 'VIDEO',
        url: 'https://res.cloudinary.com/demo/video/upload/v1/clip1.mp4',
        duration: 42,
      },
    ],
    reactionCount: 0,
    reactionBreakdown: { LIKE: 0, LOVE: 0, HAHA: 0, WOW: 0, SAD: 0, ANGRY: 0 },
    userReaction: null,
    commentCount: 0,
    comments: [],
    shareCount: 0,
    bookmarkCount: 0,
    isBookmarked: false,
    createdAt: '2026-11-28T10:00:00.000Z',
    ...overrides,
  };
}

afterEach(() => {
  setPendingPipResumeForTest(null);
  vi.useRealTimers();
});

describe('Videos Feature Helpers & Routing', () => {
  it('đăng ký route /videos là đường dẫn dành riêng và không bị nhận nhầm là trang hồ sơ', () => {
    expect(ROUTES.CLIENT.VIDEOS).toBe('/videos');
    expect(isClientProfilePathname('/videos')).toBe(false);
    expect(isClientProfilePathname('/user-123')).toBe(true);
  });

  it('mặc định bật Có tiếng (isMuted = false) và tốc độ phát tiêu chuẩn 1x khi mở trang Video', () => {
    expect(DEFAULT_VIDEO_MUTED).toBe(false);
    expect(DEFAULT_VIDEO_PLAYBACK_RATE).toBe(1);
    expect(VIDEO_PLAYBACK_RATES).toContain(1);
    expect(VIDEO_PLAYBACK_RATES).toContain(1.5);
    expect(VIDEO_PLAYBACK_RATES).toContain(2);
  });

  it('tách chính xác danh sách video và phương tiện đi kèm (ảnh, ghi âm) trong bài viết hỗn hợp', () => {
    const mixedPost = makePost({
      media: [
        { id: 'img-1', type: 'IMAGE', url: 'https://res.cloudinary.com/demo/image/upload/a.jpg' },
        { id: 'vid-1', type: 'VIDEO', url: 'https://res.cloudinary.com/demo/video/upload/1.mp4' },
        { id: 'aud-1', type: 'AUDIO', url: 'https://res.cloudinary.com/demo/video/upload/voice.webm' },
        { id: 'vid-2', type: 'VIDEO', url: 'https://res.cloudinary.com/demo/video/upload/2.mp4' },
      ],
    });

    const videos = extractPostVideos(mixedPost);
    const aux = extractPostAuxiliaryMedia(mixedPost);

    expect(videos).toHaveLength(2);
    expect(videos.map((v) => v.id)).toEqual(['vid-1', 'vid-2']);
    expect(aux.images).toHaveLength(1);
    expect(aux.audios).toHaveLength(1);
  });

  it('chuyển vòng chỉ số clip trái/phải mượt mà khi bài đăng có từ 2 video trở lên', () => {
    expect(getNextClipIndex(0, 3, 'next')).toBe(1);
    expect(getNextClipIndex(2, 3, 'next')).toBe(0);
    expect(getNextClipIndex(0, 3, 'prev')).toBe(2);
    expect(getNextClipIndex(1, 2, 'prev')).toBe(0);
    expect(getNextClipIndex(0, 1, 'next')).toBe(0);
  });

  it('định dạng thời lượng video mm:ss và bỏ qua giá trị không hợp lệ', () => {
    expect(formatVideoDuration(0)).toBeNull();
    expect(formatVideoDuration(undefined)).toBeNull();
    expect(formatVideoDuration(9)).toBe('0:09');
    expect(formatVideoDuration(125.4)).toBe('2:05');
  });

  it('ghép bài deep-link có video lên đầu nếu chưa có trong feed và bỏ qua bài không có video', () => {
    const p1 = makePost({ id: 'post-1' });
    const p2 = makePost({ id: 'post-2' });
    const textOnly = makePost({ id: 'post-text', media: [] });

    expect(mergeFocusedVideoPost([p1, textOnly], p2).map((p) => p.id)).toEqual([
      'post-2',
      'post-1',
    ]);
    expect(mergeFocusedVideoPost([p1, p2], p2).map((p) => p.id)).toEqual([
      'post-1',
      'post-2',
    ]);
    expect(mergeFocusedVideoPost([p1], textOnly).map((p) => p.id)).toEqual(['post-1']);
  });
});

describe('Videos AutoPlay OnEnded Behavior', () => {
  it('tự động chuyển sang bài đăng video tiếp theo khi bật Tự phát và chạy hết bài 1 video', () => {
    expect(
      resolveVideoEndedAction({
        isActivePost: true,
        isAutoPlayEnabled: true,
        activeClipIndex: 0,
        totalClips: 1,
      }),
    ).toBe('next-post');
  });

  it('chuyển sang clip tiếp theo trước rồi mới chuyển sang bài tiếp theo khi bài có nhiều video', () => {
    expect(
      resolveVideoEndedAction({
        isActivePost: true,
        isAutoPlayEnabled: true,
        activeClipIndex: 0,
        totalClips: 3,
      }),
    ).toBe('next-clip');

    expect(
      resolveVideoEndedAction({
        isActivePost: true,
        isAutoPlayEnabled: true,
        activeClipIndex: 2,
        totalClips: 3,
      }),
    ).toBe('next-post');
  });

  it('dừng tại chỗ khi nút Tự phát đang tắt hoặc bài viết không ở trạng thái active', () => {
    expect(
      resolveVideoEndedAction({
        isActivePost: true,
        isAutoPlayEnabled: false,
        activeClipIndex: 0,
        totalClips: 2,
      }),
    ).toBe('stop');

    expect(
      resolveVideoEndedAction({
        isActivePost: false,
        isAutoPlayEnabled: true,
        activeClipIndex: 0,
        totalClips: 1,
      }),
    ).toBe('stop');
  });
});

describe('Videos Wheel Navigation Guard', () => {
  const baseWheelInput = {
    deltaX: 0,
    deltaY: 120,
    ctrlKey: false,
    metaKey: false,
    hasOpenModal: false,
    isInsideWheelIgnoreRegion: false,
    isInsideScrollableRegion: false,
    videoPointerOffset: { distanceFromBottom: 320, distanceFromRight: 420 },
  };

  it('cho phép cuộn chuột chuyển video khi cuộn dọc rõ ràng trên vùng khung phát chính', () => {
    expect(shouldIgnoreVideoStageWheel(baseWheelInput)).toBe(false);
  });

  it('chặn cuộn nhảy video khi thao tác trên menu tốc độ phát, vùng điều khiển đáy hoặc góc menu trình duyệt', () => {
    expect(
      shouldIgnoreVideoStageWheel({ ...baseWheelInput, isInsideWheelIgnoreRegion: true }),
    ).toBe(true);

    // Dải thanh điều khiển dưới đáy thẻ video (seek/volume/controls)
    expect(
      shouldIgnoreVideoStageWheel({
        ...baseWheelInput,
        videoPointerOffset: { distanceFromBottom: 42, distanceFromRight: 500 },
      }),
    ).toBe(true);

    // Góc dưới phải nơi popup menu ⋮ (tốc độ phát native) bung lên
    expect(
      shouldIgnoreVideoStageWheel({
        ...baseWheelInput,
        videoPointerOffset: { distanceFromBottom: 180, distanceFromRight: 110 },
      }),
    ).toBe(true);
  });

  it('chặn cuộn nhảy video khi đang cuộn danh sách bình luận, cuộn ngang, zoom hoặc biên độ quá nhỏ', () => {
    expect(
      shouldIgnoreVideoStageWheel({ ...baseWheelInput, isInsideScrollableRegion: true }),
    ).toBe(true);
    expect(
      shouldIgnoreVideoStageWheel({ ...baseWheelInput, deltaX: 160, deltaY: 60 }),
    ).toBe(true);
    expect(shouldIgnoreVideoStageWheel({ ...baseWheelInput, ctrlKey: true })).toBe(true);
    expect(shouldIgnoreVideoStageWheel({ ...baseWheelInput, deltaY: 18 })).toBe(true);
    expect(shouldIgnoreVideoStageWheel({ ...baseWheelInput, hasOpenModal: true })).toBe(true);
  });
});

describe('Videos Picture-in-Picture Return Session', () => {
  it('phân biệt chính xác nút Quay lại tab với nút Đóng (×) khi thoát PiP', () => {
    // Đang phát và bấm "Quay lại tab": video không bị pause -> điều hướng về /videos
    expect(
      shouldReturnFromPipLeave({
        wasPlayingBeforeLeave: true,
        isPausedAfterLeave: false,
        pauseDeltaMs: Number.POSITIVE_INFINITY,
        isDocumentHidden: false,
      }),
    ).toBe(true);

    // Đang phát và bấm "×": trình duyệt tự pause ngay sát lúc rời PiP -> không chiếm quyền điều hướng
    expect(
      shouldReturnFromPipLeave({
        wasPlayingBeforeLeave: true,
        isPausedAfterLeave: true,
        pauseDeltaMs: 45,
        isDocumentHidden: false,
      }),
    ).toBe(false);

    // Đang tạm dừng từ trước (>300ms) và bấm "Quay lại tab" -> vẫn điều hướng về /videos
    expect(
      shouldReturnFromPipLeave({
        wasPlayingBeforeLeave: true,
        isPausedAfterLeave: true,
        pauseDeltaMs: 1200,
        isDocumentHidden: false,
      }),
    ).toBe(true);

    // Đang ở tab trình duyệt khác và đóng PiP bằng nút "×" -> tab vẫn ẩn -> không điều hướng
    expect(
      shouldReturnFromPipLeave({
        wasPlayingBeforeLeave: false,
        isPausedAfterLeave: true,
        pauseDeltaMs: Number.POSITIVE_INFINITY,
        isDocumentHidden: true,
      }),
    ).toBe(false);
  });

  it('phát tín hiệu quay lại /videos và lưu mốc thời gian khôi phục khi rời PiP từ phần tử đã bị unmount', () => {
    vi.useFakeTimers();

    const listeners = new Map<string, Set<EventListener>>();
    const pauseSpy = vi.fn();
    const mockVideo = {
      paused: false,
      currentTime: 24.5,
      isConnected: false,
      pause: () => {
        mockVideo.paused = true;
        pauseSpy();
      },
      addEventListener: (event: string, fn: EventListener) => {
        const set = listeners.get(event) ?? new Set<EventListener>();
        set.add(fn);
        listeners.set(event, set);
      },
      removeEventListener: (event: string, fn: EventListener) => {
        listeners.get(event)?.delete(fn);
      },
    };
    const fakeVideo = mockVideo as unknown as HTMLVideoElement;

    const returnSpy = vi.fn();
    const unsubscribe = subscribeVideoPipReturn(returnSpy);

    registerVideoPipSession(fakeVideo, { postId: 'post-pip-1', clipIndex: 1 });

    // Giả lập người dùng bấm "Quay lại tab" (video vẫn đang phát, chưa pause)
    listeners.get('leavepictureinpicture')?.forEach((fn) => fn(new Event('leavepictureinpicture')));
    vi.advanceTimersByTime(60);

    expect(pauseSpy).toHaveBeenCalledTimes(1);
    expect(returnSpy).toHaveBeenCalledWith({
      postId: 'post-pip-1',
      clipIndex: 1,
      currentTime: 24.5,
      shouldResumePlay: true,
    });

    // Kiểm tra hàng đợi khôi phục thời điểm phát và chỉ tiêu thụ 1 lần
    expect(peekPendingPipResume()).toEqual({
      postId: 'post-pip-1',
      clipIndex: 1,
      currentTime: 24.5,
      shouldResumePlay: true,
    });
    expect(consumePendingPipResume('post-pip-1', 1)).toEqual({
      postId: 'post-pip-1',
      clipIndex: 1,
      currentTime: 24.5,
      shouldResumePlay: true,
    });
    expect(consumePendingPipResume('post-pip-1', 1)).toBeNull();

    unsubscribe();
  });
});
