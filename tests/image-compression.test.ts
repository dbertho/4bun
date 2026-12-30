import { describe, expect, it, vi } from 'vitest';
import {
  COMPRESSION_TARGET_BYTES,
  ImageCompressionError,
  compressImageForUpload,
  containedDimensions,
} from '@/lib/image-compression';
import type { CompressionSource, ImageCompressionAdapter } from '@/lib/image-compression';

type FakeSource = CompressionSource;

function blobOfSize(size: number): Blob {
  return new Blob([new Uint8Array(size)], { type: 'image/jpeg' });
}

function largeFile(): File {
  return new File([new Uint8Array(COMPRESSION_TARGET_BYTES + 1)], 'phone.heic', {
    type: 'image/heic',
  });
}

describe('browser image compression', () => {
  it('leaves photos at or below the target unchanged', async () => {
    const file = new File(['small'], 'small.jpg', { type: 'image/jpeg' });
    const adapter: ImageCompressionAdapter<FakeSource> = {
      decode: vi.fn(),
      encode: vi.fn(),
      close: vi.fn(),
    };

    await expect(compressImageForUpload(file, adapter)).resolves.toBe(file);
    expect(adapter.decode).not.toHaveBeenCalled();
    expect(adapter.encode).not.toHaveBeenCalled();
  });

  it('resizes and lowers JPEG quality until the photo fits', async () => {
    const source = { width: 2400, height: 1200 };
    const adapter: ImageCompressionAdapter<FakeSource> = {
      decode: vi.fn().mockResolvedValue(source),
      encode: vi.fn().mockImplementation((_source, _width, _height, quality: number) =>
        Promise.resolve(blobOfSize(quality === 0.82 ? COMPRESSION_TARGET_BYTES + 1 : COMPRESSION_TARGET_BYTES - 1)),
      ),
      close: vi.fn(),
    };

    const result = await compressImageForUpload(largeFile(), adapter);
    expect(result.name).toBe('phone.jpg');
    expect(result.type).toBe('image/jpeg');
    expect(result.size).toBe(COMPRESSION_TARGET_BYTES - 1);
    expect(adapter.encode).toHaveBeenCalledTimes(2);
    expect(adapter.encode).toHaveBeenNthCalledWith(1, source, 1200, 600, 0.82);
    expect(adapter.close).toHaveBeenCalledWith(source);
  });

  it('reduces dimensions when quality alone is insufficient', async () => {
    const source = { width: 2400, height: 2400 };
    const adapter: ImageCompressionAdapter<FakeSource> = {
      decode: vi.fn().mockResolvedValue(source),
      encode: vi.fn().mockImplementation((_source, width: number) =>
        Promise.resolve(blobOfSize(width === 1200 ? COMPRESSION_TARGET_BYTES + 1 : 1024)),
      ),
      close: vi.fn(),
    };

    const result = await compressImageForUpload(largeFile(), adapter);
    expect(result.size).toBe(1024);
    expect(adapter.encode).toHaveBeenCalledWith(source, 960, 960, 0.82);
    expect(adapter.close).toHaveBeenCalledWith(source);
  });

  it('returns a clear error and closes the source when the target cannot be met', async () => {
    const source = { width: 2400, height: 2400 };
    const adapter: ImageCompressionAdapter<FakeSource> = {
      decode: vi.fn().mockResolvedValue(source),
      encode: vi.fn().mockResolvedValue({ size: COMPRESSION_TARGET_BYTES + 1 } as Blob),
      close: vi.fn(),
    };

    await expect(compressImageForUpload(largeFile(), adapter)).rejects.toThrow('could not be reduced to 4 MB');
    expect(adapter.close).toHaveBeenCalledWith(source);
  });

  it('returns a clear error when the browser cannot decode the photo', async () => {
    const adapter: ImageCompressionAdapter<FakeSource> = {
      decode: vi.fn().mockRejectedValue(new Error('Unsupported format')),
      encode: vi.fn(),
      close: vi.fn(),
    };

    await expect(compressImageForUpload(largeFile(), adapter)).rejects.toThrow(
      'This photo format cannot be optimized by your browser. Please convert it to JPG or choose a smaller image.',
    );
    expect(adapter.close).not.toHaveBeenCalled();
  });

  it('calculates contained dimensions without upscaling', () => {
    expect(containedDimensions(2400, 1200, 1200)).toEqual({ width: 1200, height: 600 });
    expect(containedDimensions(1200, 2400, 960)).toEqual({ width: 480, height: 960 });
    expect(containedDimensions(800, 600, 1200)).toEqual({ width: 800, height: 600 });
    expect(() => containedDimensions(0, 600, 1200)).toThrow(ImageCompressionError);
  });
});
