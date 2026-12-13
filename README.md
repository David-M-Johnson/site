# david_cite

Production-grade GPT wrapper for David's markdown notes.

- Local retrieval/indexing over `corpus/` markdown.
- OpenAI-compatible generation backend (OpenAI or compatible gateway).
- Citation-first answers with strict validation.
- Exact fallback on low confidence or invalid evidence.

Fallback (exact):

`I don't have enough in my notes to answer that confidently. If this matters, contact me at dmj68@cornell.edu.`

## Install

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -e .
```

Optional local embeddings fallback:

```bash
python3 -m pip install -e '.[local]'
```

## Environment

Required:

```bash
export OPENAI_API_KEY=...
```

Optional:

```bash
export OPENAI_BASE_URL=https://api.openai.com/v1
export OPENAI_MODEL=gpt-4o-mini
export DAVID_AI_CORPUS_DIR=corpus
export DAVID_CITE_DB_PATH=.david_cite/db.sqlite3
export DAVID_CITE_RATE_LIMIT_BURST_MAX_REQUESTS=8
export DAVID_CITE_RATE_LIMIT_BURST_WINDOW_SECONDS=60
export DAVID_CITE_RATE_LIMIT_SUSTAINED_MAX_REQUESTS=30
export DAVID_CITE_RATE_LIMIT_SUSTAINED_WINDOW_SECONDS=3600
export DAVID_CITE_RATE_LIMIT_MAX_IN_FLIGHT=2
export DAVID_CITE_RATE_LIMIT_TRUST_X_FORWARDED_FOR=0
```

`DAVID_AI_CORPUS_DIR` is used if `config.corpus_dir` does not exist.

If you want the chatbot to index only the public website corpus, set:

```bash
export DAVID_CITE_PUBLIC_ONLY=1
```

## Commands

```bash
# index markdown corpus
python3 -m david_cite.cli ingest --config config.yaml

# terminal chat
python3 -m david_cite.cli chat --config config.yaml

# terminal chat with retrieval/confidence/citation diagnostics
python3 -m david_cite.cli chat --config config.yaml --debug

# web UI (Chainlit)
python3 -m david_cite.cli serve --config config.yaml --host 127.0.0.1 --port 8000

# integrated website + API server (FastAPI + static site)
python3 -m david_cite.cli serve-web --config config.yaml --host 0.0.0.0 --port 8000

# diagnostics
python3 -m david_cite.cli doctor --config config.yaml

# evaluation harness
python3 -m david_cite.cli eval --config config.yaml

# evaluation with custom cases
python3 -m david_cite.cli eval --config config.yaml --cases .david_cite/eval/testcases.yaml
```

`david-cite` script is also available after `pip install -e .`.

## Integrated Website + API

The repo now includes:

- `apps/web/` Next.js static site (home, about, resume, now, writing, chat)
- `src/david_cite/web_api.py` FastAPI server:
  - `GET /api/health`
  - `POST /api/chat`
  - `POST /api/chat/stream` (SSE streaming)
  - static site serving from `apps/web/out` in production

### Day/Night Toggle

- The top-nav toggle switches between `☀ Day` and `☾ Night`.
- Implementation uses `body.night` + CSS variable overrides only.
- Preference persists in `localStorage` key `colorMode` (`day` or `night`).

### About Desk (V2)

- Edit object text/content in `apps/web/content/aboutDesk.ts`.
- Optional photos live in `apps/web/public/images/about-desk/` and are referenced as `/images/about-desk/<file-name>`.
- To add/remove objects:
  - update `objects` in `aboutDesk.ts`,
  - update object layout mapping in `apps/web/components/about/DeskSceneV2.tsx` (`DESK_LAYOUT`).

### Development

```bash
make dev
```

- Next dev server: http://localhost:3000
- FastAPI API: http://localhost:8000
- Streaming in dev is configured to call FastAPI directly (not Next proxy) via `NEXT_PUBLIC_API_ORIGIN`.

If you want the localhost site with chat working against the local API:

```bash
make dev-localhost
```

- Next dev server: http://127.0.0.1:3000
- FastAPI API: http://127.0.0.1:8000

### Production-like local run

```bash
make build
make serve
```

- Unified server on http://localhost:8000
- API and static site served by uvicorn/FastAPI.
- `make serve` runs `david-cite serve-web` under the hood.

## Behavior Guarantees

- Answers only from retrieved snippets.
- Non-fallback answers require valid inline citations (`[S1]`, `[S2]`, ...).
- Unknown/weak evidence triggers exact fallback sentence.
- Any non-exact "I don't know" style answer is replaced by fallback.

## Streaming Chat

- Website chat now streams model output incrementally via `POST /api/chat/stream` using Server-Sent Events.
- SSE event types:
  - `meta` (`trace_id`, model name),
  - `token` (`delta` chunks),
  - `replace` (final corrected text after validator/repair/fallback),
  - `sources` (final cited sources),
  - `done` (final text + fallback flag),
  - `error`.
- If streaming fails, the frontend falls back to `POST /api/chat` automatically.
- When a new user message is sent, the previous stream is aborted client-side.
- Dev UI shows `streaming: connected` once first token arrives and logs token timing in browser console.
- If the API returns `429`, the UI shows the backend cooldown and temporarily disables the composer until `Retry-After` expires.

Disable streaming in web UI:

```bash
export NEXT_PUBLIC_DAVID_CITE_STREAMING=0
```

Set explicit API origin (recommended in dev to avoid proxy buffering):

```bash
export NEXT_PUBLIC_API_ORIGIN=http://localhost:8000
```

If browser calls are cross-origin in dev, allow local web origins:

```bash
export DAVID_CITE_DEV_CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

For production cross-origin deployments, prefer:

```bash
export DAVID_CITE_CORS_ORIGINS=https://<your-frontend-domain>
```

### Chat Rate Limiting

- The chatbot is limited per client network identity with three guards:
  - burst limit: short-window protection against rapid-fire submits,
  - sustained limit: longer-window cap on total usage,
  - concurrent limit: prevents one client from opening multiple expensive streams at once.
- The API returns `Retry-After` plus `X-RateLimit-*` headers on both success and `429` responses.
- Defaults live in `config.yaml` under `rate_limit:` and can be overridden with environment variables from `.env.example`.
- Only enable `DAVID_CITE_RATE_LIMIT_TRUST_X_FORWARDED_FOR=1` when the app is behind a trusted reverse proxy that sets `X-Forwarded-For` or `X-Real-IP`.

### SSE Smoke Test

Use the included smoke script to isolate buffering:

```bash
./scripts/sse_smoke.sh
```

or with custom backend origin:

```bash
./scripts/sse_smoke.sh http://localhost:8000
```

This runs:
- `curl -N /api/stream_test` (known-good incremental stream),
- `curl -N /api/chat/stream` (real model stream).

If curl output appears all at once, streaming is broken server/proxy-side.
If curl streams incrementally but browser does not, the issue is frontend/proxy path.

## Debugging and Observability

- `chat --debug` prints:
  - top retrieved chunks with combined/vector/lexical scores,
  - confidence metrics and triggered rules,
  - citation validation results,
  - estimated prompt token counts and prompt content.
- Every question gets a `trace_id`.
- Per-query JSON traces are written to `.david_cite/logs/<trace_id>.json`.
- `doctor` reports:
  - embedding backend + model,
  - index embedding dimension,
  - FTS5 lexical index availability,
  - DB stats and OpenAI-compatible env resolution.

## Eval Harness

- `eval` writes `.david_cite/eval/latest.json`.
- Default suite includes identity/career/unknown style queries.
- You can override with YAML/JSON:

```yaml
cases:
  - id: college
    query: Where do you go to college?
    expected: answer
  - id: favorite_movie
    query: What is your favorite movie?
    expected: fallback
```

Each row reports answered vs fallback, citation validity, retrieval confidence metrics, and `trace_id`.

## Confidence Tuning

Use `config.yaml`:

- Retrieval:
  - `retrieval.top_k`, `retrieval.hybrid_vec_weight`, `retrieval.hybrid_lex_weight`,
  - `retrieval.short_query_lex_weight`,
  - `retrieval.pinned_sources` and `retrieval.pin_boost`.
- Adaptive confidence:
  - `answer.identity_*`, `answer.career_*`, `answer.open_personal_*`,
  - `answer.writing_summary_min_chars`,
  - `answer.general_*`.
- Safety/repair:
  - `answer.enable_citation_repair`,
  - `answer.enable_verifier` (gray-zone verifier),
  - `answer.verifier_gray_zone_margin`.

If fallback is too aggressive, inspect `chat --debug` first, then lower the relevant query-type thresholds rather than global thresholds.

## Troubleshooting

- Auth error (401): check `OPENAI_API_KEY`.
- Endpoint/model 404: check `OPENAI_BASE_URL` and `OPENAI_MODEL`.
- Context length errors: reduce `retrieval.top_k` or `prompt.context_token_budget`.
- Rebuild index: delete `.david_cite/db.sqlite3` then rerun ingest.
- Embedding dimension mismatch: run `doctor`, then re-run `ingest` with the current embedding model/backend.

## Tests

```bash
PYTHONPATH=src python3 -m pytest -q
```

Included tests cover:

- ingest idempotency,
- retrieval sanity,
- fallback on unsupported queries,
- short-query identity behavior (`what is your name?`),
- citation validator normalization/cluster handling,
- eval harness JSON output.
