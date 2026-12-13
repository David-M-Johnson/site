#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
export CLOUDSDK_CONFIG="${CLOUDSDK_CONFIG:-$ROOT_DIR/.gcloud}"
mkdir -p "$CLOUDSDK_CONFIG"

if [ -f ".env" ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

if ! command -v gcloud >/dev/null 2>&1 && [ -x "/opt/homebrew/share/google-cloud-sdk/bin/gcloud" ]; then
  export PATH="/opt/homebrew/share/google-cloud-sdk/bin:$PATH"
fi

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Required command not found: $1" >&2
    exit 1
  fi
}

require_cmd gcloud

PROJECT_ID="${GOOGLE_CLOUD_PROJECT:-${GCP_PROJECT_ID:-}}"
if [ -z "$PROJECT_ID" ]; then
  echo "Set GOOGLE_CLOUD_PROJECT (or GCP_PROJECT_ID)." >&2
  exit 1
fi

REGION="${GCP_REGION:-us-east4}"
SERVICE_NAME="${CLOUD_RUN_SERVICE:-david-cite-api}"
ARTIFACT_REPOSITORY="${ARTIFACT_REGISTRY_REPOSITORY:-cloud-run}"
IMAGE_TAG="${IMAGE_TAG:-$(git rev-parse --short HEAD 2>/dev/null || date +%Y%m%d%H%M%S)}"
FRONTEND_ORIGIN="${FRONTEND_ORIGIN:-}"
OPENAI_BASE_URL="${OPENAI_BASE_URL:-https://api.openai.com/v1}"
OPENAI_MODEL="${OPENAI_MODEL:-gpt-4o-mini}"
DEPLOY_PUBLIC_ONLY="${DAVID_CITE_PUBLIC_ONLY:-0}"
NOTIFY_EMAIL_ENABLED="${DAVID_CITE_NOTIFY_EMAIL_ENABLED:-0}"
PYTHON_BIN="python3"

if [ -x ".venv/bin/python" ]; then
  PYTHON_BIN=".venv/bin/python"
fi

if [ -z "${OPENAI_API_KEY:-}" ]; then
  echo "Set OPENAI_API_KEY in your shell before deploying." >&2
  exit 1
fi

if [ -z "$FRONTEND_ORIGIN" ]; then
  echo "Set FRONTEND_ORIGIN to your Cloudflare frontend origin (for example https://example.com)." >&2
  exit 1
fi
FRONTEND_ORIGIN="${FRONTEND_ORIGIN%/}"

if [ "$NOTIFY_EMAIL_ENABLED" = "1" ]; then
  if [ -z "${DAVID_CITE_NOTIFY_EMAIL_TO:-}" ] || [ -z "${DAVID_CITE_NOTIFY_EMAIL_FROM:-}" ] || [ -z "${DAVID_CITE_NOTIFY_EMAIL_SMTP_HOST:-}" ]; then
    echo "Email notifications require DAVID_CITE_NOTIFY_EMAIL_TO, DAVID_CITE_NOTIFY_EMAIL_FROM, and DAVID_CITE_NOTIFY_EMAIL_SMTP_HOST." >&2
    exit 1
  fi
fi

echo "Rebuilding retrieval index with DAVID_CITE_PUBLIC_ONLY=${DEPLOY_PUBLIC_ONLY}..."
DAVID_CITE_PUBLIC_ONLY="$DEPLOY_PUBLIC_ONLY" PYTHONPATH=src "$PYTHON_BIN" -m david_cite.cli ingest --config config.yaml

if [ ! -f ".david_cite/db.sqlite3" ]; then
  echo "Missing .david_cite/db.sqlite3 after ingest." >&2
  exit 1
fi

echo "Enabling required Google APIs..."
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  --project "$PROJECT_ID"

if ! gcloud artifacts repositories describe "$ARTIFACT_REPOSITORY" \
  --location "$REGION" \
  --project "$PROJECT_ID" >/dev/null 2>&1; then
  echo "Creating Artifact Registry repository $ARTIFACT_REPOSITORY in $REGION..."
  gcloud artifacts repositories create "$ARTIFACT_REPOSITORY" \
    --repository-format docker \
    --location "$REGION" \
    --description "Docker images for david_cite Cloud Run services" \
    --project "$PROJECT_ID"
fi

IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT_ID}/${ARTIFACT_REPOSITORY}/${SERVICE_NAME}:${IMAGE_TAG}"

echo "Building container image ${IMAGE_URI} with Cloud Build..."
gcloud builds submit --tag "$IMAGE_URI" --project "$PROJECT_ID" .

echo "Deploying ${SERVICE_NAME} to Cloud Run..."
DEPLOY_ARGS=(
  --project "$PROJECT_ID"
  --region "$REGION"
  --image "$IMAGE_URI"
  --allow-unauthenticated
  --port 8000
  # Scale to zero when idle; request-based billing avoids an always-on floor.
  --min 0
  --min-instances 0
  --cpu-throttling
  --set-env-vars "OPENAI_API_KEY=${OPENAI_API_KEY}"
  --set-env-vars "OPENAI_BASE_URL=${OPENAI_BASE_URL}"
  --set-env-vars "OPENAI_MODEL=${OPENAI_MODEL}"
  --set-env-vars "DAVID_CITE_DB_PATH=.david_cite/db.sqlite3"
  --set-env-vars "DAVID_CITE_CORPUS_DIR=corpus"
  --set-env-vars "DAVID_CITE_CONFIG=config.yaml"
  --set-env-vars "DAVID_CITE_PUBLIC_ONLY=${DEPLOY_PUBLIC_ONLY}"
  --set-env-vars "DAVID_CITE_CORS_ORIGINS=${FRONTEND_ORIGIN}"
  --set-env-vars "DAVID_CITE_RATE_LIMIT_TRUST_X_FORWARDED_FOR=1"
  --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_ENABLED=${NOTIFY_EMAIL_ENABLED}"
)

if [ "$NOTIFY_EMAIL_ENABLED" = "1" ]; then
  DEPLOY_ARGS+=(
    --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_TO=${DAVID_CITE_NOTIFY_EMAIL_TO}"
    --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_FROM=${DAVID_CITE_NOTIFY_EMAIL_FROM}"
    --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_SMTP_HOST=${DAVID_CITE_NOTIFY_EMAIL_SMTP_HOST}"
    --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_SMTP_PORT=${DAVID_CITE_NOTIFY_EMAIL_SMTP_PORT:-587}"
    --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_SMTP_USERNAME=${DAVID_CITE_NOTIFY_EMAIL_SMTP_USERNAME:-}"
    --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_SMTP_PASSWORD=${DAVID_CITE_NOTIFY_EMAIL_SMTP_PASSWORD:-}"
    --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_SMTP_STARTTLS=${DAVID_CITE_NOTIFY_EMAIL_SMTP_STARTTLS:-1}"
    --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_SMTP_SSL=${DAVID_CITE_NOTIFY_EMAIL_SMTP_SSL:-0}"
    --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_CONNECT_TIMEOUT_SECONDS=${DAVID_CITE_NOTIFY_EMAIL_CONNECT_TIMEOUT_SECONDS:-20}"
    --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_DEDUPE_WINDOW_SECONDS=${DAVID_CITE_NOTIFY_EMAIL_DEDUPE_WINDOW_SECONDS:-900}"
    --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_MAX_PER_HOUR=${DAVID_CITE_NOTIFY_EMAIL_MAX_PER_HOUR:-10}"
    --set-env-vars "DAVID_CITE_NOTIFY_EMAIL_SUBJECT_PREFIX=${DAVID_CITE_NOTIFY_EMAIL_SUBJECT_PREFIX:-[DAVID]}"
  )
fi

gcloud run deploy "$SERVICE_NAME" \
  "${DEPLOY_ARGS[@]}"

SERVICE_URL="$(gcloud run services describe "$SERVICE_NAME" \
  --project "$PROJECT_ID" \
  --region "$REGION" \
  --format='value(status.url)')"

echo
echo "Cloud Run service URL: ${SERVICE_URL}"
echo "Next step: deploy the Cloudflare frontend with NEXT_PUBLIC_API_ORIGIN=${SERVICE_URL}"
