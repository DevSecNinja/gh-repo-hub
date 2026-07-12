# Quickstart & Validation Guide: Authenticated Features (fine-grained PAT — Phase 2)

**Feature**: 002-authenticated-features
**Date**: 2026-07-11

This guide describes how to run and validate the Phase 2 authenticated capabilities
end-to-end. It references the design detail rather than duplicating it — see
[plan.md](./plan.md), [data-model.md](./data-model.md),
[research.md](./research.md), and [contracts/](./contracts).

## Prerequisites

- Node.js ≥24 and the repo dependencies installed (`npm install`).
- A **fine-grained, read-only GitHub Personal Access Token (PAT)** scoped to your own
  account, created at **GitHub → Settings → Developer settings → Fine-grained tokens**,
  with **read-only** repository permissions and **no write scopes**:
  - Repository → **Metadata**: Read-only (mandatory base)
  - Repository → **Contents**: Read-only
  - Repository → **Pull requests**: Read-only
  - Repository → **Administration**: Read-only (branch protection)
  - Repository → **Dependabot alerts**: Read-only
  - Repository → **Secret scanning alerts**: Read-only
- **No auth deploy secrets.** The app is fully static — there is no backend, no Worker,
  no OAuth client id/secret, and no server configuration (see
  [contracts/pat-auth.md](./contracts/pat-auth.md)).

## Setup & run

```sh
# 1. Install deps
npm install

# 2. Build the public snapshot + static site (Phase 1 path — unchanged, public only)
npm run build

# 3. Serve the static SPA locally (no backend to run — it is fully static)
npm run dev
```

## Run the tests

```sh
npm test          # vitest run — all unit tests
npm run test:watch
```

Tests MUST cover (Constitution Principle V):

- **Compliance engine** — pass/warn/fail/unknown per check + roll-up precedence
  (`tests/compliance-engine.test.js`).
- **Renovate classification** — `needsAction`/`isAutomerge`/`ageDays` incl. the
  7-day boundary via `hoursOpen > 168` (`tests/renovate-classify.test.js`).
- **Auth session** — PAT token store (`localStorage`), `GET /user` validation (200
  accepts + captures `login`, 401 clears + degrades to public), sign-out clears private
  state, token sent only to `api.github.com` (`tests/auth-session.test.js`).
- **Evidence mapping** — raw GitHub reads → engine `evidence`
  (`tests/github-evidence.test.js`).

## Validation scenarios (map to acceptance criteria)

### US1 — Signing in to reveal your own private repositories (P1)

1. Load the site **signed out** → only the owner's public, non-archived repos appear;
   no private data anywhere (SC-201, FR-202). This is identical to the Phase 1 showcase.
2. Click **Sign in** → a token-entry field appears; **create a fine-grained read-only
   PAT** on GitHub (permissions per Prerequisites), **paste it**, and submit. The app
   validates it with a read-only `GET /user` call and stores it in `localStorage`.
   There is no redirect, no backend, and no owner check — GitHub scopes the PAT to the
   token creator's own repos (FR-201, FR-203, FR-206).
3. After sign-in → the signed-in user's own private, non-archived repos appear
   alongside the owner's public ones (SC-202, FR-201).
4. Confirm archived repos are excluded regardless of visibility (FR-205).
5. **Sign out** → the stored token is cleared; private repos disappear; view returns to
   public-only (SC-207, FR-203). Reloading keeps you signed in (token persists in
   `localStorage`); if the token is later expired/revoked, GitHub returns `401` → the
   app degrades to public-only with a re-entry prompt (FR-218).
6. Confirm no write/state-changing GitHub calls occur in any flow (SC-206, FR-204).

### US2 — Configuration-compliance console (P2)

1. Signed in, each non-`unmanaged` repo shows exactly one rolled-up badge
   (`Compliant`/`Warning`/`Deviating`) (SC-203, FR-208).
2. A repo carrying the `unmanaged` topic shows `Unmanaged` and is not scored
   (FR-211).
3. Expand a badge → every applicable check shows `pass`/`warn`/`fail`/`unknown` with
   a short reason (FR-209).
4. Verify roll-up precedence: any `fail` → `Deviating`; else any `warn` → `Warning`;
   else all pass → `Compliant` (FR-208).
5. Auth-gated checks (branch protection, security alerts) that cannot be evaluated
   render as "unknown / insufficient access" and never change the badge (SC-204,
   FR-212).
6. Spot-check catalogue edge cases: config-sync latest run > 14 days → `fail`;
   devcontainer present but image not pinned → `warn`, absent → `fail`; missing
   lint/test workflow → `fail`, missing release-please/`ci-cd.yml` → `warn`
   (FR-210). See [data-model.md](./data-model.md) for the full catalogue.

### US3 — Renovate PR command-center (P3)

1. Signed in, open the command-center → it lists all open Renovate-authored PRs
   across repos, each linking to GitHub (SC-205, FR-213).
2. Apply **"needs action"** → only non-auto-merge PRs open **strictly more than 7
   days** (FR-214). Verify a PR exactly 7 days old is excluded (edge case).
3. Apply **"auto-merge"** → only PRs whose title begins with `[automerge]` (FR-215).
4. Confirm per-repository open-PR counts are shown (FR-216).
5. Confirm non-Renovate PRs are excluded (FR-217). With no open Renovate PRs, a
   friendly empty state appears (edge case).

### Resilience

- Cancel/fail authentication → falls back to the public showcase with a clear,
  non-fatal message; no private data shown (SC-208, FR-218).
- When some repositories' data cannot be retrieved (rate limits / partial access) →
  the dashboard shows what it can and clearly flags incomplete results (FR-219).

## Privacy invariant to verify

Confirm that **no private repository data is ever written** to `data/snapshot.json`
or any persisted artifact — inspect the built snapshot after signing in and using all
features; it must remain public-only (FR-210, FR-202). All private/compliance/PR
objects are in-memory only for the session.

## Deploy

The single `ci-cd.yml` workflow lints, tests, builds the public snapshot, and deploys
the static site to Cloudflare Pages (first-party steps). The app is **fully static** —
there is no Worker to deploy and no auth deploy secrets. See [plan.md](./plan.md)
Project Structure.
