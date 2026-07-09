<!--
Sync Impact Report
==================
Version change: (template) → 1.0.0
Rationale: Initial ratification of the gh-repo-hub constitution (MAJOR: first
adoption establishing all governing principles).

Modified principles: none (initial adoption)
Added principles:
  - I. Spec-Driven Development (NON-NEGOTIABLE)
  - II. Static-First & Serverless
  - III. Minimal, Trusted Dependencies
  - IV. Least-Privilege, Privacy-Aware Access
  - V. Quality Gates & Conventional Workflow
Added sections:
  - Technology & Deployment Constraints
  - Development Workflow
  - Governance

Templates requiring updates:
  - .specify/templates/plan-template.md ✅ compatible (generic "Constitution
    Check" gate, no hard-coded principles)
  - .specify/templates/spec-template.md ✅ compatible (no constitution-specific
    mandatory sections affected)
  - .specify/templates/tasks-template.md ✅ compatible (task categories align
    with testing/quality principles)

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
HTML/CSS/JavaScript ES modules with a service worker, deployable to GitHub
Pages via the reusable `DevSecNinja/.github` `pages.yml` workflow. No
self-hosted databases, backends, or external services may be introduced. All
data is fetched at runtime from the GitHub API (client-side) or committed as
static files (YAML/JSON). A home-lab fallback is permitted ONLY if a hard
requirement cannot be met statically, and MUST be justified in the plan's
Complexity Tracking.

Rationale: Keeps hosting free, portable, and maintenance-light, matching the
owner's preference to avoid hosting databases or external resources.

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
  repositories.
- **Logged in:** additionally display the owner's *private* repositories.

Secrets MUST NEVER be committed. Any GitHub token supplied by the user stays
client-side (in-memory or browser storage) and MUST request the least
privilege necessary — read-only scopes sufficient to list repositories, read
repo metadata/homepage, and read pull requests. The app performs no write
operations against the GitHub API.

Rationale: Correctly gating private data behind authentication and enforcing
read-only least privilege protects the owner's private information and limits
blast radius if a token leaks.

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
- **Hosting:** GitHub Pages via the reusable `DevSecNinja/.github` `pages.yml`
  workflow.
- **Data sources:** GitHub REST/GraphQL API client-side; static config in
  YAML/JSON when appropriate.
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

**Version**: 1.0.0 | **Ratified**: 2026-07-09 | **Last Amended**: 2026-07-09
