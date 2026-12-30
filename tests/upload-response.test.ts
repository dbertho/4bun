import { describe, expect, it } from 'vitest';
import { readUploadResponse } from '@/lib/upload-response';
import type { BunnyImage } from '@/types/bunny';

const item: BunnyImage = {
  file: '179858271508.jpg',
  url: 'https://raw.githubusercontent.com/4bundotorg/images/main/179858271508.jpg',
  userName: 'Alice',
  caption: 'A garden bunny',
};

describe('upload response handling', () => {
  it('returns the uploaded item from a JSON success response', async () => {
    const response = new Response(JSON.stringify({ item }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
    await expect(readUploadResponse(response)).resolves.toEqual(item);
  });

  it('uses a JSON error message from the server', async () => {
    const response = new Response(JSON.stringify({ error: 'Unsupported image.' }), { status: 400 });
    await expect(readUploadResponse(response)).rejects.toThrow('Unsupported image.');
  });

  it('shows a useful size error for a non-JSON 413 response', async () => {
    const response = new Response('<html>Payload too large</html>', { status: 413 });
    await expect(readUploadResponse(response)).rejects.toThrow(
      'The photo is too large for the server. Please choose a smaller image.',
    );
  });

  it('shows the HTTP status for a non-JSON server error', async () => {
    const response = new Response('<html>Bad gateway</html>', { status: 502 });
    await expect(readUploadResponse(response)).rejects.toThrow(
      'The upload service is temporarily unavailable (HTTP 502). Please try again.',
    );
  });

  it('shows the HTTP status for a non-JSON rejection', async () => {
    const response = new Response('<html>Sign in</html>', { status: 403 });
    await expect(readUploadResponse(response)).rejects.toThrow('Upload was rejected (HTTP 403). Please try again.');
  });

  it('rejects an invalid success payload without parsing HTML as JSON', async () => {
    const response = new Response('<html>Unexpected page</html>', { status: 200 });
    await expect(readUploadResponse(response)).rejects.toThrow(
      'The server returned an unexpected response. Please try again.',
    );
  });
});
