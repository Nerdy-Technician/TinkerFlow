# OpenAPI import

TinkerFlow doesn't ship hand-written integrations. It reads an app's OpenAPI (or Swagger) spec and turns every operation in it into an **action**: a step you can drop into a workflow, with its parameters and request body already filled in from the spec.

There are three ways to add an app:

| Where | Use it when |
|---|---|
| **Integrations → App store** | The app is in the [list of integrated apps](./apps). The store knows where its spec is and how it signs in. |
| **App store → custom app** | The app isn't listed but serves a spec itself. TinkerFlow finds it for you. |
| **Integrations → Add a spec** | You have the spec as a file or a URL. |

## What's supported

- **OpenAPI 3.0 and 3.1**, as JSON or YAML.
- **Swagger 2.0**, converted to OpenAPI 3 when it's imported.
- **Split specs**: `$ref`s that point at other files on the same site are fetched and joined into one document. Refs to other sites aren't followed.
- **Swagger UI pages**: if the address is a Swagger UI page rather than the spec, TinkerFlow reads the spec out of its `swagger-ui-init.js`.
- **Proxmox VE**, whose API viewer isn't OpenAPI, is converted by the Proxmox app in the store.
- **Specs that don't quite validate** are still imported, with a warning. So are YAML files with badly indented multi-line strings, which TinkerFlow re-indents first.

Each operation becomes one action. Its id is the spec's `operationId`; operations without one get an id made from the method and path, such as `get_api_v1_users_id`.

## Finding the spec on your server

For a custom app, enter the server's address and leave the spec path empty. TinkerFlow tries the usual places, in this order, and stops at the first one that's a real spec:

::: v-pre
```
/openapi.json            /api/openapi.json
/swagger.json            /api/swagger.json
/swagger.v1.json         /swagger/v1/swagger.json
/v3/api-docs             /api-docs
/api/schema/?format=json /docs/openapi.json
```
:::

Each attempt is listed with what it found: the spec, a sign-in page, a web page instead of a spec, not found, or an error such as an untrusted certificate. If the spec needs a signed-in request, add an auth header and select **Check** again. If your app keeps it somewhere else, type the path or the full URL.

## Private networks

Fetching specs and calling apps is blocked for private addresses unless you allow it. Tick **It runs on my private network** when installing from the store (or **The spec is on my private network** when adding a spec by URL), or later **Allow calls to private network addresses** in the app's settings. It allows `10.x`, `172.16–31.x`, `192.168.x` and `localhost`. Link-local and cloud metadata addresses (such as `169.254.169.254`) stay blocked either way.

## The base URL

Actions call the app's **base URL** followed by the operation's path. TinkerFlow takes it from the spec's first `servers` entry when that's a full URL. When it's only a path, such as `/api/v3`, it's added to the address you entered. You can change the base URL in the app's **Settings** at any time.

## Actions

Open an app to see its actions. You can:

- **Search** by path, summary or id, and filter by method.
- **Hide** actions you don't want offered in the editor, or show them again. Login, logout, static-file and unauthenticated operations start hidden, since they're rarely useful in a workflow.
- **Name with AI** gives actions without a summary a short name and description. It needs `ANTHROPIC_API_KEY` set, and it only sends the method, path, summary and parameter names; never credentials or data.

Apps from a pack already have curated names, descriptions, and a featured set that's shown first in the editor's step picker.

## Updating a spec

When an app is upgraded, open the app's **Spec and removal** section. Apps installed from the store or from a URL have **Refresh from source**, which reads the spec again from the same place. **Replace spec** takes a new URL or file instead.

Actions are matched by `operationId`, so:

- Actions that still exist are updated in place, and workflow steps using them keep working.
- New operations are added.
- Operations that are gone are removed, **unless a workflow still uses them**. Those are kept, and listed after the update so you can fix the workflows.
- Names and descriptions you or **Name with AI** wrote are kept. A pack's own curation wins over them.

## Credentials

Each app has one credential, encrypted at rest and never shown again after it's saved. The kind comes from the spec's security scheme, or from the store entry:

| Kind | Sent as |
|---|---|
| API key | A header, such as `X-Api-Key`. |
| Bearer token | `Authorization: Bearer …` |
| Username and password | HTTP basic auth. |
| OAuth 2 client credentials | TinkerFlow gets a token from the token URL and sends it as a bearer token. |
| OAuth 2 authorization code | You sign in once; TinkerFlow keeps the token and refreshes it. |
| None | Nothing. |

Tenants can have their own credential for the same app, so one workflow runs against every customer's instance with that customer's key. See [Workflows](./workflows) for tenants, and [Security](./security) for how credentials are stored.

## Apps without a spec

Some apps have an API but no spec. A **pack** can carry a small spec written for TinkerFlow: see Home Assistant, ntfy and Healthchecks in `lib/packs/homelab.ts`. Each one lists its operations, parameters and auth in a few lines, and is reviewed like any other code.

GraphQL and Postman collections aren't supported yet; they're on the [roadmap](../roadmap).
