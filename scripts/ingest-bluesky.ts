import { processImage } from '@/lib/server/image-processor';
import { getKnownSourceUris, storeImage } from '@/lib/server/image-store';
import { BlueskyProvider } from '@/lib/social/bluesky';
import type { SocialImage, SocialPost } from '@/lib/social/types';
import { MAX_UPLOAD_BYTES, normalizeCaption, normalizeUserName } from '@/lib/upload-validation';

type Candidate = {
  post: SocialPost;
  image: SocialImage;
};

function importLimit(): number {
  const value = Number(process.env.BLUESKY_IMPORT_LIMIT || '20');
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    throw new Error('BLUESKY_IMPORT_LIMIT must be an integer from 1 to 100.');
  }
  return value;
}

async function downloadImage(url: string): Promise<Buffer> {
  const response = await fetch(url, {
    headers: { Accept: 'image/*' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`Image download returned HTTP ${response.status}.`);
  }
  const declaredSize = Number(response.headers.get('content-length') || '0');
  if (declaredSize > MAX_UPLOAD_BYTES) {
    throw new Error('The social image exceeds the upload size limit.');
  }
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length > MAX_UPLOAD_BYTES) {
    throw new Error('The social image exceeds the upload size limit.');
  }
  return data;
}

function logImportError(uri: string, error: unknown): void {
  const status = typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number'
    ? ` (HTTP ${error.status})`
    : '';
  console.error(`Could not import ${uri}${status}`);
}

async function main() {
  const provider = new BlueskyProvider();
  const [posts, knownSources] = await Promise.all([
    provider.fetchLatestPosts(),
    getKnownSourceUris(),
  ]);
  const candidates: Candidate[] = posts.flatMap((post) =>
    post.images.map((image) => ({ post, image })),
  );
  const pending = candidates.filter(({ image }) => !knownSources.has(image.source.uri));
  const selected = pending.slice(0, importLimit());
  let imported = 0;
  let failed = 0;

  for (const { post, image } of selected) {
    try {
      const input = await downloadImage(image.downloadUrl);
      const data = await processImage(input);
      const item = await storeImage({
        data,
        userName: normalizeUserName(post.userName),
        caption: normalizeCaption(post.caption),
        source: image.source,
      });
      knownSources.add(image.source.uri);
      imported += 1;
      console.log(`Imported ${item.file} from Bluesky.`);
    } catch (error) {
      failed += 1;
      logImportError(image.source.uri, error);
    }
  }

  console.log([
    `Bluesky import complete: ${imported} imported`,
    `${candidates.length - pending.length} already known`,
    `${Math.max(0, pending.length - selected.length)} deferred`,
    `${failed} failed`,
  ].join(', '));
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error && error.message.includes('BLUESKY_IMPORT_LIMIT')
    ? error.message
    : 'Bluesky import failed. Check the service status and repository credential.';
  console.error(message);
  process.exitCode = 1;
});
