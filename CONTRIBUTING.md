# Contributing to TinkerFlow

Thanks for helping. Bug reports, app packs, fixes and docs are all welcome.

## Getting set up

Follow "Development" in the [README](README.md): Postgres in Docker, `npm install`, `npm run db:migrate`, then `npm run dev` and `npm run worker` in two terminals.

## Before you open a pull request

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
```

CI runs the same checks, and builds the Docker image. If you change the documentation, check it with `npm run docs:dev`. Add or update tests for behaviour you change; tests live next to the code as `*.test.ts` and run with Vitest.

## Conventions

- Keep UI text plain and short: say what happens, not how it's implemented.
- Database changes go in a new numbered file in `drizzle/`. Every statement must be safe to run again (`IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`), because migrations replay on every start.
- Secrets never go in logs, run output or the audit log. Use the existing redaction helpers.
- Anything that reads or changes tenant data checks the user's scope (`lib/auth/scope.ts`).

## Adding an app pack

Packs live in `lib/packs/` and are listed in the app store. A pack points at a published OpenAPI spec or carries a small one of its own, and names its important actions. `lib/packs/homelab.ts` has examples, and `lib/packs/packs.test.ts` checks every pack's spec and action names.

## Releases

Release Drafter keeps a draft release on GitHub up to date as pull requests merge, sorted by their labels (`enhancement`, `bug`, `pack`, `breaking`, …). Most labels are added automatically from the files and title. Add `skip-changelog` to leave a pull request out.

Nothing is published automatically. A maintainer reviews the draft and publishes it, which creates the tag and builds and publishes the Docker images for amd64 and arm64. While TinkerFlow is in early development every release is marked as a prerelease. The first is `v0.1.0`; after that the version follows the labels: fixes bump the patch (`v0.1.1`), features and packs the minor (`v0.2.0`). The `NEXT_VERSION` repository variable can pin the next version.
