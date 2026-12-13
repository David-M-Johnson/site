# Deployment (Single Service)

This project deploys as one containerized service:
- **FastAPI** serves `/api/*` and static site files from `apps/web/out`
- **Next.js** is built as a static export during image build

This design keeps API secrets server-side and avoids serverless splits that expose complexity around shared RAG state/index access.

## Why Docker + FastAPI (not serverless-only)

- `david_cite` engine runs in Python with local SQLite index access.
- A single long-running process simplifies config, logging, rate limiting, and index lifecycle.
- No client exposure of `OPENAI_API_KEY`.

## Build and run locally

```bash
docker build -t david-cite-site .
docker run --rm -p 8000:8000 \
  -e OPENAI_API_KEY=... \
  -e OPENAI_BASE_URL=https://api.openai.com/v1 \
  -e OPENAI_MODEL=gpt-4o-mini \
  -e DAVID_CITE_DB_PATH=.david_cite/db.sqlite3 \
  -e DAVID_CITE_CORPUS_DIR=corpus \
  david-cite-site
```

## Fly.io / Render notes

- Deploy the Docker image as a single web service on port `8000`.
- Set environment variables from `.env.example`.
- Persist volume/path for `.david_cite/db.sqlite3` if rebuilding index in-place is required.
- Prefer building index before deploy and shipping it with artifact or mounted volume.

## Cloudflare Frontend + Separate API

If the frontend is deployed separately (for example on Cloudflare Pages/Workers), deploy this Dockerized API on a container platform and set:

- `OPENAI_API_KEY`
- `OPENAI_BASE_URL=https://api.openai.com/v1`
- `OPENAI_MODEL=gpt-4o-mini`
- `DAVID_CITE_DB_PATH=.david_cite/db.sqlite3`
- `DAVID_CITE_CORPUS_DIR=corpus`
- `DAVID_CITE_CORS_ORIGINS=https://<your-frontend-domain>`
- `DAVID_CITE_RATE_LIMIT_TRUST_X_FORWARDED_FOR=1`

Then redeploy the frontend with:

- `NEXT_PUBLIC_API_ORIGIN=https://<your-api-domain>`

The chat UI calls `/api/chat` and `/api/chat/stream` on that origin directly.

## Health check

Use:
- `GET /api/health` -> `{ "ok": true }`

## Required runtime env

- `OPENAI_API_KEY`
- Optional:
  - `OPENAI_BASE_URL`
  - `OPENAI_MODEL`
  - `DAVID_CITE_DB_PATH`
  - `DAVID_CITE_CORPUS_DIR`
  - `DAVID_CITE_RATE_LIMIT_BURST_MAX_REQUESTS`
  - `DAVID_CITE_RATE_LIMIT_BURST_WINDOW_SECONDS`
  - `DAVID_CITE_RATE_LIMIT_SUSTAINED_MAX_REQUESTS`
  - `DAVID_CITE_RATE_LIMIT_SUSTAINED_WINDOW_SECONDS`
  - `DAVID_CITE_RATE_LIMIT_MAX_IN_FLIGHT`
  - `DAVID_CITE_RATE_LIMIT_TRUST_X_FORWARDED_FOR`

Enable `DAVID_CITE_RATE_LIMIT_TRUST_X_FORWARDED_FOR=1` only when traffic reaches the app through a trusted proxy or platform load balancer that sets the real client IP headers.

## Google Cloud Run + Cloudflare Frontend

This repo now includes a direct deployment path:

1. Install and authenticate the CLIs:
   - `gcloud auth login`
   - `gcloud auth application-default login`
   - `npx wrangler login` (or `wrangler login`)
2. Export the required values:
   - `export GOOGLE_CLOUD_PROJECT=<your-project-id>`
   - `export GCP_REGION=us-east4`
   - `export FRONTEND_ORIGIN=https://<your-frontend-domain>`
   - `export OPENAI_API_KEY=...`
3. Deploy the backend:
   - `./scripts/deploy_cloud_run.sh`
4. Copy the printed Cloud Run URL into:
   - `export NEXT_PUBLIC_API_ORIGIN=https://<your-cloud-run-url>`
5. Redeploy the frontend:
   - `./scripts/deploy_cloudflare_frontend.sh`

Notes:
- `.gcloudignore` is configured to include `.david_cite/db.sqlite3` while still excluding local junk and secrets.
- The deployment script stores Cloud SDK state in a repo-local `.gcloud/` directory by default so it can run cleanly from this workspace.
- The Cloud Run deployment script rebuilds the retrieval index with the current `DAVID_CITE_PUBLIC_ONLY` setting before building the container. Leave it unset or `0` for full-corpus chat, or set it to `1` for the frontend-style public allowlist only.
- The runtime container now respects the platform-provided `PORT`, which Cloud Run requires.
- `DAVID_CITE_CORS_ORIGINS` is the production env name; `DAVID_CITE_DEV_CORS_ORIGINS` still works as a fallback for local development.
