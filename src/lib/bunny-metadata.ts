import type { BunnyMetadata, SocialSource } from '@/types/bunny';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSource(value: unknown): SocialSource | undefined {
  if (!isRecord(value) || value.provider !== 'bluesky') {
    return undefined;
  }
  if (typeof value.uri !== 'string' || typeof value.url !== 'string') {
    return undefined;
  }
  try {
    const url = new URL(value.url);
    if (url.protocol !== 'https:') {
      return undefined;
    }
  } catch {
    return undefined;
  }
  return { provider: 'bluesky', uri: value.uri, url: value.url };
}

export function parseBunnyMetadata(value: unknown): BunnyMetadata {
  if (!isRecord(value)) {
    return {};
  }

  const metadata: BunnyMetadata = {};
  if (typeof value.userName === 'string') {
    metadata.userName = value.userName;
  }
  if (typeof value.caption === 'string') {
    metadata.caption = value.caption;
  }
  const source = parseSource(value.source);
  if (source) {
    metadata.source = source;
  }
  return metadata;
}

export function serializeBunnyMetadata(metadata: BunnyMetadata): string {
  return `${JSON.stringify(metadata, null, 2)}\n`;
}
