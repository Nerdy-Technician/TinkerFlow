# Security policy

TinkerFlow stores credentials for other systems and runs code on your hardware, so security reports are taken seriously.

## Reporting a vulnerability

Please don't open a public issue. Use GitHub's private vulnerability reporting on this repository (Security → Report a vulnerability). Include what you found, how to reproduce it, and the version or commit.

You'll get an acknowledgement within a few days. Fixes are released as soon as they're ready, and reporters are credited unless they'd rather not be.

## Supported versions

Only the latest release and the main branch get security fixes.

## Hardening notes

The [Security section of the README](README.md#security) describes the built-in protections. When you deploy:

- Set strong `AUTH_SECRET` and `CREDENTIALS_KEY` values and keep them out of version control.
- Put TinkerFlow behind HTTPS, and set `TRUST_PROXY_HOPS` to match your proxies.
- Leave Python code steps off unless every editor is trusted with the worker's network access.
