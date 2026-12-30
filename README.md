# 4bun

A single-page community gallery for bunny photos. Direct uploads and Bluesky posts tagged `#bunnyalert` are processed into optimized JPEGs and stored with per-image JSON metadata in [`4bundotorg/images`](https://github.com/4bundotorg/images).

## Features

- Newest-first infinite scrolling with stable timestamp cursors and a manual load-more fallback.
- Responsive square crops: two columns on small phones, at most three on mobile, and two to six as the viewport grows on desktop.
- Accessible drag-and-drop and file-picker upload dialog. Only the image is required.
- Browser-side JPEG compression for direct uploads over 4 MiB, with clear format, network, and HTTP error messages.
- Noto Sans from Google Fonts, including Arabic, Devanagari, Hebrew, Japanese, Korean, Chinese, and Thai families.
- Scheduled Bluesky ingestion with duplicate detection and links to original posts.
- Server-only `UPLOAD_TOKEN`; credentials are never sent to the browser.

## Stack

- Next.js 16, React 19, and TypeScript on Vercel.
- Sharp for image conversion.
- GitHub Contents and Git Trees APIs for storage and discovery.
- Vitest for unit and integration-style tests with mocked GitHub APIs.
- GitHub Actions for CI, production deployment, and social ingestion.

## Local development

```bash
cp .env.example .env.local
npm ci
npm run dev
```

Set `UPLOAD_TOKEN` in `.env.local` to a fine-grained GitHub token with **Contents: read and write** access only to `4bundotorg/images`. Reads can work without a token on the public repository, but uploads require it and authenticated reads avoid public API rate limits.

Optional settings default to the production repository:

| Variable | Default | Purpose |
| --- | --- | --- |
| `IMAGE_REPO_OWNER` | `4bundotorg` | Image repository owner |
| `IMAGE_REPO_NAME` | `images` | Image repository name |
| `IMAGE_REPO_BRANCH` | `main` | Image repository branch |
| `BLUESKY_IMPORT_LIMIT` | `20` | Maximum social images imported per run, from 1 to 100 |

## Image and metadata contract

Every new upload creates two root-level files with the same numerical name:

```text
179858271508.jpg
179858271508.json
```

The image filename is exactly `Date.now().jpg`. Gallery discovery ignores every JPG that is not a canonical positive safe-integer filename, including legacy names such as `signal-2026-12-10-22-41-24-352_003.jpg`.

The sidecar contains optional attribution and social source data:

```json
{
  "userName": "Alice",
  "caption": "A garden visitor #bunnyalert",
  "source": {
    "provider": "bluesky",
    "uri": "at://did:plc:alice/app.bsky.feed.post/3abc#image-0",
    "url": "https://bsky.app/profile/alice.example/post/3abc"
  }
}
```

Direct uploads omit `source` and may omit `userName` and `caption`. Missing sidecars fall back to `Anonymous` and an empty caption. Metadata is written before the image so an incomplete pair is not displayed; failed image writes trigger metadata cleanup. Filename collisions are never overwritten and are retried with a fresh timestamp.

Sharp auto-orients the input, resizes the longer dimension to 1200 pixels, converts to quality-70 JPEG, and omits EXIF and other metadata. The original aspect ratio is preserved in storage. CSS `object-fit: cover` creates the square display crop only in the browser.

## HTTP API

- `GET /api/bunnies?limit=12` returns the newest page.
- `GET /api/bunnies?cursor=179858271510&limit=12` returns older items after the supplied timestamp.
- `POST /api/bunnies` accepts multipart fields `file`, `userName`, `caption`, and the honeypot field `website`.

Pages contain at most 24 items. Metadata is fetched only for files in the requested page, with bounded concurrency.

## Bluesky ingestion

The scheduled workflow searches the public Bluesky App View for `#bunnyalert` every 15 minutes. It imports direct image embeds and images in record-with-media embeds from `cdn.bsky.app`, then applies the same processing and storage path as direct uploads. Sidecar source URIs prevent duplicates, and overlapping workflow runs are serialized.

Run it manually with:

```bash
npm run ingest:bluesky
```

The command requires `UPLOAD_TOKEN`. See [the social ingestion guide](docs/social-ingestion.md) for the provider extension plan, including Instagram.

## Verification

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

`npm run verify` runs all four checks. CI runs them on every pull request. The test suite covers filename filtering, sidecar pairing, cursor stability, metadata parsing, Bluesky extraction, mocked GitHub writes, and real Sharp output.

## Deployment and branch management

Use short-lived `vibe/` or descriptive feature branches, open a pull request, and require CI before merging into protected `main`. The production workflow verifies and deploys `main` with a pinned Vercel CLI. The Bluesky workflow runs independently on a schedule.

Configure the GitHub and Vercel secrets, production environment protection, and `4bun.org` using [the deployment guide](docs/deployment.md). No credential is checked into this repository.

For a public internet-facing upload endpoint, also enable Vercel WAF/rate limiting and define a moderation process. The app includes file-size and type validation, decompression-bomb limits, a honeypot, secure headers, and least-privilege credential guidance, but infrastructure-level abuse controls remain necessary.
