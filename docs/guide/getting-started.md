# Install

## With Docker (recommended)

You need Docker with the Compose plugin. Images for `amd64` and `arm64` are published to `ghcr.io/nerdy-technician/tinkerflow`.

```bash
mkdir tinkerflow && cd tinkerflow
curl -fsSLO https://raw.githubusercontent.com/Nerdy-Technician/TinkerFlow/master/docker-compose.yml
printf 'AUTH_SECRET=%s\nCREDENTIALS_KEY=%s\nAUTH_URL=http://localhost:3000\n' \
  "$(openssl rand -base64 32)" "$(openssl rand -base64 32)" > .env
docker compose up -d
```

Open <http://localhost:3000> and sign in with any email and password. The first account becomes the admin. Then open **Integrations → App store** to add your first app.

::: danger Back up CREDENTIALS_KEY
It encrypts every saved credential. Without it, they can't be read.
:::

Compose starts four containers:

| Service | What it does |
|---|---|
| `postgres` | The database, only reachable from this machine. |
| `migrate` | Applies database migrations, then exits. |
| `web` | The app on port 3000 (`TINKERFLOW_PORT` to change it). |
| `worker` | Runs workflows. Runs stay queued while it's down. |

### Upgrading

```bash
docker compose pull
docker compose up -d
```

Migrations run automatically. While TinkerFlow is in early development, back up the database before upgrading.

### Pinning a version

Images are published only for [releases](https://github.com/Nerdy-Technician/TinkerFlow/releases), tagged with the release's version. `latest` is the newest release. To stay on one version, set `TINKERFLOW_IMAGE` in `.env`, for example `ghcr.io/nerdy-technician/tinkerflow:1.0.0-Beta`.

### Building from source

```bash
git clone https://github.com/Nerdy-Technician/TinkerFlow.git && cd TinkerFlow
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

## For development

Needs Node 24 or newer, and Docker for Postgres.

```bash
git clone https://github.com/Nerdy-Technician/TinkerFlow.git && cd TinkerFlow
cp .env.example .env          # then set AUTH_SECRET and CREDENTIALS_KEY
docker compose up postgres -d
npm install
npm run db:migrate
npm run dev                   # http://localhost:3000
npm run worker                # in a second terminal
```

| Command | What it does |
|---|---|
| `npm test` | Unit tests (Vitest). |
| `npm run lint` | ESLint. |
| `npx tsc --noEmit` | Type check. |
| `npm run build` | Production build. |
| `npm run docs:dev` | This documentation site, with live reload. |

## Behind a reverse proxy

Put TinkerFlow behind HTTPS, set `AUTH_URL` to the public address, and set `TRUST_PROXY_HOPS` to the number of proxies in front of it so rate limits see the real client address. Check it's up with `GET /api/health`.
