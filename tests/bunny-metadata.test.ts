import { describe, expect, it } from 'vitest';
import { parseBunnyMetadata, serializeBunnyMetadata } from '@/lib/bunny-metadata';

describe('bunny metadata', () => {
  it('round-trips user name, caption, and social attribution', () => {
    const metadata = {
      userName: 'Alice',
      caption: 'A garden bunny',
      source: {
        provider: 'bluesky' as const,
        uri: 'at://did:plc:alice/app.bsky.feed.post/1#image-0',
        url: 'https://bsky.app/profile/alice.example/post/1',
      },
    };
    expect(parseBunnyMetadata(JSON.parse(serializeBunnyMetadata(metadata)))).toEqual(metadata);
  });

  it('accepts an empty object because only the image is mandatory', () => {
    expect(parseBunnyMetadata({})).toEqual({});
    expect(serializeBunnyMetadata({})).toBe('{}\n');
  });

  it('ignores invalid fields and unsafe source URLs', () => {
    expect(parseBunnyMetadata({
      userName: 42,
      caption: null,
      source: { provider: 'bluesky', uri: 'at://example', url: 'javascript:alert(1)' },
    })).toEqual({});
    expect(parseBunnyMetadata(null)).toEqual({});
  });
});
