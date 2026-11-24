# Security

## Reporting a vulnerability

Report security problems privately through GitHub:
**Security → Report a vulnerability** in this repo
(<https://github.com/reuteras/learn-thai/security/advisories/new>).
Don't open a public issue for them.

I'll answer within a week. This is a hobby project with one maintainer,
so there is no bug bounty.

## Scope

Only the latest version on `main` (what <https://reuteras.github.io/learn-thai/>
serves) is supported.

Relevant reports include script injection (XSS), ways around the
Content-Security-Policy in `index.html`, and data leaving the browser in
ways the README doesn't describe. The translation service (MyMemory) and the
browser's speech recognition are third parties; report problems in them to
their owners.
