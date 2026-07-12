---

description: "Task list for Authenticated Features (fine-grained PAT — Phase 2)"
---

# Tasks: Authenticated Features (fine-grained PAT — Phase 2)

**Input**: Design documents from `specs/002-authenticated-features/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md,
contracts/pat-auth.md, contracts/compliance-engine.md,
contracts/renovate-classification.md, quickstart.md

**Tests**: Included. Constitution Principle V mandates `vitest` unit coverage for
all changed pure logic plus an accessibility pass for new UI, so test tasks are
part of this plan.

## Context: this is a PIVOT, not a greenfield build

Most of this feature was already implemented under an OAuth/GitHub-App/Worker
design and is being pivoted to a **fully-static, user-supplied, fine-grained,
read-only Personal Access Token (PAT)** held client-side in `localStorage`. Tasks
below therefore fall into three kinds, called out in each description:

- **[PIVOT-REMOVE]** — delete/undo the old OAuth/Worker pieces.
- **[NEW-PAT]** — new or rewritten code for the client-side PAT design.
- **[REUSE-VERIFY]** — already-correct code kept as-is; task only wires/verifies it.

### Already implemented & CORRECT (reused as-is — no rebuild)

- `assets/js/github/client.js` — token-injected READ-ONLY client (repos, trees,
  files, workflows, issues, branch protection, dependabot/secret alerts, open PRs).
- `assets/js/compliance/engine.js` + `assets/js/compliance/evidence.js` — pure
  engine + evidence mapper (13 checks).
- `assets/js/renovate/classify.js` — pure classifier (`hoursOpen > 168`).
- `assets/js/ui/compliance-badge.js`, `assets/js/ui/renovate-center.js`.
- Tests: `compliance-engine.test.js`, `github-evidence.test.js`,
  `renovate-classify.test.js`, `readonly-access.test.js`, `a11y.test.js`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1 / US2 / US3 (Setup, Foundational, Polish carry no story label)
- Paths are repository-root-relative

## Path Conventions

Fully static PWA at repository root: `index.html`, `assets/js/**`, `tests/**`,
`scripts/**`, `.github/workflows/**`. No `src/` and **no backend of any kind**.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project-level dependency and script cleanup for the static pivot.

- [X] T001 [PIVOT-REMOVE] Remove the `worker:dev` and `worker:deploy` npm scripts and the `wrangler` devDependency (`4.107.1`) from `package.json`; keep `json5` (used by compliance evidence parsing) and the `vitest`/`jsdom`/`ajv`/`axe-core` dev tooling.
- [X] T002 [P] [REUSE-VERIFY] Confirm `json5` remains a pinned runtime dependency in `package.json` for `renovate.json5`/`devcontainer.json` parsing, and run `npm install` to refresh `package-lock.json` after T001.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Remove the OAuth/Worker substrate and stand up the shared client-side
PAT primitives (`config.js`, `session.js`) that every user story imports.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 [P] [PIVOT-REMOVE] Delete the entire `worker/` directory including `worker/src/index.js` and `worker/wrangler.toml` (the stateless OAuth code-exchange Worker — the only former backend).
- [X] T004 [P] [PIVOT-REMOVE] Delete `assets/js/auth/github-app.js` (the GitHub App OAuth authorize/callback flow); no module may import it after removal.
- [X] T005 [P] [PIVOT-REMOVE] Delete `tests/worker-token.test.js` (Worker token-exchange test — the endpoint no longer exists).
- [X] T006 [PIVOT-REMOVE] Remove the `GITHUB_APP_CLIENT_ID` stamping from `scripts/build.mjs` (drop the `process.env.GITHUB_APP_CLIENT_ID` read and the `__GITHUB_APP_CLIENT_ID__` replace in `assets/js/config.js`); keep the `__BUILD_ID__` service-worker stamping untouched.
- [X] T007 [NEW-PAT] Rewrite `assets/js/config.js`: remove `TOKEN_ENDPOINT`, `GITHUB_AUTHORIZE_URL`, and `GITHUB_APP_CLIENT_ID` (and the now-unused `TOKEN_TTL_MS`/`TOKEN_EXPIRY_SKEW_MS` code-exchange expiry constants); keep `GITHUB_API_BASE`, `AUTH_GATED_CHECK_IDS`, `RENOVATE_BOT_LOGIN`, and `RENOVATE_NEEDS_ACTION_HOURS`; update the file header comment to describe client-side PAT custody (no client secret, no Worker).
- [X] T008 [NEW-PAT] Rewrite `assets/js/auth/session.js` as a `localStorage`-backed PAT store (data-model `AuthenticatedSession`): switch storage from `sessionStorage` to `localStorage`; store `{ token, userLogin }` (validated login is informational only); drop `expiresAt`/code-exchange expiry logic; treat a `401` as "re-enter token"; keep `getSession`/`clearSession`/`onSignOut` (sign-out clears token + signals in-memory private-state drop).

**Checkpoint**: OAuth/Worker substrate removed; PAT config + token store ready. User stories can now begin.

---

## Phase 3: User Story 1 - Sign in to reveal your own private repos (Priority: P1) 🎯 MVP

**Goal**: A signed-in user pastes a fine-grained read-only PAT; the app validates
it via `GET /user`, stores it in `localStorage`, and additionally lists the
signed-in user's OWN private, non-archived repositories alongside the owner's
public showcase — all strictly read-only.

**Independent Test**: Signed out shows only the owner's public showcase (no private
data). Click sign in → paste a valid PAT → own private non-archived repos appear
alongside public. Sign out → private repos disappear, token cleared. A `401` (or
invalid paste) degrades to public-only with a re-entry prompt. No write calls occur.

### Tests for User Story 1 ⚠️ (write first, ensure they FAIL before implementation)

- [X] T009 [P] [US1] [NEW-PAT] Rewrite `tests/auth-session.test.js` for the `localStorage` PAT store: token round-trips through `localStorage`; `GET /user` `200` accepts the token and captures `login`; `401` clears the token and degrades to public; sign-out clears token + fires `onSignOut`; assert the token is sent ONLY to `api.github.com` with an `Authorization: Bearer` header.
- [X] T010 [P] [US1] [NEW-PAT] Add `tests/token-entry.test.js` covering the PAT entry UI + validation flow: paste → submit → `GET /user` validation, success stores + shows signed-in state, `401`/`403`/empty input renders non-fatal invalid-token feedback and stays on the public view.

### Implementation for User Story 1

- [X] T011 [P] [US1] [NEW-PAT] Create `assets/js/ui/token-entry.js`: a small form/modal to paste a fine-grained read-only PAT, submit, and show validation feedback (pending/invalid/success) as testable render helpers/handlers; no inline scripts (CSP-safe).
- [X] T012 [US1] [NEW-PAT] Adapt `assets/js/ui/auth-controls.js` so the "sign in" control opens the `token-entry` form (T011) instead of an OAuth redirect; keep sign-out and the informational `userLogin`/degraded-state rendering; remove any references to `beginSignIn`/authorize URLs.
- [X] T013 [US1] [NEW-PAT] Rewrite `assets/js/auth/init.js`: drop the OAuth callback handling (`hasCallbackParams`/`handleCallback`/`beginSignIn` and the `github-app.js` import); on load read the stored PAT and validate via `GET /user`, on submit validate + store, degrade to public on `401`/invalid, drop private state on sign-out; keep loading the signed-in user's private repos, computing compliance client-side, and populating the Renovate command-center (all in-memory).
- [X] T014 [US1] [REUSE-VERIFY] Verify `assets/js/main.js` + `index.html` auth-aware lifecycle and mount points (`#auth-controls`, compliance, renovate) work with the rewritten `init.js`/`token-entry` — public-first first paint unchanged; authenticated live reads use `assets/js/github/client.js` (reused as-is).
- [X] T015 [P] [US1] [REUSE-VERIFY] Confirm `tests/readonly-access.test.js` still enforces SC-206 (zero write/state-changing GitHub calls) against the PAT-injected client; adjust only imports if the auth wiring path changed.

**Checkpoint**: US1 fully functional — sign-in reveals own private repos; sign-out/`401` returns to public-only. This is the MVP.

---

## Phase 4: User Story 2 - Configuration-compliance console (Priority: P2)

**Goal**: Each non-`unmanaged` repository shows a rolled-up compliance badge
(`Compliant`/`Warning`/`Deviating`/`Unmanaged`) expandable into per-check
pass/warn/fail/unknown results, computed client-side over live authenticated reads.

**Independent Test**: Signed in, each non-`unmanaged` repo shows exactly one badge;
expanding lists every applicable check with a result + reason; `unmanaged` repos
badge `Unmanaged` and are unscored; auth-gated checks that can't be evaluated show
"unknown / insufficient access" and never change the roll-up.

> The compliance engine, evidence mapper, and badge UI are **already implemented and
> correct** — these tasks only verify wiring over the new PAT read path.

- [X] T016 [US2] [REUSE-VERIFY] Verify `assets/js/auth/init.js` invokes `buildEvidence` (`assets/js/compliance/evidence.js`) → `evaluateRepository` (`assets/js/compliance/engine.js`) over live authenticated reads for each non-`unmanaged` repo, and that auth-gated checks in `AUTH_GATED_CHECK_IDS` degrade to `unknown` when access is absent (FR-212).
- [X] T017 [P] [US2] [REUSE-VERIFY] Run `tests/compliance-engine.test.js` and `tests/github-evidence.test.js` (reused) and confirm pass/warn/fail/unknown per check + roll-up precedence still pass; no logic changes expected.
- [X] T018 [P] [US2] [REUSE-VERIFY] Verify `assets/js/ui/compliance-badge.js` (reused) renders the rolled-up badge + expandable check list at the authenticated mount point.

**Checkpoint**: US1 + US2 both work independently.

---

## Phase 5: User Story 3 - Renovate PR command-center (Priority: P3)

**Goal**: A dedicated view aggregates all open Renovate-authored PRs across the
signed-in user's repositories, filterable by "needs action" (not auto-merge AND
open > 7 days) and "auto-merge" (`[automerge]` title prefix), with per-repo counts.

**Independent Test**: Signed in, the command-center lists all open Renovate PRs;
"needs action" shows only non-auto-merge PRs open strictly > 7 days (a 7-day-old PR
is excluded); "auto-merge" shows only `[automerge]`-prefixed titles; per-repo counts
shown; non-Renovate PRs excluded; empty state when none.

> The classifier and command-center UI are **already implemented and correct** —
> these tasks only verify wiring.

- [X] T019 [US3] [REUSE-VERIFY] Verify `assets/js/auth/init.js` aggregates open PRs authored by `RENOVATE_BOT_LOGIN`, classifies them via `assets/js/renovate/classify.js` (reused), and renders `assets/js/ui/renovate-center.js` (reused) with needs-action/auto-merge filters and per-repo counts.
- [X] T020 [P] [US3] [REUSE-VERIFY] Run `tests/renovate-classify.test.js` (reused) and confirm `needsAction`/`isAutomerge`/`ageDays` and the `hoursOpen > 168` 7-day boundary still pass.

**Checkpoint**: All three user stories independently functional.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Security hardening (CSP), CI cleanup, docs, and accessibility for the
new PAT UI.

- [X] T021 [P] [NEW-PAT] Add a strict Content-Security-Policy `<meta http-equiv="Content-Security-Policy">` to `index.html`: `default-src 'self'`; `connect-src 'self' https://api.github.com`; `img-src 'self' https://avatars.githubusercontent.com data:` (avatars); `script-src 'self'`; `style-src 'self'`; `object-src 'none'`; `base-uri 'none'`; `frame-ancestors 'none'` — no third-party origins (contracts/pat-auth.md security requirements).
- [X] T022 [P] [PIVOT-REMOVE] Remove the `worker` (Deploy token-exchange Worker) job from `.github/workflows/ci-cd.yml`, including the `wrangler deploy`/`wrangler secret put` steps and the `ALLOWED_ORIGIN`/`APP_CLIENT_ID`/`APP_CLIENT_SECRET` usage; leave the `lint`, `pages` (Cloudflare Pages), and `release-please` jobs unchanged (no auth deploy secrets remain).
- [X] T023 [P] [NEW-PAT] Update `README.md`: document creating a fine-grained read-only PAT (exact permissions — Metadata, Contents, Pull requests, Administration, Dependabot alerts, Secret scanning alerts, all Read-only), that the token is stored in `localStorage`, how to revoke it on GitHub, and that there are NO auth deploy secrets (fully static).
- [X] T024 [P] [NEW-PAT] Add an accessibility (axe-core) pass for the token-entry UI to `tests/a11y.test.js` (labelled input, focus management, non-fatal error messaging) per Constitution Principle V.
- [X] T025 [REUSE-VERIFY] Run `specs/002-authenticated-features/quickstart.md` end-to-end (US1 → US2 → US3 + resilience/degraded-state scenarios) and confirm all acceptance criteria.
- [X] T026 [REUSE-VERIFY] Verify the privacy invariant: after signing in and exercising all features, `data/snapshot.json` remains public-only — no private repository data is ever persisted (FR-210, FR-202, SC-201).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately.
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories (rewrites `config.js` + `session.js` that every story imports; removes OAuth/Worker code).
- **User Stories (Phase 3–5)**: All depend on Foundational. US2 and US3 additionally depend on the authenticated read path wired in US1 (`init.js`), so run US1 → US2 → US3.
- **Polish (Phase 6)**: Depends on the desired user stories being complete.

### User Story Dependencies

- **US1 (P1)**: After Foundational. Delivers the auth pivot + private repos (MVP).
- **US2 (P2)**: After US1 (compliance runs over the authenticated read path).
- **US3 (P3)**: After US1 (Renovate PRs read via the authenticated client).

### Within Each User Story

- Tests (T009, T010) written first and FAIL before implementation (T011–T014).
- `token-entry.js` (T011) before `auth-controls.js` adaptation (T012) before `init.js` rewrite (T013) before lifecycle verification (T014).

### Parallel Opportunities

- Setup: T002 after T001.
- Foundational: T003, T004, T005 are independent deletions and run in parallel; T006/T007 (build.mjs + config.js) and T008 (session.js) touch separate files and can parallelize after the deletions.
- US1 tests T009 and T010 run in parallel; T011 is independent of them.
- Polish: T021, T022, T023, T024 touch different files and all run in parallel.

---

## Parallel Example: Foundational pivot removals

```bash
# Independent deletions — run together:
Task: "Delete worker/ directory (worker/src/index.js, worker/wrangler.toml)"
Task: "Delete assets/js/auth/github-app.js (OAuth flow)"
Task: "Delete tests/worker-token.test.js"
```

## Parallel Example: User Story 1 tests

```bash
# Write these first and ensure they FAIL:
Task: "Rewrite tests/auth-session.test.js for localStorage PAT store + GET /user"
Task: "Add tests/token-entry.test.js for paste→validate→store flow"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1: Setup (T001–T002).
2. Phase 2: Foundational (T003–T008) — remove OAuth/Worker, stand up PAT config + `localStorage` session store.
3. Phase 3: User Story 1 (T009–T015) — token-entry UI, `GET /user` validation, private repos.
4. **STOP and VALIDATE**: sign in → own private repos appear; sign out/`401` → public-only; zero writes.
5. Deploy the fully-static site (Pages) — no auth deploy secrets.

### Incremental Delivery

1. Setup + Foundational → clean static pivot foundation.
2. US1 → auth + private repos (MVP) → deploy.
3. US2 → compliance console (reused engine) → deploy.
4. US3 → Renovate command-center (reused classifier) → deploy.
5. Polish → CSP, CI worker-job removal, README, a11y, quickstart validation.

---

## Notes

- [P] = different files, no dependencies.
- [PIVOT-REMOVE] / [NEW-PAT] / [REUSE-VERIFY] tag each task's role in the OAuth→PAT pivot.
- US2/US3 are intentionally light: their pure logic + UI already exist and are correct; effort concentrates on the US1 auth pivot and Polish (CSP, CI, README, a11y).
- Verify tests fail before implementing; commit after each task or logical group (Conventional Commits).
- Strictly read-only against GitHub; token sent ONLY to `api.github.com`; private data in-memory only.
