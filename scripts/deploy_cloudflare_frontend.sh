#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

EXPLICIT_NEXT_PUBLIC_API_ORIGIN="${NEXT_PUBLIC_API_ORIGIN-}"
EXPLICIT_DAVID_CITE_CORPUS_DIR="${DAVID_CITE_CORPUS_DIR-}"

if [ -f ".env" ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

if [ -n "$EXPLICIT_NEXT_PUBLIC_API_ORIGIN" ]; then
  export NEXT_PUBLIC_API_ORIGIN="$EXPLICIT_NEXT_PUBLIC_API_ORIGIN"
fi

if [ -n "$EXPLICIT_DAVID_CITE_CORPUS_DIR" ]; then
  export DAVID_CITE_CORPUS_DIR="$EXPLICIT_DAVID_CITE_CORPUS_DIR"
fi

if ! command -v npx >/dev/null 2>&1; then
  echo "npx is required to deploy the frontend." >&2
  exit 1
fi

API_ORIGIN="${NEXT_PUBLIC_API_ORIGIN:-}"
if [ -z "$API_ORIGIN" ]; then
  echo "Set NEXT_PUBLIC_API_ORIGIN to the deployed backend origin before running this script." >&2
  exit 1
fi

CORPUS_DIR="${DAVID_CITE_CORPUS_DIR:-$ROOT_DIR/corpus}"
case "$CORPUS_DIR" in
  /*) ;;
  *) CORPUS_DIR="$ROOT_DIR/$CORPUS_DIR" ;;
esac

echo "Building the static frontend with NEXT_PUBLIC_API_ORIGIN=${API_ORIGIN}..."
(cd apps/web && npm install && DAVID_CITE_CORPUS_DIR="$CORPUS_DIR" NEXT_PUBLIC_API_ORIGIN="$API_ORIGIN" npm run build)

echo "Deploying the static frontend to Cloudflare..."
npx wrangler deploy

echo "Deploying canonical-domain redirects to Cloudflare..."
npx wrangler deploy --config wrangler.redirects.jsonc
