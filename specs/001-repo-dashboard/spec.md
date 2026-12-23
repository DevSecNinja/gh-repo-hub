# Feature Specification: Personal GitHub Repo Dashboard

**Feature Branch**: `001-repo-dashboard`

**Created**: 2026-07-09

**Status**: Draft (v1 scope: public showcase)

**Input**: User description: "A dashboard that shows all my active (non-archived)
GitHub repos including the hosted site link, lets me stay in control of Renovate
open & pending PRs and configuration compliance, shows last push/commit, doubles
as a public showcase of my projects when logged out, and reveals private repos
plus compliance details when logged in."

**Scope note**: The full vision above is delivered in phases. **v1 (this spec's
mandatory scope)** is the fully static, no-authentication **public showcase**.
Authentication, private repositories, configuration compliance, and the Renovate
PR command-center are **deferred to Phase 2 (GitHub App)** — captured in the
"Deferred to Phase 2" section below so the detail is preserved.

## Clarifications

### Session 2026-07-09

- Q: How should the dashboard load its data given GitHub API rate limits? → A: A
  prebuilt data snapshot (generated in CI at deploy and refreshed on a schedule)
  powers the public showcase; no per-visitor GitHub API calls.
- Q: How should sign-in work for the authenticated features? → A: Deferred. v1
  ships fully static with NO sign-in, NO OAuth, and NO serverless Worker. The
  authenticated Phase 2 will use a GitHub App (fine-grained, read-only) — chosen
  over a broad OAuth `repo` scope to satisfy least-privilege.
- Q: What is in v1 vs deferred? → A: v1 = public showcase of public,
  non-archived repos only. Compliance checks, the Renovate PR view, and private
  repositories are all deferred to Phase 2. No compliance is computed in v1.
- Q: Should the public site show repository stats (last commit/push, etc.)? → A:
  No. It is a showcase — it presents projects (name, description, topics, site
  link) and intentionally shows no per-repository activity statistics. (This also
  lets the snapshot build run unauthenticated in CI via the shared pages.yml.)
- Q: What counts as config-sync having "run recently" (Phase 2)? → A: The
  config-sync workflow's most recent run must be within the last 14 days.
- Q: How strict should the CI/CD workflow presence check be (Phase 2)? → A: Fail
  if a lint or test workflow is missing; warn if a release-please or `ci-cd.yml`
  workflow is missing.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Public project showcase (Priority: P1)

As a visitor (or the owner), I can browse the owner's active, public projects
presented as a portfolio: each repository shows its name, description,
hosted-site link, primary topics, and recent activity, so the site works as a
personal showcase without requiring authentication.

**Why this priority**: This is the entire v1 deliverable and a standalone,
shareable portfolio.

**Independent Test**: Load the dashboard and confirm only active public
repositories are listed, each with a working site link (when a homepage is set),
description, and topics. It is a showcase — no activity statistics are shown. No
authentication is required or offered.

**Acceptance Scenarios**:

1. **Given** the owner has public and private repositories, **When** the
   dashboard loads, **Then** only active (non-archived) **public** repositories
   are displayed.
2. **Given** a public repository has a homepage set, **When** it appears in the
   showcase, **Then** its hosted-site link is shown and opens that homepage.
3. **Given** a public repository has no homepage set, **When** it appears in the
   showcase, **Then** no site link is shown (and this is not treated as an error).
4. **Given** a repository is archived, **When** the dashboard loads, **Then** it
   is excluded from the listing.
5. **Given** a repository carries the `unmanaged` topic, **When** it is listed,
   **Then** it is visibly marked as `unmanaged`.
6. **Given** any repository is displayed, **When** the dashboard loads, **Then**
   no per-repository activity statistics (e.g. last commit/push) are shown — it
   is a showcase.

### Edge Cases

- **No repositories / empty state**: The dashboard shows a friendly empty state
  rather than an error.
- **Snapshot missing or malformed**: The dashboard shows a clear non-fatal
  message rather than crashing.
- **Stale snapshot**: The showcase renders from the last good snapshot; real-time
  freshness is not guaranteed.
- **Repository with no homepage**: No site link is rendered; not an error.

## Requirements _(mandatory)_

### Functional Requirements (v1)

- **FR-001**: The dashboard MUST list the owner's public, non-archived
  repositories.
- **FR-002**: The dashboard MUST NOT display private repositories in v1 and MUST
  NOT require or offer authentication.
- **FR-003**: For each repository the dashboard MUST display its name,
  description, and primary topics. As a showcase, it MUST NOT display
  per-repository activity statistics (e.g. last commit or last push dates).
- **FR-004**: The dashboard MUST display a hosted-site link for a repository taken
  solely from the repository's Homepage field; if unset, no link is shown.
- **FR-005**: The dashboard MUST visibly mark repositories that carry the
  `unmanaged` topic.
- **FR-006**: The public showcase MUST be served from a prebuilt data snapshot
  (regenerated on deploy and on a schedule) rather than live per-visitor GitHub
  API requests; the snapshot MUST contain only public, non-archived repositories.
- **FR-007**: The snapshot MUST include a generated-at timestamp (used for
  cache-busting and debugging). The showcase need not display it prominently.
- **FR-008**: The dashboard MUST handle empty results and a missing/stale snapshot
  gracefully, without crashing and without exposing raw errors.
- **FR-009**: The application MUST remain fully static in v1 (no backend, no
  serverless function, no runtime authentication).

### Functional Requirements (v1.1 showcase enhancements)

- **FR-010**: Each card MUST display the repository's star count and, when
  available, its primary programming language (with a language colour dot). Note:
  star count and language are project attributes, not activity statistics; last
  commit/push dates remain undisplayed per FR-003.
- **FR-011**: The "View on GitHub" link MUST include a GitHub icon.
- **FR-012**: The showcase MUST provide sorting by repository name (default),
  recent activity (last push), and star count.
- **FR-013**: The showcase MUST provide a search box that filters repositories by
  name, description, language, and topics, with a live result count.
- **FR-014**: The page MUST display the owner's GitHub profile details (avatar,
  name, bio, links, follower/public-repo counts) from the snapshot.
- **FR-015**: The application MUST be an installable, offline-capable PWA: a
  service worker precaches the app shell + snapshot and serves it offline. A
  build/commit identifier MUST be shown in the footer, linking to the deployed
  commit on GitHub.
- **FR-016**: The UI MUST be responsive (mobile-friendly) and meet accessibility
  standards, verified by an automated accessibility (axe) test.

### Key Entities

- **Repository (public)**: A public, non-archived repository. Attributes: name,
  description, homepage, topics (incl. `unmanaged`), default branch, license,
  star count, primary language. (The snapshot may also carry activity timestamps
  used for sorting and for Phase 2 forward-compat, but last commit/push dates are
  not displayed.)
- **Profile**: The owner's public GitHub profile. Attributes: login, name, bio,
  avatar URL, profile URL, company, location, blog, follower count, public-repo
  count.
- **Public Snapshot**: The prebuilt artifact powering the showcase. Attributes:
  generated-at timestamp; owner profile; list of public repositories (no
  compliance data).

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A visitor sees the complete list of the owner's active public
  projects, each with description, topics, and a site link where a homepage
  exists, with zero private repositories exposed.
- **SC-002**: Repositories carrying the `unmanaged` topic are always shown and
  always labelled `Unmanaged`.
- **SC-003**: The showcase loads without any per-visitor GitHub API call (served
  entirely from the prebuilt snapshot).
- **SC-004**: A first-time visitor can understand a project's purpose (name,
  description, and site link) within 10 seconds, without documentation.
- **SC-005**: The v1 application performs no authentication and no write actions.

## Assumptions

- v1 serves a single owner's account (DevSecNinja); only public repositories are
  in scope.
- The hosted-site link is derived exclusively from the repository Homepage field;
  GitHub Pages URLs are not auto-detected.
- "Active" means non-archived. Forks and organisation repositories are out of
  scope for v1 (personal repositories only).
- Hosting is Cloudflare Pages via the shared `DevSecNinja/.github` `pages.yml`
  workflow; the snapshot is built in CI with the workflow's read-only token.
- A slightly stale snapshot is acceptable for the public view.

## Deferred to Phase 2 (GitHub App)

The following capabilities are **explicitly out of scope for v1** and planned for
a later phase built around a **GitHub App** (fine-grained, read-only) — chosen
over a broad OAuth `repo` scope to honour least-privilege. Full design detail for
these already exists in `data-model.md` and `contracts/` and remains valid for
Phase 2.

### Deferred user journeys

- **Compliance management console**: When authenticated, additionally show
  private repositories and, per repository, a compliance badge
  (`Compliant`/`Warning`/`Deviating`/`Unmanaged`) expandable to individual
  pass/warn/fail checks.
- **Renovate PR command-center**: A dedicated view aggregating all open
  Renovate-authored PRs across repositories, filterable by "needs action" (not
  auto-merge and open > 7 days) and "auto-merge" (`[automerge]` title prefix).

### Deferred functional requirements

- **DFR-001**: Authenticate the owner via a GitHub App (fine-grained, read-only);
  show private, non-archived repositories when authenticated.
- **DFR-002**: Evaluate compliance checks per non-`unmanaged` repository, each
  resulting in pass/warn/fail, rolled up to a per-repo badge with precedence
  `Unmanaged` > `Deviating` > `Warning` > `Compliant`.
- **DFR-003**: Compliance checks: Renovate config present & extends
  `github>DevSecNinja/.github`; Renovate Dependency Dashboard present; config-sync
  workflow present and last run within 14 days; CODEOWNERS present; repo name is
  lowercase kebab-case; description set; README present; license set; homepage
  set; CI/CD workflows (fail on missing lint/test, warn on missing
  release-please/`ci-cd.yml`); devcontainer (fail if absent, warn if present but
  image is not `ghcr.io/devsecninja/dotfiles-devcontainer` pinned with `@sha256`);
  branch protection enabled; open security alerts (Dependabot/secret scanning).
- **DFR-004**: Auth-gated checks that cannot be evaluated render as "unknown /
  insufficient access" and never count as a failure.
- **DFR-005**: Renovate PR view with the two filters and per-repo open-PR counts.
- **DFR-006**: All access remains read-only.

### Phase 2 note

A GitHub App cannot mint installation tokens from a purely static client, so
Phase 2 will require introducing a minimal serverless component (e.g. a Worker)
or a CI-side computation path; this MUST be decided via a future
`/speckit.specify` + `/speckit.plan` cycle and a constitution check before
implementation.
