# Feature Specification: Personal GitHub Repo Dashboard

**Feature Branch**: `001-repo-dashboard`

**Created**: 2026-07-09

**Status**: Draft

**Input**: User description: "A dashboard that shows all my active (non-archived)
GitHub repos including the hosted site link, lets me stay in control of Renovate
open & pending PRs and configuration compliance, shows last push/commit, doubles
as a public showcase of my projects when logged out, and reveals private repos
plus compliance details when logged in."

## Clarifications

### Session 2026-07-09

- Q: How should owner sign-in work, given the Device Flow CORS limitation? → A:
  Host on Cloudflare Pages and use a lightweight Cloudflare Worker to handle the
  GitHub OAuth token exchange, so the app stays static with a real "Sign in with
  GitHub" button (no self-hosted server).
- Q: How should the dashboard load its data given GitHub API rate limits (esp.
  for signed-out visitors)? → A: A prebuilt data snapshot (generated in CI at
  deploy and refreshed on a schedule) powers the signed-out public showcase;
  live GitHub data is fetched only when the owner is signed in.
- Q: What counts as config-sync having "run recently"? → A: The config-sync
  workflow's most recent run must be within the last 14 days.
- Q: How strict should the CI/CD workflow presence check be? → A: Fail if a lint
  or test workflow is missing; warn (not fail) if a release-please or `ci-cd.yml`
  workflow is missing.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Public project showcase (Priority: P1)

As a visitor (or the owner while signed out), I can browse the owner's active,
public projects presented as a portfolio: each repository shows its name,
description, hosted-site link, primary topics, and recent activity, so the site
works as a personal showcase without requiring authentication.

**Why this priority**: This is the default landing experience and the minimum
viable product. It delivers standalone value (a shareable portfolio) even if no
other story ships.

**Independent Test**: Load the dashboard while signed out and confirm only
active public repositories are listed, each with a working site link (when a
homepage is set), description, topics, and last-activity date. No private repos
and no compliance details are shown.

**Acceptance Scenarios**:

1. **Given** the owner has public and private repositories, **When** a signed-out
   visitor opens the dashboard, **Then** only active (non-archived) public
   repositories are displayed.
2. **Given** a public repository has a homepage set, **When** it appears in the
   showcase, **Then** its hosted-site link is shown and opens that homepage.
3. **Given** a public repository has no homepage set, **When** it appears in the
   showcase, **Then** no site link is shown (and this is not treated as an error).
4. **Given** a repository is archived, **When** the dashboard loads, **Then** it
   is excluded from the listing.
5. **Given** a repository carries the `unmanaged` topic, **When** it is listed,
   **Then** it is visibly marked as `unmanaged`.

---

### User Story 2 - Compliance management console (Priority: P2)

As the owner, when I sign in I additionally see my private repositories and, for
every listed repository, a compliance status with the specific checks that pass,
warn, or fail — so I can see at a glance where my repositories deviate from my
standards and drill into the details.

**Why this priority**: This is the core "stay in control" value. It depends on
the listing from US1 but adds the management insight the owner primarily wants.

**Independent Test**: Sign in and confirm private repositories appear and each
repository shows a compliance badge (Compliant / Warning / Deviating /
Unmanaged) that expands to the list of individual check results.

**Acceptance Scenarios**:

1. **Given** the owner is signed in, **When** the dashboard loads, **Then** both
   public and private active repositories are shown.
2. **Given** a repository passes all applicable checks, **When** its status is
   computed, **Then** it shows a `Compliant` badge.
3. **Given** a repository has at least one failing check, **When** its status is
   computed, **Then** it shows a `Deviating` badge.
4. **Given** a repository has warnings but no failures, **When** its status is
   computed, **Then** it shows a `Warning` badge.
5. **Given** a repository carries the `unmanaged` topic, **When** its status is
   computed, **Then** it shows an `Unmanaged` badge and is exempt from
   pass/warn/fail scoring.
6. **Given** a repository's badge, **When** the owner expands it, **Then** each
   individual check is listed with its pass/warn/fail result.
7. **Given** the visitor is signed out, **When** the dashboard loads, **Then**
   compliance details and private repositories are not shown.

---

### User Story 3 - Renovate PR command center (Priority: P3)

As the owner, I can open a dedicated view listing all open Renovate pull
requests across my repositories, filterable by those that need my action
(not set to auto-merge and open longer than 7 days) versus those set to
auto-merge, so I can triage dependency updates in one place.

**Why this priority**: High-value control feature, but secondary to seeing the
repositories and their overall compliance first.

**Independent Test**: Open the Renovate view and confirm it aggregates open
Renovate PRs across repositories and that the "needs action" and "auto-merge"
filters partition them correctly.

**Acceptance Scenarios**:

1. **Given** several repositories have open Renovate PRs, **When** the owner
   opens the Renovate view, **Then** all open Renovate PRs are listed with their
   repository, title, and age.
2. **Given** a Renovate PR title starts with `[automerge]`, **When** the
   auto-merge filter is applied, **Then** that PR is classified as auto-merge.
3. **Given** a Renovate PR is not auto-merge and has been open more than 7 days,
   **When** the needs-action filter is applied, **Then** that PR is classified as
   needing action.
4. **Given** a Renovate PR is not auto-merge but has been open 7 days or fewer,
   **When** the needs-action filter is applied, **Then** that PR is not
   classified as needing action.

---

### Edge Cases

- **No repositories / empty state**: The dashboard shows a friendly empty state
  rather than an error.
- **API rate limiting or transient failure**: The dashboard surfaces a clear,
  non-fatal message and preserves any data already loaded.
- **Signed out with auth-gated checks**: Checks requiring authentication (branch
  protection, security alerts) render as "requires sign-in" rather than as a
  failure.
- **Signed in but token lacks a scope**: Individual auth-gated checks that cannot
  be evaluated render as "unknown / insufficient access", not as a failure.
- **Repository with no Renovate configuration**: The Renovate-related checks fail
  (unless the repo is `unmanaged`) and the repo contributes no Renovate PRs.
- **PR that looks like Renovate but from another author**: Only PRs authored by
  Renovate are included in the Renovate view.
- **Devcontainer present but non-standard image**: Produces a warning, not a
  failure; a completely missing devcontainer produces a failure.
- **Stale public snapshot**: If the prebuilt snapshot is temporarily out of date,
  the public showcase still renders from the last good snapshot rather than
  failing; freshness is not guaranteed to be real-time for signed-out visitors.

## Requirements *(mandatory)*

### Functional Requirements

#### Listing & access model

- **FR-001**: The dashboard MUST list the owner's repositories, excluding
  archived repositories.
- **FR-002**: When the viewer is signed out, the dashboard MUST show only the
  owner's public repositories.
- **FR-003**: When the viewer is signed in as the owner, the dashboard MUST
  additionally show the owner's private repositories.
- **FR-004**: The dashboard MUST allow the owner to sign in with their GitHub
  account and sign out again.
- **FR-005**: For each repository the dashboard MUST display its name,
  description, primary topics, last commit date, and last push date.
- **FR-006**: The dashboard MUST display a hosted-site link for a repository
  taken solely from the repository's Homepage field; if unset, no link is shown.
- **FR-007**: The dashboard MUST visibly mark repositories that carry the
  `unmanaged` topic.

#### Compliance evaluation (visible only when signed in)

- **FR-008**: For each non-`unmanaged` repository, the dashboard MUST evaluate a
  set of compliance checks and assign each check a result of pass, warn, or fail.
- **FR-009**: The dashboard MUST summarize each repository with a single status
  badge: `Compliant` (all checks pass), `Warning` (one or more warnings, no
  failures), `Deviating` (one or more failures), or `Unmanaged` (repo carries the
  `unmanaged` topic, exempt from scoring).
- **FR-010**: The dashboard MUST let the owner expand a badge to see each
  individual check and its result.
- **FR-011 (Renovate config)**: MUST check that a `renovate.json5` exists and
  extends `github>DevSecNinja/.github` (fail if missing or not extending).
- **FR-012 (Renovate dashboard)**: MUST check that a Renovate Dependency
  Dashboard issue is present.
- **FR-013 (Config-sync)**: MUST check that a `config-sync` workflow is present
  and that its most recent run occurred within the last 14 days (fail if the
  workflow is missing or its latest run is older than 14 days).
- **FR-014 (CODEOWNERS)**: MUST check that a CODEOWNERS file is present.
- **FR-015 (Repo name)**: MUST check that the repository name is lowercase
  kebab-case.
- **FR-016 (Description)**: MUST check that a repository description is set.
- **FR-017 (README)**: MUST check that a README is present.
- **FR-018 (License)**: MUST check that a license is set.
- **FR-019 (Homepage)**: MUST check that a homepage is set.
- **FR-020 (CI/CD workflows)**: MUST check for the presence of the expected
  standard workflows. A missing lint or test workflow is a failure; a missing
  release-please or combined `ci-cd.yml` workflow is a warning (not a failure).
- **FR-021 (Devcontainer)**: MUST fail when no devcontainer file is present; MUST
  warn (not fail) when a devcontainer file is present but its image is not
  `ghcr.io/devsecninja/dotfiles-devcontainer` pinned with a `@sha256` digest;
  MUST pass when the image is that image pinned with a `@sha256` digest.
- **FR-022 (Branch protection)**: MUST check that default-branch protection is
  enabled. This check requires authentication; when signed out it renders as
  "requires sign-in".
- **FR-023 (Security alerts)**: MUST check the repository's open security alerts
  (e.g. Dependabot / secret scanning). This check requires authentication; when
  signed out it renders as "requires sign-in".
- **FR-024**: Any auth-gated check that cannot be evaluated due to insufficient
  access MUST render as "unknown / insufficient access" and MUST NOT count as a
  failure for badge computation.

#### Renovate PR command center

- **FR-025**: The dashboard MUST provide a dedicated view aggregating all open
  Renovate-authored pull requests across the listed repositories.
- **FR-026**: Each listed Renovate PR MUST show its repository, title, and age
  (days open).
- **FR-027**: The Renovate view MUST provide a filter for PRs that need action,
  defined as not set to auto-merge AND open for more than 7 days.
- **FR-028**: The Renovate view MUST provide a filter for PRs set to auto-merge,
  identified by a `[automerge]` prefix in the PR title.
- **FR-029**: Renovate open-PR counts (total, needs-action, auto-merge) MUST also
  be surfaced per repository in the compliance/insights area.

#### General

- **FR-030**: The dashboard MUST handle empty results and transient data-source
  failures gracefully, without crashing and without exposing raw errors.
- **FR-031**: The dashboard MUST NOT perform any write operations against the
  owner's repositories or pull requests (read-only).
- **FR-032**: The signed-out public showcase MUST be served from a prebuilt data
  snapshot (regenerated on deploy and on a schedule) rather than live per-visitor
  data requests; the snapshot MUST expose only public, non-archived repositories
  and no compliance details.
- **FR-033**: When signed in, the dashboard MUST fetch live data for private
  repositories and compliance details rather than relying on the public snapshot.

### Key Entities *(include if feature involves data)*

- **Repository**: A GitHub repository owned by the owner. Attributes: name,
  visibility (public/private), archived flag, description, homepage, topics
  (incl. `unmanaged`), default branch, last commit date, last push date.
- **Compliance Check**: A single named rule evaluated against a repository (e.g.
  "Renovate config", "Devcontainer"). Has a severity outcome: pass, warn, fail,
  or not-applicable/unknown.
- **Compliance Status**: The roll-up for a repository derived from its checks:
  Compliant, Warning, Deviating, or Unmanaged.
- **Renovate Pull Request**: An open pull request authored by Renovate.
  Attributes: repository, title, age (days open), auto-merge flag (derived from
  `[automerge]` title prefix).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A signed-out visitor sees the complete list of the owner's active
  public projects, each with description, topics, activity dates, and a site link
  where a homepage exists, with zero private repositories exposed.
- **SC-002**: When signed in, 100% of listed non-`unmanaged` repositories display
  a compliance badge and an expandable list of individual check results.
- **SC-003**: Repositories carrying the `unmanaged` topic are always shown, always
  labelled `Unmanaged`, and never counted as compliant or deviating.
- **SC-004**: The Renovate view correctly partitions every open Renovate PR into
  "needs action" and "auto-merge" categories according to the defined rules, with
  no PR miscategorised in manual verification against GitHub.
- **SC-005**: A first-time visitor can understand a repository's overall health
  (activity + compliance state) within 10 seconds of it appearing, without
  reading documentation.
- **SC-006**: The dashboard never performs a write action and never exposes a
  private repository to an unauthenticated viewer.

## Assumptions

- The dashboard serves a single owner's account (DevSecNinja); "logged in" means
  the owner authenticating with their own GitHub account.
- Repository standards are anchored to the owner's shared `DevSecNinja/.github`
  configuration (Renovate preset, config-sync files, CODEOWNERS, workflow
  templates, devcontainer image).
- The hosted-site link is derived exclusively from the repository Homepage field;
  GitHub Pages URLs are not auto-detected.
- "Active" means non-archived. Forks and organisation repositories are out of
  scope for v1 unless later specified (personal repositories only).
- Compliance content-drift (byte-level comparison of synced files) is out of
  scope for v1; checks are presence-and-configuration based (e.g. file present,
  Renovate extends the shared preset).
- Branch-protection and security-alert data are only available to an
  authenticated owner with sufficient access; degraded/unknown states are
  acceptable when access is insufficient.
- The dashboard is read-only; taking action on PRs or settings happens on GitHub.
- The application is hosted on Cloudflare Pages (via the shared
  `DevSecNinja/.github` `pages.yml` workflow), with a lightweight Cloudflare
  Worker handling the GitHub OAuth token exchange so the front-end remains static.
- The signed-out showcase is powered by a prebuilt snapshot refreshed on deploy
  and on a schedule; a slightly stale snapshot is acceptable for the public view.
