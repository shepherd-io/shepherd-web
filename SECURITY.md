# Security Policy

`shepherd-web` is a static browser shell. The Shepherd core serves it, authenticates users, and owns the API; this repository owns the browser-side rendering and panel host.

## Reporting a vulnerability

**Do not open a public issue for a security vulnerability.** Report privately through GitHub Security Advisories:

<https://github.com/shepherd-io/shepherd-web/security/advisories/new>

Please include:

- A concise description and severity estimate.
- The affected shell version (`shell.json`) and core version or commit.
- Browser and operating system.
- A minimal reproduction, including the relevant HTML, message content, or panel URL.
- Whether the issue crosses one of the boundaries below.

We will acknowledge the report, investigate it, and agree on a disclosure timeline with the reporter. We do not currently operate a bug bounty program.

## Security boundaries

The following are in scope:

1. **Message rendering** — script injection or HTML injection through the Markdown renderer, message content, or conversation metadata.
2. **Panel isolation** — escaping the right-hand iframe boundary, navigating the parent shell, or reading data from another origin.
3. **Session UI** — exposing another user's session, history, or credentials through the login page or account menu.
4. **Browser storage** — leakage of avatars, appearance settings, or other shell-managed values across accounts or origins.
5. **Asset loading** — loading executable content from an untrusted path, or breaking the relative-path contract in a way that enables substitution.

## Out of scope

- Vulnerabilities in the Shepherd core, its API, authentication, or gateway. Report those through the [Shepherd security policy](https://github.com/shepherd-io/shepherd-flow/security/policy).
- Browser extensions, developer tools, or a compromised local machine.
- Clickjacking or framing policy on an operator's deployment unless the shell itself introduces the weakness.
- Denial of service through the static assets or a browser rendering a very large conversation.

## Disclosure

Please give us a reasonable window to fix the issue before public disclosure. We will credit reporters in release notes unless anonymity is requested.
