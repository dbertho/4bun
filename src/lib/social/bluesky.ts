import type { SocialPost, SocialProvider } from '@/lib/social/types';

const MAX_SOCIAL_USER_NAME = 80;
const MAX_SOCIAL_CAPTION = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function embeddedImages(embed: unknown): unknown[] {
  if (!isRecord(embed)) {
    return [];
  }
  if (Array.isArray(embed.images)) {
    return embed.images;
  }
  return embeddedImages(embed.media);
}

function imageUrl(value: unknown): string | null {
  const candidate = stringValue(value);
  if (!candidate) {
    return null;
  }
  try {
    const url = new URL(candidate);
    return url.protocol === 'https:' && url.hostname === 'cdn.bsky.app' ? url.toString() : null;
  } catch {
    return null;
  }
}

export function parseBlueskyPosts(value: unknown): SocialPost[] {
  if (!isRecord(value) || !Array.isArray(value.posts)) {
    throw new Error('Bluesky returned an unsupported response.');
  }

  return value.posts.flatMap((candidate): SocialPost[] => {
    if (!isRecord(candidate)) {
      return [];
    }
    const uri = stringValue(candidate.uri);
    const record = isRecord(candidate.record) ? candidate.record : null;
    const caption = record ? stringValue(record.text) : undefined;
    const author = isRecord(candidate.author) ? candidate.author : null;
    if (!uri?.startsWith('at://') || !caption || !/#bunnyalert\b/i.test(caption) || !author) {
      return [];
    }

    const handle = stringValue(author.handle);
    const did = stringValue(author.did);
    const profile = handle || did;
    const postId = uri.split('/').at(-1);
    if (!profile || !postId) {
      return [];
    }

    const displayName = stringValue(author.displayName);
    const userName = (displayName?.trim() || handle || 'Bluesky user').slice(0, MAX_SOCIAL_USER_NAME);
    const sourceUrl = `https://bsky.app/profile/${encodeURIComponent(profile)}/post/${encodeURIComponent(postId)}`;
    const images = embeddedImages(candidate.embed).flatMap((image, index) => {
      if (!isRecord(image)) {
        return [];
      }
      const downloadUrl = imageUrl(image.fullsize);
      if (!downloadUrl) {
        return [];
      }
      return [{
        downloadUrl,
        alt: stringValue(image.alt) || '',
        source: {
          provider: 'bluesky' as const,
          uri: `${uri}#image-${index}`,
          url: sourceUrl,
        },
      }];
    });

    return images.length > 0 ? [{
      userName,
      caption: caption.slice(0, MAX_SOCIAL_CAPTION),
      images,
    }] : [];
  });
}

export class BlueskyProvider implements SocialProvider {
  readonly name = 'bluesky';

  async fetchLatestPosts(): Promise<SocialPost[]> {
    const url = new URL('https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts');
    url.searchParams.set('q', '#bunnyalert');
    url.searchParams.set('limit', '100');
    url.searchParams.set('sort', 'latest');
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      throw new Error(`Bluesky search returned HTTP ${response.status}.`);
    }
    return parseBlueskyPosts(await response.json());
  }
}
