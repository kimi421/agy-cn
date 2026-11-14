"""Reject local artifacts and credential patterns in published source files."""
import argparse
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FORBIDDEN = {".asar", ".exe", ".dll", ".png", ".jpg", ".jpeg", ".webp", ".zip", ".log", ".bak"}
PRIVATE_NAMES = {"install-state.json", "live-verification.json", "translation-audit.json", "ui_main.original.js", "zh_cn_ui_main.js", "customScheme.original.js", "customScheme.patched.js"}
PATTERNS = [
    re.compile(r"(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})"),
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
    re.compile(r"[A-Za-z]:[\\/](?:Users|Documents and Settings)[\\/][^\s\"']+", re.I),
]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tracked", action="store_true")
    args = parser.parse_args()
    command = ["git", "ls-files", "-z"] if args.tracked else ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"]
    files = [Path(name) for name in subprocess.check_output(command, cwd=ROOT).decode("utf-8").split("\0") if name]
    errors = []
    for relative in files:
        if (relative.suffix.lower() in FORBIDDEN or relative.name in PRIVATE_NAMES or
                any(part in {"releases", "dist", "__pycache__", "local-2.32.1"} for part in relative.parts) or relative.name.startswith(".env")):
            errors.append(f"Local artifact: {relative}")
            continue
        data = (ROOT / relative).read_bytes()
        if b"\0" in data:
            errors.append(f"Unexpected binary: {relative}")
            continue
        content = data.decode("utf-8-sig")
        if any(pattern.search(content) for pattern in PATTERNS):
            errors.append(f"Possible credential or personal path: {relative}")
    if errors:
        raise SystemExit("\n".join(errors))
    print(f"PASS: {len(files)} source files checked; no local application artifacts or credential patterns.")


if __name__ == "__main__":
    main()
