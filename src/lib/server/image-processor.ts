import sharp from 'sharp';
import { MAX_UPLOAD_BYTES } from '@/lib/upload-validation';

const OUTPUT_LONG_EDGE = 1200;
const JPEG_QUALITY = 70;
const ALLOWED_INPUT_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'gif', 'tiff', 'heif']);

export class ImageProcessingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageProcessingError';
  }
}

export async function processImage(input: Buffer): Promise<Buffer> {
  if (input.length === 0) {
    throw new ImageProcessingError('The selected file is empty.');
  }
  if (input.length > MAX_UPLOAD_BYTES) {
    throw new ImageProcessingError('Please choose an image smaller than 10 MB.');
  }

  try {
    const image = sharp(input, { limitInputPixels: 40_000_000, animated: false });
    const metadata = await image.metadata();
    if (!metadata.format || !ALLOWED_INPUT_FORMATS.has(metadata.format)) {
      throw new ImageProcessingError('Please choose a JPG, PNG, WebP, AVIF, GIF, TIFF or HEIC image.');
    }

    return await image
      .rotate()
      .resize({ width: OUTPUT_LONG_EDGE, height: OUTPUT_LONG_EDGE, fit: 'inside' })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer();
  } catch (error) {
    if (error instanceof ImageProcessingError) {
      throw error;
    }
    throw new ImageProcessingError('The image could not be processed. Please try a different file.');
  }
}
