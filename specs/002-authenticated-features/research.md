# Phase 0 Research: Authenticated Features (fine-grained PAT — Phase 2)

**Feature**: 002-authenticated-features
**Date**: 2026-07-11

This document resolves the technical unknowns for Phase 2. Each decision records
what was chosen, why, and the alternatives considered. All three open questions from
the spec's Clarifications (auth mechanism, session persistence, compliance
computation locus) are resolved here and drive the design.

> **Context**: Phase 2 is strictly additive over the Phase 1 static public showcase
> (`001-repo-dashboard`). The Phase 1 public data path (`data/snapshot.json`) is
> unchanged. This research supersedes the old `001` R3/R4 OAuth decisions **and** the
> interim GitHub App OAuth user-to-server (Worker code-exchange) approach with a
> **user-supplied, fine-grained, read-only GitHub Personal Access Token (PAT)** held
> entirely client-side, per Constitution v1.4.0 (fully static — no backend).

## R1. Authentication mechanism — user-supplied fine-grained, read-only PAT

- **Decision**: The owner authenticates by **pasting a fine-grained, READ-ONLY GitHub
  Personal Access Token (PAT)** into the app. The app is **fully static** — there is
  **NO backend, NO Worker, and NO OAuth flow**. On entry (and on reload) the token is
  validated with a single read-only `GET /user` call (which also captures the user's
  `login` for display); on `401`/`403` it is rejected and the app degrades to the
  public view and prompts re-entry. After sign-in the browser makes **live
  authenticated GitHub API reads directly** with the token, scoped to the signed-in
  user's own repositories. The token is sent ONLY to `api.github.com` and never to any
  backend (there is none) or third party. There is **no owner-identity check**, **no
  GitHub App**, **no client secret**, **no `code`/`state` exchange**, and **no
  installation-token minting**.
- **Rationale**: A user-supplied fine-grained PAT is genuinely least-privilege
  (read-only, per-permission) and — crucially — requires **no backend at all**,
  returning the app to a fully static posture (Constitution Principle II, v1.4.0) and
  removing the only server-side secret custody. GitHub inherently scopes a fine-grained
  PAT to the token creator, so a signed-in user only ever sees their OWN private repos
  and never anyone else's — satisfying FR-206 without any gate. It satisfies Principle
  IV (fine-grained read-only, per-user scoping) and Principle II (no backend). It
  replaces both the old OAuth `repo`-scope design (`001/contracts/worker-oauth.md`) and
  the interim GitHub App OAuth code-exchange Worker.
- **Tradeoff analysis (PAT vs OAuth/Worker)**: The GitHub App OAuth user-to-server
  flow issued **short-lived (~1h)** tokens but required a **backend Worker**, a client
  secret, `code`/`state`/CSRF handling, CORS gating, and deploy secrets. The PAT model
  trades a **longer-lived client-side credential** for a **fully static app with zero
  auth deploy secrets and no server-side attack surface**. For a **single-owner static
  dashboard**, this is acceptable and arguably safer overall: the token is fine-grained
  read-only (no write access anywhere), held only in the owner's browser, sent solely
  to `api.github.com`, hardened by a strict Content-Security-Policy, and **revocable in
  one click** on GitHub. The removed backend eliminated a whole class of server-side
  risks (secret leakage, CORS misconfig, code-exchange bugs). The longer credential
  lifetime is the sole downside and is well-mitigated for this use case.
- **Alternatives considered**:
  - **GitHub App OAuth user-to-server via a stateless Worker** (interim design) —
    rejected: requires a backend and a client secret, breaking the fully-static
    posture; the short-lived-token benefit does not outweigh the added server-side
    surface and deploy secrets for a single-owner dashboard.
  - **OAuth App Authorization Code + `repo` scope** (old `001` design) — rejected:
    classic `repo` scope is read/write and broader than needed; violates Principle IV.
  - **Owner-identity gate + installation-token minting** — rejected as unnecessary
    complexity: GitHub's fine-grained PAT scoping already prevents cross-user private
    exposure, so an owner check adds no security value.
  - **OAuth Device Flow** — rejected: browser CORS issues on token/poll endpoints;
    worse UX and still no least-privilege gain over a fine-grained PAT.

## R2. Why no backend is needed (Constitution Principle II)

- **Decision**: Introduce **no backend of any kind**. Authentication is entirely
  client-side using the user-supplied PAT.
- **Rationale**: Unlike an OAuth code exchange (which needs a client secret that must
  never reach the browser), a user-supplied PAT is provided directly by the owner, so
  there is nothing to keep server-side. The app validates it with `GET /user` and uses
  it for read-only reads — all in the browser. This is the strongest possible
  static-first posture and removes the only prior Principle II exception.
- **Alternatives considered**: Stateless Worker for OAuth code exchange — rejected
  (adds a backend, a client secret, and deploy secrets that the PAT model makes
  unnecessary). CI-baked authenticated snapshot — rejected (would persist private data,
  violating the privacy requirement).

## R3. No OAuth code exchange, JWT signing, or installation minting (all removed)

- **Decision**: The app performs a single read-only `GET /user` validation and then
  direct read-only GitHub reads. It does **not** perform an OAuth `code` exchange, does
  **not** sign a GitHub App JWT, does not use any App private key, and does not call the
  installations access-tokens API. All of these are **removed** along with the Worker.
- **Rationale**: A user-supplied fine-grained PAT is already read-only and inherently
  scoped by GitHub to the token creator, so none of the OAuth/App machinery is needed.
  Removing it keeps the app fully static and zero-backend (Principles II & III).
- **Alternatives considered**: Retaining the OAuth code exchange / installation-token
  minting — rejected (unnecessary backend and secrets, as above).

## R4. Session persistence & lifetime

- **Decision**: Store the user-supplied PAT in the browser's **`localStorage`** — it
  persists across reloads **and browser restarts** until the user signs out or the
  token expires/is revoked GitHub-side. A fine-grained PAT carries its own GitHub-side
  expiry; the app does **not** re-authenticate on a fixed cadence and does **not** track
  a separate `expiresAt`. It re-validates via `GET /user` on load and treats any `401`
  from GitHub as expiry/revocation → degrade to public-only and prompt re-entry.
  Sign-out clears `localStorage` and drops all in-memory private state.
- **Rationale**: For a single-owner dashboard, `localStorage` gives a smooth
  "paste once, stay signed in" experience without hourly re-auth. The longer exposure
  window is mitigated by fine-grained read-only scope, a strict Content-Security-Policy
  (limiting XSS blast radius), sending the token only to `api.github.com`, and one-click
  revocation on GitHub (Principle IV).
- **Alternatives considered**: `sessionStorage` — rejected (cleared on tab close,
  forcing re-paste every session; unnecessary for a single-owner PAT the user controls
  and can revoke). In-memory only — rejected (lost on reload; worst UX). Cookies —
  rejected (unnecessary; the token is a bearer used only client-side).

## R5. Two-tier access & data-path selection

- **Decision**: Two data paths, chosen by auth state.
  1. **Signed-out**: the Phase 1 prebuilt `data/snapshot.json` (public, non-archived
     only). Identical to Phase 1; no private data anywhere.
  2. **Signed-in**: live authenticated GitHub reads with the user-supplied fine-grained
     PAT — merges the signed-in user's own private, non-archived repositories with
     the public set, and drives compliance + Renovate views. Held in memory only for
     the session.
- **Rationale**: Preserves the two-tier model exactly (Principle IV, FR-202) and the
  strong static-first posture for anonymous visitors, while enabling live private
  reads scoped to the authenticated user.
- **Alternatives considered**: Live reads for everyone — rejected (anonymous 60
  req/hr limit; exposes private-fetch code paths). Prebuilt authenticated snapshot —
  rejected (persists private data; violates FR-210 privacy rule).

## R6. GitHub API usage per data need (authenticated, read-only)

- **Decision** (all read-only; user-supplied fine-grained PAT):
  - **Repo list**: REST `GET /user/repos?affiliation=owner` for the signed-in user's
    own repositories (visibility included), filter `archived == false`; visibility
    drives public/private split.
  - **File-presence** (renovate config, CODEOWNERS, README, LICENSE, devcontainer,
    workflow files): one **Git Trees API** recursive listing per repo
    (`GET /repos/{o}/{r}/git/trees/{default}?recursive=1`) to minimise round-trips;
    fall back to `GET /repos/{o}/{r}/contents/{path}` (404 = absent).
  - **Renovate `extends`**: fetch `renovate.json5` (fallbacks `.json`,
    `.renovaterc*`), parse with `json5`, assert `extends` includes
    `github>DevSecNinja/.github`.
  - **Dependency Dashboard**: `GET /repos/{o}/{r}/issues` filtered to the Renovate
    dashboard issue (author `renovate[bot]`, dashboard title/label).
  - **config-sync recency**: `GET /repos/{o}/{r}/actions/workflows` + latest run
    `created_at`; `fail` if workflow missing OR latest run > 14 days.
  - **CI/CD workflows**: list workflow files; `fail` if lint OR test missing; `warn`
    if release-please OR `ci-cd.yml` missing.
  - **Description / homepage / license / name**: repo object fields.
  - **Branch protection** (auth-gated): `GET /repos/{o}/{r}/branches/{default}/protection`
    — 403/404 → `unknown` ("insufficient access").
  - **Security alerts** (auth-gated): `GET /repos/{o}/{r}/dependabot/alerts?state=open`
    and `.../secret-scanning/alerts?state=open` — 403 → `unknown`.
  - **Renovate PRs**: `GET /repos/{o}/{r}/pulls?state=open`, filter author
    `renovate[bot]`; age from `created_at`; auto-merge from `[automerge]` title
    prefix.
- **Rationale**: Documented REST endpoints; Git Trees minimises per-file requests;
  auth-gated endpoints degrade to `unknown` rather than failing the roll-up
  (FR-212).
- **Alternatives considered**: One large GraphQL query — a viable optimisation but
  deferred; REST is simpler to test with fixtures first.

## R7. Compliance computation locus — client-side at view time

- **Decision**: Compliance is computed **CLIENT-SIDE at view time** by a pure
  in-browser engine (`compliance/engine.js`) operating over the live authenticated
  reads. The engine does no I/O — it receives already-fetched `evidence` and returns
  `RepositoryCompliance`, so it is fully unit-testable. **No private repository data
  is ever persisted to disk or baked into any static/public snapshot** — it exists
  only in memory during the session.
- **Rationale**: Matches Clarification Q3 and FR-210's privacy rule; keeps the public
  snapshot free of private data; isolates all rule logic in a pure, testable module
  (Principle V). Reuses `001/contracts/compliance-engine.md` verbatim in intent.
- **Alternatives considered**: Precomputed authenticated snapshot — rejected
  (persists private data). Server-side compliance — rejected (there is no backend; all
  compliance logic stays a pure client-side module).

## R8. Renovate classification helper

- **Decision**: Reuse the `classifyRenovatePR(pr, now)` helper design:
  `isAutomerge = title starts with '[automerge]'`;
  `ageDays = floor((now − createdAt) / 1 day)` (display only);
  `hoursOpen = (now − createdAt) / 1 hour`;
  `needsAction = !isAutomerge && hoursOpen > 168` (strictly greater than 7×24h — a
  PR open exactly 168h is NOT "needs action", but one open 7 days + a few hours,
  still `ageDays == 7`, IS). Only PRs whose author login is `renovate[bot]` are
  aggregated. Per-repository open-PR counts are derived by grouping.
- **Rationale**: Directly encodes FR-213…FR-217 and the "open longer than 7 days"
  boundary via fractional-precise elapsed time (not the floored `ageDays`, which
  would require ≥8 full days); pure and trivially unit-testable.
- **Alternatives considered**: Age from `updated_at` — rejected (spec measures age
  from creation time). Server-side aggregation — rejected (there is no backend; keep it
  client-side).

## R9. Client-side token security & CSP (no backend)

- **Decision**: With no backend, security centers on the client-side token custody.
  The PAT is stored in `localStorage`, sent ONLY to `https://api.github.com` with an
  `Authorization: Bearer` header for read-only requests, and never to any other origin.
  `index.html` enforces a **strict Content-Security-Policy**: `default-src 'self'`;
  `connect-src 'self' https://api.github.com`; `script-src 'self'` (no inline/eval);
  `object-src 'none'`; `base-uri 'none'`; `frame-ancestors 'none'`. No third-party
  origins are permitted. The token is validated with a read-only `GET /user` on entry
  and on load; any `401` clears it and degrades to public-only. The owner can revoke
  the PAT on GitHub at any time. There is **no `GET /user` owner-identity gate** —
  GitHub's fine-grained PAT scoping inherently limits the signed-in user to their own
  resources.
- **Rationale**: A fully static app has no server-side attack surface or secret
  custody; the residual risk is the stored client-side token, which the CSP,
  least-privilege read-only scope, `api.github.com`-only egress, and easy revocation
  mitigate — the least-privilege posture the Constitution Check depends on. Cross-user
  private exposure is prevented by GitHub's token scoping, not by any gate.
- **Alternatives considered**: Permissive/wildcard CSP `connect-src` — rejected (would
  allow the token to be exfiltrated to arbitrary origins). Storing the token
  unencrypted in a cookie — rejected (unnecessary; a `localStorage` bearer used only
  client-side is simpler and not sent automatically to any origin). Retaining an
  owner-identity check — rejected (adds no security value given per-user PAT scoping).

## R10. Dependencies & testing

- **Decision**: Browser client stays zero-runtime-dependency except the single small,
  trusted, pinned, Renovate-managed `json5` parser for compliance config. There is
  **no backend/Worker and no `wrangler` tooling**. Tests use the
  existing `vitest`/`jsdom`/`ajv`/`axe-core` stack: unit tests for the compliance
  engine, badge roll-up, `classifyRenovatePR` (incl. 7-day boundary), evidence
  mappers, and the token store + `GET /user` validation helpers (token accepted on 200,
  cleared on 401, sent only to `api.github.com`).
- **Rationale**: Honours Principle III (minimal deps) and Principle V (vitest,
  fixtures for the highest-risk pure logic).
- **Alternatives considered**: Adding a framework or HTTP client library — rejected
  (native `fetch` suffices; frameworks violate minimal-deps).

## Resolved unknowns

All Technical Context items are resolved; no `NEEDS CLARIFICATION` markers remain.
There is **no backend** to justify — the app is fully static (Constitution Principle II,
v1.4.0). The prior OAuth `repo`-scope least-privilege tension from Phase 1 research and
the interim GitHub App OAuth code-exchange Worker are both **eliminated** by adopting a
user-supplied, fine-grained, read-only GitHub PAT held entirely client-side; GitHub's
fine-grained PAT scoping inherently prevents cross-user private exposure (Constitution
v1.4.0, Principle IV).
