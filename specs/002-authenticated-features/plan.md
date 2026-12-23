# Implementation Plan: Authenticated Features (fine-grained PAT — Phase 2)

**Branch**: `002-authenticated-features` | **Date**: 2026-07-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-authenticated-features/spec.md`

## Summary

Phase 2 layers owner-authenticated capabilities on top of the fully static Phase 1
public showcase, strictly additively. When the owner signs in with a **user-supplied,
fine-grained, read-only GitHub Personal Access Token (PAT)**, the dashboard (1) reveals
the owner's private, non-archived
repositories alongside the public ones, (2) renders a per-repository
configuration-compliance badge (`Compliant`/`Warning`/`Deviating`/`Unmanaged`) that
expands to individual pass/warn/fail/unknown checks, and (3) provides a Renovate PR
command-center aggregating all open Renovate-authored PRs, filterable by "needs
action" and "auto-merge".

The app is **fully static** — there is **NO backend, NO Worker, and NO OAuth flow**.
The user creates a fine-grained, read-only PAT scoped to their own account and
**pastes it into the app**. The token is validated with a single read-only
`GET /user` call (which also captures the user's `login` for display) and then held
**entirely client-side in `localStorage`**. There is **no owner-identity gate, no
GitHub App, no client secret, no `code`/`state` exchange, and no installation-token
minting** — GitHub inherently scopes the fine-grained PAT to the token creator, so a
non-owner who signs in with their own PAT can only ever see their OWN repositories.
The browser performs **live authenticated GitHub API reads directly** with the token
against the signed-in user's own repos (public + private they can access). The token
is sent ONLY to `api.github.com` for read-only requests — never to any backend (there
is none) or third party. The token persists across reloads and browser restarts until
sign-out or a GitHub `401` (expired/revoked), at which point the app degrades to
public-only and prompts re-entry. A strict **Content-Security-Policy** is enforced in
`index.html` to reduce the XSS blast radius of the stored token. Compliance is computed
**client-side at view time** by a pure in-browser engine over those live reads.
**Private repository data is never persisted to disk or baked into any static/public
snapshot** — it exists only in memory during the authenticated session.

This plan reuses the previously-drafted Phase 2 design from
`specs/001-repo-dashboard/` (data-model compliance entities and
`contracts/compliance-engine.md`), and **replaces** the old
`contracts/worker-oauth.md` (broad OAuth `repo` scope, read/write) and the interim
GitHub App OAuth code-exchange Worker with a new **client-side PAT auth** contract
(`contracts/pat-auth.md`) — a user-supplied fine-grained, read-only token held
entirely in the browser, per the constitution's least-privilege and static-first
posture.

## Technical Context

**Language/Version**: JavaScript (ES2022 modules) for the browser client (vanilla,
no framework); Node.js ≥24 for tests/tooling. There is **no server-side code** — the
app is fully static.

**Primary Dependencies**: Zero runtime deps in the browser client (vanilla ES
modules, consistent with Phase 1). There is **no backend/Worker**, so no server-side
dependencies. Client compliance config parsing needs `json5` (small, MIT,
pinned, Renovate-managed) to read `renovate.json5`/`devcontainer.json` — the single
new small dependency. Dev/test: existing `vitest`, `jsdom`, `ajv`, `axe-core`.

**Storage**: Nothing persisted anywhere except the user-supplied PAT in the browser's
`localStorage` (client-side only). Ephemeral in-memory domain objects hold all
private/compliance/PR data for the session. No private data written to
`data/snapshot.json` (public snapshot unchanged from Phase 1). No backend, KV, or DB.

**Testing**: `vitest` unit tests for all pure logic — compliance engine
(pass/warn/fail/unknown per check), badge roll-up precedence, `classifyRenovatePR`
(needs-action / automerge / ageDays), the GitHub-read → evidence mappers, and the
token store + `GET /user` validation helpers (token accepted on 200, cleared on 401,
sent only to `api.github.com`). GitHub API responses mocked via fixtures.

**Target Platform**: Modern evergreen browsers (PWA). Cloudflare Pages (static assets
only). No serverless functions or Workers.

**Project Type**: Fully static PWA — no backend of any kind.

**Performance Goals**: Signed-out first paint unchanged (prebuilt snapshot, zero API
calls). Signed-in reads use the signed-in user's authenticated 5,000 req/hr budget;
batch per-repo file-presence via the Git Trees API to minimise round-trips.

**Constraints**: Strictly read-only against GitHub (no writes/state changes). The PAT
is held client-side in `localStorage`, sent ONLY to `api.github.com`, and never to any
backend (there is none) or third party. A strict Content-Security-Policy is enforced
to reduce the XSS blast radius of the stored token. Private data in-memory only; never
persisted. Two-tier access model preserved exactly (Principle IV).

**Scale/Scope**: Public showcase is the owner's account (DevSecNinja); any signed-in
user sees their own repos (tens–low-hundreds); three
authenticated capabilities (private repos, compliance console, Renovate
command-center) atop the unchanged public showcase.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.
Evaluated against Constitution **v1.4.0** (Principle II now fully static — the
Worker exception is neutralized; Principle IV token custody is a user-supplied
fine-grained, read-only PAT held client-side)._

| Principle                                 | Status           | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Spec-Driven Development                | ✅ Pass          | Full cycle followed: constitution → specify → clarify (questions resolved) → plan. Artifacts updated in place for the v1.4.0 auth change.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| II. Static-First & Serverless             | ✅ Pass          | The app is **fully static** — there is **NO backend, NO serverless function, and NO token-exchange Worker**. Authenticated features are powered entirely by a user-supplied token held client-side. The previous single-Worker exception is **removed**: no server-side code, no client secret, no `code`/`state` exchange, no CORS-locked route. Everything is static; the public snapshot is unchanged. This is the strongest possible static-first posture.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| III. Minimal, Trusted Dependencies        | ✅ Pass          | Browser client stays zero-runtime-dependency. No backend, so no server-side dependencies and no `wrangler` tooling. One new small, trusted, pinned, Renovate-managed dep (`json5`) for compliance config parsing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| IV. Least-Privilege, Privacy-Aware Access | ✅ Pass (v1.4.0) | A **user-supplied, fine-grained, read-only GitHub PAT** provides the strongest available least-privilege posture for reading the signed-in user's own private repos, branch protection, and security alerts — no write scopes. The token is held **client-side in `localStorage`**, sent ONLY to `api.github.com`, and never to any backend (there is none) or third party. A strict **Content-Security-Policy** reduces the XSS blast radius of the stored token, and the owner can **revoke** the PAT at any time on GitHub. Two-tier model preserved: signed-out = owner's public snapshot only; signed-in = the signed-in user's OWN private repos additionally. Privacy is enforced **inherently by GitHub**, which scopes the fine-grained PAT to the token creator — so one user can never see another user's private data, with **no shared/privileged token** and **no owner-identity gate** needed. |
| V. Quality Gates & Conventional Workflow  | ✅ Pass          | `vitest` unit tests for all pure logic and the token store / `GET /user` validation helpers; Conventional Commits; spaces; single `ci-cd.yml` (lint + test + snapshot build + Pages deploy, first-party steps — no Worker deploy needed); Renovate preset manages the new dep and pinned tool versions; `mise`-pinned toolchain.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

**Gate result**: PASS against Constitution **v1.4.0**. There is **no Principle II
exception to justify** — the app is fully static with no backend. The longer-lived
client-side credential is mitigated by fine-grained read-only scope, client-side-only
custody in `localStorage`, a strict Content-Security-Policy, and easy revocation on
GitHub (see Complexity Tracking).

## Project Structure

### Documentation (this feature)

```text
specs/002-authenticated-features/
├── plan.md              # This file
├── research.md          # Phase 0 decisions (client-side PAT auth, GET /user validation, live reads)
├── data-model.md        # Phase 2 entities (session/PAT, private repo, compliance, RenovatePR)
├── quickstart.md        # Validation guide (paste PAT → private repos → compliance → Renovate)
├── contracts/
│   ├── pat-auth.md              # NEW: client-side PAT auth contract (no backend)
│   ├── compliance-engine.md     # Reused/updated client-side engine contract
│   └── renovate-classification.md  # classifyRenovatePR helper contract
└── tasks.md             # /speckit.tasks output (NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
index.html                     # SPA shell — add PAT token-entry/sign-out control + auth-gated views; enforce a strict Content-Security-Policy (meta or headers)
manifest.webmanifest
service-worker.js              # unchanged pattern (__BUILD_ID__ stamped at deploy)
assets/
├── css/                       # styles (+ token-entry form, compliance badges, command-center)
└── js/
    ├── main.js                # bootstrap: choose public snapshot vs authenticated live reads
    ├── snapshot.js            # (Phase 1) load public data/snapshot.json — unchanged
    ├── auth/
    │   └── session.js         # client-side PAT token store (localStorage), GET /user validation, sign-in (paste)/sign-out, 401 handling
    ├── github/
    │   └── client.js          # live authenticated read-only GitHub API reads (repos, files, PRs, protection, alerts)
    ├── compliance/
    │   ├── engine.js          # pure evaluateRepository(repo, evidence, context)
    │   └── evidence.js        # map raw GitHub reads → engine `evidence` inputs
    ├── renovate/
    │   └── classify.js        # classifyRenovatePR(pr, now)
    └── ui/
        ├── auth-controls.js   # PAT token-entry / sign-out UI + degraded/partial states
        ├── compliance-badge.js# badge + expandable check list
        └── renovate-center.js # command-center view + needs-action/auto-merge filters

scripts/
├── generate-snapshot.mjs     # (Phase 1) public snapshot — UNCHANGED (no private data)
└── build.mjs                 # (Phase 1) static build — unchanged

data/
└── snapshot.json             # generated public artifact — UNCHANGED (public only)

tests/
├── compliance-engine.test.js # pass/warn/fail/unknown per check + roll-up precedence
├── renovate-classify.test.js # needsAction / isAutomerge / ageDays + 7-day boundary
├── auth-session.test.js      # PAT token store (localStorage), GET /user validation (200 accept / 401 clear), sign-out clears private state, token sent only to api.github.com
└── github-evidence.test.js   # raw reads → evidence mapping (fixtures)

.github/workflows/
└── ci-cd.yml                 # lint + test + snapshot build + Pages deploy (unchanged: reuses reusable DevSecNinja/.github pages.yml) — no Worker deploy (fully static)
```

**Structure Decision**: Keep the Phase 1 static PWA exactly as-is (public path
unchanged) and add small, focused vanilla ES-module directories for `auth/`,
`github/`, `compliance/`, and `renovate/`, plus auth-aware UI modules. The `auth/`
module is a small client-side PAT token store (paste + `localStorage` + `GET /user`
validation) — there is **no `worker/` directory and no backend of any kind**.
`index.html` gains a token-entry/sign-out control and a strict Content-Security-Policy
that restricts `connect-src` to `'self' https://api.github.com`. No framework, no
bundler; the compliance/classification logic is pure and fully unit-testable, matching
Phase 1 conventions and Principle V. Cloudflare **Pages** deployment is unchanged — it
continues to use the reusable `DevSecNinja/.github` `pages.yml` workflow; the app
remains fully static with no additional deploy step or auth secrets.

## Complexity Tracking

> Principle II ("Static-First & Serverless") is now fully satisfied: the app has **no
> backend**. The previous stateless Worker and the GitHub App OAuth code-exchange were
> **removed**, returning the dashboard to a fully static posture. The table below
> records the one remaining runtime dependency and the tradeoff of the client-side
> credential.

| Item                                                                 | Why Needed                                                                                                                                                                                                             | Notes / Mitigations                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Client-side PAT custody** (longer-lived credential in the browser) | Authenticated features (private repos, compliance, Renovate) require a token to read the signed-in user's own data. With no backend, the user supplies a fine-grained, read-only PAT that lives in `localStorage`.     | **Tradeoff vs the removed Worker/OAuth design**: the Worker + GitHub App OAuth flow issued short-lived (~1h) tokens but required a backend, a client secret, `code`/`state`/CSRF handling, CORS gating, and deploy secrets (`GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `ALLOWED_ORIGIN`). Removing it makes the app **fully static, simpler, and with zero auth deploy secrets** (strengthening Principle II). The cost is a longer-lived client-side credential, **mitigated** by: fine-grained **read-only** scope (least privilege — no write access anywhere); **client-side-only** custody sent solely to `api.github.com`; a **strict Content-Security-Policy** limiting XSS blast radius; and **easy revocation** on GitHub at any time (the app treats a `401` as "re-enter token"). GitHub inherently scopes the PAT to the token creator, so no owner-identity gate is needed (FR-206, Principle IV). |
| **One new runtime dep: `json5`** (client compliance parsing)         | Renovate config (`renovate.json5`) and `devcontainer.json` (JSONC) must be parsed correctly to evaluate the `renovate-config` and `devcontainer` checks; a tolerant, correct parser prevents false compliance results. | **Regex/hand-rolled parser** — rejected as fragile and risking incorrect compliance verdicts. `json5` clears Principle III's "equivalently reputable" bar: it is ubiquitous, MIT-licensed, high-trust, pinned, and Renovate-managed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

## Future Phases

None planned beyond Phase 2. Potential later optimisation (not in scope): batch
authenticated reads via a single GraphQL query if request volume becomes a concern
(REST is used first for simplicity and testability).
