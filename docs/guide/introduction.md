# Introduction

TinkerFlow is self-hosted workflow automation for people who run infrastructure, for themselves or for customers.

Most self-hosted apps already publish an OpenAPI spec. TinkerFlow reads it and turns every operation into a ready-made step, so you can automate Sonarr, Proxmox, Tactical RMM, Home Assistant or your own service without writing an integration first.

::: warning Early development
TinkerFlow isn't ready for production yet. The database, settings and workflow format can change between versions.
:::

## How it works

```
 Browser ──► Web app (Next.js) ──► PostgreSQL ◄── Worker(s)
                 │                     ▲              │
          editor, forms,          runs queue     calls your apps
          webhooks, API                          (HTTP, SSH, SQL…)
```

- The **web app** is where you build workflows, manage apps and credentials, and where webhooks, forms and the API arrive.
- **PostgreSQL** stores everything and holds the queue of runs.
- One or more **workers** claim queued runs and call your apps. A worker can run anywhere it can reach the database, including inside a customer's network.

## Key ideas

**Integrations** are the apps TinkerFlow can call. Each one has a base URL, a credential and a list of actions read from its API spec. Curated **packs** add plain names and descriptions, and put the important actions first.

**Workflows** start from a trigger (manual, schedule, webhook, form, app event, email, or another workflow failing) and run steps joined by links. A link can fire on success, failure or either, and can carry a condition.

**Tenants** are your customers. A workflow can run once for each tenant, with that tenant's credentials and variables. Staff can be limited to the tenants they look after.

**Forms and portals** let people start a workflow without signing in to TinkerFlow, from a link you send them or a branded portal.

## Next steps

- [Install TinkerFlow](./getting-started)
- [Configure it](./configuration)
- [Build a workflow](./workflows)
