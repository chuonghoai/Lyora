import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PostMediaItem } from '@/features/posts';
import { CommentVideoPreview, MediaLightboxModal } from '@/ui/client';

const SAMPLE_VIDEO: PostMediaItem = {
  id: 'cmt-vid-1',
  type: 'VIDEO',
  url: 'https://res.cloudinary.com/demo/video/upload/v1/comment-clip.mp4',
  alt: 'Clip bình luận mẫu',
  duration: 42,
};

const SAMPLE_IMAGE: PostMediaItem = {
  id: 'cmt-img-1',
  type: 'IMAGE',
  url: 'https://res.cloudinary.com/demo/image/upload/v1/comment-photo.jpg',
  alt: 'Ảnh bình luận mẫu',
};

describe('CommentVideoPreview & MediaLightboxModal (Video bình luận)', () => {
  it('hiển thị khung preview video bình luận phóng to, mặc định pause (không controls/autoPlay) và có thời lượng', () => {
    const html = renderToStaticMarkup(
      React.createElement(CommentVideoPreview, {
        media: SAMPLE_VIDEO,
        onOpen: vi.fn(),
      }),
    );

    expect(html).toContain('<button');
    expect(html).toContain('aria-label="Mở xem toàn màn hình Clip bình luận mẫu"');
    expect(html).toContain('w-[260px] sm:w-[360px]');
    expect(html).toContain('h-[200px] sm:h-[250px]');
    expect(html).toContain('<video');
    expect(html).toContain(`src="${SAMPLE_VIDEO.url}"`);
    expect(html).toContain('pointer-events-none');
    expect(html).toContain('preload="metadata"');
    expect(html).not.toMatch(/<video[^>]*\scontrols[\s=>]/);
    expect(html).not.toMatch(/<video[^>]*\sautoPlay/i);
    expect(html).toContain('Video');
    expect(html).toContain('0:42');
    expect(html).toContain('Xem toàn màn hình');
  });

  it('hỗ trợ biến thể compact gọn hơn cho cột bình luận Video ngắn', () => {
    const html = renderToStaticMarkup(
      React.createElement(CommentVideoPreview, {
        media: { ...SAMPLE_VIDEO, duration: undefined },
        variant: 'compact',
        onOpen: vi.fn(),
      }),
    );

    expect(html).toContain('w-[220px] sm:w-[270px]');
    expect(html).toContain('h-[165px] sm:h-[200px]');
    expect(html).toContain('Video');
    expect(html).not.toContain('0:42');
  });

  it('không render modal khi controller.lightbox bằng null', () => {
    const html = renderToStaticMarkup(
      React.createElement(MediaLightboxModal, {
        controller: {
          lightbox: null,
          handleCloseLightbox: vi.fn(),
          handlePrevLightbox: vi.fn(),
          handleNextLightbox: vi.fn(),
        },
      }),
    );

    expect(html).toBe('');
  });

  it('render modal xem video toàn màn hình tựa giao diện Video ngắn với cụm điều khiển âm thanh, tốc độ và thời lượng', () => {
    const html = renderToStaticMarkup(
      React.createElement(MediaLightboxModal, {
        controller: {
          lightbox: { items: [SAMPLE_VIDEO], index: 0 },
          handleCloseLightbox: vi.fn(),
          handlePrevLightbox: vi.fn(),
          handleNextLightbox: vi.fn(),
        },
      }),
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-label="Xem video toàn màn hình"');
    expect(html).toContain('aria-label="Phát video"');
    expect(html).toContain('aria-label="Tắt âm thanh video"');
    expect(html).toContain('aria-label="Tốc độ phát video hiện tại 1x"');
    expect(html).toContain('aria-label="Đóng xem video"');
    expect(html).toContain('controlsList="noplaybackrate"');
    expect(html).toContain(`src="${SAMPLE_VIDEO.url}"`);
    expect(html).toContain('0:42');
  });

  it('giữ nguyên trải nghiệm xem ảnh phóng to và nút điều hướng khi có nhiều phương tiện', () => {
    const html = renderToStaticMarkup(
      React.createElement(MediaLightboxModal, {
        controller: {
          lightbox: { items: [SAMPLE_IMAGE, SAMPLE_VIDEO], index: 0 },
          handleCloseLightbox: vi.fn(),
          handlePrevLightbox: vi.fn(),
          handleNextLightbox: vi.fn(),
        },
      }),
    );

    expect(html).toContain('aria-label="Xem phương tiện phóng to"');
    expect(html).toContain('aria-label="Phương tiện trước"');
    expect(html).toContain('aria-label="Phương tiện tiếp theo"');
    expect(html).toContain('1 / 2');
  });
});
