# Workflows

## The editor

The editor fills the screen. On the left are **Popular actions** (built-in steps), **Triggers**, and **Your apps**. Drag any of them onto the canvas, or click to add after the selected step. Drag from a step's dot to another step to link them.

Select a step to open its panel:

- **Setup** picks the action, the step key, the credential, the worker pool, retries and timeout.
- **Configuration** sets the inputs, plus pagination and a pinned sample under **More options**.
- **Test step** runs just that step with the toolbar's sample input and shows the result. **Pin result** reuses it so later steps can be tested without calling the app again.

The toolbar runs the saved workflow, tests the selected step, saves (Ctrl+S), undoes and redoes (Ctrl+Z, Ctrl+Shift+Z), fits the canvas and shows version history. Delete removes the selected step or link.

**Debug** lists recent runs. Pick one to see it on the canvas, with each step marked succeeded, failed or skipped; click a step for what it sent and got back.

## Steps and links

::: v-pre

A link fires when its source step succeeds, fails, or either, and can carry a condition such as `{{steps.get.json.state}}` equals `open`. Each step runs at most once per run. A failed step with no failure link fails the run.

| Reference | Value |
|---|---|
| `{{steps.<key>.json}}` | An earlier step's output. |
| `{{trigger.body}}` | What started the run: the webhook body, form answers, or sample input. |
| `{{vars.<name>}}` | A workspace or tenant variable. |
| `{{item}}` | The current item inside a loop. |

:::

## Triggers

Manual, schedule (cron, in UTC), webhook, form, polling an app action for changes, email (IMAP), and "when a workflow fails". A webhook can be verified with a header token or an HMAC-SHA256 signature of the body, and can wait for a Respond step to set the reply.

## App credentials

None, API key, HTTP basic, bearer, OAuth client credentials, or OAuth sign-in (authorization code with PKCE). For OAuth sign-in, register `AUTH_URL/api/oauth/callback` with the provider, save the credential, then press **Connect**. The worker refreshes tokens near expiry.

## Data between runs

::: v-pre
A **Store** step gets, sets, or deletes a key. The key is kept per tenant when the run is for a tenant, and globally otherwise. A later step reads `{{steps.save.json.value}}`. Use it for tickets already handled, dedupe, and cursors.
:::

## Tenants

A workflow can run for no tenant, one tenant, or once for each tenant, using that tenant's credentials and variables. A tenant can name a parent: the parent's variables apply first, the child overrides the same name, and workspace variables sit underneath both.

## Forms and portals

A form starts its workflow when submitted. A field can be a dropdown: list choices one per line (`value|Label`), or point the field at a GET action, with label and value paths that default to `name` and `id`. A portal groups forms behind one branded link for a customer.

## Organising workflows

Put workflows in folders (nest them with a slash, like `Customers / Acme`), tag them, and filter the list by the apps they use, trigger and last result. Every save keeps a version you can restore. Export writes JSON you can keep in git and import again.
