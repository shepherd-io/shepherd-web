# shepherd-web

**English | [中文](README.zh-CN.md)**

The default Web shell for Shepherd. It provides a conversation list, a message stream, and a panel slot for vertical UI, plus a login page and a mobile two-level layout.

This repository contains **static UI assets only**. It does not contain a server, a vertical, or platform-adapter code.

## What it is

- **Static shell** — plain HTML, CSS, and JavaScript. The core serves it; there is no second service to deploy.
- **HTTP/SSE client** — it talks to the core over HTTP and Server-Sent Events, and never imports core Python code.
- **Panel host** — verticals provide only a panel, which the shell loads in the right-hand iframe.
- **Theme-aware** — follows the system, time of day, or an explicit light/dark choice.

## What it is not

- Not a standalone web application: it needs the Shepherd Web runner.
- Not a place for vertical business logic: put that in the vertical's panel.
- Not a game bundle: it contains no games and no game-specific code.

## Quick start

From a Shepherd checkout, point the Web runner at this directory:

```bash
WEB_UI_DIR=/srv/shepherd-web \
  python -m shepherd.plugins.platforms.web.runner --port 8800
```

Or pass the directory explicitly:

```bash
python -m shepherd.plugins.platforms.web.runner --port 8800 --ui-dir /srv/shepherd-web
```

Then open `http://localhost:8800`. The runner reads `shell.json` at startup:

- If `api_version` matches the core, this shell is used.
- If the version does not match, the file is missing, or the path is wrong, the core falls back to its built-in shell and reports the reason in the log and `GET /api/ui`.

```bash
curl -s localhost:8800/api/ui
```

## Layout

```
shell.json            shell contract: api_version and required endpoints
ui/
  index.html          top bar, conversation list, thread, right-hand iframe
  app.js              tabs, conversation, SSE, search, account menu, mobile layout
  md.js               small Markdown renderer (escape first, then add tags)
  base.css            layout and design tokens
  theme.css           light and dark palettes
  theme.js            applies the saved theme before CSS paints
  login.html          login page
  login.css
  login.js
  panel_default.html  fallback panel when no vertical is installed
```

## Contract

`shell.json` is the single source of truth for the shell's integration surface:

- `api_version` identifies the contract version.
- `endpoints` lists the core routes the shell calls.
- `ui` points at the asset directory.

Change `shell.json` first when an endpoint changes, then update both sides. Increment `api_version` when an existing endpoint is removed, renamed, or changes meaning; additive fields do not require a version bump.

## Development notes

- Keep asset paths relative (`ui/...`, `panel/...`) so the shell works at `/` and under a subpath such as `/app/`.
- The right-hand slot is always `<iframe id="panel">`; verticals replace its content, not the shell.
- Verticals have their own palettes and do not automatically follow the shell theme yet.
- CSS and JavaScript URLs in `index.html` carry `?v=N`. Bump the matching version after changing `base.css`, `theme.css`, `app.js`, or `md.js`; otherwise browsers, especially iOS Safari, may keep serving stale files.
- On mobile, the layout is two levels (list or conversation), not a compressed three-column view.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Run the shared pre-push scanner before pushing:

```bash
bash scripts/prepush-redline-check.sh . origin/main
```

Private terms belong outside the repository; point `REDLINE_PRIVATE_PATTERNS` at them. Do not commit credentials, platform IDs, or absolute home paths.

Report vulnerabilities privately through the [security policy](SECURITY.md), never in a public issue.

## License

[MIT](LICENSE)
