# Deployment

## Vercel project

1. Import `dbertho/4bun` into Vercel as a Next.js project.
2. Set the production branch to `main`.
3. Disable Vercel's automatic Git deployments when using `.github/workflows/deploy.yml`, so each `main` update has one deployment path.
4. Add `UPLOAD_TOKEN` to the Vercel project's Production environment variables. Add it to Preview only if preview uploads should write to the same image repository.
5. Add the domains `4bun.org` and `www.4bun.org` in Vercel, then configure the DNS records Vercel displays at the domain registrar. Redirect `www` to the apex domain if desired.

The application defaults to `4bundotorg/images` on `main`. Set `IMAGE_REPO_OWNER`, `IMAGE_REPO_NAME`, and `IMAGE_REPO_BRANCH` in Vercel only when those defaults need to change.

## GitHub secrets and variables

Add these under the project repository's **Settings → Secrets and variables → Actions**:

| Name | Type | Value |
| --- | --- | --- |
| `UPLOAD_TOKEN` | Secret | Fine-grained PAT with Contents read/write only on `4bundotorg/images` |
| `VERCEL_TOKEN` | Secret | Vercel access token for CLI deployment |
| `VERCEL_ORG_ID` | Secret | Team or user scope ID from `.vercel/project.json` |
| `VERCEL_PROJECT_ID` | Secret | Project ID from `.vercel/project.json` |
| `BLUESKY_IMPORT_LIMIT` | Variable | Optional integer from 1 to 100; defaults to 20 |

Use separate Vercel and GitHub credentials where possible. Set an expiration on the PAT and rotate it regularly. Never paste tokens into issues, pull requests, workflow logs, or client-side environment variables.

## Production environment

The deployment job uses the GitHub Actions `production` environment. Add required reviewers to that environment if production deployments should be manually approved. The workflow remains serialized so deployments cannot overlap.

## Release flow

1. Create a task branch and open a pull request.
2. Wait for CI to complete and obtain review.
3. Merge into `main`.
4. Confirm the production Actions run and Vercel deployment succeed.
5. Smoke-test `https://4bun.org`, direct upload, and the manual Bluesky workflow.

The scheduled Bluesky workflow uses the workflow file on the default branch and needs `UPLOAD_TOKEN` in Actions even when Vercel already has its own copy.
