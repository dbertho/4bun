# 4bun Architecture

A single-page community gallery for bunny photos. Direct uploads and Bluesky posts tagged `#bunnyalert` are processed into optimized JPEGs and stored with per-image JSON metadata in a GitHub repository.

## High-Level Overview

```mermaid
graph TB
    subgraph Users
        U1[Visitors<br/>Browse gallery]
        U2[Contributors<br/>Upload bunnies]
        U3[Bluesky Users<br/>Post #bunnyalert]
    end

    subgraph "Vercel (4bun.org)"
        direction TB
        subgraph "Next.js 16 App"
            direction TB
            PAGE["page.tsx<br/>Single-page gallery"]
            GAL["bunny-gallery.tsx<br/>Infinite scroll + grid"]
            UPLOAD["upload-dialog.tsx<br/>Drag-and-drop upload"]
            API["/api/bunnies<br/>GET + POST route"]
        end
    end

    subgraph "Server Library (Node.js runtime)"
        direction TB
        STORE["image-store.ts<br/>GitHub API client"]
        PROC["image-processor.ts<br/>Sharp: resize + JPEG"]
        GAL_LIB["gallery.ts<br/>Pagination + cursors"]
        META["bunny-metadata.ts<br/>JSON sidecar parse/serialize"]
        FILE["image-file.ts<br/>Timestamp filenames"]
    end

    subgraph "GitHub (4bundotorg/images)"
        direction TB
        IMG[("*.jpg<br/>Optimized images")]
        JSON[("*.json<br/>Metadata sidecars")]
    end

    subgraph "External Services"
        BSKY["Bluesky API<br/>app.bsky.feed.searchPosts"]
        CDN["cdn.bsky.app<br/>Image CDN"]
        RAW["raw.githubusercontent.com<br/>Image delivery"]
    end

    subgraph "GitHub Actions"
        direction TB
        CI["ci.yml<br/>Lint + test + build"]
        DEPLOY["deploy.yml<br/>Vercel deploy on main"]
        INGEST["bluesky.yml<br/>Every 5 min ingestion"]
        SCRIPT["ingest-bluesky.ts<br/>Import script"]
    end

    U1 -->|"GET /"| PAGE
    U1 -->|"Scroll / load more"| GAL
    U2 -->|"Upload photo"| UPLOAD
    U3 -->|"Post with #bunnyalert"| BSKY

    PAGE --> GAL
    PAGE --> UPLOAD
    GAL -->|"GET /api/bunnies?cursor=..."| API
    UPLOAD -->|"POST /api/bunnies<br/>multipart/form-data"| API

    API -->|"GET: list + paginate"| STORE
    API -->|"POST: process + store"| PROC
    API -->|"POST: process + store"| STORE
    STORE --> GAL_LIB
    STORE --> META
    STORE --> FILE
    PROC --> FILE

    STORE -->|"Git Trees API<br/>list files"| IMG
    STORE -->|"Contents API<br/>read/write"| IMG
    STORE -->|"Contents API<br/>read/write"| JSON

    INGEST -->|"cron: */5 * * * *"| SCRIPT
    SCRIPT -->|"Search #bunnyalert"| BSKY
    SCRIPT -->|"Download images"| CDN
    SCRIPT -->|"processImage()"| PROC
    SCRIPT -->|"storeImage()"| STORE

    GAL -->|"<Image src=... />"| RAW
    RAW -->|"Serve JPG"| IMG

    DEPLOY -->|"Push to main"| "Vercel (4bun.org)"
    CI -->|"PR checks"| "Next.js App"
```

## Component Architecture

```mermaid
graph LR
    subgraph "Browser (Client Components)"
        direction TB
        BG["🖼️ BunnyGallery<br/>'use client'<br/>---<br/>• Infinite scroll (IntersectionObserver)<br/>• Cursor-based pagination<br/>• Responsive grid (2-6 cols)<br/>• Optimistic upload insert"]
        UD["📤 UploadDialog<br/>'use client'<br/>---<br/>• Drag-and-drop zone<br/>• Browser-side compression (>4MB)<br/>• Honeypot field<br/>• Form validation"]
    end

    subgraph "Server (Next.js API Routes)"
        direction TB
        API_GET["GET /api/bunnies<br/>---<br/>• Parse cursor + limit<br/>• Cache: s-maxage=15<br/>• Return GalleryPage"]
        API_POST["POST /api/bunnies<br/>---<br/>• Honeypot check<br/>• File size/type validation<br/>• Process + store image<br/>• Return BunnyImage"]
    end

    subgraph "Server-Only Library"
        direction TB
        IS["🗄️ image-store.ts<br/>---<br/>• Octokit client (auth via UPLOAD_TOKEN)<br/>• listRootFiles() → Git Trees API<br/>• readMetadataFile() → Contents API<br/>• storeImage() → write JSON then JPG<br/>• getKnownSourceUris() → dedup"]
        IP["🔄 image-processor.ts<br/>---<br/>• Sharp pipeline<br/>• Auto-rotate (EXIF)<br/>• Resize: 1200px long edge<br/>• JPEG q=70 (mozjpeg)<br/>• Strip metadata"]
        G["📄 gallery.ts<br/>---<br/>• sortValidImageFiles()<br/>• paginateImageFiles()<br/>• buildGalleryItem()"]
        IF["🏷️ image-file.ts<br/>---<br/>• Filename: {timestamp}.jpg<br/>• Sidecar: {timestamp}.json<br/>• Validation regex"]
        BM["📋 bunny-metadata.ts<br/>---<br/>• parseBunnyMetadata()<br/>• serializeBunnyMetadata()<br/>• SocialSource validation"]
    end

    subgraph "Shared Library (Client + Server)"
        direction TB
        UV["✅ upload-validation.ts<br/>MAX_UPLOAD_BYTES, normalize*"]
        IC["🗜️ image-compression.ts<br/>Browser-side pre-compression"]
        UR["📬 upload-response.ts<br/>Response parsing"]
    end

    subgraph "Types"
        T["📐 types/bunny.ts<br/>BunnyImage, BunnyMetadata<br/>GalleryPage, SocialSource"]
        ST["🔌 social/types.ts<br/>SocialProvider interface<br/>SocialPost, SocialImage"]
    end

    BG -->|"fetch()"| API_GET
    UD -->|"fetch()"| API_POST
    UD --> IC
    UD --> UV
    UD --> UR

    API_GET --> IS
    API_POST --> IP
    API_POST --> IS
    API_POST --> UV

    IS --> G
    IS --> IF
    IS --> BM
    IS --> T
    IP --> IF
    G --> IF
    G --> T
    BM --> T

    BG --> T
    UD --> T
```

## Data Flow: Direct Upload

```mermaid
sequenceDiagram
    actor User
    participant UD as UploadDialog<br/>(browser)
    participant IC as image-compression.ts<br/>(browser)
    participant API as POST /api/bunnies<br/>(Vercel)
    participant IP as image-processor.ts<br/>(Sharp)
    participant IS as image-store.ts<br/>(Octokit)
    participant GH as GitHub Repo<br/>4bundotorg/images

    User->>UD: Select/drop image + fill form
    UD->>UD: Validate type + size (≤10 MB)
    UD->>IC: compressImageForUpload()
    alt File > 4 MB
        IC->>IC: Browser-side JPEG compression
    end
    IC-->>UD: Optimized File
    UD->>API: POST multipart/form-data<br/>(file, userName, caption, website)
    API->>API: Honeypot check (website field)
    API->>API: validateTextLengths()
    API->>IP: processImage(buffer)
    IP->>IP: Sharp: rotate → resize(1200px) → JPEG(q70)
    IP-->>API: Processed JPEG buffer
    API->>IS: storeImage({data, userName, caption})
    IS->>IS: createImageFilename() → {Date.now()}.jpg
    IS->>GH: PUT {timestamp}.json (metadata first)
    alt Metadata write fails (422 collision)
        IS->>IS: Retry with fresh timestamp (3 attempts)
    end
    IS->>GH: PUT {timestamp}.jpg (image second)
    alt Image write fails
        IS->>GH: DELETE {timestamp}.json (cleanup)
        IS->>IS: Retry with fresh timestamp
    end
    GH-->>IS: Success
    IS-->>API: BunnyImage {file, url, userName, caption}
    API-->>UD: 201 Created + BunnyImage
    UD->>UD: onUploaded(item) → prepend to gallery
    UD-->>User: "Thank you! Your bunny is now at the top."
```

## Data Flow: Gallery Browsing

```mermaid
sequenceDiagram
    actor Visitor
    participant BG as BunnyGallery<br/>(browser)
    participant API as GET /api/bunnies<br/>(Vercel)
    participant IS as image-store.ts<br/>(Octokit)
    participant GH as GitHub Repo<br/>4bundotorg/images
    participant RAW as raw.githubusercontent.com

    Visitor->>BG: Load page
    BG->>API: GET /api/bunnies?limit=12
    API->>IS: getGalleryPage(cursor=null, limit=12)
    IS->>GH: Git Trees API: list all root files
    GH-->>IS: [{path: "1798...jpg"}, {path: "1798...json"}, ...]
    IS->>IS: Filter valid .jpg filenames<br/>Sort by timestamp DESC<br/>Slice page (12 items)
    loop For each file in page (concurrency: 6)
        IS->>GH: Contents API: GET {timestamp}.json
        GH-->>IS: Base64 JSON metadata
        IS->>IS: parseBunnyMetadata()
    end
    IS-->>API: GalleryPage {items, nextCursor}
    API-->>BG: JSON (Cache-Control: s-maxage=15)
    BG->>BG: Render grid + cards
    loop For each image
        BG->>RAW: GET /{owner}/{repo}/{branch}/{file}.jpg
        RAW->>GH: Fetch from repo
        GH-->>RAW: JPEG bytes
        RAW-->>BG: Image response
    end
    BG-->>Visitor: Display bunny gallery

    Note over Visitor,BG: User scrolls near bottom
    BG->>BG: IntersectionObserver triggers
    BG->>API: GET /api/bunnies?cursor={lastTimestamp}&limit=12
    API->>IS: getGalleryPage(cursor, 12)
    Note over IS: Same flow, older items<br/>(timestamp < cursor)
    IS-->>API: GalleryPage {items, nextCursor}
    API-->>BG: JSON
    BG->>BG: Append items (dedup by file)
    BG-->>Visitor: More bunnies appear
```

## Data Flow: Bluesky Ingestion

```mermaid
sequenceDiagram
    participant Cron as GitHub Actions<br/>cron: */5 * * * *
    participant Script as ingest-bluesky.ts
    participant BP as BlueskyProvider
    participant BSKY as Bluesky API<br/>api.bsky.app
    participant CDN as cdn.bsky.app
    participant IS as image-store.ts
    participant IP as image-processor.ts
    participant GH as GitHub Repo<br/>4bundotorg/images

    Cron->>Script: npm run ingest:bluesky
    Script->>Script: Check UPLOAD_TOKEN env
    par Fetch posts + known sources
        Script->>BP: fetchLatestPosts()
        BP->>BSKY: GET searchPosts?q=%23bunnyalert&limit=100
        BSKY-->>BP: {posts: [...]}
        BP->>BP: parseBlueskyPosts()<br/>Filter: #bunnyalert + images from cdn.bsky.app
        BP-->>Script: SocialPost[]
    and
        Script->>IS: getKnownSourceUris()
        IS->>GH: List all .json files
        loop Read each sidecar (concurrency: 6)
            IS->>GH: GET {timestamp}.json
        end
        IS-->>Script: Set<source.uri>
    end
    Script->>Script: Filter candidates<br/>Remove already-known URIs<br/>Slice to BLUESKY_IMPORT_LIMIT (default 20)

    loop For each new image (sequential)
        Script->>CDN: GET image.downloadUrl
        CDN-->>Script: Image bytes (≤10 MB)
        Script->>IP: processImage(buffer)
        IP-->>Script: Optimized JPEG
        Script->>IS: storeImage({data, userName, caption, source})
        IS->>GH: PUT {timestamp}.json (with source.uri)
        IS->>GH: PUT {timestamp}.jpg
        GH-->>IS: Success
        IS-->>Script: BunnyImage
        Script->>Script: knownSources.add(source.uri)
    end

    Script-->>Cron: Log: imported, known, deferred, failed
```

## Storage Model

```mermaid
erDiagram
    GITHUB-REPO ||--o{ IMAGE-FILE : contains
    GITHUB-REPO ||--o{ METADATA-FILE : contains
    IMAGE-FILE ||--o| METADATA-FILE : "paired by timestamp"

    GITHUB-REPO {
        string owner "4bundotorg"
        string repo "images"
        string branch "main"
    }

    IMAGE-FILE {
        string filename "PK, {timestamp}.jpg"
        binary data "JPEG, 1200px long edge, q70"
    }

    METADATA-FILE {
        string filename "PK, {timestamp}.json"
        string userName "Optional, default: Anonymous"
        string caption "Optional, default: empty"
        object source "Optional, Bluesky attribution"
    }

    SOURCE {
        string provider "bluesky"
        string uri "at://...#image-N (dedup key)"
        string url "https://bsky.app/... (link)"
    }

    METADATA-FILE ||--o| SOURCE : "embedded in JSON"
```

## Deployment Pipeline

```mermaid
graph LR
    subgraph "Developer Workflow"
        DEV[Developer] -->|"git push"| BRANCH["vibe/* branch"]
        BRANCH -->|"Open PR"| PR[Pull Request]
    end

    subgraph "CI (ci.yml)"
        PR -->|"Trigger"| LINT[npm run lint]
        LINT --> TYPECHECK[npm run typecheck]
        TYPECHECK --> TEST[npm run test<br/>Vitest]
        TEST --> BUILD[npm run build<br/>Next.js]
    end

    subgraph "Production Deploy (deploy.yml)"
        BUILD -->|"Merge to main"| MAIN[main branch]
        MAIN -->|"Trigger"| VERIFY[npm run verify]
        VERIFY --> VERCEL_BUILD[vercel build --prod]
        VERCEL_BUILD --> VERCEL_DEPLOY[vercel deploy --prebuilt --prod]
        VERCEL_DEPLOY --> PROD["🌐 4bun.org<br/>(Vercel Edge)"]
    end

    subgraph "Scheduled Ingestion (bluesky.yml)"
        CRON["⏰ Every 5 min"] -->|"Trigger"| INGEST[npm run ingest:bluesky]
        INGEST -->|"Write images + metadata"| IMG_REPO[("4bundotorg/images")]
    end

    IMG_REPO -.->|"Serves images via<br/>raw.githubusercontent.com"| PROD
```

## Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Framework** | Next.js 16 (App Router) | React framework with SSR/SSG + API routes |
| **UI** | React 19 | Component-based UI |
| **Language** | TypeScript 5.9 | Type-safe JavaScript |
| **Image Processing** | Sharp 0.35 | Native image resize/convert (libvips) |
| **Storage** | GitHub Contents + Trees APIs | Git-based image + metadata storage via `@octokit/rest` |
| **Image Delivery** | `raw.githubusercontent.com` | Direct file serving from GitHub |
| **Hosting** | Vercel | Serverless Next.js deployment |
| **CI/CD** | GitHub Actions | Lint, test, build, deploy, scheduled jobs |
| **Testing** | Vitest 5 | Unit + integration tests with mocked GitHub APIs |
| **Social** | Bluesky App View API | Search `#bunnyalert` posts |
| **Fonts** | Noto Sans (Google Fonts) | Multi-script typography (Arabic, Devanagari, Hebrew, CJK, Thai) |

## Key Design Decisions

1. **GitHub as a CMS**: Images and metadata live in a public GitHub repo (`4bundotorg/images`), eliminating database costs and providing free CDN-style delivery via `raw.githubusercontent.com`.

2. **Timestamp-based filenames**: `{Date.now()}.jpg` provides natural chronological ordering, cursor-based pagination, and collision detection (HTTP 422 on duplicate filename triggers retry).

3. **Metadata-first writes**: JSON sidecar is written before the image. If the image write fails, the orphaned metadata is cleaned up. This prevents broken gallery entries.

4. **Server-only credentials**: `UPLOAD_TOKEN` (fine-grained GitHub PAT) never reaches the browser. Reads work unauthenticated on the public repo; writes require the token.

5. **Browser-side pre-compression**: Images over 4 MB are compressed in the browser before upload, reducing bandwidth and serverless function memory pressure.

6. **Provider-neutral social ingestion**: `SocialProvider` interface allows adding Instagram or other networks without changing image processing or storage logic.

7. **Cursor-based pagination**: Stable timestamp cursors avoid duplicates/skips when new images are added between page loads.

8. **Concurrent metadata fetching**: Bounded concurrency (6 workers) when reading sidecar JSON files during gallery page loads.
