<!--
Sync Impact Report
==================
Version change: 1.3.0 → 1.4.0
Rationale: Phase 2 (specs/002-authenticated-features) changes the authentication
mechanism from the GitHub App user-authorization (OAuth user-to-server) flow — which
required a stateless token-exchange Worker — to a user-supplied fine-grained,
READ-ONLY GitHub Personal Access Token (PAT) that the owner pastes and that is stored
entirely client-side. This avoids frequent re-authentication (OAuth user tokens are
short-lived) and, crucially, REMOVES the only backend component (the Worker),
returning the app to a fully static posture and strengthening Principle II
(Static-First & Serverless). The auth mechanism and token custody are changed and the
Worker exception is neutralized, materially expanding/changing guidance within two
existing principles without removing any principle (MINOR bump).

Modified principles:
  - II. Static-First & Serverless (removed the standing single-Worker exception for
    minting GitHub App tokens; the dashboard is now fully static with authenticated
    features powered by a user-supplied token held entirely client-side; a strictly
    scoped process is retained for any FUTURE backend)
  - IV. Least-Privilege, Privacy-Aware Access (token custody changed from a GitHub
    App user-to-server token via a stateless Worker to a user-supplied fine-grained,
    read-only PAT stored client-side in localStorage, sent only to the GitHub API;
    added CSP hardening and token-revocation notes; no backend or third party ever
    receives the token)
Added principles: none
Modified sections:
  - Technology & Deployment Constraints (Auth bullet updated to describe the
    user-supplied fine-grained, read-only PAT stored client-side; removed references
    to the token-exchange Worker, OAuth flow, and GitHub App client secret)
Added sections: none

Templates requiring updates:
  - .specify/templates/plan-template.md ✅ compatible
  - .specify/templates/spec-template.md ✅ compatible
  - .specify/templates/tasks-template.md ✅ compatible

Follow-up TODOs: none
-->

# gh-repo-hub Constitution

## Core Principles

### I. Spec-Driven Development (NON-NEGOTIABLE)

Every feature MUST flow through the Spec Kit lifecycle before implementation:
`/speckit.constitution` → `/speckit.specify` → `/speckit.plan` →
`/speckit.tasks` → `/speckit.implement`. No feature code is written without an
approved specification and plan under `.specify/`. Specifications describe
*what* and *why* (never *how*); implementation details belong only in plans and
code. Ambiguities MUST be resolved via `/speckit.clarify` rather than guessed.

Rationale: The project's stated purpose is to be built with GitHub
spec-driven development; keeping the artifact chain authoritative ensures every
change is traceable, reviewable, and intentional.

### II. Static-First & Serverless

The dashboard MUST ship as a static, client-side Progressive Web App: vanilla
HTML/CSS/JavaScript ES modules with a service worker, deployable to Cloudflare
Pages via the reusable `DevSecNinja/.github` `pages.yml` workflow. The dashboard
is FULLY STATIC: there is NO backend, serverless function, self-hosted database,
token-exchange Worker, or external service. Authenticated features are powered by
a user-supplied token held entirely client-side — there is no backend and no
server-side token exchange. Any FUTURE capability that genuinely requires a
backend component MUST be introduced through a dedicated `/speckit.specify` +
`/speckit.plan` cycle and pass a fresh Constitution Check justifying the smallest
possible, stateless component. Data is served as static files (YAML/JSON) —
including a prebuilt snapshot for the public view — or fetched client-side from
the GitHub API. A home-lab fallback is permitted ONLY if a hard requirement
cannot be met this way, and MUST be justified in the plan's Complexity Tracking.

Rationale: Keeps hosting free, portable, and maintenance-light, matching the
owner's preference to avoid hosting databases or external resources; deferring
any backend until it is specifically justified preserves the static-first posture
and the strongest least-privilege stance.

### III. Minimal, Trusted Dependencies

Runtime dependencies MUST be kept to a minimum; prefer zero runtime
dependencies. Any dependency added MUST be well-trusted (e.g.
Microsoft-maintained or equivalently reputable) and justified in the plan.
Dev/test dependencies (e.g. `vitest`) are permitted but held to the same
scrutiny. New or updated dependencies MUST target the latest stable version and
be managed by Renovate (config extending `github>DevSecNinja/.github`) with
pinned ranges and `# renovate:` comment annotations where a custom manager
applies.

Rationale: Reduces supply-chain risk and long-term maintenance burden,
reflecting the owner's minimal-dependency preference.

### IV. Least-Privilege, Privacy-Aware Access

The application MUST implement the two-tier access model exactly:
- **Logged out:** display ONLY the owner's personal *public*, non-archived
  repositories (the public showcase, served from the prebuilt snapshot).
- **Logged in:** additionally display the *authenticated user's own* *private*,
  non-archived repositories that their fine-grained, read-only token grants
  access to. Access to private data is inherently limited by GitHub to the
  authenticated user; no shared or privileged token is used, so one user can
  never see another user's private repositories.

Secrets MUST NEVER be committed. Authenticated features are powered by a
user-supplied fine-grained, read-only Personal Access Token (PAT) that the owner
pastes; it is stored client-side in browser storage (`localStorage`) and sent
ONLY to the GitHub API for read-only requests. The token MUST be fine-grained and
read-only, requesting the least privilege necessary — repository
metadata/contents/pull-requests/administration/security-alerts READ scopes and no
write scopes. The token is NEVER transmitted to any backend (there is none) or any
third party, and a strict Content-Security-Policy MUST be enforced to reduce the
XSS blast radius of a stored token. The owner can revoke the token at any time on
GitHub. The app performs no write operations against the GitHub API.

Rationale: Gating private data behind a user-supplied, fine-grained read-only
token that GitHub scopes to the authenticated user enforces least privilege with
no shared/privileged credential and no backend to compromise; keeping the token
client-side, CSP-hardened, and revocable protects every user's private
information and limits blast radius if a token leaks.

### V. Quality Gates & Conventional Workflow

Automated tests (`vitest`) MUST accompany non-trivial logic, especially data
transforms for repo/Renovate/compliance state. Commits MUST follow Conventional
Commits (`feat:`, `fix:`, `chore:`, `docs:`, …). Indentation MUST use spaces.
YAML MUST satisfy the shared `.yamllint.yaml` (do not hand-wrap to 80 cols).
CI/CD MUST live in a single combined `ci-cd.yml` workflow, preferring
first-party GitHub-native steps over poorly maintained third-party actions.
Tooling versions MUST be pinned via `mise`.

Rationale: Consistent, testable, and reproducible change hygiene keeps the
project healthy and aligned with the owner's established repo conventions.

## Technology & Deployment Constraints

- **Stack:** Vanilla HTML/CSS/JS ES modules; no frontend framework. Service
  worker uses a `__BUILD_ID__` placeholder stamped at deploy time for cache
  busting.
- **Hosting:** Cloudflare Pages via the reusable `DevSecNinja/.github`
  `pages.yml` workflow.
- **Auth:** Authenticated features use a user-supplied fine-grained, read-only
  GitHub Personal Access Token (PAT) stored client-side (`localStorage`) and sent
  only to the GitHub API for read-only requests. There is no backend, no OAuth
  flow, and no token-exchange Worker. The logged-out public view remains fully
  static with public data only.
- **Data sources:** A prebuilt snapshot (regenerated on deploy and on schedule),
  built in CI with a read-only token, powers the public view; static config in
  YAML/JSON when appropriate; client-side GitHub API reads only for future
  authenticated features.
- **Dependency management:** Renovate via repo `renovate.json5` extending
  `github>DevSecNinja/.github` (rangeStrategy `pin`).
- **Shared config:** CODEOWNERS and shared lint configs are pull-synced from
  `DevSecNinja/.github` via `.github/workflows/config-sync.yml`; do not
  hand-edit synced files locally.
- **Toolchain:** Pinned and managed with `mise`.

## Development Workflow

1. Author/refine artifacts through the Spec Kit stages before coding.
2. Implement against generated tasks; keep changes surgical and spec-aligned.
3. Run `vitest` and linters locally before pushing.
4. Use Conventional Commit messages; include the standard Copilot
   `Co-authored-by` trailer.
5. Open PRs for review; CODEOWNERS (synced centrally) governs approvals.
6. CI/CD (`ci-cd.yml`) validates and deploys; a green pipeline is required
   before merge/deploy.

## Governance

This constitution supersedes ad-hoc practices for this repository. Amendments
MUST be made by editing `.specify/memory/constitution.md`, accompanied by an
updated Sync Impact Report and a version bump following semantic versioning:

- **MAJOR:** Backward-incompatible governance or principle removals/redefinitions.
- **MINOR:** A new principle/section or materially expanded guidance.
- **PATCH:** Clarifications, wording, or non-semantic refinements.

All PRs and reviews MUST verify compliance with these principles; any deviation
MUST be justified in the plan's Complexity Tracking section or the amendment
rejected. Dependent Spec Kit templates MUST be kept in sync when principles
change.

**Version**: 1.4.0 | **Ratified**: 2026-07-09 | **Last Amended**: 2026-07-12
