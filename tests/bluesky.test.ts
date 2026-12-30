import { describe, expect, it } from 'vitest';
import { parseBlueskyPosts } from '@/lib/social/bluesky';

const image = {
  fullsize: 'https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:alice/bafy-image@jpeg',
  alt: 'A brown bunny',
};

const post = {
  uri: 'at://did:plc:alice/app.bsky.feed.post/3abc',
  author: {
    did: 'did:plc:alice',
    handle: 'alice.example',
    displayName: 'Alice Bunny',
  },
  record: { text: 'A garden visitor #bunnyalert' },
  embed: { $type: 'app.bsky.embed.images#view', images: [image] },
};

describe('Bluesky ingestion', () => {
  it('copies attribution and caption and creates a unique source URI', () => {
    expect(parseBlueskyPosts({ posts: [post] })).toEqual([{
      userName: 'Alice Bunny',
      caption: 'A garden visitor #bunnyalert',
      images: [{
        downloadUrl: image.fullsize,
        alt: 'A brown bunny',
        source: {
          provider: 'bluesky',
          uri: 'at://did:plc:alice/app.bsky.feed.post/3abc#image-0',
          url: 'https://bsky.app/profile/alice.example/post/3abc',
        },
      }],
    }]);
  });

  it('supports images inside record-with-media embeds', () => {
    const wrapped = { ...post, embed: { media: { images: [image] } } };
    expect(parseBlueskyPosts({ posts: [wrapped] })).toHaveLength(1);
  });

  it('ignores posts without the hashtag, images, or a trusted CDN URL', () => {
    const noTag = { ...post, record: { text: 'A garden visitor' } };
    const noImages = { ...post, embed: {} };
    const untrusted = {
      ...post,
      embed: { images: [{ fullsize: 'https://example.com/bunny.jpg' }] },
    };
    expect(parseBlueskyPosts({ posts: [noTag, noImages, untrusted] })).toEqual([]);
  });

  it('rejects an unsupported API response', () => {
    expect(() => parseBlueskyPosts({})).toThrow('Bluesky returned an unsupported response.');
  });
});
