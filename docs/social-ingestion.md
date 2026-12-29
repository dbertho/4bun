# Social ingestion

## Current provider contract

`src/lib/social/types.ts` defines the provider-neutral shapes:

- `SocialProvider` retrieves latest posts.
- `SocialPost` contains display name, caption, and images.
- `SocialImage` contains a download URL, alt text, and a unique `SocialSource`.

`BlueskyProvider` implements search and response validation. The importer downloads only trusted Bluesky CDN URLs, processes images sequentially, and stores source URIs in each numerical JSON sidecar. `getKnownSourceUris()` supplies deduplication across runs.

## Adding Instagram later

1. Extend `SocialSource.provider` and metadata validation with `instagram`.
2. Implement `SocialProvider` using Instagram's official Graph API and an approved app review process; do not scrape private endpoints or ask users for their passwords.
3. Request only the permissions required for public, explicitly authorized media. Keep the Instagram access token in a new server-only Actions/Vercel secret.
4. Map authorized media to `SocialPost` and `SocialImage`, using a stable Instagram media ID in `SocialSource.uri` and the canonical post URL in `SocialSource.url`.
5. Enforce an HTTPS allowlist for Instagram's media CDN, apply download size limits, and pass bytes through the existing `processImage()` and `storeImage()` functions.
6. Add the provider to a provider registry in the importer and give each provider its own schedule, concurrency group, credential, and import limit.
7. Add parser, deduplication, and failure-path tests before enabling the workflow.

The same pattern can support other networks without changing image processing or the gallery. Social imports should remain opt-in and comply with each platform's terms, privacy requirements, and creator-attribution rules.
