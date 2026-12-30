import { imageTimestamp, isValidImageFilename } from '@/lib/image-file';
import type { BunnyImage, BunnyMetadata } from '@/types/bunny';

export const DEFAULT_USER_NAME = 'Anonymous';
export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 24;

export type ImageFilePage = {
  files: string[];
  nextCursor: string | null;
};

export function sortValidImageFiles(files: string[]): string[] {
  return [...new Set(files)]
    .filter(isValidImageFilename)
    .sort((left, right) => imageTimestamp(right)! - imageTimestamp(left)!);
}

export function paginateImageFiles(
  files: string[],
  cursor: number | null,
  limit = DEFAULT_PAGE_SIZE,
): ImageFilePage {
  const pageSize = Math.min(Math.max(Math.trunc(limit), 1), MAX_PAGE_SIZE);
  const sorted = sortValidImageFiles(files);
  const remaining = cursor === null
    ? sorted
    : sorted.filter((file) => imageTimestamp(file)! < cursor);
  const pageFiles = remaining.slice(0, pageSize);
  const lastFile = pageFiles.at(-1);

  return {
    files: pageFiles,
    nextCursor: remaining.length > pageSize && lastFile
      ? String(imageTimestamp(lastFile))
      : null,
  };
}

export function buildGalleryItem(
  file: string,
  metadata: BunnyMetadata,
  imageBaseUrl: string,
): BunnyImage {
  const item: BunnyImage = {
    file,
    url: `${imageBaseUrl}/${file}`,
    userName: metadata.userName?.trim() || DEFAULT_USER_NAME,
    caption: metadata.caption?.trim() || '',
  };
  if (metadata.source) {
    item.source = metadata.source;
  }
  return item;
}
