import { describe, expect, it } from 'vitest';
import {
  createImageFilename,
  imageTimestamp,
  isValidImageFilename,
  isValidMetadataFilename,
  metadataFilename,
} from '@/lib/image-file';

describe('image filenames', () => {
  it('uses only the Date.now epoch value', () => {
    expect(createImageFilename(179858271508)).toBe('179858271508.jpg');
    expect(createImageFilename(1798582715081)).toBe('1798582715081.jpg');
  });

  it('accepts canonical numeric JPG filenames', () => {
    expect(isValidImageFilename('179858271508.jpg')).toBe(true);
    expect(imageTimestamp('179858271508.jpg')).toBe(179858271508);
  });

  it.each([
    'signal-2026-12-10-22-41-24-352_003.jpg',
    '179858271508.jpeg',
    '0179858271508.jpg',
    '0.jpg',
    '/179858271508.jpg',
    '179858271508.jpg/extra',
    '9007199254740992.jpg',
    'bunny.jpg',
  ])('ignores invalid filename %s', (file) => {
    expect(isValidImageFilename(file)).toBe(false);
  });

  it('pairs each image with a JSON file of the same numerical name', () => {
    expect(metadataFilename('179858271508.jpg')).toBe('179858271508.json');
    expect(isValidMetadataFilename('179858271508.json')).toBe(true);
    expect(isValidMetadataFilename('signal-2026.json')).toBe(false);
    expect(() => metadataFilename('bunny.jpg')).toThrow();
  });
});
