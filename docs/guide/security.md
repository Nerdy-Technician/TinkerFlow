# Security

## Sign-in

- **First run**: the admin account is created in the first-run wizard, never by the sign-in form or by SSO. Set `SETUP_TOKEN` so only someone who knows it can create it; attempts are rate-limited like sign-ins, and the wizard is gone once an admin exists.
- **Local accounts** with argon2id password hashes and optional **two-factor** (authenticator app, 10 single-use recovery codes). Admins can require two-factor and reset it for a user.
- **LDAP / Active Directory**: TinkerFlow binds with a service account, finds exactly one user with the filter, then binds as that user to check the password.
- **OpenID Connect** single sign-on: Authentik, Keycloak, Entra ID, Google, Okta and others.
- **Sign-in policy** (Settings → Authentication): turn local passwords off for everyone, admins included. If SSO breaks, start the web app with `TINKERFLOW_BREAK_GLASS=1` to let local admins back in.
- **Lockout**: 10 sign-in attempts for one name in 15 minutes without a full success lock it for the rest of that window.

## Access

- **Roles**: viewer, operator, editor, admin.
- **Tenant scoping**: a user who isn't an admin and belongs to tenants only sees those tenants' runs, credentials and variables.
- **API tokens** are read only, read and run, or full; can be limited to one tenant; and can expire.
- **Approvals** can require a signed-in approver who isn't the person who started the run.
- **Audit log** records sign-ins, changes and credential use per run, and exports as CSV or JSON.

## Code steps

JavaScript code steps run in QuickJS compiled to WebAssembly, with 1 second of CPU and 32MB of memory. Only JSON goes in and out, so the code can't reach the worker, its environment or the network.

Python code steps are off unless `PYTHON_SANDBOX_UID` is set. They then run `python3` as that user (and `PYTHON_SANDBOX_GID`) with 256MB of memory, 5 seconds of CPU, and no new processes or files, so they can't read the worker's environment. The worker has to run as root to switch users; `65534` (nobody) works.

::: warning
Python still has the worker's network access, so it can reach anything the worker can. Only turn it on where every editor is trusted that far, or run the worker in its own network namespace.
:::

## Secrets

- Credentials and secret variables are encrypted with `CREDENTIALS_KEY` (AES-256-GCM). See [rotating the key](./configuration#rotating-the-credentials-key).
- Secrets are masked in every stored step output, request and error.

### Secrets from Vault, Infisical or Bitwarden

Any variable or credential field can hold a reference instead of the value:

| Reference | Source |
|---|---|
| `vault://secret/app#password` | HashiCorp Vault KV v2 (`VAULT_ADDR`, `VAULT_TOKEN`) |
| `infisical://project/env/path#KEY` | Infisical (`INFISICAL_TOKEN`, optional `INFISICAL_URL`) |
| `bw://item-id#password` | Bitwarden or Vaultwarden through `bw serve` (`BW_SERVE_URL`), including custom fields by name |

The worker fetches them when a run starts and masks them like any other secret. A reference that can't be read fails the run and names the reference. Only staff who aren't limited to tenants can save references.

## Network

- Webhooks, form links and portals allow 60 requests a minute per link and client IP, then answer 429. The client IP comes from `X-Forwarded-For` as written by your reverse proxy; set `TRUST_PROXY_HOPS` to the number of proxies in front of TinkerFlow.
- Steps can't call link-local or cloud metadata addresses, and only call private addresses when the app or step allows it.
- Pages send a Content-Security-Policy with a per-request nonce, plus `nosniff`, a referrer policy and a permissions policy.

## Deploying safely

- Set strong `AUTH_SECRET`, `CREDENTIALS_KEY` and `POSTGRES_PASSWORD` values and keep them out of version control.
- Put TinkerFlow behind HTTPS.
- Keep Python code steps off unless you need them.

## Reporting a vulnerability

Please don't open a public issue. Use [private vulnerability reporting](https://github.com/Nerdy-Technician/TinkerFlow/security/advisories/new) on GitHub.
