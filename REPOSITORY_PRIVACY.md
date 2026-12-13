# Repository privacy

This repository contains the application source and intentionally public website
assets. It does **not** contain the chatbot's Markdown corpus, original corpus
uploads, retrieval database/embeddings, credentials, or generated site bundles.

- Keep `corpus/`, `site_uploads/`, `.david_cite/`, and `.env` local and private.
- `.gitignore` excludes those paths, local caches, and build output.
- Do not force-add ignored files. Never commit a Cloud Run configuration export:
  it can contain environment secrets.
- Public images, essays, reports, and the C.V. already served under
  `apps/web/public/` are intentionally included; these are public website assets,
  not the private corpus directory.
- Two public Brownian-motion assets that are exact copies of corpus originals
  are also excluded from Git. Restore those locally with the private content.
- A fresh clone needs the private corpus restored locally before building the
  complete production site or ingesting/deploying the chatbot. Obtain that data
  privately; do not add it to the repository to fix a missing-content build.
- Production remains on Cloudflare (frontend) and Cloud Run (chat API). Updating
  this repository does not itself redeploy either service.

Run `python3 scripts/check_repository_privacy.py` before committing or pushing.
Enable the included pre-commit check in a new clone with
`git config core.hooksPath .githooks`.
This checks the Git index for private paths, database files, corpus copies,
recognizable credential formats, and secret values from the local `.env` file.
It does not replace a human review of new files.
