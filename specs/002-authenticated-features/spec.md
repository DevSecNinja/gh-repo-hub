# Feature Specification: Authenticated Features (fine-grained PAT — Phase 2)

**Feature Branch**: `002-authenticated-features`

**Created**: 2026-07-11

**Status**: Draft

**Input**: User description: "When a user signs in with a fine-grained,
read-only GitHub Personal Access Token (PAT), the dashboard additionally: (1) shows the signed-in user's OWN
PRIVATE non-archived repositories alongside the owner's public showcase; (2) shows a
per-repository
configuration-compliance badge (Compliant / Warning / Deviating / Unmanaged) that
expands to individual pass/warn/fail checks; and (3) provides a Renovate PR
command-center view aggregating all open Renovate-authored PRs across
repositories, filterable by 'needs action' (not auto-merge and open > 7 days) and
'auto-merge' ([automerge] title prefix). All access is strictly read-only."

**Scope note**: This is **Phase 2** of the gh-repo-hub personal GitHub repo
dashboard. Phase 1 (`001-repo-dashboard`) delivered the fully static,
no-authentication **public showcase**. Phase 2 layers authenticated
capabilities on top: the signed-in user's own private repositories,
configuration-compliance, and the Renovate PR command-center. Phase 2 design detail
already exists in
`specs/001-repo-dashboard/data-model.md` and `specs/001-repo-dashboard/contracts/`
(compliance-engine.md, snapshot.schema.json), which remain valid and are reused by
this spec. The earlier `worker-oauth.md` draft (broad OAuth `repo` read/write scope)
is **superseded** and **replaced** by this feature's
`contracts/pat-auth.md`, which uses a user-supplied, fine-grained, read-only GitHub
Personal Access Token held entirely client-side — `worker-oauth.md` is no longer
valid for Phase 2. The two-tier access model from Constitution Principle IV —
logged out shows the owner's public repos only, logged in additionally shows the
signed-in user's own private repos — MUST be preserved.

## Clarifications

### Session 2026-07-11

- Q: How does a user sign in, and how is a fine-grained, read-only token
  obtained for an otherwise-static client? → A: The app is **fully static** with
  **NO backend, NO OAuth flow, and NO Worker**. The user creates a fine-grained,
  **read-only** GitHub **Personal Access Token (PAT)** scoped to their own account
  and **pastes it into the app**. The token is held **entirely client-side** and sent
  ONLY to the GitHub REST API (`api.github.com`) for read-only requests — never to any
  backend (there is none) or third party. On entry it is validated with a read-only
  `GET /user` call. After sign-in the browser performs live authenticated GitHub API
  reads directly with that token. Access remains strictly read-only.
- Q: Should the authenticated session persist across reloads/visits and, if so,
  for how long? → A: The token is stored in the browser's **`localStorage`** — it
  persists across reloads and browser restarts until the user signs out or the token
  expires/is revoked GitHub-side. A fine-grained PAT carries its own GitHub-side
  expiry; the app does NOT re-authenticate hourly — it only prompts re-entry when the
  token is removed or a request returns `401` (expired/revoked). A strict
  Content-Security-Policy is enforced to reduce the XSS blast radius of the stored
  token.
- Q: Where is compliance computed — client-side at view time or precomputed and
  delivered as an authenticated snapshot? → A: Compliance is computed CLIENT-SIDE
  at view time by a pure in-browser compliance engine operating over live
  authenticated GitHub reads. Private repository data is never persisted to disk
  or baked into any static/public snapshot — it exists only in memory during the
  authenticated session.
- Q: How is FR-206 (a user only ever sees their own private repositories)
  actually enforced? → A: It is enforced **inherently by GitHub**, not by any
  owner-identity check. A fine-grained PAT is scoped by GitHub to the token creator,
  so a signed-in user can see their OWN private, non-archived repositories and never
  anyone else's private data. There is NO `login == REPO_OWNER` verification and no
  owner gate: if a non-owner signs in with their own PAT, GitHub limits them to their
  own repositories automatically. The mechanics live in the plan and
  `contracts/pat-auth.md`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Signing in to reveal your own private repositories (Priority: P1)

As a signed-in user, I can authenticate as myself with a fine-grained,
read-only GitHub Personal Access Token (PAT) so that the dashboard additionally lists MY OWN private,
non-archived repositories alongside the owner's public showcase, giving me a single
complete view of my active projects. When I am not authenticated, the dashboard
behaves exactly as the Phase 1 public showcase and reveals no private data.

**Why this priority**: This is the foundational two-tier access extension that
every other Phase 2 capability builds on. It is independently valuable on its own:
a complete private+public inventory in one place. It also enforces the
constitution's least-privilege, privacy-aware access model.

**Independent Test**: Sign in and confirm your own private, non-archived
repositories appear in addition to the public showcase; sign out (or visit
unauthenticated) and confirm only public, non-archived repositories are shown and
no private repository name, description, or metadata is exposed anywhere.

**Acceptance Scenarios**:

1. **Given** a user is not authenticated, **When** the dashboard loads,
   **Then** only the owner's public, non-archived repositories are displayed
   (identical to the Phase 1 showcase) and no private repositories are exposed.
2. **Given** a user authenticates with a read-only fine-grained PAT, **When** the
   dashboard loads, **Then** the user's own private, non-archived repositories are
   displayed alongside the public ones.
3. **Given** a user is authenticated, **When** a repository is archived,
   **Then** it is excluded from the listing regardless of visibility.
4. **Given** a user is authenticated and then signs out, **When** the dashboard
   reloads, **Then** private repositories are no longer displayed and the view
   returns to the public showcase.
5. **Given** a non-owner signs in, **When** they use the dashboard,
   **Then** GitHub scopes their PAT to their OWN repositories only, so they see
   their own private repos and never the owner's (or any other user's) private data.
6. **Given** a user is authenticated, **When** any action is performed against
   GitHub, **Then** it is strictly read-only (no writes, no state changes on
   GitHub).

---

### User Story 2 - Configuration-compliance console (Priority: P2)

As an authenticated user, I can see a per-repository compliance badge
(`Compliant` / `Warning` / `Deviating` / `Unmanaged`) that I can expand to view
each individual pass/warn/fail check, so I can tell at a glance which repositories
deviate from my standard configuration and drill into exactly which checks are
failing or warning.

**Why this priority**: Compliance visibility is a core reason for the dashboard —
staying in control of configuration drift across many repositories. It depends on
authentication (US1) for private repositories and for auth-gated checks, so it
follows US1.

**Independent Test**: For an authenticated user, confirm each non-`unmanaged`
repository shows a rolled-up badge and that expanding it lists every applicable
check with a pass/warn/fail (or unknown) result; confirm an `unmanaged`
repository shows `Unmanaged` and is not scored; confirm roll-up precedence and the
`unknown` handling behave as specified.

**Acceptance Scenarios**:

1. **Given** an authenticated user and a non-`unmanaged` repository, **When** the
   repository is displayed, **Then** it shows a single rolled-up compliance badge
   of `Compliant`, `Warning`, or `Deviating`.
2. **Given** a repository carries the `unmanaged` topic, **When** it is displayed,
   **Then** its badge is `Unmanaged` and no individual checks are scored.
3. **Given** a compliance badge, **When** the user expands it, **Then** every
   applicable check is listed with an individual `pass`, `warn`, `fail`, or
   `unknown` result and a short human-readable reason.
4. **Given** a repository has at least one failing check and no `unmanaged` topic,
   **When** its badge is rolled up, **Then** the badge is `Deviating`.
5. **Given** a repository has at least one warning and no failing checks, **When**
   its badge is rolled up, **Then** the badge is `Warning`.
6. **Given** a repository where all applicable checks pass (ignoring any `unknown`
   results), **When** its badge is rolled up, **Then** the badge is `Compliant`.
7. **Given** an auth-gated check (branch protection, security alerts) cannot be
   evaluated due to insufficient access, **When** the checks are displayed,
   **Then** that check renders as "unknown / insufficient access" and does not
   count as a failure or warning in the roll-up.
8. **Given** the `config-sync` workflow's most recent run is older than 14 days or
   the workflow is absent, **When** the config-sync check is evaluated, **Then**
   it results in `fail`.
9. **Given** a devcontainer is present but its image is not
   `ghcr.io/devsecninja/dotfiles-devcontainer` pinned with an `@sha256` digest,
   **When** the devcontainer check is evaluated, **Then** it results in `warn`;
   **and** if no devcontainer file exists at all it results in `fail`.
10. **Given** a repository is missing a lint or test workflow, **When** the CI/CD
    check is evaluated, **Then** it results in `fail`; **and** if only a
    release-please or `ci-cd.yml` workflow is missing it results in `warn`.

---

### User Story 3 - Renovate PR command-center (Priority: P3)

As an authenticated user, I can open a dedicated view that aggregates every open
Renovate-authored pull request across all my repositories, filter it by "needs
action" and "auto-merge", and see per-repository open-PR counts, so I can triage
dependency updates across my whole account from one place.

**Why this priority**: This is a high-value triage aid but is the most
self-contained of the three capabilities and can ship after the private-repo and
compliance foundations. It depends on authentication for private-repo PRs.

**Independent Test**: For an authenticated user, confirm the command-center lists
all open Renovate-authored PRs across repositories, that the "needs action" filter
shows only non-auto-merge PRs open longer than 7 days, that the "auto-merge"
filter shows only PRs whose title begins with `[automerge]`, and that per-repo
open-PR counts are shown.

**Acceptance Scenarios**:

1. **Given** the user is authenticated, **When** the Renovate command-center
   loads, **Then** it lists all open pull requests authored by Renovate across the
   user's repositories, each linking to the PR on GitHub.
2. **Given** the "needs action" filter is applied, **When** the list updates,
   **Then** it shows only Renovate PRs that are NOT auto-merge AND have been open
   longer than 7 days.
3. **Given** the "auto-merge" filter is applied, **When** the list updates,
   **Then** it shows only Renovate PRs whose title begins with the `[automerge]`
   prefix.
4. **Given** the command-center is displayed, **When** repositories have open
   Renovate PRs, **Then** a per-repository open-PR count is shown.
5. **Given** a pull request is not authored by Renovate, **When** the
   command-center aggregates PRs, **Then** it is excluded.

---

### Edge Cases

- **Not signed in / cannot authenticate**: An unauthenticated visitor sees only the
  owner's public showcase and is never able to reveal any private data. A non-owner
  who signs in sees only their OWN private repositories — GitHub scopes their token
  to their own account, never the owner's private data.
- **Authentication fails or is cancelled**: The dashboard falls back to the public
  showcase with a clear, non-fatal message; no private data is shown.
- **Session expires mid-use**: The view degrades gracefully back to public-only
  and prompts the user to re-authenticate rather than showing errors.
- **Insufficient app permissions for a check**: Auth-gated checks that cannot be
  evaluated render as "unknown / insufficient access" and never count as failures.
- **Repository with no compliance-relevant files**: Missing files produce
  `fail`/`warn` results per the check catalogue rather than errors.
- **`unmanaged` repository**: Excluded from compliance scoring and always badged
  `Unmanaged`.
- **No open Renovate PRs**: The command-center shows a friendly empty state, not
  an error.
- **Renovate PR exactly 7 days old**: Treated as NOT "needs action" (strictly
  greater than 7 days qualifies).
- **Rate limiting / partial data**: When some repositories' data cannot be
  retrieved, the dashboard shows what it can and clearly indicates incomplete
  results rather than failing entirely.

## Requirements *(mandatory)*

### Functional Requirements

**Access model & authentication** (carries over DFR-001, DFR-006)

- **FR-201**: The dashboard MUST allow a user to authenticate as themselves with
  a user-supplied, fine-grained, read-only GitHub Personal Access Token (PAT), and
  when authenticated MUST additionally display the signed-in user's OWN private,
  non-archived repositories. The app MUST be **fully static** — there is NO backend,
  NO OAuth flow, and NO token-exchange Worker. The user pastes the PAT into the app;
  it is held **entirely client-side** (see FR-203) and sent ONLY to the GitHub REST
  API for read-only requests, never to any backend (there is none) or third party. On
  entry (and on reload) the token MUST be validated with a read-only `GET /user` call;
  if invalid/expired/revoked the app MUST degrade to the public view and prompt
  re-entry. After sign-in the browser MUST perform live authenticated GitHub API reads
  directly with that token.
- **FR-202**: The dashboard MUST preserve the two-tier access model exactly: when
  not authenticated it MUST display ONLY the owner's public, non-archived
  repositories (identical to the Phase 1 showcase) and MUST NOT expose any private
  repository data; when authenticated it MUST additionally display the signed-in
  user's OWN private, non-archived repositories.
- **FR-203**: The dashboard MUST provide a way to sign out (or otherwise end the
  authenticated session), after which the stored token is cleared and private data is
  no longer displayed. The authenticated token MUST be stored **client-side in the
  browser's `localStorage`**, so it persists across reloads and browser restarts until
  the user signs out or the token expires/is revoked GitHub-side. The PAT MUST be
  fine-grained and read-only and requested with the least privilege necessary. A
  strict Content-Security-Policy MUST be enforced to reduce the XSS blast radius of the
  stored token. The app does NOT re-authenticate on a fixed hourly cadence; it prompts
  re-entry only when the token is removed or a GitHub request returns `401`
  (expired/revoked). The owner can revoke the token at any time on GitHub. The
  application MUST perform no write or state-changing operations against GitHub.
- **FR-204**: All access to GitHub MUST be strictly read-only; the application MUST
  perform no write or state-changing operations against GitHub.
- **FR-205**: Archived repositories MUST be excluded from all listings regardless
  of visibility or authentication state.
- **FR-206**: A signed-in user MUST only ever see their OWN private repositories,
  never any other user's. This is enforced **inherently by GitHub**: a fine-grained
  PAT is scoped by GitHub to the token creator, so no owner-identity check is required
  and none is performed. If a non-owner signs in with their own PAT, GitHub limits
  them to their own repositories automatically.

**Configuration compliance** (carries over DFR-002, DFR-003, DFR-004)

- **FR-207**: For each non-`unmanaged` repository, the dashboard MUST evaluate the
  compliance check catalogue, producing a `pass`, `warn`, `fail`, or `unknown`
  result per applicable check.
- **FR-208**: The dashboard MUST display a per-repository rolled-up compliance
  badge with one of `Compliant`, `Warning`, `Deviating`, or `Unmanaged`, applying
  precedence `Unmanaged` > `Deviating` > `Warning` > `Compliant` (any `fail` →
  `Deviating`; else any `warn` → `Warning`; else all applicable checks `pass` →
  `Compliant`; `unmanaged` repositories are always `Unmanaged`).
- **FR-209**: The compliance badge MUST be expandable to reveal each individual
  check with its `pass`/`warn`/`fail`/`unknown` result and a short human-readable
  reason.
- **FR-210**: The dashboard MUST evaluate the following compliance checks, each
  producing pass/warn/fail as noted:
  - Renovate config present AND extends `github>DevSecNinja/.github` (fail if
    missing or not extending)
  - Renovate Dependency Dashboard present (fail if absent)
  - config-sync workflow present AND its most recent run within the last 14 days
    (fail if workflow missing or latest run older than 14 days)
  - CODEOWNERS present (fail if absent)
  - Repository name is lowercase kebab-case (fail otherwise)
  - Description set (fail if unset/empty)
  - README present (fail if absent)
  - License set (fail if absent)
  - Homepage set (fail if unset)
  - CI/CD workflows: fail if a lint OR test workflow is missing; warn if a
    release-please OR `ci-cd.yml` workflow is missing
  - Devcontainer: fail if no devcontainer file; warn if present but the image is
    not `ghcr.io/devsecninja/dotfiles-devcontainer` pinned with an `@sha256`
    digest
  - Branch protection enabled on the default branch (auth-gated)
  - Open security alerts (Dependabot / secret scanning) (auth-gated; fail if open
    alerts exist)

  Compliance MUST be computed CLIENT-SIDE at view time by a pure in-browser
  compliance engine operating over live authenticated GitHub reads. Private
  repository data MUST NEVER be persisted to disk or baked into any static/public
  snapshot — it exists only in memory during the authenticated session.
- **FR-211**: Repositories carrying the `unmanaged` topic MUST be exempt from
  compliance scoring and always badged `Unmanaged`.
- **FR-212**: Auth-gated checks that cannot be evaluated (e.g. insufficient app
  access) MUST render as "unknown / insufficient access" and MUST NEVER count as a
  failure or warning in the badge roll-up.

**Renovate PR command-center** (carries over DFR-005)

- **FR-213**: The dashboard MUST provide a Renovate PR command-center view that
  aggregates all open pull requests authored by Renovate across the signed-in user's
  repositories, each linking to the PR on GitHub.
- **FR-214**: The command-center MUST provide a "needs action" filter that shows
  only Renovate PRs that are NOT auto-merge AND have been open longer than 7 days.
- **FR-215**: The command-center MUST provide an "auto-merge" filter that shows
  only Renovate PRs whose title begins with the `[automerge]` prefix.
- **FR-216**: The command-center MUST display a per-repository count of open
  Renovate PRs.
- **FR-217**: Only pull requests authored by Renovate MUST be included in the
  command-center aggregation.

**Resilience**

- **FR-218**: The dashboard MUST degrade gracefully when authentication fails, is
  cancelled, or the session expires — falling back to the public showcase with a
  clear, non-fatal message and exposing no private data.
- **FR-219**: When some repositories' data cannot be retrieved (e.g. rate limits
  or partial access), the dashboard MUST show the data it can and clearly indicate
  that results are incomplete rather than failing entirely.

### Key Entities *(include if feature involves data)*

- **Repository (private + public)**: A non-archived repository — the owner's public
  repositories (from the snapshot) plus, when authenticated, the signed-in user's own
  private repositories. Attributes: name (used for lowercase-kebab-case check), full
  name, visibility (`public`/`private`, drives access gating), archived flag,
  description, homepage, topics (incl. `unmanaged`), default branch, last-push
  timestamp, license, stars, primary language, fork flag, derived `isUnmanaged`.
- **ComplianceCheck (definition)**: A named rule with a severity policy and an
  `requiresAuth` flag (true for branch-protection and security-alerts). The static
  catalogue is enumerated in FR-210.
- **CheckResult**: The outcome of one ComplianceCheck against one Repository:
  status (`pass`/`warn`/`fail`/`unknown`) and a short reason. `unknown` never
  counts toward badge failure.
- **ComplianceStatus (roll-up)**: The per-repository summary badge derived from its
  CheckResults, with precedence `Unmanaged` > `Deviating` > `Warning` >
  `Compliant`.
- **RenovatePR**: An open pull request authored by Renovate. Attributes: owning
  repository, number, title (basis for `[automerge]` detection), URL, created-at
  timestamp, derived age in days, derived `isAutomerge`, derived `needsAction`
  (not auto-merge AND open > 7 days).
- **Authenticated session**: The signed-in user's read-only authenticated context
  that gates private repositories and auth-gated checks. Records the user-supplied
  read-only fine-grained PAT plus the validated authenticated user's login
  (informational only — NOT used as any kind of access gate). Held **client-side in
  `localStorage`** (token) and memory (derived state); it persists across reloads and
  browser restarts until sign-out or GitHub-side expiry/revocation. There is no
  app-tracked expiry; a `401` from GitHub is treated as "re-enter token" (see FR-203).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-201**: When not authenticated, zero private repositories and zero private
  metadata are exposed anywhere; the view is identical to the Phase 1 public
  showcase.
- **SC-202**: When a user authenticates, 100% of that user's own private,
  non-archived repositories appear alongside the owner's public ones within one view.
- **SC-203**: Every non-`unmanaged` repository shows exactly one rolled-up
  compliance badge, and expanding any badge reveals every applicable check with an
  individual result — with 100% of badges matching the precedence rules.
- **SC-204**: 100% of auth-gated checks that cannot be evaluated display as
  "unknown / insufficient access" and never change a badge to `Warning` or
  `Deviating`.
- **SC-205**: The Renovate command-center surfaces 100% of open Renovate-authored
  PRs across repositories; the "needs action" and "auto-merge" filters each return
  exactly the PRs matching their defined criteria (verified against known
  fixtures).
- **SC-206**: The application performs zero write or state-changing operations
  against GitHub across all authenticated flows.
- **SC-207**: A user can go from unauthenticated showcase to the full
  authenticated view (their own private repos + compliance + Renovate command-center)
  in a single sign-in, and back to public-only with a single sign-out.
- **SC-208**: When authentication or data retrieval partially fails, the dashboard
  remains usable (no crash, no raw errors) and clearly communicates incomplete or
  degraded state.

## Assumptions

- Phase 2's public showcase is the owner's account (DevSecNinja); the authenticated
  experience is available to any signed-in user, scoped by GitHub to their OWN
  private repositories — a non-owner never sees the owner's private data.
- The Phase 1 public showcase remains the unauthenticated baseline and is
  unchanged by Phase 2; Phase 2 is strictly additive.
- Access uses a **user-supplied, fine-grained, read-only GitHub PAT** (chosen over a
  broad OAuth `repo` scope and over a server-mediated OAuth flow) to honour
  least-privilege per the constitution and to keep the app fully static.
- "Active" means non-archived; forks and organisation repositories remain out of
  scope (personal repositories only), consistent with Phase 1.
- The compliance check catalogue, roll-up precedence, and Renovate classification
  rules are those already documented in
  `specs/001-repo-dashboard/data-model.md` and
  `specs/001-repo-dashboard/contracts/compliance-engine.md`, which remain valid.
- The hosted-site link continues to derive exclusively from the repository
  Homepage field.
- The app is **fully static** with no backend: authentication uses a user-supplied,
  fine-grained, read-only PAT held entirely client-side, so no backend component (and
  no fresh Principle II backend justification) is required.
- Renovate PRs are identified by their bot author (e.g. `renovate[bot]`).
- A PR's age is measured from its creation time; "open > 7 days" means strictly
  more than 7 days.
