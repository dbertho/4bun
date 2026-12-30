import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ImageProcessingError, processImage } from '@/lib/server/image-processor';

describe('image processing', () => {
  it('converts to quality-70 JPEG with a 1200 pixel long edge and no EXIF', async () => {
    const input = await sharp({
      create: { width: 1200, height: 2400, channels: 3, background: '#d9a7b3' },
    })
      .withMetadata({ orientation: 6 })
      .jpeg({ quality: 95 })
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();

    const output = await processImage(input);
    const metadata = await sharp(output).metadata();
    expect(metadata.format).toBe('jpeg');
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(600);
    expect(metadata.exif).toBeUndefined();
    expect(metadata.orientation).toBeUndefined();
  });

  it('resizes smaller images to the requested long edge', async () => {
    const input = await sharp({
      create: { width: 600, height: 400, channels: 3, background: '#ffffff' },
    }).png().toBuffer();
    const metadata = await sharp(await processImage(input)).metadata();
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(800);
  });

  it('rejects empty and unsupported files', async () => {
    await expect(processImage(Buffer.alloc(0))).rejects.toBeInstanceOf(ImageProcessingError);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>');
    await expect(processImage(svg)).rejects.toThrow('Please choose a JPG, PNG, WebP, AVIF, GIF, TIFF or HEIC image.');
  });
});
