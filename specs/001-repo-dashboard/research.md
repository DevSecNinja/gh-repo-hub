# Phase 0 Research: Personal GitHub Repo Dashboard

**Feature**: 001-repo-dashboard
**Date**: 2026-07-09

This document resolves the technical unknowns for the implementation plan. Each
decision records what was chosen, why, and the alternatives considered.

> **Scope note (v1)**: v1 is a fully static public showcase with no auth and no
> backend. Decisions marked **[Phase 2]** below (authentication, live API
> compliance, config parsing) are retained for the future GitHub App phase and
> are NOT implemented in v1.

## R1. Front-end stack

- **Decision**: Vanilla HTML/CSS/JavaScript ES modules, no framework, delivered
  as a Progressive Web App with a service worker (network-first for HTML/data,
  cache-first for static assets) using a `__BUILD_ID__` cache-busting stamp.
- **Rationale**: Mandated by Constitution Principle II and III (static-first,
  minimal/zero runtime dependencies) and matches the owner's other PWA apps
  (travel-prep, v60-brew-guide).
- **Alternatives considered**: React/Vue/Svelte — rejected (framework dependency,
  build complexity, violates minimal-deps principle).

## R2. Hosting & deployment

- **Decision**: Cloudflare Pages via the reusable `DevSecNinja/.github`
  `pages.yml` workflow (`cloudflare-production: true`, `github-pages: false`).
  Preview deploys on PRs, production on the default branch (or on release).
  Requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repo secrets and a
  pinned `wrangler-version`.
- **Rationale**: Confirmed the shared workflow supports Cloudflare Pages
  (preview/acceptance/production). Cloudflare Pages colocates naturally with the
  Cloudflare Worker used for OAuth.
- **Alternatives considered**: GitHub Pages — rejected because it cannot host the
  serverless Worker needed for the OAuth token exchange.

## R3. Authentication (owner sign-in) — [Phase 2]

- **v1 decision**: Authenticated features are **deferred to Phase 2 (GitHub
  App)**. v1 has no sign-in, so the OAuth Authorization Code + Worker approach
  below is retained only as the Phase 2 starting point. For v1, ignore R3/R4.
- **[Phase 2] Decision**: A GitHub **App** using the **Authorization Code flow**. The
  browser redirects to GitHub for consent; the returned `code` is exchanged for a
  token by a minimal, stateless **Cloudflare Worker** that holds the client
  secret in its environment. The Worker returns the access token to the SPA,
  which keeps it in memory / session storage only.
- **Rationale**: With a Worker available (Constitution Principle II bounded
  exception), the Authorization Code flow is the standard, best-UX web sign-in and
  avoids the Device Flow's browser CORS problem. The client secret never reaches
  the browser.
- **Alternatives considered**:
  - Device Flow — rejected: token/polling endpoints are not reliably
    browser-callable (CORS); worse UX (code entry).
  - User-pasted PAT — rejected: poor UX, easy to mishandle.
  - GitHub App — deferred: heavier setup; revisit if fine-grained read-only
    tokens become a hard requirement (see R4).

## R4. Token scopes & the least-privilege tension — [Phase 2]

- **Decision**: Request classic OAuth scopes `repo`, `read:org`, and
  `security_events`. Enforce read-only behaviour in application code (no write
  calls are ever made; see FR-031).
- **Rationale**: Reading **private** repositories, branch protection, and
  security alerts via an OAuth App requires the classic `repo` scope, which is
  read/write (GitHub provides no read-only private scope for OAuth Apps).
  `security_events` is needed for code/secret-scanning alerts; `read:org` helps
  resolve org membership/teams if ever needed.
- **⚠ Constitutional note**: This is a partial tension with Principle IV
  ("read-only scopes sufficient"). The `repo` scope is broader than desired. It is
  accepted for v1 and tracked in Complexity Tracking, with a recommended future
  migration to a **GitHub App** (fine-grained, genuinely read-only) if strict
  least privilege is required. Signed-out users use only the prebuilt public
  snapshot and need no token.
- **Alternatives considered**: Fine-grained PAT — not issuable via OAuth flow;
  GitHub App — deferred as above.

## R5. Data loading strategy

- **Decision**: Two data paths.
  1. **Signed-out public showcase**: served from a prebuilt `snapshot.json`
     generated in CI by a Node script (`scripts/generate-snapshot.mjs`) at deploy
     time and on a schedule, containing only public, non-archived repositories and
     no compliance details.
  2. **Signed-in console**: live GitHub API calls using the owner's OAuth token
     (5,000 req/hr) for private repos and all compliance checks.
- **Rationale**: Unauthenticated visitors share GitHub's ~60 req/hr limit — far
  too low for a live public showcase. A prebuilt snapshot removes per-visitor API
  usage entirely (Clarification Q2).
- **Alternatives considered**: Live API on every load (rejected: rate limits,
  slow, exposes usage to anonymous visitors); fully prebuilt incl. compliance
  (rejected: compliance needs private/authorized data and should be live).

## R6. GitHub API usage per data need

> v1 uses only the repo-list, homepage, last-commit/push, topics, license, and
> description fields (all public, read in CI). All compliance/PR endpoints below
> are **[Phase 2]**.

- **Decision**:
  - **Repo list**: REST `GET /user/repos` (signed in) / `GET /users/{owner}/repos`
    (snapshot build), filtering `archived == false`; visibility drives the
    public/private split.
  - **Site link**: repo `homepage` field only (Clarification: no Pages
    auto-detect).
  - **Last commit / push**: repo `pushed_at`; latest default-branch commit via
    `GET /repos/{o}/{r}/commits?per_page=1` when a precise commit date is needed.
  - **Topics** (incl. `unmanaged`): repo `topics`.
  - **File-presence checks** (renovate.json5, CODEOWNERS, README, LICENSE,
    devcontainer, workflows): REST `GET /repos/{o}/{r}/contents/{path}` (404 =
    absent) or the Git Trees API for a single recursive listing per repo.
  - **Renovate config extends**: fetch `renovate.json5` (fallbacks: `.json`,
    `.renovaterc*`), parse, assert `extends` includes `github>DevSecNinja/.github`.
  - **Dependency Dashboard**: `GET /repos/{o}/{r}/issues` filtered to the Renovate
    dashboard issue (author `renovate[bot]`, dashboard label/title).
  - **Config-sync recency**: `GET /repos/{o}/{r}/actions/workflows` +
    latest run `created_at` for the config-sync workflow; compliant if ≤ 14 days.
  - **CI/CD workflows**: list workflow files; fail if lint/test missing, warn if
    release-please/`ci-cd.yml` missing.
  - **License**: repo `license` field.
  - **Description**: repo `description` field.
  - **Branch protection**: `GET /repos/{o}/{r}/branches/{default}/protection`
    (requires auth; 403/404 handled as unknown/requires-sign-in).
  - **Security alerts**: `GET /repos/{o}/{r}/dependabot/alerts?state=open` and
    `GET /repos/{o}/{r}/secret-scanning/alerts?state=open` (auth + scope; degrade
    to unknown on 403).
  - **Renovate PRs**: `GET /repos/{o}/{r}/pulls?state=open`, filter author
    `renovate[bot]`; age from `created_at`; auto-merge from `[automerge]` title
    prefix.
- **Rationale**: Uses documented REST endpoints; the Git Trees API minimises
  per-file round-trips for presence checks.
- **Alternatives considered**: One large GraphQL query — viable optimisation but
  deferred; REST is simpler to reason about and test first. A GraphQL batching
  pass can be added later if request volume becomes a problem.

## R7. Config parsing (JSON5 / JSONC) — [Phase 2]

- **Decision**: Parse `renovate.json5` and `devcontainer.json` (JSONC) with the
  `json5` package (small, widely used, MIT). Used both in the Node snapshot
  builder and, if needed client-side, as the single small runtime parsing dep.
- **Rationale**: Renovate config is JSON5 and devcontainer files allow comments;
  a correct parser is safer than regex for `extends`/`image` extraction.
- **Alternatives considered**: Hand-rolled tolerant parser/regex — rejected as
  fragile; risks false compliance results. `json5` is the minimal trusted option
  (Principle III) and will be pinned + Renovate-managed.

## R8. Testing

- **Decision**: `vitest` for unit tests of pure logic: compliance evaluation
  (pass/warn/fail per check), badge roll-up, Renovate PR classification
  (needs-action / automerge), snapshot shaping, and config parsing helpers. Mock
  GitHub API responses with fixtures.
- **Rationale**: Matches the owner's convention (Principle V) and the logic is
  highly unit-testable and the highest-risk area.
- **Alternatives considered**: Jest — rejected (heavier, not the house standard).

## R9. Snapshot build & refresh mechanics

- **Decision**: `scripts/generate-snapshot.mjs` runs in `ci-cd.yml` as a
  pre-deploy build step (writing `data/snapshot.json` into the deployed asset
  path) and on a scheduled workflow trigger (redeploy). It uses a token with
  public read access (the workflow `GITHUB_TOKEN`) since only public data is
  captured.
- **Rationale**: Keeps the public view fresh without per-visitor API calls; a
  slightly stale snapshot is acceptable (Clarification / edge case).
- **Alternatives considered**: Client-side unauthenticated fetch — rejected (rate
  limits). Cron in a Worker writing to KV — rejected (adds Worker state, violates
  the stateless-Worker constraint in Principle II).

## Resolved unknowns

All Technical Context items are resolved; no `NEEDS CLARIFICATION` markers
remain. The one flagged tradeoff (R4 OAuth `repo` scope breadth) is an accepted,
documented deviation tracked in the plan's Complexity Tracking.
