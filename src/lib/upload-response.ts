import type { BunnyImage } from '@/types/bunny';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBunnyImage(value: unknown): value is BunnyImage {
  return isRecord(value)
    && typeof value.file === 'string'
    && typeof value.url === 'string'
    && typeof value.userName === 'string'
    && typeof value.caption === 'string';
}

export async function readUploadResponse(response: Response): Promise<BunnyImage> {
  const text = await response.text();
  let payload: unknown = null;
  if (text.trim()) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (response.ok) {
    if (isRecord(payload) && isBunnyImage(payload.item)) {
      return payload.item;
    }
    throw new Error('The server returned an unexpected response. Please try again.');
  }

  if (isRecord(payload) && typeof payload.error === 'string' && payload.error.trim()) {
    throw new Error(payload.error);
  }
  if (response.status === 413) {
    throw new Error('The photo is too large for the server. Please choose a smaller image.');
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error(`Upload was rejected (HTTP ${response.status}). Please try again.`);
  }
  if (response.status >= 500) {
    throw new Error(`The upload service is temporarily unavailable (HTTP ${response.status}). Please try again.`);
  }
  throw new Error(`The upload failed (HTTP ${response.status}). Please try again.`);
}
