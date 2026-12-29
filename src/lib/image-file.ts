const IMAGE_FILENAME_PATTERN = /^([1-9]\d*)\.jpg$/;

export function imageTimestamp(file: string): number | null {
  const match = IMAGE_FILENAME_PATTERN.exec(file);
  if (!match) {
    return null;
  }

  const timestamp = Number(match[1]);
  return Number.isSafeInteger(timestamp) ? timestamp : null;
}

export function isValidImageFilename(file: string): boolean {
  return imageTimestamp(file) !== null;
}

export function createImageFilename(timestamp = Date.now()): string {
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) {
    throw new Error('A positive epoch timestamp is required.');
  }

  return `${timestamp}.jpg`;
}

export function metadataFilename(imageFile: string): string {
  if (!isValidImageFilename(imageFile)) {
    throw new Error('A valid numeric JPG filename is required.');
  }
  return `${imageFile.slice(0, -4)}.json`;
}

export function isValidMetadataFilename(file: string): boolean {
  return file.endsWith('.json') && isValidImageFilename(`${file.slice(0, -5)}.jpg`);
}
