"""Fail closed if staged repository files contain local private data."""
import hashlib
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def main():
    paths = git("ls-files", "-z").decode().split("\0")
    private_hashes = set()
    for folder in ("corpus", "site_uploads"):
        for path in (ROOT / folder).rglob("*"):
            if path.is_file() and path.stat().st_size > 100:
                private_hashes.add(hashlib.sha256(path.read_bytes()).digest())
    secrets = []
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            key, sep, value = line.partition("=")
            if sep and re.search(r"KEY|TOKEN|PASSWORD|SECRET", key, re.I):
                value = value.strip().strip("\"'")
                if len(value) >= 12:
                    secrets.append(value.encode())
    blocked_parts = {"corpus", "site_uploads", ".david_cite", ".gcloud",
                     ".venv", "node_modules", ".next", ".wrangler", ".npm-cache", "tmp"}
    failures = []
    patterns = [rb"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----",
                rb"\bsk-(?:proj-)?[A-Za-z0-9_-]{35,}",
                rb"\bgh[pousr]_[A-Za-z0-9]{30,}",
                rb"\bgithub_pat_[A-Za-z0-9_]{35,}"]
    for name in filter(None, paths):
        path = pathlib.PurePosixPath(name)
        if (blocked_parts.intersection(path.parts)
                or (path.name.startswith(".env") and path.name != ".env.example")
                or path.suffix in {".sqlite", ".sqlite3", ".db", ".pem", ".key"}):
            failures.append(name + ": private path")
            continue
        data = git("show", ":" + name)
        if hashlib.sha256(data).digest() in private_hashes:
            failures.append(name + ": copy of a private source")
        if any(secret in data for secret in secrets) or any(re.search(p, data) for p in patterns):
            failures.append(name + ": possible credential")
    if failures:
        print("Privacy check FAILED:\n" + "\n".join(failures))
        return 1
    print("Privacy check passed: no private corpus, databases, or detected credentials in staged files.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
