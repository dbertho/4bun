import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@/lib/gallery';
import { imageTimestamp } from '@/lib/image-file';
import { ImageProcessingError, processImage } from '@/lib/server/image-processor';
import { getGalleryPage, StorageError, storeImage } from '@/lib/server/image-store';
import {
  MAX_UPLOAD_BYTES,
  normalizeCaption,
  normalizeUserName,
  validateTextLengths,
} from '@/lib/upload-validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parseCursor(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const timestamp = imageTimestamp(`${value}.jpg`);
  if (timestamp === null || String(timestamp) !== value) {
    throw new Error('Invalid cursor.');
  }
  return timestamp;
}

function parseLimit(value: string | null): number {
  if (value === null) {
    return DEFAULT_PAGE_SIZE;
  }
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
    throw new Error('Invalid limit.');
  }
  return limit;
}

function logFailure(scope: string, error: unknown): void {
  const status = error instanceof StorageError ? ` (${error.statusCode})` : '';
  console.error(`${scope} failed${status}`);
}

export async function GET(request: NextRequest) {
  try {
    const cursor = parseCursor(request.nextUrl.searchParams.get('cursor'));
    const limit = parseLimit(request.nextUrl.searchParams.get('limit'));
    const page = await getGalleryPage(cursor, limit);
    return NextResponse.json(page, {
      headers: { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=45' },
    });
  } catch (error) {
    if (error instanceof Error && (error.message === 'Invalid cursor.' || error.message === 'Invalid limit.')) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    logFailure('Gallery load', error);
    const message = error instanceof StorageError ? error.message : 'Bunnies are temporarily unavailable.';
    const status = error instanceof StorageError ? error.statusCode : 502;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(request: NextRequest) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'The upload form could not be read.' }, { status: 400 });
  }

  if (String(formData.get('website') ?? '').length > 0) {
    return NextResponse.json({ error: 'The upload could not be completed.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (file === null || typeof file === 'string') {
    return NextResponse.json({ error: 'Please choose a bunny photo.' }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: 'The selected file is empty.' }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'Please choose an image smaller than 10 MB.' }, { status: 400 });
  }

  const userNameValue = formData.get('userName');
  const captionValue = formData.get('caption');
  const userName = typeof userNameValue === 'string' ? userNameValue.trim() : '';
  const caption = typeof captionValue === 'string' ? captionValue.trim() : '';
  const textError = validateTextLengths(userName, caption);
  if (textError) {
    return NextResponse.json({ error: textError }, { status: 400 });
  }

  try {
    const data = await processImage(Buffer.from(await file.arrayBuffer()));
    const item = await storeImage({
      data,
      userName: normalizeUserName(userName),
      caption: normalizeCaption(caption),
    });
    return NextResponse.json(
      { item },
      {
        status: 201,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    if (error instanceof ImageProcessingError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    logFailure('Image upload', error);
    if (error instanceof StorageError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: 'The bunny could not be shared. Please try again.' }, { status: 500 });
  }
}
