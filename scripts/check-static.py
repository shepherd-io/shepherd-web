#!/usr/bin/env python3
"""Validate the static shell contract and local asset references.

This repository has no build step, so the checks are intentionally small:
- shell.json exists and has the fields the core relies on;
- the UI directory and the entry assets exist;
- every local src/href in the HTML resolves to a file in the repository.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
SHELL = ROOT / "shell.json"
UI = ROOT / "ui"

REQUIRED_SHELL_KEYS = ("api_version", "name", "version", "ui", "endpoints")
REQUIRED_ASSETS = (
    "index.html",
    "login.html",
    "panel_default.html",
    "app.js",
    "approval-card.js",
    "md.js",
    "theme.js",
    "base.css",
    "theme.css",
    "login.js",
    "login.css",
)
REF_RE = re.compile(r'(?:src|href)="([^"]+)"')


def fail(message: str) -> None:
    print(f"FAIL: {message}", file=sys.stderr)
    raise SystemExit(1)


def main() -> int:
    try:
        shell = json.loads(SHELL.read_text(encoding="utf-8"))
    except FileNotFoundError:
        fail("shell.json is missing")
    except json.JSONDecodeError as exc:
        fail(f"shell.json is not valid JSON: {exc}")

    for key in REQUIRED_SHELL_KEYS:
        if key not in shell:
            fail(f"shell.json is missing {key!r}")
    if not isinstance(shell["api_version"], int) or shell["api_version"] < 1:
        fail("shell.json api_version must be a positive integer")
    if not isinstance(shell["endpoints"], list) or not shell["endpoints"]:
        fail("shell.json endpoints must be a non-empty list")
    if not UI.is_dir():
        fail("ui/ directory is missing")

    for name in REQUIRED_ASSETS:
        if not (UI / name).is_file():
            fail(f"ui/{name} is missing")

    checked = 0
    for html in sorted(UI.glob("*.html")):
        for raw in REF_RE.findall(html.read_text(encoding="utf-8")):
            value = raw.strip()
            if not value or value.startswith(("#", "data:", "mailto:", "javascript:")):
                continue
            parsed = urlsplit(value)
            if parsed.scheme in {"http", "https"} or parsed.netloc:
                continue
            path = parsed.path
            if path.startswith("panel/"):
                # Served by the core's panel route, not a file in this repository.
                continue
            if path.startswith("/"):
                # The core owns routes such as /panel/default.html; only verify
                # paths that map directly into this repository's ui/ directory.
                if not path.startswith("/ui/"):
                    continue
                target = ROOT / path.lstrip("/")
            elif path.startswith("ui/"):
                target = ROOT / path
            elif path.startswith("../ui/"):
                target = ROOT / path[3:]
            else:
                target = (html.parent / path).resolve()
                try:
                    target.relative_to(ROOT)
                except ValueError:
                    fail(f"{html.name}: path escapes the repository: {value}")
            if not target.is_file():
                fail(f"{html.name}: missing local asset {value} ({target.relative_to(ROOT)})")
            checked += 1

    print(f"OK: shell.json, {len(REQUIRED_ASSETS)} required assets, and {checked} local references")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
