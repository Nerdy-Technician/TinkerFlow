# Roadmap

Open source. Homelab users are first-class. MSP features (tenants, portals, per-customer credentials) stay out of the way until someone creates a tenant. No paid tier: SSO enforcement, audit export and similar ship to everyone.

Approach: **pack format first**. One format carries curated integrations, triggers and installable workflow bundles, and serves the homelab catalog, MSP integrations and community contributions alike. Projects are built in order.

## 1. Security (done)
- JavaScript Code step in QuickJS (WASM); Python only as a sandbox uid
- Redact all stored step outputs
- Tenant scoping for staff
- Audit log export (CSV/JSON)
- Two-factor login (TOTP) for local accounts; admin setting to require OIDC/LDAP
- Login lockout; rate limits on public webhook, form and portal links
- Scoped API tokens: read, run or admin; optional tenant; expiry
- `CREDENTIALS_KEY` rotation (re-encrypt everything)
- Credential use recorded in the audit log
- Two-person approvals (the run's starter can't approve it)
- External secret stores: Vaultwarden/Bitwarden, Infisical, HashiCorp Vault
- Security headers (CSP and friends) on the app and public pages

## 2. Pack format
- One pack format: curated actions (named, described, auth preset, pagination), event triggers with dedupe and cursors, and workflow bundles that declare the integrations and inputs they need
- Move the existing 74-app catalog to packs
- AI-assisted "rename and describe operations" when importing a raw spec
- Packs installable per tenant
- Homelab packs: MQTT, Home Assistant, ntfy, Gotify, Discord, Telegram, Docker, Wake-on-LAN, and checks for ping, port, DNS and TLS expiry
- MSP packs: Microsoft Graph with consent per customer tenant, ConnectWise, Autotask, HaloPSA, Syncro, NinjaOne, Datto RMM, N-able, curated Tactical RMM, IT Glue, Hudu, Pax8
- Security packs: Wazuh, CrowdStrike, SentinelOne, Defender, VirusTotal, AbuseIPDB, TheHive
- Bundles: onboarding, offboarding, license cleanup, alert → ticket → enrich, email-to-ticket
- An SDK for community packs
- Import from n8n workflow JSON

- Packs to do first: Tactical RMM (curated), Wazuh, PatchMon, Proxmox, Cloudflare (DNS records, tunnels and hostnames), Vikunja, Nexterm, Wiki.js (GraphQL)
- GraphQL support: a GraphQL step, and packs whose actions are GraphQL queries
- Import from Shuffle workflow JSON, alongside the n8n import

## 3. Builder
- Error workflows
- Typed inputs and outputs for sub-workflows
- Pinned data visible in the UI; testing a single step
- Expression autocomplete with a live preview
- Batching in loops; merges that wait for every branch
- Git sync
- Tasks inbox for approvals and form handoffs (mobile friendly)
- Dev and prod environments with promotion
- Workflow tests: replay a run and assert on outputs
- Files and attachments passed between steps
- A screen for the data store
- Ideas from other workflow tools:
  - A three-pane step editor (input data | settings | output data) with "Run this step" and "Set sample data"
  - Past runs drawn on the canvas (node status, item counts on links) and "Open in editor with this run's data"
  - A Credentials page listing every credential and how many workflows use it
  - A "What happens next?" palette grouped as AI, Apps, Data, Flow, Core, Human review
  - A per-workflow production checklist (error workflow, time saved, notifications)
- More ideas from other workflow tools:
  - Python steps run in Pyodide (WebAssembly), sandboxed like JavaScript, so they work everywhere without a sandbox uid
  - A "Test this step" button on every step
  - Workflow cards with a small run-activity chart; run lists showing steps succeeded + skipped = total
  - Worker pool ("runtime location") picker in the editor's top bar

## 4. Triggers
- Event triggers from packs (see 2)
- A shared alert inbox endpoint with routing
- Chat-bot triggers: Slack, Teams, Discord

## 5. AI
- An agent step whose tools are pack actions, with approval before it acts
- Choice of model and provider; structured JSON output
- Draft a workflow from a description

## 6. Running it in production
- A dashboard per client; time-saved reporting per workflow
- Failure alerts to Slack, Teams or email; retry policies; a dead-letter queue
- Worker health on screen; Prometheus `/metrics` documented
- Helm chart; workers that can run as several replicas; backup and restore for the whole instance
- Scheduled reports per tenant (PDF or email)
- Run status in the client portal
- A command-line tool

## UI improvements (land with the project that touches each area)
- Workflows list: name new forms properly, flag empty workflows, one Import button, stat tiles that act as filters
- Editor: show full step names, put advanced trigger settings behind a toggle, group the action palette
- Runs: filter by workflow and date, show the trigger source, give actionable error hints with a link to the credential
- Integrations: compact cards that show credential status
- Forms and Apps: explain how they relate; copy button for portal links
- Exact time on hover for relative times
