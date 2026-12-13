.PHONY: dev dev-localhost build serve test

PYTHON := $(shell if [ -x .venv/bin/python ]; then echo .venv/bin/python; else echo python3; fi)

dev:
	./scripts/dev.sh

dev-localhost:
	./scripts/dev_localhost.sh

build:
	./scripts/build_web.sh

serve:
	PYTHONPATH=src $(PYTHON) -m david_cite.cli serve-web --config config.yaml --host 0.0.0.0 --port 8000

test:
	PYTHONPATH=src $(PYTHON) -m pytest -q
