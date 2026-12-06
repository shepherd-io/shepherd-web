# Shepherd Web — Agent Instructions

The static shell for Shepherd: conversation list, message stream, right-hand panel slot, login page and mobile two-level layout. It is plain HTML/CSS/JS; it never imports the kernel and talks to it only over HTTP/SSE.

Read [CONTRIBUTING.md](CONTRIBUTING.md) before changing code. That file is the
contract; this file is the map.

## Repository map

```
shell.json                shell contract: api_version + endpoints
ui/index.html             shell layout
ui/app.js                 tabs, conversation, SSE, search, account menu
ui/md.js                  minimal Markdown renderer
ui/base.css               layout and design tokens
ui/theme.css              light/dark palettes
ui/login.*                login page
ui/panel_default.html     fallback right-hand panel
scripts/                  install-git-hooks, redline scanner
```

## Commands

```bash
# No build step and no dependencies. Serve the directory through the kernel:
WEB_UI_DIR=$PWD python -m shepherd.plugins.platforms.web.runner --port 8800
# Optional syntax check when Node is available:
node --check ui/app.js
node --check ui/md.js
```

The preflight gate is the same contract for humans and coding agents:

```bash
bash scripts/dev-preflight.sh start     # checkout sanity + read order
bash scripts/dev-preflight.sh commit    # staged diff + optional message file
bash scripts/dev-preflight.sh push      # unpushed commits: messages + redline
```

## Public-history rules

- Use [Conventional Commits](https://www.conventionalcommits.org/) for every commit.
- `feat` must reference a public GitHub issue (`Refs #N`, `Closes #N` or `Fixes #N`).
- Never put internal task / card / story ids, internal agent names, private
  project names, real platform IDs, host absolute paths, or credentials in a
  commit, a file, a test fixture or a doc.
- Keep the mapping between internal work items and public issues outside the
  repository.
- Author and committer must be the same human account; do not use a machine
  default identity.
- Write commit subjects in English. User-facing strings may be bilingual.
- One commit, one scope; split a cross-module change or name every module in
  the subject.

## Boundaries

This repo is a contract surface: update `shell.json` before changing an endpoint, and bump the `?v=N` cache-busting query when CSS/JS changes.

Do not force-push `main`, do not rewrite published history, and do not push
from an automated/card-scoped workspace without a human maintainer's explicit
approval.
