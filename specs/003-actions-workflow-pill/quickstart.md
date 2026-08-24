# Quickstart: GitHub Actions Workflow Pill

**Feature**: 003-actions-workflow-pill
**Audience**: Anyone validating this feature end-to-end once it is
implemented (no implementation code is included here — see `tasks.md`,
generated separately by `/speckit.tasks`, for build steps).

## Prerequisites

- Node.js ≥24 and repository dependencies installed (`npm install`).
- A GitHub fine-grained, **read-only** Personal Access Token (PAT) for an
  account with at least one repository that has GitHub Actions workflows
  (some enabled, some disabled if possible; at least one with a `schedule`
  trigger and at least one with a recent failed/cancelled run, to exercise
  every filter; ideally one repository with more than 100 workflow files, to
  exercise pagination) — reuse the same token flow already validated for
  Phase 2 (`specs/002-authenticated-features/quickstart.md`), **plus the new
  `Actions: Read-only` repository permission this feature requires** (see
  `research.md` R11 and the updated PAT permission table this feature adds to
  `README.md`). Without `Actions: Read-only`, the Workflows section correctly
  shows its complete-failure/retry state rather than a crash.
- The dev server: `npm run dev` (see `scripts/dev-server.mjs`), or any static
  file server pointed at the repository root.

## Automated validation (primary — run before/instead of manual steps)

```powershell
npm run test        # vitest run — all unit tests, including the new ones:
                     #   tests/workflows-parse-triggers.test.js
                     #   tests/workflows-classify.test.js
                     #   tests/workflows-inventory.test.js
                     #   tests/workflows-center-render.test.js
                     #   tests/readonly-access.test.js  (extended)
                     #   tests/a11y.test.js             (extended)
```

Expected outcome: all suites pass, including:

- **`workflows-parse-triggers`**: bare scalar / flow-sequence / block-mapping
  `on:` shapes resolve correctly; unreadable shapes resolve to `readable:
  false` with empty arrays (never a guess) — see
  `contracts/trigger-parsing.md`.
- **`workflows-classify`**: `state === "active"` → enabled; every other/
  unrecognized state → disabled; the six `WORKFLOW_FAILED_CONCLUSIONS`
  values on a `completed` run → latest failed; a `queued`/`in_progress` run
  never counts — see `contracts/workflow-classification.md`.
- **`workflows-inventory`**: multi-repo/multi-workflow grouping is
  alphabetical (repo, then workflow name, then path for duplicates); a
  repository with more than 100 workflow files is fully paginated (all pages
  retrieved, not just the first); one repository whose FIRST page fails among
  succeeding ones yields `incomplete: true, unavailable: false` while the
  other groups remain intact; a repository whose LATER page fails still
  contributes its partially-retrieved workflows; every repository failing
  yields the distinct complete-failure state `unavailable: true`; every
  repository succeeding with zero workflows yields the distinct, non-error
  empty state `incomplete: false, unavailable: false, groups: []`; one
  repository failing while another succeeds with zero workflows yields
  `incomplete: true, unavailable: false, groups: []` and is not mistaken for
  either complete failure or an authoritative empty result; a
  never-run workflow (`latestRun: { available: true, run: null }`) is
  distinguished from a run-summary read failure (`latestRun: { available:
  false, run: null }`, which raises `incomplete`); and a workflow file-fetch
  failure (`fileAvailable: false`, raises `incomplete`) is distinguished from
  an unsupported-but-successfully-read YAML shape (`fileAvailable: true,
  triggersReadable: false`, does not raise `incomplete`) — see
  `contracts/workflow-inventory.md`.
- **`readonly-access`**: the two new client methods,
  `client.listWorkflowInventory` and `client.getWorkflowRunSummary`, are both
  asserted `GET`-only, like every other client method (FR-018).
- **`a11y`**: axe-core reports no serious/critical violations for the
  Workflows pill, filter chips, repository groups, loading, empty, partial,
  and error states (SC-006).

## Manual validation (User Story 1 — inspect workflows by repository)

1. Serve the app and sign in with the PAT above.
2. Confirm a **Workflows** pill appears in the section selector alongside
   Projects, Deviations, and Renovate PRs, using the same visual style
   (FR-001) — and confirm it is **absent** when signed out (FR-002).
3. Select **Workflows**: the Projects/Deviations/Renovate sections hide, the
   Workflows section shows, and only the Workflows pill shows a pressed/
   selected state (both visually and via `aria-pressed`) — Acceptance
   Scenario 1.
4. Once loaded, confirm workflows are grouped by repository (alphabetical),
   each workflow shown once with name, workflow-file path, enabled/disabled
   state, known triggers, schedules (labelled UTC), and latest-run
   status/conclusion/time when available — Acceptance Scenarios 2–3.
5. Follow a repository's Actions link, a workflow's link, and a latest run's
   link — each opens the corresponding GitHub page and performs no write
   (confirm via the network tab: `GET` requests only) — Acceptance
   Scenario 4.
6. Switch to Projects, Deviations, or Renovate PRs: the Workflows section
   hides and the newly chosen section becomes the sole selected one —
   Acceptance Scenario 5.

## Manual validation (User Story 2 — filter for attention)

1. With the inventory loaded, select each of **All / Enabled / Disabled /
   Scheduled / Latest failed** in turn; confirm only matching workflows
   remain and the chosen chip is the only one showing a pressed/selected
   state (FR-010).
2. Confirm each filter chip shows a live count of its category computed
   against the full inventory (stable across filter switches) (FR-010).
3. Confirm every displayed schedule is labelled as UTC (FR-013).
4. Confirm a workflow whose latest completed run concluded with failure,
   cancellation, timeout, staleness, start-up failure, or required action
   appears under Latest failed, and a queued/in-progress run does not
   (Assumptions; Acceptance Scenario 4).
5. Pick a filter with zero matches (or narrow one down by disabling
   workflows on the token's test account): confirm a clear, non-error empty
   state appears and the filter chips remain usable (Acceptance Scenario 5).

## Manual validation (User Story 3 — refresh & recover)

1. Click the Workflows refresh control: confirm it shows progress, a second
   click while busy is a no-op (duplicate-prevention), and on success the
   inventory updates with a concise freshness confirmation matching the
   Projects/Deviations/Renovate wording convention (Acceptance Scenarios 1–2).
2. Point the token at an account with zero workflow-bearing repositories (or
   temporarily hide all repos): confirm a friendly "no workflows found" state,
   not an error, and that it looks visually distinct from the complete-failure
   state in step 4 below (Acceptance Scenario 3).
3. Simulate one repository being unreadable (e.g. revoke access to a single
   repo, or throttle/interrupt one request via devtools) while others
   succeed: confirm the successfully retrieved repositories remain usable
   and the view indicates the result may be incomplete (Acceptance
   Scenario 4, FR-016). Separately, confirm that a single workflow's file-fetch
   failure or run-summary read failure keeps that workflow visible (labelled
   "file could not be read" / "run details unavailable" as appropriate) and
   also marks the inventory incomplete, and that this is distinct from a
   workflow that is merely "never run" (no incomplete marker) or one whose
   `on:` block is simply an unsupported shape ("trigger details unavailable",
   no incomplete marker).
4. Simulate full failure — e.g. disconnect network before refreshing, or use a
   token missing the `Actions: Read-only` permission so every workflow-list
   read is rejected: confirm a non-fatal retry message appears (visually
   distinct from the empty state in step 2), and that Projects/Deviations/
   Renovate PRs remain usable (Acceptance Scenario 5).
5. Sign out: confirm the Workflows pill/section disappear and no private
   workflow/run information remains visible anywhere in the DOM or in memory
   (Acceptance Scenario 6, FR-017/FR-019).

## Manual validation (cross-cutting)

- **Security (FR-018, SC-008)**: with devtools open, exercise initial load,
  every filter, every link, refresh, and sign-out; confirm zero non-`GET`
  requests are issued at any point.
- **Permission disclosure**: confirm the `README.md` PAT permission table
  lists `Actions | Read-only` alongside Metadata/Contents/Pull requests/
  Administration/Dependabot alerts/Secret scanning alerts, and that the
  sign-in guidance text correctly describes what happens when it is omitted
  (Workflows shows its complete-failure/retry state, not a crash) (`research.md`
  R11).
- **Accessibility (FR-021, SC-006, SC-007)**: at a 320px-wide viewport and at
  200% text zoom, confirm the pill, filters, links, status labels, refresh
  control, and empty/error states remain fully usable without horizontal
  page scroll, are keyboard-operable, and are understandable without color
  alone.
- **Regression (FR-022, SC-009)**: confirm Projects, Deviations, Renovate
  PRs, compliance badges, sign-in/out, and the public (signed-out) showcase
  behave exactly as before this feature.
