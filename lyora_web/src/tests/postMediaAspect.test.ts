import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PostMediaItem, SharedPostPreview } from '@/features/posts';
import { PostMediaGallery } from '@/ui/client/home/PostCardPrimitives';
import { SharedPostEmbedCard } from '@/ui/client/home/SharedPostEmbedCard';

const VIDEO_ITEM: PostMediaItem = {
  id: 'vid-1',
  type: 'VIDEO',
  url: 'https://example.com/vertical.mp4',
  alt: 'Video dọc',
};

const IMAGE_ITEM: PostMediaItem = {
  id: 'img-1',
  type: 'IMAGE',
  url: 'https://example.com/vertical.jpg',
  alt: 'Ảnh dọc',
};

describe('PostMediaGallery & SharedPostEmbedCard (tỷ lệ hiển thị media dọc/vuông)', () => {
  it('render 1 video giữ w-full + controls, dùng object-contain, max-h-[460px] và nền bg-foreground', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostMediaGallery, {
        media: [VIDEO_ITEM],
        onOpenLightbox: vi.fn(),
      }),
    );

    expect(html).toContain('<video');
    expect(html).toMatch(/<video[^>]*\scontrols/);
    expect(html).toContain('w-full');
    expect(html).toContain('max-h-[460px]');
    expect(html).toContain('object-contain');
    expect(html).toContain('bg-foreground');
    expect(html).not.toContain('object-cover');
  });

  it('render 1 ảnh đặt trực tiếp max-h-[480px] và object-contain trên nền bg-foreground', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostMediaGallery, {
        media: [IMAGE_ITEM],
        onOpenLightbox: vi.fn(),
      }),
    );

    expect(html).toContain('<img');
    expect(html).toContain('max-h-[480px]');
    expect(html).toContain('object-contain');
    expect(html).toContain('bg-foreground');
    expect(html).not.toContain('object-cover');
  });

  it('giữ nguyên chiều cao/lưới cho 2, 3 và 4 media và dùng object-contain + bg-foreground', () => {
    const html2 = renderToStaticMarkup(
      React.createElement(PostMediaGallery, {
        media: [IMAGE_ITEM, VIDEO_ITEM],
        onOpenLightbox: vi.fn(),
      }),
    );
    expect(html2).toContain('aspect-[4/4]');
    expect(html2).toContain('object-contain');
    expect(html2).toContain('bg-foreground');
    expect(html2).not.toContain('object-cover');
    expect(html2).toMatch(/<video[^>]*\scontrols/);

    const html3 = renderToStaticMarkup(
      React.createElement(PostMediaGallery, {
        media: [IMAGE_ITEM, VIDEO_ITEM, { ...IMAGE_ITEM, id: 'img-2' }],
        onOpenLightbox: vi.fn(),
      }),
    );
    expect(html3).toContain('h-[340px] sm:h-[380px]');
    expect(html3).toContain('object-contain');
    expect(html3).not.toContain('object-cover');

    const html4 = renderToStaticMarkup(
      React.createElement(PostMediaGallery, {
        media: [
          IMAGE_ITEM,
          VIDEO_ITEM,
          { ...IMAGE_ITEM, id: 'img-2' },
          { ...IMAGE_ITEM, id: 'img-3' },
        ],
        onOpenLightbox: vi.fn(),
      }),
    );
    expect(html4).toContain('aspect-[4/3]');
    expect(html4).toContain('object-contain');
    expect(html4).not.toContain('object-cover');
  });

  it('SharedPostEmbedCard (compact) dùng object-contain và bg-foreground cho ảnh/video', () => {
    const sharedVideo: SharedPostPreview = {
      id: 'post-shared-vid',
      isUnavailable: false,
      content: 'Video dọc được chia sẻ',
      visibility: 'PUBLIC',
      createdAt: '2027-01-01T10:00:00.000Z',
      author: { id: 'u-1', fullName: 'Người Dùng' },
      media: [VIDEO_ITEM],
    };
    const sharedImage: SharedPostPreview = {
      ...sharedVideo,
      id: 'post-shared-img',
      media: [IMAGE_ITEM],
    };

    const htmlVid = renderToStaticMarkup(
      React.createElement(SharedPostEmbedCard, { sharedPost: sharedVideo, compact: true }),
    );
    expect(htmlVid).toMatch(/<video[^>]*\scontrols/);
    expect(htmlVid).toContain('w-full');
    expect(htmlVid).toContain('object-contain');
    expect(htmlVid).toContain('bg-foreground');
    expect(htmlVid).not.toContain('object-cover');

    const htmlImg = renderToStaticMarkup(
      React.createElement(SharedPostEmbedCard, { sharedPost: sharedImage, compact: true }),
    );
    expect(htmlImg).toContain('object-contain');
    expect(htmlImg).toContain('bg-foreground');
    expect(htmlImg).not.toContain('object-cover');
  });
});
