# TinkerFlow

Self-hosted automation for homelabs and MSPs. Point it at any app with an OpenAPI or Swagger spec and every operation becomes a step you can wire into workflows, run on a schedule, start from a webhook or a form, and run inside a customer's network.

## What it does

- **Apps from their API spec.** Install from the built-in app store (70+ self-hosted apps and curated packs such as Home Assistant, ntfy and Healthchecks), upload a spec file, or let TinkerFlow find the spec on your server. Credentials are encrypted at rest.
- **A visual workflow editor.** Drag apps and steps onto a canvas, link them on success, failure or either, add conditions, loops, switches, code, approvals, email and notifications. Test a single step, pin sample data, and switch to Debug to see any past run painted on the canvas.
- **Triggers.** Manual, schedule, webhook (with HMAC verification), form, polling an app for changes, email (IMAP), and "when another workflow fails".
- **Forms and portals.** Publish a form that starts a workflow, and group forms into a branded portal for a customer.
- **Tenants for MSPs.** Run a workflow once per customer with that customer's credentials and variables. Staff can be limited to their customers.
- **Workers where the apps are.** Run a worker inside a customer's network and send their workflows to it with worker pools.
- **Security built in.** Sandboxed code steps, secrets masked everywhere, two-factor sign-in, LDAP and OIDC, scoped API tokens, an audit log, and secrets from Vault, Infisical or Bitwarden. See [Security](#security).

## Quick start (Docker)

```bash
git clone <this repository> tinkerflow && cd tinkerflow
cat > .env <<EOF
AUTH_SECRET=$(openssl rand -base64 32)
CREDENTIALS_KEY=$(openssl rand -base64 32)
AUTH_URL=http://localhost:3000
EOF
docker compose up --build -d
```

Open http://localhost:3000 and sign in. The first account to sign in becomes the admin. Compose starts Postgres, the web app on port 3000 and a worker; both apply database migrations when they start.

Keep `CREDENTIALS_KEY` safe. It encrypts every saved credential, and losing it makes them unreadable. Compose falls back to development-only keys when these aren't set, so always set them for anything you keep.

## Run locally

Needs Node 22 or newer and Docker for Postgres.

```bash
docker compose up postgres -d
cp .env.example .env
# Put a real AUTH_SECRET and CREDENTIALS_KEY in .env (openssl rand -base64 32)
npm install
npm run db:migrate
npm run dev
npm run worker
```

Open http://localhost:3000. The worker has to be running or queued runs stay queued. `npm test` runs the tests and `npm run lint` the linter.

`CREDENTIALS_KEY` is `openssl rand -base64 32`. It encrypts integration secrets. Losing it makes saved credentials unreadable.

To rotate it, set `CREDENTIALS_KEY_PREVIOUS` to the old key and `CREDENTIALS_KEY` to a new one, then run `npm run keys:rotate`. It re-encrypts every credential and secret variable in one transaction. While both are set, the app reads values under either key. Remove `CREDENTIALS_KEY_PREVIOUS` once every process has restarted.

## Workers and pools

A worker with no `WORKER_LABELS` runs workflows whose pool is blank. Set `WORKER_LABELS=acme` on a worker inside a customer's network, and set that workflow's worker pool to `acme`. `WORKER_LABELS=*` takes every pool. A step can name a pool as well. The worker that claims the run has to have every pool the workflow and its steps name, because a run stays on one worker.

## Configuration

Everything is set with environment variables; `.env.example` lists them all with comments. The ones you'll reach for:

| Variable | What it does |
|---|---|
| `DATABASE_URL` | Postgres connection string. |
| `AUTH_SECRET` | Signs sessions. `openssl rand -base64 32`. |
| `AUTH_URL` | The public address people use, for sign-in callbacks and links. |
| `CREDENTIALS_KEY` | Encrypts saved credentials. 32 bytes, base64. |
| `AUTH_OIDC_*`, `LDAP_*` | Single sign-on and directory sign-in. Can also be set in Settings → Authentication. |
| `ANTHROPIC_API_KEY`, `AI_MODEL` | For AI steps and naming an app's actions with AI. |
| `WORKER_LABELS` | Which worker pools this worker serves. |
| `PYTHON_SANDBOX_UID` | Turns on Python code steps, run as this unprivileged user. |
| `TRUST_PROXY_HOPS` | Reverse proxies in front of TinkerFlow, for rate limiting by client IP. Default 1. |
| `TINKERFLOW_BREAK_GLASS` | `1` lets local admins sign in with a password when SSO is required and broken. |

## Security

- **Two-factor sign-in** for local accounts from Settings → Account, with 10 single-use recovery codes. Admins can require it, and can reset it for a user under Users.
- **Sign-in policy** (Settings → Authentication): turn off local passwords for everyone, admins included. If SSO breaks, start the web process with `TINKERFLOW_BREAK_GLASS=1` to let local admins back in.
- **Lockout and rate limits**: 10 failed sign-ins for one name in 15 minutes lock it for the rest of that window. Webhooks, form links and portals allow 60 requests a minute per link and client IP, then answer 429. The client IP is read from `X-Forwarded-For` as written by your reverse proxy: set `TRUST_PROXY_HOPS` to the number of proxies in front of TinkerFlow (default 1).
- **API tokens** are read only, read and run, or full, can be limited to one tenant, and can expire. A token tied to a tenant only sees and starts that tenant's runs.
- **Tenant scoping**: a user who isn't an admin and belongs to tenants only sees those tenants' runs, credentials and variables. Users in no tenant see everything, so a single-person install works as before.
- **Approvals** can require a signed-in approver who isn't the person who started the run (Settings → Authentication).
- **Audit log** records credential use per run, and exports as CSV or JSON.
- **Secrets** are masked in every stored step output, not only HTTP requests. See Code steps, key rotation and secret references below.
- Pages send a Content-Security-Policy with a per-request nonce, plus `nosniff`, a referrer policy and a permissions policy.

## Sign-in

Local email and password, optional OIDC (`AUTH_OIDC_*`), and optional LDAP (`LDAP_*`, see `.env.example`). LDAP binds with the service account, finds exactly one user with the filter, then binds as that user to check the password.

## Workflows

Steps sit on a canvas and are joined by links. A link fires when its source step succeeds, fails, or either, and can carry a condition such as `{{steps.get.json.state}}` equals `open`. Each step runs at most once per run. A failed step with no failure link fails the run. Workflows saved before links existed run as a straight line.

## Code steps

JavaScript Code steps run in QuickJS compiled to WebAssembly, with 1 second of CPU and 32MB of memory. Only JSON goes in and out, so the code can't reach the worker, its environment or the network.

Python Code steps are off unless `PYTHON_SANDBOX_UID` is set. They then run `python3` as that user (and `PYTHON_SANDBOX_GID`), so they can't read the worker's environment, with 256MB of memory, 5 seconds of CPU, and no new processes or files. The worker has to run as root to switch users; `65534` (nobody) works. Python still has the worker's network, so it can reach anything the worker can: your database, a `bw serve` on localhost, other services on the LAN. Only turn it on where every editor is trusted that far, or run the worker in its own network namespace.

## Secrets from Vault, Infisical or Bitwarden

Any variable or credential field can hold a reference instead of the value: `vault://secret/app#password` (Vault KV v2), `infisical://project/env/path#KEY`, or `bw://item-id#password` (Bitwarden or Vaultwarden through `bw serve`, including custom fields by name). The worker fetches them when a run starts and masks them like any other secret. Set `VAULT_ADDR` and `VAULT_TOKEN`, `INFISICAL_TOKEN` (and `INFISICAL_URL` for a self-hosted instance), or `BW_SERVE_URL` on the worker. A reference that can't be read fails the run and names the reference.

## App credentials

None, API key, HTTP basic, bearer, OAuth client credentials, or OAuth sign-in (authorization code with PKCE). For OAuth sign-in, register `AUTH_URL/api/oauth/callback` with the provider, save the credential, then press Connect. The worker refreshes tokens near expiry and saves the new ones.

## Data between runs

A Store step gets, sets, or deletes a key. The key is kept per tenant when the run is for a tenant, and globally otherwise. A later step reads `{{steps.save.json.value}}`. Use it for tickets already handled, dedupe, and cursors.

## Tenant variables

A tenant can name a parent. The parent's variables apply first. The child overrides the same name. Workspace variables sit underneath both.

## Forms

A form field can be a dropdown. List choices one per line (`value|Label`), or point the field at a GET action. Label and value paths read each item and default to `name` and `id`.

## Not in this version yet

Git sync between environments, a Helm chart, GraphQL and Postman import, importing n8n or Shuffle workflows, a community pack format, and an AI agent step. The [roadmap](docs/ROADMAP.md) has the full list.

## License

TinkerFlow is free software under the [GNU Affero General Public License v3.0](LICENSE) or later. If you run a modified version as a service for others, you must offer them its source.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
