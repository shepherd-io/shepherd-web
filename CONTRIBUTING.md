# Contributing to Shepherd Web

The static shell for Shepherd: conversation list, message stream, right-hand panel slot, login page and mobile two-level layout. It is plain HTML/CSS/JS; it never imports the kernel and talks to it only over HTTP/SSE.

This guide covers the development workflow, commit contract and review bar.
Read [AGENTS.md](AGENTS.md) first for the repository map.

## Before you start

- Search existing issues before opening a new one.
- Keep changes focused: one problem, one PR.
- Security and data-loss fixes come first; documentation is welcome.

## Development setup

```bash
# No build step and no dependencies. Serve the directory through the kernel:
WEB_UI_DIR=$PWD python -m shepherd.plugins.platforms.web.runner --port 8800
# Optional syntax check when Node is available:
node --check ui/app.js
node --check ui/md.js
```

Tests: manual browser check + `node --check` on changed JS.

## Commit messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat(scope): ...` — new capability, **must** reference a public issue
- `fix(scope): ...` — bug fix
- `refactor(scope): ...` — no behavior change
- `docs(scope): ...` / `chore(scope): ...` — documentation and housekeeping
- `perf` / `test` / `style` / `build` / `revert` are also accepted

Rules:

- Subject: imperative, English, at most 100 characters.
- Body: wrap at 72 characters; use `git commit -F <file>` for multi-line
  messages instead of a multi-line `-m`.
- `feat` needs `Refs #N`, `Closes #N` or `Fixes #N`; public issue numbers only.
- Never put internal task / card / story ids, internal agent names, private
  project names, real platform IDs, host absolute paths, or credentials in a
  message, file, test fixture or doc.
- One commit, one scope. If a change spans modules, split it or name every
  module in the subject.
- Author and committer must be the same human account; machine defaults are
  rejected.
- Do not rewrite published history. `main` is append-only; fix published
  mistakes with a new commit.

## Preflight

[`scripts/dev-preflight.sh`](scripts/dev-preflight.sh) is the single gate for
humans and agents:

```bash
bash scripts/dev-preflight.sh start
bash scripts/dev-preflight.sh commit
bash scripts/dev-preflight.sh push
bash scripts/dev-preflight.sh check-message --message /tmp/msg.txt
```

Exit codes: `0` pass, `1` rule violation, `2` usage / environment error /
empty scan. An empty scan is not a pass.

The scanner has a generic layer in the repository and an optional private
layer for each contributor's machine. Never commit a private word list.

## Pull requests

1. Branch from `main` and keep the PR to one concern.
2. Run the tests and the preflight gate.
3. Fill in [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md).
4. Reference the public issue.
5. Wait for CI: preflight, history check and the repository's test workflow.
6. Do not force-push `main`; do not rewrite shared history.
7. Automated workspaces commit locally; a human maintainer performs the push.

Aim for a reviewable size: above roughly 800 changed lines (or 500 for complex
logic), split the work into smaller PRs.

## License

By contributing, you agree that your contributions are licensed under the
repository's [LICENSE](LICENSE).
