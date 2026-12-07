# Changelog

All notable changes to the Shepherd Web shell are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Conversation list, message stream, and right-hand panel host.
- SSE-based live updates and a small escaping Markdown renderer.
- Login page, account menu, search, and mobile two-level layout.
- Light, dark, system-follow, and time-based appearance modes.
- Contract checks through `shell.json` and a relative-path asset layout.

### Security

- Message rendering escapes untrusted content before adding tags.
- Panel content is isolated in an iframe.

## [0.1.0] - 2026-12-07

- Initial public release.
