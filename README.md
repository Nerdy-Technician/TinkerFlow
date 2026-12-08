# TinkerFlow

Self-hosted workflow bench. Upload an OpenAPI 3 or Swagger 2 file, store a credential for that API, and call the operations in order. Sign in with email and password. The first successful sign-in creates the account. OIDC appears when the identity provider variables are set.

## Run locally

```bash
docker compose up postgres -d
cp .env.example .env
# Put a real AUTH_SECRET and a 32-byte base64 CREDENTIALS_KEY in .env
npm run db:migrate
npm run dev
npm run worker
```

Open http://localhost:3000. The worker has to be running or queued runs stay queued.

`CREDENTIALS_KEY` is `openssl rand -base64 32`. It encrypts integration secrets. Losing it makes saved credentials unreadable.

To rotate it, set `CREDENTIALS_KEY_PREVIOUS` to the old key and `CREDENTIALS_KEY` to a new one, then run `npm run keys:rotate`. It re-encrypts every credential and secret variable in one transaction. While both are set, the app reads values under either key. Remove `CREDENTIALS_KEY_PREVIOUS` once every process has restarted.

## Docker

```bash
docker compose up --build
```

Web on port 3000, worker beside it, Postgres on 5432. The web process and the worker also apply migrations when they start, so an upgrade does not depend on remembering `npm run db:migrate`.

A worker with no `WORKER_LABELS` runs workflows whose pool is blank. Set `WORKER_LABELS=acme` on a worker inside a customer's network, and set that workflow's worker pool to `acme`. `WORKER_LABELS=*` takes every pool. A step can name a pool as well. The worker that claims the run has to have every pool the workflow and its steps name, because a run stays on one worker.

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

## Not in this version

Two-factor sign-in, external secret stores, git sync between environments, a Helm chart, actions built without an OpenAPI file, Postman and GraphQL import, and a remote shared app catalog.
