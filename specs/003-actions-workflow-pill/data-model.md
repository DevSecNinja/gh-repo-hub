# Phase 1 Data Model: GitHub Actions Workflow Pill

**Feature**: 003-actions-workflow-pill
**Date**: 2026-08-18

These are logical **client-side, in-memory** domain models (not a persisted
database — Constitution Principle II). They describe the shapes the Workflows
UI and its pure helper modules operate on, derived from **live authenticated,
read-only GitHub API reads**, exactly like `RenovatePR` and
`RepositoryCompliance` in `specs/002-authenticated-features/data-model.md`.
This model reuses `Repository` unchanged from Phase 2 and adds the four
entities named in the spec's Key Entities section (`Workflow Inventory`,
`Repository Workflow Group`, `Workflow`, `Workflow Run Summary`).

> **Privacy invariant (FR-019, FR-017)**: Every object below exists **only in
> memory during the authenticated session**. None of it is ever written to
> `data/snapshot.json` or any other persisted/static artifact, and all of it is
> dropped on sign-out or on a `401` (expiry/revocation), exactly like
> `state.privateRepos` / `state.complianceByFullName` / `app._renovate` today.

> **Access permission**: Reading the data behind this model requires the
> fine-grained PAT repository permission **Actions: Read-only**, in addition
> to the Metadata permission already required for Phase 2 (`research.md` R11).
> This is a new, disclosed, read-only permission — see `plan.md` Project
> Structure for the corresponding `README.md` update.

## Entity: WorkflowInventory

The current authenticated collection of retrievable workflows: its
completeness state, active filter, and aggregate counts. Maps to
`app._workflows` (mirroring the existing `app._renovate` view-state
convention in `auth/init.js`).

| Field           | Type                                                         | Notes                                                                                                                                                                                                                                                      |
| --------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `groups`        | `RepositoryWorkflowGroup[]`                                  | All retrievable groups, alphabetical by `repoFullName` (FR-005)                                                                                                                                                                                            |
| `incomplete`    | boolean                                                      | `true` when at least one repository's workflow-list read (or an individual workflow's file/run detail read) failed and `unavailable` is false; groups may still be empty when another repository was read successfully but contained no workflows (FR-016) |
| `unavailable`   | boolean                                                      | `true` when EVERY visible repository's workflow read failed — a complete-failure state, distinct from a genuinely empty, successful result (FR-015)                                                                                                        |
| `filter`        | enum(`all`,`enabled`,`disabled`,`scheduled`,`latest-failed`) | The single active mutually-exclusive filter (FR-010); persists across reloads within the session, mirroring `app._renovate.filter`                                                                                                                         |
| `workflowCount` | integer                                                      | Derived: total workflows across all groups (FR-009)                                                                                                                                                                                                        |
| `repoCount`     | integer                                                      | Derived: `groups.length` (FR-009)                                                                                                                                                                                                                          |

**Rules**:

- Built by `gatherWorkflowInventory(client, repos)`
  (`assets/js/github/workflows.js`) from the same `visible` repository set used
  by the Renovate command-center (public showcase + the signed-in user's own
  repos — see `research.md` R4), not the compliance-only owner subset.
- Three, mutually distinguishable states govern rendering (`research.md` R6,
  FR-015):
  1. `unavailable: true` → complete-failure/retry state (`groups` is always
     `[]` in this case).
  2. `unavailable: false, incomplete: true` → partial results; every group in
     `groups` remains fully usable, plus a "results may be incomplete" notice.
     `groups` may be empty when the only successful repository reads yielded no
     workflows, so this state is still distinct from the authoritative empty
     state below.
  3. `unavailable: false, incomplete: false` → fully trustworthy result,
     including the valid case `groups: []` ("no workflows found" — a friendly
     empty state, NOT an error).
- `incomplete`/`unavailable` never suppress successfully retrieved groups
  (FR-016); they only add a notice or, for `unavailable`, replace the section
  with a retry prompt when there is nothing to show at all.
- Changing `filter` re-renders from the already-loaded `groups` without
  re-fetching (FR-012).
- Cleared entirely (`groups: [], incomplete: false, unavailable: false, filter`
  reset to `"all"`) on sign-out/expiry, mirroring `app._renovate` reset in
  `auth/init.js`'s `onSignOut` handler.

## Entity: RepositoryWorkflowGroup

A visible repository and the workflows associated with it.

| Field          | Type                     | Notes                                                                                        |
| -------------- | ------------------------ | -------------------------------------------------------------------------------------------- |
| `repoFullName` | string                   | `owner/name`; identifies the group and disambiguates workflows across repos                  |
| `visibility`   | enum(`public`,`private`) | Inherited from the `Repository` (drives the existing `badge-private` pill)                   |
| `actionsUrl`   | string                   | `https://github.com/{repoFullName}/actions` — link to the repository's Actions area (FR-008) |
| `workflows`    | `Workflow[]`             | Alphabetical by `name`, `path` as tiebreaker for duplicate names (FR-005)                    |

**Rules**:

- One group per repository whose workflow list read succeeded (fully or
  partially — see below) and that has at least one retrievable workflow; a
  repository with zero workflows (successful read, nothing found) is simply
  absent from `groups` (edge case: "a repository has no workflows" — not an
  error, and does NOT set `WorkflowInventory.incomplete`).
- A repository whose FIRST workflow-list page fails entirely
  (`client.listWorkflowInventory` returns `unavailable: true`, `research.md`
  R9) is also absent from `groups`, and contributes to
  `WorkflowInventory.incomplete = true` rather than being shown as a broken/
  errored group (FR-016). If EVERY visible repository fails this way,
  `WorkflowInventory.unavailable` becomes `true` instead (a complete failure,
  not a partial one — `research.md` R6).
- A repository whose workflow-list read is only PARTIALLY successful (a later
  page failed after earlier pages succeeded, `incomplete: true` from
  `listWorkflowInventory`) DOES appear in `groups`, populated with the
  workflows that were retrieved, and also sets `WorkflowInventory.incomplete =
  true`.

## Entity: Workflow

A single GitHub Actions workflow definition.

| Field              | Type                                                      | Notes                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`               | integer                                                   | GitHub workflow id (`GET .../actions/workflows` `id`)                                                                                                                                                                                                                                                                                                                    |
| `repoFullName`     | string                                                    | Owning repository (denormalized for filtering/sorting)                                                                                                                                                                                                                                                                                                                   |
| `name`             | string                                                    | Display name (`workflow.name`); used for alphabetical ordering                                                                                                                                                                                                                                                                                                           |
| `path`             | string                                                    | Workflow-file path, e.g. `.github/workflows/ci-cd.yml` (FR-006); disambiguates duplicate `name`s (FR-005, edge case)                                                                                                                                                                                                                                                     |
| `url`              | string                                                    | `workflow.html_url` — link to the workflow on GitHub (FR-008)                                                                                                                                                                                                                                                                                                            |
| `state`            | string                                                    | Raw GitHub `state` value (`active`, `disabled_manually`, `disabled_inactivity`, `disabled_fork`, or any future/unrecognized value)                                                                                                                                                                                                                                       |
| `isEnabled`        | boolean                                                   | Derived: `state === "active"` (FR-011, research.md R2)                                                                                                                                                                                                                                                                                                                   |
| `fileAvailable`    | boolean                                                   | `false` when the workflow-file content itself could not be fetched (404/403/network) — a detail failure distinct from an unsupported YAML shape (`research.md` R10); sets `WorkflowInventory.incomplete` when `false`                                                                                                                                                    |
| `triggers`         | string[]                                                  | Known trigger type keys parsed from the workflow file's `on:` block (`push`, `pull_request`, `workflow_dispatch`, `schedule`, `release`, …) — empty when unreadable                                                                                                                                                                                                      |
| `schedules`        | string[]                                                  | Raw `cron:` expressions found under `schedule:` — empty when none or unreadable; always displayed labelled as UTC (FR-013)                                                                                                                                                                                                                                               |
| `triggersReadable` | boolean                                                   | `false` when `fileAvailable === false` (file unreachable) OR the scanner could not confidently parse a successfully-fetched `on:` block (edge case: "trigger or schedule details cannot be read") — UI shows "trigger details unavailable" instead of an empty list either way, but only the `fileAvailable === false` case is a detail failure that raises `incomplete` |
| `isScheduled`      | boolean                                                   | Derived: `schedules.length > 0` (FR-011)                                                                                                                                                                                                                                                                                                                                 |
| `latestRun`        | `{ available: boolean, run: WorkflowRunSummary \| null }` | Tagged, status-preserving result (`research.md` R10) — see below                                                                                                                                                                                                                                                                                                         |

**Validation / rules**:

- `id` + `path` together are the true identity; `name` alone is NOT assumed
  unique (edge case: "several workflows share a display name but have
  different workflow-file paths" — FR-005 requires `path` to disambiguate in
  the UI).
- `isEnabled` uses the single active/non-active rule from research.md R2 — an
  unrecognized `state` value still resolves to `isEnabled: false` rather than
  an error (edge case tolerance).
- `triggers`/`schedules`/`triggersReadable` come from
  `parseWorkflowTriggers(yamlText)` (`assets/js/workflows/parse-triggers.js`) —
  a pure, dependency-free, best-effort function (research.md R1) — fed only
  text the orchestrator already confirmed `fileAvailable`. When
  `fileAvailable === false`, the parser is not invoked and
  `triggersReadable` is set to `false` directly by the orchestrator; when
  `fileAvailable === true` but the parser reports `readable: false`, that is
  the distinct "unsupported YAML shape" edge case (not a fetch failure) and
  does NOT raise `incomplete`.
- `latestRun.available === false` (a run-summary read failure) is a distinct,
  non-guessed detail-failure state that DOES raise `WorkflowInventory.
  incomplete`; `latestRun` = `{ available: true, run: null }` (never run,
  FR-007) is a normal, non-error state that does NOT raise `incomplete`. These
  two states are never collapsed into the same value (`research.md` R10).

## Entity: WorkflowRunSummary

The most recent known run for a workflow (the single latest run across all
branches — see research.md R3; not a run history). Present only inside a
`Workflow.latestRun.run` field when `Workflow.latestRun.available === true`
and a run exists; see `Workflow.latestRun`'s tri-state shape above for the
never-run and unavailable cases.

| Field            | Type                                     | Notes                                                                                                                                                                 |
| ---------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `event`          | string \| null                           | Triggering event of the latest run, e.g. `push`, `schedule`, `workflow_dispatch`                                                                                      |
| `status`         | enum(`queued`,`in_progress`,`completed`) | Raw GitHub run `status`                                                                                                                                               |
| `conclusion`     | string \| null                           | Raw GitHub run `conclusion` when `status === "completed"`; `null` while queued/in progress                                                                            |
| `startedAt`      | ISO datetime                             | Run start/create time — displayed as a human-readable relative time with the exact timestamp available (e.g. a `title`/`datetime` attribute — FR-013)                 |
| `url`            | string                                   | `run.html_url` — link to the latest run (FR-008)                                                                                                                      |
| `isLatestFailed` | boolean                                  | Derived: `status === "completed" && conclusion` is one of `failure`, `cancelled`, `timed_out`, `stale`, `startup_failure`, `action_required` (FR-011, research.md R3) |

**Rules**:

- A queued/in-progress run (`conclusion == null`) is NEVER `isLatestFailed`,
  even though it has no final outcome (Assumptions: "a currently queued or
  running workflow without a final conclusion does not qualify solely because
  it is incomplete").
- `Workflow.latestRun` has three distinguishable states, all surfaced
  distinctly in the UI (`research.md` R10):
  1. `{ available: true, run: null }` — **never run** (FR-007): a normal,
     non-error state. NEVER `isLatestFailed`. Does NOT raise `incomplete`.
  2. `{ available: true, run: {...} }` — a latest run exists; `isLatestFailed`
     computed per research.md R3.
  3. `{ available: false, run: null }` — **run details unavailable**: a
     detail-read failure (403/404/network/rate-limit). NEVER `isLatestFailed`.
     DOES raise `WorkflowInventory.incomplete`.
- Built by `client.getWorkflowRunSummary(owner, repo, workflowId)`
  (`assets/js/github/client.js`) — GET-only, always returns the tagged
  `{ available, run }` shape and NEVER throws (`research.md` R10).

## Derived relationships

- A `WorkflowInventory` has many `RepositoryWorkflowGroup`s (one per repository
  with at least one retrievable workflow), ordered alphabetically by
  `repoFullName`.
- A `RepositoryWorkflowGroup` has many `Workflow`s, ordered alphabetically by
  `name` with `path` as a tiebreaker.
- A `Workflow` has a `latestRun` tri-state result that is either "never run",
  "has a run", or "unavailable" (never a bare `WorkflowRunSummary | null`).
- The active `WorkflowInventory.filter` is applied to the flattened
  `Workflow` set via `applyWorkflowFilter(groups, filter)`
  (`assets/js/ui/workflows-center.js`), which re-groups the filtered result
  for rendering without mutating or re-fetching `groups` (FR-012).

## Filter → predicate mapping (FR-010, FR-011)

| Filter value    | Predicate                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------ |
| `all`           | every workflow                                                                             |
| `enabled`       | `workflow.isEnabled === true`                                                              |
| `disabled`      | `workflow.isEnabled === false`                                                             |
| `scheduled`     | `workflow.isScheduled === true`                                                            |
| `latest-failed` | `workflow.latestRun.available === true && workflow.latestRun.run?.isLatestFailed === true` |

**Rules**:

- Filters are mutually exclusive; exactly one is active at a time, mirroring
  the existing Renovate `renovate-filter`/`aria-pressed` convention (FR-010).
- Each filter chip shows its category's count computed against the
  **unfiltered** `groups` set (matching `renovate-center.js`'s
  `needsActionCount`/`autoCount`/`manualCount` pattern), so counts stay stable
  as the user switches filters (FR-010).
- When no workflow matches the active filter, a clear, non-error empty state
  is shown and the filter chips remain interactive (edge case, FR-015).

## Persistence & privacy

- **Nothing here is persisted** beyond the existing session PAT in
  `localStorage` (unchanged from Phase 2). All `WorkflowInventory`,
  `RepositoryWorkflowGroup`, `Workflow`, and `WorkflowRunSummary` objects are
  in-memory for the authenticated session only and are dropped on sign-out or
  on a `401` (expiry/revocation) — same rule as `RenovatePR` and
  `RepositoryCompliance` in Phase 2.
- The Phase 1 `PublicSnapshot` (`data/snapshot.json`) is completely unaffected
  by this feature — no workflow/run data is ever written to it.
