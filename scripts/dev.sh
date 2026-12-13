#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v npm >/dev/null 2>&1; then
  echo "npm is required for web dev (Next.js)."
  exit 1
fi

if [ ! -d "apps/web/node_modules" ]; then
  echo "Installing web dependencies..."
  (cd apps/web && npm install)
fi

if ! (cd apps/web && npm ls @tailwindcss/typography >/dev/null 2>&1); then
  echo "Refreshing web dependencies (missing @tailwindcss/typography)..."
  (cd apps/web && npm install)
fi

PYTHON_BIN="python3"
if [ -x ".venv/bin/python" ]; then
  PYTHON_BIN=".venv/bin/python"
fi

API_ORIGIN="${NEXT_PUBLIC_API_ORIGIN:-http://localhost:8000}"
CORS_ORIGINS="${DAVID_CITE_DEV_CORS_ORIGINS:-http://localhost:3000,http://127.0.0.1:3000}"

cleanup() {
  kill ${API_PID:-0} ${WEB_PID:-0} >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

DAVID_CITE_DEV_CORS_ORIGINS="$CORS_ORIGINS" \
PYTHONPATH=src "$PYTHON_BIN" -m uvicorn david_cite.web_api:app --reload --host 127.0.0.1 --port 8000 &
API_PID=$!

(cd apps/web && NEXT_PUBLIC_API_ORIGIN="$API_ORIGIN" npm run dev) &
WEB_PID=$!

while kill -0 "$API_PID" >/dev/null 2>&1 && kill -0 "$WEB_PID" >/dev/null 2>&1; do
  sleep 0.5
done

kill "$API_PID" "$WEB_PID" >/dev/null 2>&1 || true
wait "$API_PID" "$WEB_PID" 2>/dev/null || true
