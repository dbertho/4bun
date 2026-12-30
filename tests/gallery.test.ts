import { describe, expect, it } from 'vitest';
import {
  buildGalleryItem,
  paginateImageFiles,
  sortValidImageFiles,
} from '@/lib/gallery';

const files = [
  '179858271508.jpg',
  'signal-2026-12-10-22-41-24-352_003.jpg',
  '179858271510.jpg',
  '179858271508.json',
  '179858271509.jpg',
];

describe('gallery ordering and pagination', () => {
  it('ignores non-numeric files and sorts newest first', () => {
    expect(sortValidImageFiles(files)).toEqual([
      '179858271510.jpg',
      '179858271509.jpg',
      '179858271508.jpg',
    ]);
  });

  it('uses a stable timestamp cursor', () => {
    const first = paginateImageFiles(files, null, 2);
    expect(first).toEqual({
      files: ['179858271510.jpg', '179858271509.jpg'],
      nextCursor: '179858271509',
    });

    const withNewUpload = ['179858271511.jpg', ...files];
    const second = paginateImageFiles(withNewUpload, Number(first.nextCursor), 2);
    expect(second).toEqual({ files: ['179858271508.jpg'], nextCursor: null });
  });

  it('builds display items from sidecar metadata', () => {
    const item = buildGalleryItem('179858271508.jpg', {
      userName: '  Alice  ',
      caption: '  In the garden  ',
      source: {
        provider: 'bluesky',
        uri: 'at://did:plc:alice/app.bsky.feed.post/1#image-0',
        url: 'https://bsky.app/profile/alice.example/post/1',
      },
    }, 'https://raw.githubusercontent.com/4bundotorg/images/main');

    expect(item).toEqual({
      file: '179858271508.jpg',
      url: 'https://raw.githubusercontent.com/4bundotorg/images/main/179858271508.jpg',
      userName: 'Alice',
      caption: 'In the garden',
      source: {
        provider: 'bluesky',
        uri: 'at://did:plc:alice/app.bsky.feed.post/1#image-0',
        url: 'https://bsky.app/profile/alice.example/post/1',
      },
    });
  });

  it('provides fallbacks for missing metadata', () => {
    const item = buildGalleryItem('179858271508.jpg', {}, 'https://images.example');
    expect(item.userName).toBe('Anonymous');
    expect(item.caption).toBe('');
  });
});
