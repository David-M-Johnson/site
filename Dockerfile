# syntax=docker/dockerfile:1

FROM node:20-bookworm AS web-build
WORKDIR /app/apps/web
COPY apps/web/package.json ./
RUN npm install
COPY corpus /app/corpus
COPY apps/web ./
RUN npm run build

FROM python:3.11-slim AS runtime
WORKDIR /app
ENV PYTHONUNBUFFERED=1

COPY pyproject.toml README.md config.yaml ./
COPY src ./src
COPY corpus ./corpus
COPY scripts/start_web.sh ./scripts/start_web.sh
RUN mkdir -p .david_cite && chmod +x ./scripts/start_web.sh
COPY .david_cite/db.sqlite3 ./.david_cite/db.sqlite3
RUN pip install --no-cache-dir .

COPY --from=web-build /app/apps/web/out ./apps/web/out

EXPOSE 8000
CMD ["./scripts/start_web.sh"]
