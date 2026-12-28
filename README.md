<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/wordmark-white.svg">
    <img src="public/brand/wordmark.svg" alt="TinkerFlow" height="64">
  </picture>
</p>

<p align="center">
  <strong>Self-hosted workflow automation for homelabs and MSPs.</strong><br>
  Point it at any app with an OpenAPI spec, and every API call becomes a step you can automate.
</p>

<p align="center">
  <a href="https://github.com/Nerdy-Technician/TinkerFlow/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Nerdy-Technician/TinkerFlow/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/Nerdy-Technician/TinkerFlow/pkgs/container/tinkerflow"><img alt="Docker image" src="https://img.shields.io/badge/ghcr.io-tinkerflow-blue?logo=docker&logoColor=white"></a>
  <a href="https://github.com/Nerdy-Technician/TinkerFlow/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/Nerdy-Technician/TinkerFlow?include_prereleases&sort=semver"></a>
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-orange"></a>
  <img alt="Status: early development" src="https://img.shields.io/badge/status-early%20development-yellow">
</p>

<p align="center">
  <a href="https://discord.gg/FhwKMgupxB"><img src="https://raw.githubusercontent.com/Nerdy-Technician/NerdyStore/main/.github/discord-button.svg" alt="Join the Discord" height="56"></a>
</p>

<p align="center">
  <a href="https://nerdy-technician.github.io/TinkerFlow/"><strong>Documentation</strong></a> ·
  <a href="https://nerdy-technician.github.io/TinkerFlow/guide/getting-started">Install</a> ·
  <a href="docs/roadmap.md">Roadmap</a> ·
  <a href="https://github.com/Nerdy-Technician/TinkerFlow/issues">Issues</a>
</p>

> [!WARNING]
> **TinkerFlow is in early development and isn't ready for production yet.** Expect breaking changes to the database, settings and workflow format between versions, and some missing pieces (see [What's next](#whats-next)). Try it on a test machine, and please [open an issue](https://github.com/Nerdy-Technician/TinkerFlow/issues) for anything that breaks or is confusing.

## Why TinkerFlow

Most self-hosted apps already publish an OpenAPI spec. TinkerFlow reads it and turns every operation into a ready-made step, so you can automate Sonarr, Proxmox, Tactical RMM, Home Assistant or your own service without writing an integration first.

It's built for people who run infrastructure for themselves or for customers:

- **Your apps, not a fixed list.** Install from the built-in store ([81 apps](docs/guide/apps.md): self-hosted tools plus MSP packs for Microsoft 365, ConnectWise, Autotask, HaloPSA, NinjaOne, Cloudflare and more), upload a spec, or let TinkerFlow find the spec on your server.
- **One workflow, many customers.** Run a workflow once per tenant with that tenant's credentials and variables, and limit staff to the customers they look after.
- **Runs where the apps are.** Put a worker inside a customer's network and send their workflows to it. Nothing has to be exposed to the internet.
- **Secure by default.** Encrypted credentials, sandboxed code, secrets masked in every log, two-factor sign-in, LDAP and OIDC, and an audit log.

## Features

| | |
|---|---|
| **Visual editor** | Drag apps and steps onto a canvas, link them on success, failure or either, and add conditions. Test one step at a time, pin sample data, undo and redo. |
| **Debug view** | Pick any past run and see it on the canvas, with what each step sent and got back. |
| **Built-in steps** | HTTP, code (JavaScript, Python), set, filter, map, merge, loop, switch, wait, sub-workflow, email, SSH, SQL, AI, approval, notify, store, respond. |
| **Triggers** | Manual, schedule, webhook (with HMAC verification), form, polling an app for changes, email (IMAP), and when another workflow fails. |
| **Forms and portals** | Publish a form that starts a workflow, and group forms into a branded portal for a customer. |
| **Organising** | Folders, tags, and filters by app, trigger and last result. Versions with restore. Export and import as JSON. |
| **Access** | Local accounts with two-factor, LDAP / Active Directory, OpenID Connect, roles, tenant-scoped staff, and scoped API tokens. |
| **Secrets** | Credentials encrypted at rest with key rotation, or read at run time from Vault, Infisical or Bitwarden. |

## Quick start

You need Docker with the Compose plugin. Images for `amd64` and `arm64` are published to `ghcr.io/nerdy-technician/tinkerflow`.

```bash
mkdir tinkerflow && cd tinkerflow
curl -fsSLO https://raw.githubusercontent.com/Nerdy-Technician/TinkerFlow/master/docker-compose.yml
printf 'AUTH_SECRET=%s\nCREDENTIALS_KEY=%s\nAUTH_URL=http://localhost:3000\n' \
  "$(openssl rand -base64 32)" "$(openssl rand -base64 32)" > .env
docker compose up -d
```

Open http://localhost:3000 and the first-run wizard walks you through creating the admin account, naming the instance, two-factor sign-in and adding your first app. On a server others can reach, set `SETUP_TOKEN` in `.env` first so only you can create the admin account.

> [!IMPORTANT]
> Back up `CREDENTIALS_KEY`. It encrypts every saved credential, and without it they can't be read.

Images are published for each [release](https://github.com/Nerdy-Technician/TinkerFlow/releases); set `TINKERFLOW_IMAGE` in `.env` to pin one. To upgrade: `docker compose pull && docker compose up -d`. Migrations run automatically, but while TinkerFlow is in early development, back up the database first.

## How it works

```
 Browser ──► Web app (Next.js) ──► PostgreSQL ◄── Worker(s)
                 │                     ▲              │
          editor, forms,          runs queue     calls your apps
          webhooks, API                          (HTTP, SSH, SQL…)
```

The web app stores workflows and queues runs in Postgres. One or more workers claim queued runs and call your apps. Workers can run anywhere they can reach the database, including inside a customer's network.

## Development

Needs Node 24 or newer, and Docker for Postgres.

```bash
git clone https://github.com/Nerdy-Technician/TinkerFlow.git && cd TinkerFlow
cp .env.example .env          # then set AUTH_SECRET and CREDENTIALS_KEY
docker compose up postgres -d
npm install
npm run db:migrate
npm run dev                   # http://localhost:3000
npm run worker                # in a second terminal; runs stay queued without it
```

`npm test` runs the tests, `npm run lint` the linter, `npx tsc --noEmit` the type check, and `npm run docs:dev` the documentation site. After changing the app store catalog, `npm run docs:apps` regenerates the apps page. To build the Docker image yourself: `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`.

## Documentation

The full documentation is at **https://nerdy-technician.github.io/TinkerFlow/**, built from [`docs/`](docs):

- [Install](docs/guide/getting-started.md)
- [Configuration](docs/guide/configuration.md): environment variables, workers and pools, key rotation
- [Workflows](docs/guide/workflows.md): the editor, steps, triggers, credentials, tenants and forms
- [OpenAPI import](docs/guide/openapi.md): how specs become actions, finding a spec on your server, and updating it
- [Integrated apps](docs/guide/apps.md): the 81 apps in the app store, and which have curated packs
- [Security](docs/guide/security.md): sign-in, code sandboxing, secrets and hardening
- [Brand assets](docs/brand.md): logos and colours

## What's next

Before a first stable release: git sync between environments, a Helm chart, GraphQL and Postman import, importing n8n and Shuffle workflows, a community pack format, and more curated packs for MSP and security tools. See the [roadmap](docs/roadmap.md).

## Contributing

Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

TinkerFlow is free software under the [GNU Affero General Public License v3.0](LICENSE) or later. If you run a modified version as a service for others, you must offer them its source.
