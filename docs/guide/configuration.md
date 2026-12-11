# Configuration

TinkerFlow is configured with environment variables. With Docker Compose, put them in `.env` next to `docker-compose.yml`. [`.env.example`](https://github.com/Nerdy-Technician/TinkerFlow/blob/master/.env.example) lists every one with a comment.

Sign-in connections can also be set in **Settings → Authentication**. Values in the environment win.

## Required

| Variable | What it does |
|---|---|
| `AUTH_SECRET` | Signs sessions. Generate with `openssl rand -base64 32`. |
| `CREDENTIALS_KEY` | Encrypts saved credentials. 32 bytes, base64: `openssl rand -base64 32`. |
| `AUTH_URL` | The public address people use, for sign-in callbacks and links. |
| `DATABASE_URL` | Postgres connection string. Compose sets it for you. |

## Optional

| Variable | What it does |
|---|---|
| `POSTGRES_PASSWORD` | Database password used by Compose. Default `tinkerflow`. |
| `TINKERFLOW_PORT` | Port the web app is published on. Default `3000`. |
| `TINKERFLOW_IMAGE` | Image to run. Default `ghcr.io/nerdy-technician/tinkerflow:latest`. |
| `AUTH_OIDC_ISSUER`, `AUTH_OIDC_CLIENT_ID`, `AUTH_OIDC_CLIENT_SECRET` | OpenID Connect single sign-on. All three must be set. |
| `LDAP_URL`, `LDAP_SEARCH_BASE`, `LDAP_BIND_DN`, `LDAP_BIND_PASSWORD`, `LDAP_USER_FILTER` | LDAP / Active Directory sign-in. On when `LDAP_URL` and `LDAP_SEARCH_BASE` are set. |
| `ANTHROPIC_API_KEY`, `AI_MODEL` | AI steps, and naming an app's actions automatically. |
| `WORKER_LABELS` | Worker pools this worker serves (see below). |
| `PYTHON_SANDBOX_UID`, `PYTHON_SANDBOX_GID` | Turn on Python code steps, run as this unprivileged user. See [Security](./security#code-steps). |
| `VAULT_ADDR`, `VAULT_TOKEN`, `INFISICAL_URL`, `INFISICAL_TOKEN`, `BW_SERVE_URL` | External secret stores. See [Security](./security#secrets-from-vault-infisical-or-bitwarden). |
| `TRUST_PROXY_HOPS` | Reverse proxies in front of TinkerFlow, for rate limiting by client IP. Default `1`. |
| `SETUP_TOKEN` | Required to create the first admin account in the first-run wizard. Unused once an admin exists. |
| `TINKERFLOW_BREAK_GLASS` | `1` lets local admins sign in with a password when SSO is required and broken. |
| `CREDENTIALS_KEY_PREVIOUS` | Only while rotating the key (see below). |
| `METRICS_TOKEN` | Requires `Authorization: Bearer <token>` on `/metrics`. See [Monitoring](./monitoring). |

## Workers and pools

A worker with no `WORKER_LABELS` runs workflows whose pool is blank. To run a customer's workflows inside their network:

1. Run a worker there with `WORKER_LABELS=acme` and a `DATABASE_URL` that reaches your Postgres.
2. Set the workflow's worker pool to `acme` (the "Runs on" chip in the editor).

`WORKER_LABELS=*` takes every pool. A step can name a pool too. The worker that claims a run needs every pool the workflow and its steps name, because a run stays on one worker.

## Migrations

The `migrate` service, the web app and the worker all apply database migrations when they start, so upgrading doesn't need a manual step. `npm run db:migrate` does the same on demand.

## Rotating the credentials key

1. Set `CREDENTIALS_KEY_PREVIOUS` to the current key and `CREDENTIALS_KEY` to a new one.
2. Run `npm run keys:rotate` (with Docker: `docker compose run --rm worker npm run keys:rotate`). It re-encrypts every credential, secret variable and two-factor secret in one transaction.
3. Restart everything, then remove `CREDENTIALS_KEY_PREVIOUS`.

While both are set, TinkerFlow reads values under either key.
