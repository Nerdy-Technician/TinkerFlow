# Workflows

## The editor

The editor fills the screen. On the left are **Triggers**, then **What happens next?**: the steps grouped as AI, Apps (your installed apps' actions), Data, Flow, Core and Human review. Drag any of them onto the canvas, or click to add after the selected step. Drag from a step's dot to another step to link them. Each step on the canvas shows its key and, under it, the action it runs.

The top bar has two chips. **Runs on** picks the worker pool, listing the pools workers have checked in with and how many are online. The checklist chip counts the **Before going live** checks: the workflow has steps, every app step has a credential, the last run succeeded, an error workflow is set, failure notifications are on, and the time saved per run is filled in. Click a check to jump to where it is fixed.

Select a step to open its panel:

- **Setup** picks the action, the step key, the credential, the worker pool, retries and timeout.
- **Configuration** sets the inputs, plus pagination and a pinned sample under **More options**.
- **Test step** runs just that step with the toolbar's sample input and shows the result. **Pin result** reuses it so later steps can be tested without calling the app again.

The toolbar runs the saved workflow, tests the selected step, saves (Ctrl+S), undoes and redoes (Ctrl+Z, Ctrl+Shift+Z), fits the canvas and shows version history. Delete removes the selected step or link.

**Save** keeps a draft. **Publish** makes the saved draft's steps and links the version that triggers, the API and other workflows run; the toolbar shows which version is live and what the draft changes since then (hover for the step keys). The play button always runs the draft, so you can test changes before publishing. A workflow that was never published runs whatever was saved last, as before. Trigger settings, such as the schedule or form, apply as soon as you save. Published versions stay in version history.

**Debug** lists recent runs. Pick one to see it on the canvas, with each step marked succeeded, failed or skipped; click a step for what it sent and got back.

## Steps and links

::: v-pre

A link fires when its source step succeeds, fails, or either, and can carry a condition such as `{{steps.get.json.state}}` equals `open`. Each step runs at most once per run. A failed step with no failure link fails the run.

| Reference | Value |
|---|---|
| `{{steps.<key>.json}}` | An earlier step's output. |
| `{{trigger.body}}` | What started the run: the webhook body, form answers, or sample input. |
| `{{vars.<name>}}` | A workspace or tenant variable. |
| `{{item}}` | The current item inside a loop, or the current batch when the loop has a batch size. |

### Filters

Add filters after a value with `|`, left to right: `{{ steps.get.json.name | trim | title }}`, `{{ trigger.body.tags | join(", ") | default("none") }}`, `{{ steps.list.json | where("status", "open") | length }}`. Arguments are quoted text, numbers, or other paths. Paths can use dots or brackets (`items.0.id`, `items[0].id`), and `now` is the current time. A placeholder that is the whole field keeps its type (a list stays a list); inside text, lists and objects are written as JSON.

Text: `default`, `upper`, `lower`, `title`, `trim`, `replace`, `split`, `truncate`, `urlencode`, `b64encode`, `b64decode`. Numbers: `number`, `int`, `round`, `abs`, `bool`. Lists and objects: `length`, `first`, `last`, `join`, `keys`, `values`, `map`, `where`, `sort`, `reverse`, `unique`, `sum`, `min`, `max`, `slice`, `flatten`, `contains`. Other: `json`, `fromjson`, `date` (UTC, with `YYYY MM DD HH mm ss`). An unknown filter or a broken expression fails the step with a message saying what's wrong.

**Try an expression**, at the top of the palette's **Vars** tab, renders an expression live against the toolbar's sample input and any pinned step results, and suggests paths from that data and filters after a `|`.

A step reached from two branches runs as soon as the first one arrives. To wait for both, link them into a **Join** step. With `"mode": "all"` (the default) it waits until every incoming branch has run, or can no longer run because a switch or failure link skipped it; its output is keyed by branch, like `{{steps.join.json.lookup}}`. With `"mode": "any"` it goes ahead on the first branch.

A **Loop** runs its `each` branch once per item. Set `"batchSize"` to hand each pass a list of that many items, and `"concurrency"` (up to 10) to run that many passes side by side. Each pass sees only its own item and steps.

:::

## Triggers

Manual, schedule (cron, in UTC), webhook, form, polling an app action for changes, email (IMAP), and "when a workflow fails". A webhook can be verified with a header token or an HMAC-SHA256 signature of the body, and can wait for a Respond step to set the reply; both sit under **Advanced** in the trigger's Setup tab.

The trigger's **Settings** tab holds the folder, tags, error workflow and minutes saved per run. Each successful run records the minutes saved at the time it finished, and the **Dashboard** adds them up overall and per customer. Concurrency, template, tenant and worker pool are under **Advanced**.

## AI steps

::: v-pre
An **AI** step sends a prompt to a model and returns its answer. Its settings take `prompt`, an optional `system` prompt, a `model` (blank uses the instance default, Claude Opus 5.5 unless changed under Settings → General or `AI_MODEL`), and an optional `schema`: a JSON schema the answer must match. With a schema, later steps read the fields directly, such as `{{steps.classify.json.category}}`; without one the answer is `{{steps.classify.json.text}}`.

Set `"provider": "openai"` with a `baseUrl` to call an OpenAI-compatible endpoint instead, such as LocalAI, Ollama or OpenAI itself (add `"allowPrivateNetwork": true` for one on your LAN). The key comes from the step's AI credential, or `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` on the worker. If the model declines a request the step fails and says so.
:::

## Agent steps

::: v-pre
An **Agent** step gives Claude a `goal` and a set of your installed actions as tools: list them in `tools` as `"App name/operationId"`, or name whole apps in `apps` to give it every labelled action of those apps (up to 40). The agent runs read actions (GET) straight away to look things up. Actions that change something never run on the agent's say-so: they're collected as proposals, and the step waits for approval, emailing `to` if set and showing in **Tasks** with each proposed call, its inputs and the agent's reason. Approving runs exactly those calls, in order, with no further model calls; rejecting runs none and fails the step, so a failure link can handle it. The step's output has the agent's `summary`, the reads it made and, after approval, each call's result. It uses the step's AI credential or `ANTHROPIC_API_KEY`, and the instance's AI model unless the step names one; `maxTurns` (default 8) caps how long it works.
:::

## Inputs and outputs

::: v-pre
A workflow can declare **inputs** (name, type, required, default) and **outputs** (a name and an expression such as `{{steps.lookup.json.id}}`) in its Settings. Types are text, number, true/false and JSON; values are converted on the way in, and a missing required input or a value of the wrong type fails the call with a message naming the field.

Call it from another workflow with a **Sub-workflow** step: pick the workflow and fill in its inputs as a form. The step's output is the declared outputs, read as `{{steps.<key>.json.<name>}}`, or every step's result when none are declared. Workflows with inputs or outputs also appear under **Your workflows** in the palette. Runs started through the API check the inputs too, and get a 400 that says what's wrong.
:::

## Alert inbox

::: v-pre
**Alert inbox** (under Manage) gives one address that any monitoring, RMM or security tool can post alerts to; add `?source=name` to tell tools apart. **Routes** are checked top to bottom and the first enabled one that matches starts its workflow, with the alert as `{{trigger.body}}`. A route checks a field (a path such as `severity` or `data.host`, or any expression with filters) with equals, contains, is present, more than and so on; a route with no field matches everything, for a catch-all at the bottom. A route can also name a **customer field**, matched against tenant slugs and names, so a per-tenant workflow runs for that customer only; if no tenant matches, nothing starts. Anything no route matches can start a fallback workflow, or just be logged. **Recent alerts** shows the last 40 with where each went. Only staff who aren't limited to tenants manage the inbox.
:::

## Error workflows

::: v-pre
Pick an **error workflow** in a workflow's Settings to run it whenever that workflow fails. It gets `{{trigger.body}}` with `workflowId`, `workflowName`, `runId`, `tenantId` and `error`. A workflow whose trigger is "when a workflow fails" runs for every failure, alongside any chosen one; each runs once per failure. A failure inside an error workflow does not start another.
:::

## Tasks

The **Tasks** page lists every approval waiting on a person that you're allowed to see, with a count in the sidebar. Those whose approval step names your address under `to` show first, as **Assigned to me**. Approve or reject inline (it works on a phone), see what started the run, or open it. Decisions follow the same rules as the emailed link, including that the person who started a run can't approve it when approvals need sign-in, and **Recently decided** shows who decided what.

## Runs

The Runs page filters by status, workflow and date range. Operators can cancel a run from its page: a queued or waiting run stops at once, and a running one stops before its next step. Steps that already ran are not undone.

Set **Retry failed runs** in a workflow's Settings to run the whole workflow again when it fails, up to 5 times, waiting twice as long before each attempt. Error workflows and failure alerts wait for the last attempt. A run that still fails goes to the **Dead letter** queue on the Runs page; fix the cause, then run it again or dismiss it.

Failure alerts go to an email address and to one channel: Slack, Microsoft Teams, Discord, Telegram, ntfy, Gotify or any JSON webhook (Settings → General). Each alert links to the failed run. Each run shows what started it (manual, schedule, webhook, form, API, retry…), and its steps as succeeded + skipped = total. A failed run gets a hint about the likely cause, with a link to the app or credential to fix.

## Tests

**Save as test** on a finished run keeps its input and every step's output. The workflow's **Tests** page (from its Runs page) replays each test against the current draft: steps that reach outside (app actions, HTTP, SSH, SQL, email, notifications, AI, sub-workflows, the data store, approvals and waits) return what they returned in the saved run, and everything else runs again. A test passes when the run ends the same way and every step that was there before gives the same output; it shows the recorded and new output side by side when one changes. Steps added since the run was saved don't fail a test, unless they call out, because there's nothing recorded for them to replay.

## App credentials

The **Credentials** page lists every credential, the app it belongs to, its tenant, and the workflows that use it. On the Integrations page each app's dot shows whether its credential works, judged by the last call a workflow made to it.

None, API key, HTTP basic, bearer, OAuth client credentials, or OAuth sign-in (authorization code with PKCE). For OAuth sign-in, register `AUTH_URL/api/oauth/callback` with the provider, save the credential, then press **Connect**. The worker refreshes tokens near expiry.

## Data between runs

::: v-pre
A **Store** step gets, sets, or deletes a key. The key is kept per tenant when the run is for a tenant, and globally otherwise. A later step reads `{{steps.save.json.value}}`. Use it for tickets already handled, dedupe, and cursors.

The **Data store** page lists every key, its value and when it changed. Editors can edit a value, add a key, delete selected keys, or clear every key under a prefix.
:::

## Tenants

A workflow can run for no tenant, one tenant, or once for each tenant, using that tenant's credentials and variables. A tenant can name a parent: the parent's variables apply first, the child overrides the same name, and workspace variables sit underneath both.

### Customer reports

A tenant's page can email a **report** every week (Mondays) or month (the 1st), from 08:00 UTC, to the addresses you list: runs, success rate, time saved and top workflows for that customer, with a link to the full view. **Send now** sends one straight away. Reports go out through the mail credential chosen for failure emails under Settings → General. The dashboard's **Print or save as PDF** button prints the same view without the app's navigation.

## Forms and portals

A form starts its workflow when submitted. Fields can be text, long text, email, number, date, time, date and time, web address, phone, password, checkbox, dropdown, multi-select, choice, a 1–5 rating, file, person, tenant, hidden or a heading; each is checked on submit.

A dropdown's choices can be listed one per line (`value|Label`), filled from a GET action, or filled by a **workflow** that runs when someone opens the form (its answer is kept for a minute). The workflow can return a list, a list named `options`, or declare an output that is a list; items can be text or objects, read with label and value paths that default to `label`/`name` and `value`/`id`.

**Show this field when** another field equals, doesn't equal, contains, is one of (comma-separated), is empty, or is filled in. A hidden field is skipped, even if required. An **app** (portal) groups forms behind one branded link for a customer, and lists the requests they sent with each one's status: received, in progress, done or could not finish. Requests are matched to the person signed in, or to the browser they were sent from.

## Draft with AI

**Workflows → Draft with AI** turns a description ("when a webhook arrives with a ticket id, look it up and post high-priority ones to chat") into a draft workflow that uses your installed apps' actions and the built-in steps. The draft is checked before it's saved (every action must be installed and every link must fit), lands unpublished in the Drafts folder, and opens in the editor with the model's setup notes. It needs `ANTHROPIC_API_KEY` on the web process and uses the instance's AI model.

## Bundles

**Workflows → Bundles** installs ready-made workflows for common MSP jobs: onboarding and offboarding a Microsoft 365 user, freeing licences from disabled accounts, turning a NinjaOne alert into a HaloPSA ticket, and turning email into a HaloPSA ticket. Each bundle lists the apps it needs (install them from the app store first), the variables to set and what to do after installing. It installs into its own folder, tagged with the bundle's name, as drafts you review and publish.

## Organising workflows

Put workflows in folders (nest them with a slash, like `Customers / Acme`), tag them, and filter the list by the apps they use, trigger and last result. The tiles above the list filter it too: failing, scheduled, and empty (no steps yet). Each row shows 14 days of runs as a small chart. Every save keeps a version you can restore. Export writes JSON you can keep in git and import again.
