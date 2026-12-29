import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getContent: vi.fn(),
  createOrUpdateFileContents: vi.fn(),
  deleteFile: vi.fn(),
  getTree: vi.fn(),
}));

vi.mock('@octokit/rest', () => ({
  Octokit: class {
    repos = {
      getContent: mocks.getContent,
      createOrUpdateFileContents: mocks.createOrUpdateFileContents,
      deleteFile: mocks.deleteFile,
    };
    git = { getTree: mocks.getTree };
  },
}));

import { getGalleryPage, getKnownSourceUris, storeImage } from '@/lib/server/image-store';

function contentResponse(value: unknown) {
  return {
    data: {
      type: 'file',
      content: Buffer.from(JSON.stringify(value)).toString('base64'),
      sha: 'content-sha',
    },
  };
}

describe('GitHub image storage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env.UPLOAD_TOKEN = 'unit-test-token';
    process.env.IMAGE_REPO_OWNER = '4bundotorg';
    process.env.IMAGE_REPO_NAME = 'images';
    process.env.IMAGE_REPO_BRANCH = 'main';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.UPLOAD_TOKEN;
  });

  it('writes matching JSON and JPG filenames with metadata first', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(179858271508);
    mocks.createOrUpdateFileContents
      .mockResolvedValueOnce({ data: { content: { sha: 'metadata-sha' } } })
      .mockResolvedValueOnce({ data: { content: { sha: 'image-sha' } } });

    const item = await storeImage({
      data: Buffer.from('processed-image'),
      userName: 'Alice',
      caption: 'A garden bunny',
    });

    expect(item.file).toBe('179858271508.jpg');
    expect(mocks.createOrUpdateFileContents).toHaveBeenCalledTimes(2);
    const metadataCall = mocks.createOrUpdateFileContents.mock.calls[0][0];
    const imageCall = mocks.createOrUpdateFileContents.mock.calls[1][0];
    expect(metadataCall.path).toBe('179858271508.json');
    expect(imageCall.path).toBe('179858271508.jpg');
    expect(JSON.parse(Buffer.from(metadataCall.content, 'base64').toString('utf8'))).toEqual({
      userName: 'Alice',
      caption: 'A garden bunny',
    });
    expect(Buffer.from(imageCall.content, 'base64').toString()).toBe('processed-image');
  });

  it('removes new metadata when the image write fails', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(179858271508);
    mocks.createOrUpdateFileContents
      .mockResolvedValueOnce({ data: { content: { sha: 'metadata-sha' } } })
      .mockRejectedValueOnce({ status: 500 });
    mocks.deleteFile.mockResolvedValue({});

    await expect(storeImage({ data: Buffer.from('image'), userName: '', caption: '' }))
      .rejects.toMatchObject({ statusCode: 502 });
    expect(mocks.deleteFile).toHaveBeenCalledWith(expect.objectContaining({
      path: '179858271508.json',
      sha: 'metadata-sha',
    }));
  });

  it('filters filenames and reads metadata only for the requested page', async () => {
    mocks.getTree.mockResolvedValue({
      data: {
        truncated: false,
        tree: [
          { path: '179858271510.jpg', type: 'blob' },
          { path: '179858271510.json', type: 'blob' },
          { path: '179858271509.jpg', type: 'blob' },
          { path: '179858271509.json', type: 'blob' },
          { path: 'signal-2026.jpg', type: 'blob' },
          { path: 'notes.txt', type: 'blob' },
        ],
      },
    });
    mocks.getContent.mockImplementation(({ path }: { path: string }) => {
      if (path === '179858271510.json') {
        return Promise.resolve(contentResponse({ userName: 'Newest', caption: 'First' }));
      }
      return Promise.reject({ status: 404 });
    });

    const first = await getGalleryPage(null, 1);
    expect(first.nextCursor).toBe('179858271510');
    expect(first.items).toHaveLength(1);
    expect(first.items[0]).toMatchObject({ file: '179858271510.jpg', userName: 'Newest' });
    expect(mocks.getContent).toHaveBeenCalledTimes(1);
    expect(mocks.getContent).toHaveBeenCalledWith(expect.objectContaining({ path: '179858271510.json' }));

    const second = await getGalleryPage(Number(first.nextCursor), 1);
    expect(second.items[0]).toMatchObject({ file: '179858271509.jpg', userName: 'Anonymous' });
    expect(second.nextCursor).toBeNull();
  });

  it('collects social source URIs from numeric JSON sidecars', async () => {
    const source = {
      provider: 'bluesky',
      uri: 'at://did:plc:alice/app.bsky.feed.post/1#image-0',
      url: 'https://bsky.app/profile/alice.example/post/1',
    };
    mocks.getTree.mockResolvedValue({
      data: {
        truncated: false,
        tree: [
          { path: '179858271510.json', type: 'blob' },
          { path: 'signal-2026.json', type: 'blob' },
        ],
      },
    });
    mocks.getContent.mockResolvedValue(contentResponse({ source }));

    await expect(getKnownSourceUris()).resolves.toEqual(new Set([source.uri]));
    expect(mocks.getContent).toHaveBeenCalledTimes(1);
  });
});
