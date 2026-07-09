# Quickstart & Validation: Personal GitHub Repo Dashboard

**Feature**: 001-repo-dashboard
**Date**: 2026-07-09

This guide describes how to run the dashboard locally and validate the feature
end-to-end. It references [contracts/](./contracts) and [data-model.md](./data-model.md)
rather than duplicating detail. Implementation steps live in `tasks.md`.

## Prerequisites

- Toolchain via `mise` (Node LTS, wrangler) — `mise install`.
- A GitHub OAuth App (client id + secret) for local sign-in.
- Cloudflare account (for Worker + Pages) — optional for pure front-end testing.

## Local run

```bash
mise install
npm install                 # dev deps: vitest, json5, wrangler
npm run snapshot            # build data/snapshot.json (public repos)
npm run dev                 # serve the static site locally
npm run worker:dev          # run the OAuth Worker locally (wrangler dev)
npm test                    # run vitest unit tests
```

Environment for local sign-in (Worker): `GITHUB_CLIENT_ID`,
`GITHUB_CLIENT_SECRET`, `ALLOWED_ORIGIN=http://localhost:<port>`.

## Validation scenarios

### V1 — Public showcase, signed out (US1 / FR-001..FR-007, FR-032)

1. Build the snapshot, open the site **without** signing in.
2. Expect: only public, non-archived repos; each with description, topics,
   last push/commit; a site link only where `homepage` is set; `unmanaged` repos
   labelled. No private repos, no compliance details visible.

### V2 — Sign in reveals private repos + compliance (US2 / FR-003, FR-008..FR-024)

1. Click "Sign in with GitHub"; complete OAuth (Worker exchanges the code per
   [contracts/worker-oauth.md](./contracts/worker-oauth.md)).
2. Expect: private repos appear; every non-`unmanaged` repo shows a badge
   (`Compliant`/`Warning`/`Deviating`/`Unmanaged`) that expands to per-check
   results. `unmanaged` repos show `Unmanaged` and are unscored.
3. Auth-gated checks (branch protection, security alerts) show real results;
   if a scope is missing they show `unknown`, not `fail`.

### V3 — Devcontainer warn vs fail (FR-021)

1. Repo with no devcontainer → `devcontainer` check = **fail**.
2. Repo with a devcontainer using a non-standard/unpinned image → **warn**.
3. Repo with `ghcr.io/devsecninja/dotfiles-devcontainer@sha256:...` → **pass**.

### V4 — Renovate command center (US3 / FR-025..FR-029)

1. Open the Renovate view.
2. Expect: all open `renovate[bot]` PRs across repos, each with repo/title/age.
3. "Needs action" filter shows only non-automerge PRs open > 7 days.
4. "Auto-merge" filter shows only PRs whose title starts with `[automerge]`.

### V5 — Graceful degradation (FR-030, edge cases)

1. Simulate an API failure / empty account → friendly empty/error state, no crash,
   no raw errors, previously loaded data preserved.
2. Confirm the app issues **no write** requests at any point (FR-031).

## Automated verification

- `npm test` (vitest) must pass, covering: compliance evaluation per check, badge
  roll-up precedence, Renovate PR classification, snapshot shaping, and config
  (JSON5/JSONC) parsing — per [contracts/compliance-engine.md](./contracts/compliance-engine.md).
- Snapshot output must validate against
  [contracts/snapshot.schema.json](./contracts/snapshot.schema.json).
