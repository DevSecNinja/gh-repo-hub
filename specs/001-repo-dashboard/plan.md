# Implementation Plan: Personal GitHub Repo Dashboard

**Branch**: `001-repo-dashboard` | **Date**: 2026-07-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-repo-dashboard/spec.md`

## Summary

A static Progressive Web App that presents the owner's active GitHub repositories
two ways: a **public showcase** (signed out, powered by a prebuilt snapshot) and a
**management console** (signed in, live data) with per-repository compliance
badges and a dedicated Renovate PR command center. Sign-in uses a GitHub OAuth
App with the Authorization Code flow, where a single stateless Cloudflare Worker
performs the code→token exchange. Hosting is Cloudflare Pages via the shared
`DevSecNinja/.github` `pages.yml` workflow. See [research.md](./research.md) for
decisions and [data-model.md](./data-model.md) / [contracts/](./contracts) for
design.

## Technical Context

**Language/Version**: JavaScript (ES2022 modules); Node.js LTS for build/tests.

**Primary Dependencies**: None at runtime for UI (vanilla). Small trusted deps:
`json5` (parse Renovate/devcontainer config), `wrangler` (Worker/Pages tooling,
dev), `vitest` (test). All pinned and Renovate-managed.

**Storage**: None persisted (stateless). Prebuilt `data/snapshot.json` artifact
for the public view; live GitHub API when signed in. OAuth token kept in
memory/session storage only.

**Testing**: `vitest` unit tests for compliance evaluation, badge roll-up,
Renovate classification, snapshot shaping, config parsing (with API fixtures).

**Target Platform**: Modern evergreen browsers (PWA); Cloudflare Pages
(front-end) + Cloudflare Worker (OAuth exchange).

**Project Type**: Static web app (PWA) + single-purpose serverless Worker.

**Performance Goals**: Public showcase first paint fast from static snapshot (no
per-visitor API calls). Signed-in dashboard renders within a few seconds for a
typical account (tens of repos) using the owner's 5,000 req/hr budget.

**Constraints**: Static-first; exactly one stateless Worker (OAuth only); no
self-hosted services; zero-to-minimal runtime deps; read-only against GitHub;
signed-out visitors never trigger GitHub API calls or see private data.

**Scale/Scope**: Single owner (DevSecNinja); tens–low-hundreds of personal repos;
3 user-facing views (showcase, compliance console, Renovate center).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Spec-Driven Development | ✅ Pass | Constitution → specify → clarify → plan followed; artifacts under `specs/001-repo-dashboard/`. |
| II. Static-First & Serverless | ✅ Pass | Vanilla PWA on Cloudflare Pages; a single stateless Worker for OAuth only (bounded exception per amended Principle II v1.1.0). |
| III. Minimal, Trusted Dependencies | ✅ Pass | Zero UI-runtime frameworks; only `json5` (small/trusted) + dev tools `vitest`/`wrangler`, pinned & Renovate-managed. |
| IV. Least-Privilege, Privacy-Aware Access | ⚠ Partial | Access model enforced (public snapshot signed out; private live signed in; read-only in code). OAuth classic `repo` scope is broader than read-only — see Complexity Tracking C1. |
| V. Quality Gates & Conventional Workflow | ✅ Pass | vitest, Conventional Commits, spaces, `mise`, single `ci-cd.yml`, Renovate preset. |

**Post-Phase-1 re-check**: Still ✅ except the documented C1 partial on Principle
IV; design introduces no new violations.

## Project Structure

### Documentation (this feature)

```text
specs/001-repo-dashboard/
├── plan.md              # This file
├── research.md          # Phase 0 decisions
├── data-model.md        # Phase 1 domain models
├── quickstart.md        # Phase 1 validation guide
├── contracts/           # Phase 1 interface contracts
│   ├── worker-oauth.md
│   ├── snapshot.schema.json
│   └── compliance-engine.md
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit.tasks — not created here)
```

### Source Code (repository root)

```text
index.html                     # SPA shell
manifest.webmanifest
service-worker.js              # PWA caching (__BUILD_ID__ stamped at deploy)
assets/
├── css/                       # styles
└── js/
    ├── main.js                # bootstrap, routing between the 3 views
    ├── auth.js                # OAuth redirect + Worker token exchange, session
    ├── github.js              # read-only GitHub API client (live, signed in)
    ├── snapshot.js            # load & render prebuilt public snapshot
    ├── compliance.js          # pure compliance engine (evaluateRepository)
    ├── renovate.js            # Renovate PR aggregation + classification
    └── ui/                    # view rendering (showcase, console, renovate)

worker/
├── src/index.js              # Cloudflare Worker: POST /api/oauth/token
└── wrangler.toml

scripts/
└── generate-snapshot.mjs     # CI build: writes data/snapshot.json (public only)

data/
└── snapshot.json             # generated artifact (built in CI)

tests/
├── compliance.test.js
├── renovate.test.js
├── snapshot.test.js
└── config-parse.test.js

.github/workflows/
├── ci-cd.yml                 # lint + test + snapshot build + Cloudflare deploy
└── config-sync.yml           # synced from DevSecNinja/.github
renovate.json5                # extends github>DevSecNinja/.github
.mise.toml
```

**Structure Decision**: Static PWA served from the repo root (no bundler needed
for vanilla ES modules) with three cohesive JS modules per concern, a separate
`worker/` for the single OAuth Worker, and a `scripts/` snapshot builder invoked
by `ci-cd.yml`. This keeps the front-end fully static (Principle II) while
isolating the one permitted serverless component.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|--------------------------------------|
| **C1 — OAuth `repo` scope is read/write, broader than Principle IV's "read-only"** | Reading private repos, branch protection, and security alerts via an OAuth App requires the classic `repo` scope; GitHub offers no read-only private scope for OAuth Apps. | A read-only private scope does not exist for OAuth Apps. A GitHub App (fine-grained, truly read-only) would satisfy strict least privilege but was deferred (heavier setup; owner chose the OAuth+Worker path). Mitigation: app makes zero write calls (FR-031); revisit GitHub App in a future iteration. |
| **C2 — One stateless Cloudflare Worker (a backend component)** | Needed for the OAuth token exchange so the client secret never reaches the browser and to avoid the Device Flow CORS problem. | A pure static app cannot safely complete OAuth. Explicitly permitted by amended Principle II (v1.1.0) as a single, stateless, OAuth-only exception. |
