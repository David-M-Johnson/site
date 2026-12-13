"""Serve helpers for Chainlit UI."""

from __future__ import annotations

import importlib.util
import os
import subprocess
import sys
from pathlib import Path


def run_chainlit(config_path: str, host: str, port: int) -> int:
    if importlib.util.find_spec("chainlit") is None:
        raise RuntimeError("Chainlit is not installed. Install with: pip install chainlit")

    app_file = Path(__file__).with_name("chainlit_app.py")
    env = dict(os.environ)
    env["DAVID_CITE_CONFIG"] = config_path

    command = [
        sys.executable,
        "-m",
        "chainlit",
        "run",
        str(app_file),
        "-h",
        host,
        "-p",
        str(port),
    ]
    process = subprocess.run(command, check=False, env=env)
    return process.returncode

