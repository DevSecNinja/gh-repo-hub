# Quickstart & Validation: Personal GitHub Repo Dashboard

**Feature**: 001-repo-dashboard
**Date**: 2026-07-09

This guide describes how to run the dashboard locally and validate the feature
end-to-end. It references [contracts/](./contracts) and [data-model.md](./data-model.md)
rather than duplicating detail. Implementation steps live in `tasks.md`.

> **Scope note**: v1 is a fully static public showcase (no sign-in). Scenarios
> **V2–V4 are [Phase 2 — GitHub App]** and are retained here for the future
> phase, not validated in v1.

## Prerequisites

- Toolchain via `mise` (Node LTS, wrangler) — `mise install`.
- No GitHub credentials needed for v1 (public snapshot is built in CI).

## Local run

```bash
mise install
npm install                 # dev deps: vitest, wrangler
npm run snapshot            # build data/snapshot.json (public repos)
npm run dev                 # serve the static site locally
npm test                    # run vitest unit tests
```

The snapshot build uses a read-only GitHub token in CI; locally it can run
unauthenticated (subject to rate limits) or with a token in `GITHUB_TOKEN`.

## Validation scenarios

### V1 — Public showcase (v1) (US1 / FR-001..FR-009)

1. Build the snapshot, open the site.
2. Expect: only public, non-archived repos; each with description, topics, and a
   site link only where `homepage` is set; `unmanaged` repos labelled. It is a
   showcase — no per-repo activity statistics, no private repos, no sign-in, no
   compliance details.

### V2 — [Phase 2] Sign in reveals private repos + compliance (DFR-001..DFR-004)

1. Click "Sign in with GitHub"; complete OAuth (Worker exchanges the code per
   [contracts/worker-oauth.md](./contracts/worker-oauth.md)).
2. Expect: private repos appear; every non-`unmanaged` repo shows a badge
   (`Compliant`/`Warning`/`Deviating`/`Unmanaged`) that expands to per-check
   results. `unmanaged` repos show `Unmanaged` and are unscored.
3. Auth-gated checks (branch protection, security alerts) show real results;
   if a scope is missing they show `unknown`, not `fail`.

### V3 — [Phase 2] Devcontainer warn vs fail (DFR-003)

1. Repo with no devcontainer → `devcontainer` check = **fail**.
2. Repo with a devcontainer using a non-standard/unpinned image → **warn**.
3. Repo with `ghcr.io/devsecninja/dotfiles-devcontainer@sha256:...` → **pass**.

### V4 — [Phase 2] Renovate command center (DFR-005)

1. Open the Renovate view.
2. Expect: all open `renovate[bot]` PRs across repos, each with repo/title/age.
3. "Needs action" filter shows only non-automerge PRs open > 7 days.
4. "Auto-merge" filter shows only PRs whose title starts with `[automerge]`.

### V5 — Graceful degradation (v1: FR-008; app is read-only)

1. Missing/malformed snapshot or empty account → friendly empty/error state, no
   crash, no raw errors.
2. Confirm the v1 app issues no authenticated or write requests at any point.

## Automated verification

- `npm test` (vitest) must pass. **v1** covers: snapshot-builder transform logic
  and rendering/shaping helpers (with GitHub API fixtures). **[Phase 2]** adds
  compliance evaluation, badge roll-up, Renovate classification, and config
  parsing per [contracts/compliance-engine.md](./contracts/compliance-engine.md).
- Snapshot output must validate against
  [contracts/snapshot.schema.json](./contracts/snapshot.schema.json).
