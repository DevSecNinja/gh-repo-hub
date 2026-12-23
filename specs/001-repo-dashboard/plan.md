# Implementation Plan: Personal GitHub Repo Dashboard (v1 — Public Showcase)

**Branch**: `001-repo-dashboard` | **Date**: 2026-07-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-repo-dashboard/spec.md`

## Summary

A fully static Progressive Web App presenting the owner's active **public**
repositories as a portfolio showcase. All data comes from a **prebuilt snapshot**
generated in CI (using the workflow's read-only token) — no per-visitor GitHub
API calls, no authentication, no backend. Hosting is Cloudflare Pages via the
shared `DevSecNinja/.github` `pages.yml` workflow. Authentication, private
repositories, compliance, and the Renovate view are **deferred to Phase 2 (GitHub
App)** — see the spec's "Deferred to Phase 2" section; the fuller design in
[data-model.md](./data-model.md) and [contracts/](./contracts) is retained for
that phase.

## Technical Context

**Language/Version**: JavaScript (ES2022 modules); Node.js LTS for the snapshot
build and tests.

**Primary Dependencies**: None at runtime (vanilla). Dev only: `vitest` (tests),
`wrangler` (Cloudflare Pages tooling). Pinned and Renovate-managed. (`json5` is
deferred to Phase 2 with the compliance config parsing.)

**Storage**: None persisted. A generated `data/snapshot.json` static artifact.

**Testing**: `vitest` unit tests for snapshot shaping/rendering helpers and the
snapshot builder's transform logic (with GitHub API fixtures).

**Target Platform**: Modern evergreen browsers (PWA); Cloudflare Pages.

**Project Type**: Static web app (PWA). No backend in v1.

**Performance Goals**: Fast first paint from the static snapshot; zero
per-visitor GitHub API calls.

**Constraints**: Fully static (no backend/serverless/auth in v1); zero runtime
deps; public data only; read-only.

**Scale/Scope**: Single owner (DevSecNinja); tens–low-hundreds of public repos;
one view (showcase).

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design._

| Principle                                 | Status  | Notes                                                                                                                                                                    |
| ----------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| I. Spec-Driven Development                | ✅ Pass | constitution → specify → clarify → plan followed.                                                                                                                        |
| II. Static-First & Serverless             | ✅ Pass | Fully static PWA on Cloudflare Pages; **no backend/Worker in v1** (the OAuth-Worker exception is unused; Phase 2 auth will be re-evaluated via a new spec/plan cycle).   |
| III. Minimal, Trusted Dependencies        | ✅ Pass | Zero runtime deps; dev-only `vitest`/`wrangler`, pinned & Renovate-managed.                                                                                              |
| IV. Least-Privilege, Privacy-Aware Access | ✅ Pass | v1 exposes only public data with no token at all — the strongest possible least-privilege posture. Private access is deferred to a GitHub App (fine-grained, read-only). |
| V. Quality Gates & Conventional Workflow  | ✅ Pass | vitest, Conventional Commits, spaces, `mise`, single `ci-cd.yml`, Renovate preset, release-please via `RELEASE_PLEASE_APP_ID`/`RELEASE_PLEASE_APP_PRIVATE_KEY`.          |

**Post-Phase-1 re-check**: ✅ All pass. No Complexity Tracking entries required —
the earlier OAuth `repo`-scope tension is eliminated by deferring authenticated
features to a GitHub App.

## Project Structure

### Documentation (this feature)

```text
specs/001-repo-dashboard/
├── plan.md              # This file
├── research.md          # Phase 0 decisions (v1 + Phase 2 notes)
├── data-model.md        # Domain models (v1 + Phase 2 entities)
├── quickstart.md        # Validation guide
├── contracts/           # snapshot.schema.json (v1); worker/compliance = Phase 2
└── tasks.md             # /speckit.tasks output (not created here)
```

### Source Code (repository root)

```text
index.html                     # SPA shell (single showcase view)
manifest.webmanifest
service-worker.js              # PWA caching (__BUILD_ID__ stamped at deploy)
assets/
├── css/                       # styles
└── js/
    ├── main.js                # bootstrap + render
    ├── snapshot.js            # load & shape data/snapshot.json
    └── ui/                    # showcase rendering (cards, empty/error states)

scripts/
└── generate-snapshot.mjs     # CI build: writes data/snapshot.json (public only)

data/
└── snapshot.json             # generated artifact (built in CI)

tests/
├── snapshot-build.test.js    # builder transform logic
└── snapshot-render.test.js   # rendering/shaping helpers

.github/workflows/
├── ci-cd.yml                 # lint + test + snapshot build + Cloudflare deploy (+ scheduled refresh)
└── config-sync.yml           # synced from DevSecNinja/.github
renovate.json5                # extends github>DevSecNinja/.github
.mise.toml
```

**Structure Decision**: A minimal static PWA served from the repo root (no
bundler needed for vanilla ES modules). The only "build" step is
`scripts/generate-snapshot.mjs`, run by `ci-cd.yml` before the Cloudflare Pages
deploy and on a schedule. No `worker/` directory in v1; it will be introduced (if
needed) when Phase 2's GitHub App auth is specified.

## Future Phases

- **Phase 2 (GitHub App)**: Adds owner authentication via a GitHub App
  (fine-grained, read-only), private repositories, per-repo compliance badges &
  checks, and the Renovate PR command-center. Requires a new
  `/speckit.specify` + `/speckit.plan` cycle and a fresh Constitution Check,
  since minting GitHub App installation tokens needs a serverless/CI component
  not present in v1. Design assets already drafted: `contracts/worker-oauth.md`
  (auth exchange pattern), `contracts/compliance-engine.md`, and the compliance
  entities in `data-model.md`.

## Complexity Tracking

> No constitutional violations to justify. v1 introduces no backend, no auth, and
> no runtime dependencies; all principles pass cleanly.
