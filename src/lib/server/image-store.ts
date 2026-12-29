import { Octokit } from '@octokit/rest';
import { parseBunnyMetadata, serializeBunnyMetadata } from '@/lib/bunny-metadata';
import {
  buildGalleryItem,
  DEFAULT_PAGE_SIZE,
  paginateImageFiles,
} from '@/lib/gallery';
import {
  createImageFilename,
  isValidMetadataFilename,
  metadataFilename,
} from '@/lib/image-file';
import type {
  BunnyImage,
  BunnyMetadata,
  GalleryPage,
  SocialSource,
} from '@/types/bunny';

type RepoConfig = {
  owner: string;
  repo: string;
  branch: string;
};

export type StoreImageInput = {
  data: Buffer;
  userName: string;
  caption: string;
  source?: SocialSource;
};

export class StorageError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'StorageError';
    this.statusCode = statusCode;
  }
}

function httpStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('status' in error)) {
    return undefined;
  }
  const status = error.status;
  return typeof status === 'number' ? status : undefined;
}

function repoConfig(): RepoConfig {
  return {
    owner: process.env.IMAGE_REPO_OWNER || '4bundotorg',
    repo: process.env.IMAGE_REPO_NAME || 'images',
    branch: process.env.IMAGE_REPO_BRANCH || 'main',
  };
}

function createClient(write = false): Octokit {
  const token = process.env.UPLOAD_TOKEN;
  if (write && !token) {
    throw new StorageError('Image uploads are not configured yet.', 503);
  }
  return new Octokit({
    auth: token || undefined,
    userAgent: '4bun.org',
  });
}

function imageBaseUrl(config: RepoConfig): string {
  const owner = encodeURIComponent(config.owner);
  const repo = encodeURIComponent(config.repo);
  const branch = config.branch.split('/').map(encodeURIComponent).join('/');
  return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}`;
}

async function mapWithConcurrency<T, R>(
  values: T[],
  concurrency: number,
  mapper: (value: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(values.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, values.length) }, async () => {
    while (nextIndex < values.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(values[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function listRootFiles(octokit: Octokit, config: RepoConfig): Promise<string[]> {
  try {
    const { data } = await octokit.git.getTree({
      owner: config.owner,
      repo: config.repo,
      tree_sha: config.branch,
      recursive: 'true',
    });
    if (data.truncated) {
      throw new StorageError('The image repository is too large to list safely.');
    }
    return data.tree.flatMap((item) => {
      const path = item.path;
      return item.type === 'blob' && path && !path.includes('/') ? [path] : [];
    });
  } catch (error) {
    if (error instanceof StorageError) {
      throw error;
    }
    throw new StorageError('Bunnies are temporarily unavailable.');
  }
}

async function readMetadataFile(
  octokit: Octokit,
  config: RepoConfig,
  path: string,
): Promise<BunnyMetadata> {
  try {
    const { data } = await octokit.repos.getContent({
      owner: config.owner,
      repo: config.repo,
      path,
      ref: config.branch,
    });
    if (Array.isArray(data) || data.type !== 'file' || typeof data.content !== 'string') {
      throw new StorageError('Bunny metadata is unavailable.');
    }
    const value: unknown = JSON.parse(Buffer.from(data.content, 'base64').toString('utf8'));
    return parseBunnyMetadata(value);
  } catch (error) {
    if (httpStatus(error) === 404 || error instanceof SyntaxError) {
      return {};
    }
    if (error instanceof StorageError) {
      throw error;
    }
    throw new StorageError('Bunny metadata could not be read.');
  }
}

export async function getGalleryPage(
  cursor: number | null,
  limit = DEFAULT_PAGE_SIZE,
): Promise<GalleryPage> {
  const octokit = createClient();
  const config = repoConfig();
  const files = await listRootFiles(octokit, config);
  const page = paginateImageFiles(files, cursor, limit);
  const baseUrl = imageBaseUrl(config);
  const items = await mapWithConcurrency(page.files, 6, async (file) => {
    const metadata = await readMetadataFile(octokit, config, metadataFilename(file));
    return buildGalleryItem(file, metadata, baseUrl);
  });

  return { items, nextCursor: page.nextCursor };
}

export async function getKnownSourceUris(): Promise<Set<string>> {
  const octokit = createClient();
  const config = repoConfig();
  const files = await listRootFiles(octokit, config);
  const metadataFiles = files.filter(isValidMetadataFilename);
  const metadata = await mapWithConcurrency(metadataFiles, 6, (file) =>
    readMetadataFile(octokit, config, file),
  );
  return new Set(metadata.flatMap((entry) => entry.source ? [entry.source.uri] : []));
}

async function removeFile(
  octokit: Octokit,
  config: RepoConfig,
  path: string,
  sha: string | undefined,
  message: string,
): Promise<void> {
  if (!sha) {
    return;
  }
  try {
    await octokit.repos.deleteFile({
      owner: config.owner,
      repo: config.repo,
      path,
      branch: config.branch,
      message,
      sha,
    });
  } catch {
    return;
  }
}

function pauseForTimestamp(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

export async function storeImage(input: StoreImageInput): Promise<BunnyImage> {
  const octokit = createClient(true);
  const config = repoConfig();
  const metadata: BunnyMetadata = {
    ...(input.userName ? { userName: input.userName } : {}),
    ...(input.caption ? { caption: input.caption } : {}),
    ...(input.source ? { source: input.source } : {}),
  };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const file = createImageFilename();
    const metadataFile = metadataFilename(file);
    let metadataSha: string | undefined;
    try {
      const response = await octokit.repos.createOrUpdateFileContents({
        owner: config.owner,
        repo: config.repo,
        path: metadataFile,
        branch: config.branch,
        message: `Add bunny metadata ${file}`,
        content: Buffer.from(serializeBunnyMetadata(metadata)).toString('base64'),
      });
      metadataSha = response.data.content?.sha;
    } catch (error) {
      if (httpStatus(error) === 422 && attempt < 2) {
        await pauseForTimestamp();
        continue;
      }
      throw new StorageError('The bunny metadata could not be saved. Please try again.');
    }

    try {
      await octokit.repos.createOrUpdateFileContents({
        owner: config.owner,
        repo: config.repo,
        path: file,
        branch: config.branch,
        message: `Add bunny ${file}`,
        content: input.data.toString('base64'),
      });
      return buildGalleryItem(file, metadata, imageBaseUrl(config));
    } catch (error) {
      await removeFile(
        octokit,
        config,
        metadataFile,
        metadataSha,
        `Remove incomplete bunny metadata ${file}`,
      );
      if (httpStatus(error) === 422 && attempt < 2) {
        await pauseForTimestamp();
        continue;
      }
      throw new StorageError('The bunny photo could not be saved. Please try again.');
    }
  }

  throw new StorageError('The bunny photo could not be saved. Please try again.');
}
