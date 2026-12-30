export const COMPRESSION_TARGET_BYTES = 4 * 1024 * 1024;

const DIMENSION_STEPS = [1200, 960, 768, 614, 491] as const;
const QUALITY_STEPS = [0.82, 0.72, 0.62, 0.52, 0.42] as const;

export class ImageCompressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageCompressionError';
  }
}

export type CompressionSource = {
  width: number;
  height: number;
};

export type ImageCompressionAdapter<T extends CompressionSource> = {
  decode: (file: File) => Promise<T>;
  encode: (source: T, width: number, height: number, quality: number) => Promise<Blob>;
  close: (source: T) => void;
};

type BrowserImage = CompressionSource & {
  source: CanvasImageSource;
  cleanup: () => void;
};

export function containedDimensions(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number } {
  if (![width, height, maxDimension].every((value) => Number.isFinite(value) && value > 0)) {
    throw new ImageCompressionError('The photo has invalid dimensions.');
  }
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function loadImageElement(file: File): Promise<BrowserImage> {
  const url = URL.createObjectURL(file);
  return new Promise<BrowserImage>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      resolve({
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new ImageCompressionError('The photo format could not be read by this browser.'));
    };
    image.src = url;
  });
}

async function decodeBrowserImage(file: File): Promise<BrowserImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      return loadImageElement(file);
    }
  }
  return loadImageElement(file);
}

async function encodeBrowserImage(
  image: BrowserImage,
  width: number,
  height: number,
  quality: number,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) {
    throw new ImageCompressionError('Image compression is not supported by this browser.');
  }
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(image.source, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new ImageCompressionError('The photo could not be encoded as JPEG.'));
      }
    }, 'image/jpeg', quality);
  });
}

export const browserImageCompressionAdapter: ImageCompressionAdapter<BrowserImage> = {
  decode: decodeBrowserImage,
  encode: encodeBrowserImage,
  close: (image) => image.cleanup(),
};

function compressedFile(original: File, blob: Blob): File {
  const baseName = original.name.replace(/\.[^.]+$/, '') || 'bunny';
  return new File([blob], `${baseName}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });
}

export async function compressImageForUpload<T extends CompressionSource>(
  file: File,
  adapter: ImageCompressionAdapter<T>,
): Promise<File> {
  if (!file.type.startsWith('image/')) {
    throw new ImageCompressionError('Please choose an image file.');
  }
  if (file.size <= COMPRESSION_TARGET_BYTES) {
    return file;
  }

  let source: T;
  try {
    source = await adapter.decode(file);
  } catch {
    throw new ImageCompressionError(
      'This photo format cannot be optimized by your browser. Please convert it to JPG or choose a smaller image.',
    );
  }

  try {
    for (const maxDimension of DIMENSION_STEPS) {
      const { width, height } = containedDimensions(source.width, source.height, maxDimension);
      for (const quality of QUALITY_STEPS) {
        const blob = await adapter.encode(source, width, height, quality);
        if (blob.size <= COMPRESSION_TARGET_BYTES) {
          return compressedFile(file, blob);
        }
      }
    }
  } catch (error) {
    if (error instanceof ImageCompressionError) {
      throw error;
    }
    throw new ImageCompressionError('The photo could not be optimized. Please try a different image.');
  } finally {
    adapter.close(source);
  }

  throw new ImageCompressionError('The photo could not be reduced to 4 MB. Please choose a smaller image.');
}
