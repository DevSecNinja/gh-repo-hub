# Tasks: Personal GitHub Repo Dashboard (v1 — Public Showcase)

**Input**: Design documents from `/specs/001-repo-dashboard/`

**Prerequisites**: plan.md, spec.md (v1 scope), research.md, data-model.md,
contracts/snapshot.schema.json, quickstart.md

**Tests**: Included — Constitution Principle V requires unit tests for non-trivial
logic (the snapshot transform and rendering helpers).

**Scope**: v1 only (fully static public showcase, no auth/backend). Compliance,
Renovate view, and private repos are Phase 2 and are NOT in this task list.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[US1]**: User Story 1 (Public project showcase)
- Paths are repository-root relative per plan.md.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and repo conventions.

- [x] T001 Create `package.json` (type: module) with scripts `dev`, `snapshot`, `test`, `build`; set Node engine to LTS.
- [x] T002 [P] Add pinned dev dependencies `vitest` and `wrangler` (latest stable) to `package.json`.
- [x] T003 [P] Create `.mise.toml` pinning Node (and wrangler if managed by mise) per the shared template convention.
- [x] T004 [P] Add `renovate.json5` extending `github>DevSecNinja/.github`.
- [x] T005 [P] Add `.github/workflows/config-sync.yml` caller (from the DevSecNinja/.github workflow template).
- [x] T006 Create base directory structure: `assets/css/`, `assets/js/ui/`, `scripts/`, `data/`, `tests/`.
- [x] T007 [P] Add `.gitignore` entries so a locally built `data/snapshot.json` is not committed (built in CI).

**Checkpoint**: Repo skeleton and tooling in place.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared data contract and app shell that US1 builds on.

**⚠️ CRITICAL**: Complete before US1 implementation.

- [x] T008 [P] Add the snapshot JSON Schema at `data/snapshot.schema.json` (copy of `specs/001-repo-dashboard/contracts/snapshot.schema.json`) for build-time validation.
- [x] T009 [P] Create `assets/js/snapshot.js` exporting a `loadSnapshot()` that fetches `data/snapshot.json` and returns `{ generatedAt, repositories }`, with a documented shape matching data-model.md `PublicRepository`.
- [x] T010 [P] Create the PWA shell: `index.html` (root container + script/style links) and `manifest.webmanifest`.
- [x] T011 [P] Create `service-worker.js` with a `__BUILD_ID__` cache-busting placeholder (network-first for HTML/data, cache-first for static assets).
- [x] T012 [P] Create `assets/css/styles.css` with base layout tokens (cards grid, badges, empty/error states).

**Checkpoint**: App shell loads a (possibly empty) snapshot without error.

---

## Phase 3: User Story 1 - Public project showcase (Priority: P1) 🎯 MVP

**Goal**: Present the owner's active public repositories as a portfolio, from the
prebuilt snapshot, with site links, topics, `unmanaged` labelling, activity
dates, and snapshot freshness.

**Independent Test**: Build `data/snapshot.json`, open the site, and verify only
public non-archived repos appear with correct fields, site links only where a
homepage exists, `unmanaged` labelled, and freshness shown — with no
authentication and no GitHub API calls from the browser.

### Tests for User Story 1 (write first; must fail before implementation) ⚠️

- [x] T013 [P] [US1] `tests/snapshot-build.test.js`: given GitHub API repo fixtures, the builder transform excludes archived + private repos and maps fields (name, description, homepage, topics, defaultBranch, lastCommitAt, lastPushAt, license) per data-model.md.
- [x] T014 [P] [US1] `tests/snapshot-build.test.js` (same file, more cases): output validates against `data/snapshot.schema.json`; `generatedAt` is set; `unmanaged` topic preserved.
- [x] T015 [P] [US1] `tests/snapshot-render.test.js`: rendering helpers produce a site link only when `homepage` is set, an `unmanaged` badge when the topic is present, and formatted last-commit/last-push + freshness strings.

### Implementation for User Story 1

- [x] T016 [US1] Implement `scripts/generate-snapshot.mjs`: a read-only GitHub client (fetch + pagination, optional `GITHUB_TOKEN`) that reads the owner login from config (a `REPO_OWNER` env var defaulting to `DevSecNinja`), lists the owner's **public** repos via `GET /users/{owner}/repos` (so it works with a CI `GITHUB_TOKEN`, not just a user token), filters `archived === false` and `visibility === 'public'`, maps to `PublicRepository`, sets `generatedAt`, and writes `data/snapshot.json`. `license`/`defaultBranch` are included in the snapshot as forward-compat for Phase 2 (not displayed in v1). (Makes T013/T014 pass.)
- [x] T017 [US1] Add build-time schema validation in `scripts/generate-snapshot.mjs` against `data/snapshot.schema.json`; exit non-zero on invalid output.
- [x] T018 [P] [US1] Implement render helpers in `assets/js/ui/repo-card.js`: build a repo card (name, description, topics, `unmanaged` badge, site link when homepage set, last-commit/last-push). (Makes T015 pass.)
- [x] T019 [P] [US1] Implement `assets/js/ui/states.js`: empty state, and missing/malformed-snapshot error state (FR-008).
- [x] T020 [US1] Implement `assets/js/ui/showcase.js`: render the repo-card grid + a snapshot-freshness header from `loadSnapshot()` output.
- [x] T021 [US1] Implement `assets/js/main.js`: bootstrap — load snapshot, render showcase or empty/error state, register the service worker.
- [x] T022 [US1] Wire `index.html` to `assets/js/main.js` and `assets/css/styles.css`; ensure accessible semantics (landmarks, alt/labels).

**Checkpoint**: US1 fully functional and independently testable (MVP).

---

## Phase 4: Polish & Cross-Cutting Concerns

**Purpose**: CI/CD, deployment, docs, and validation.

- [x] T023 Create `.github/workflows/ci-cd.yml`: on push/PR run **lint via the shared `DevSecNinja/.github` `lint`/`lint-caller` reusable workflow** and `npm test`, build the snapshot (`npm run snapshot`), stamp `__BUILD_ID__` in `service-worker.js`, and deploy to Cloudflare Pages via the shared `pages.yml` (`github-pages: false`, `cloudflare-production: true`); include a scheduled trigger to refresh the snapshot. Wire release-please via `vars.RELEASE_PLEASE_APP_ID` + `secrets.RELEASE_PLEASE_APP_PRIVATE_KEY`.
- [x] T024 [P] Add repo secrets/vars documentation to `README.md` (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) and update README to describe v1 (public showcase) usage and local run.
- [x] T025 [P] Add a build-id stamping step/script so the deployed `service-worker.js` gets a unique `__BUILD_ID__`.
- [x] T026 Run `npm test` and the quickstart V1 + V5 scenarios locally; fix any gaps.
- [x] T027 [P] Accessibility & responsiveness pass on the showcase (keyboard nav, contrast, mobile layout).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately.
- **Foundational (Phase 2)**: Depends on Setup — blocks US1.
- **User Story 1 (Phase 3)**: Depends on Foundational.
- **Polish (Phase 4)**: Depends on US1 being complete.

### Within User Story 1

- Write tests T013–T015 first (must fail), then implement:
  - Builder T016 → schema validation T017.
  - Render helpers T018 / states T019 (parallel) → showcase T020 → main T021 → wire T022.

### Parallel Opportunities

- Setup: T002, T003, T004, T005, T007 in parallel.
- Foundational: T008–T012 in parallel.
- US1 tests: T013, T014, T015 in parallel.
- US1 impl: T018 and T019 in parallel (different files).
- Polish: T024, T025, T027 in parallel.

---

## Parallel Example: User Story 1 tests

```bash
# Write these together (they must fail before implementation):
Task: "tests/snapshot-build.test.js — transform excludes archived/private + maps fields"
Task: "tests/snapshot-build.test.js — schema validation + generatedAt + unmanaged"
Task: "tests/snapshot-render.test.js — site link/unmanaged badge/date formatting"
```

---

## Implementation Strategy

### MVP (this is the whole of v1)

1. Phase 1: Setup.
2. Phase 2: Foundational.
3. Phase 3: User Story 1 → **STOP and VALIDATE** (quickstart V1 + V5).
4. Phase 4: Polish → deploy to Cloudflare Pages.

### Notes

- [P] = different files, no dependencies.
- Verify tests T013–T015 fail before implementing T016–T022.
- Commit after each task or logical group (Conventional Commits).
- Do NOT implement Phase 2 (auth/compliance/Renovate) features here — they are a
  separate future spec cycle.

---

## Task Summary

- **Total tasks**: 27
- **User Story 1 (P1, MVP)**: T013–T022 (10 tasks; 3 tests + 7 implementation)
- **Setup**: T001–T007 (7) · **Foundational**: T008–T012 (5) · **Polish**: T023–T027 (5)
- **MVP scope**: Setup + Foundational + User Story 1 (through T022).
