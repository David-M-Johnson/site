#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://localhost:8000}"

echo "SSE smoke test against: ${BASE_URL}"
echo
echo "1) Stream test endpoint (should trickle tokens over ~2s):"
curl -N "${BASE_URL}/api/stream_test"
echo
echo
echo "2) Chat stream endpoint (should emit token events progressively):"
curl -N \
  -H "Content-Type: application/json" \
  -H "Accept: text/event-stream" \
  -d '{"message":"what is your name?"}' \
  "${BASE_URL}/api/chat/stream"
echo
echo
echo "If output appears all at once, streaming is not working."
