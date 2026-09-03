# Contract: Workflow Classification (internal client-side module)

**Feature**: 003-actions-workflow-pill
**Status**: Active — Phase 3 (this feature).

> Mirrors the existing `classifyRenovatePR` pattern
> (`specs/002-authenticated-features/contracts/renovate-classification.md`)
> for the Workflows section's five filters (FR-010, FR-011).

**Component**: Pure client-side module (`assets/js/workflows/classify.js`).
**No I/O** — it receives an already-fetched, already-shaped workflow object
(as produced by `gatherWorkflowInventory`, see
`contracts/workflow-inventory.md`) and the current time, and returns derived
classification fields. Fully unit-testable (Constitution Principle V).

## Interface

```text
classifyWorkflow(workflow, now) -> { isEnabled, isScheduled, latestRun }
```

### Inputs

- `workflow`: object with at least
  `{ state: string, schedules: string[], latestRun: { available: boolean, run: RawRun | null } }`,
  where `RawRun` is `{ status: string, conclusion: string | null }` from the
  GitHub Actions runs API (see `contracts/workflow-inventory.md`). `latestRun`
  is the tagged, status-preserving shape produced by
  `client.getWorkflowRunSummary` (`research.md` R10) — NOT a bare
  `RawRun | null`.
- `now`: reference `Date`/ISO datetime, accepted for interface symmetry with
  `classifyRenovatePR` (currently unused by the boolean derivations below,
  which are time-independent; reserved for future relative-time-dependent
  rules without an interface change).

### Output

```text
{
  isEnabled: boolean,     // workflow.state === "active"
  isScheduled: boolean,   // workflow.schedules.length > 0
  latestRun: {
    available: boolean,        // false = run details unavailable (detail failure)
    run: ({
      ...RawRun,
      isLatestFailed: boolean, // see rule 4 below; only meaningful when run !== null
    } | null),
  },
}
```

## Rules (must hold; covered by unit tests)

1. `isEnabled = workflow.state === "active"`. Every other value — including
   `disabled_manually`, `disabled_inactivity`, `disabled_fork`, and any
   unrecognized future value — resolves to `isEnabled === false` (FR-011,
   edge case: "a workflow is disabled for an unfamiliar reason or has an
   unrecognized state").
2. `isScheduled = Array.isArray(workflow.schedules) && workflow.schedules.length > 0`
   (FR-011). A workflow whose triggers could not be read
   (`triggersReadable === false`, for either the "file unavailable" or the
   "unsupported YAML shape" reason — `research.md` R10) has `schedules === []`
   and is therefore `isScheduled === false` — NOT an error, just "not known to
   be scheduled".
3. `latestRun.available === false` (run-summary detail failure — R10)
   short-circuits to `{ available: false, run: null }` in the output. This is
   DISTINCT from `latestRun.available === true, run: null` (a genuine
   never-run workflow, FR-007). Neither is ever `isLatestFailed`, but only the
   `available: false` case is a detail failure that the caller propagates
   toward the overall inventory's `incomplete` flag (`contracts/workflow-
   inventory.md` rule 5); a never-run workflow never does.
4. When `latestRun.available === true` and `run` is non-null,
   `isLatestFailed = run.status === "completed" && FAILED_CONCLUSIONS.has(run.conclusion)`,
   where `FAILED_CONCLUSIONS = new Set(["failure", "cancelled", "timed_out",
   "stale", "startup_failure", "action_required"])` — the exact six outcomes
   named in User Story 2's acceptance scenario 4 (failure, cancellation,
   timeout, staleness, start-up failure, required action). This constant is
   exported from `assets/js/config.js` as `WORKFLOW_FAILED_CONCLUSIONS` so the
   render layer can reuse it for labels/tooltips without duplicating the list.
5. A run with `status !== "completed"` (i.e. `queued` or `in_progress`, so
   `conclusion === null`) is NEVER `isLatestFailed`, regardless of how long it
   has been running (Assumptions: "a currently queued or running workflow
   without a final conclusion does not qualify solely because it is
   incomplete").

## Filter application (view layer)

`applyWorkflowFilter(groups, filter)` (`assets/js/ui/workflows-center.js`)
consumes the classified fields to implement the five mutually exclusive
filters (FR-010):

| Filter          | Predicate over a classified workflow                                     |
| --------------- | ------------------------------------------------------------------------ |
| `all`           | always true                                                              |
| `enabled`       | `isEnabled === true`                                                     |
| `disabled`      | `isEnabled === false`                                                    |
| `scheduled`     | `isScheduled === true`                                                   |
| `latest-failed` | `latestRun.available === true && latestRun.run?.isLatestFailed === true` |

- Category counts shown on each filter chip are computed against the full,
  unfiltered set (FR-010) so they don't change as the user switches filters.
- Changing the filter does not re-fetch or discard `groups` (FR-012) — it only
  changes what `applyWorkflowFilter` returns for rendering.
- Rendering distinguishes three `latestRun` display states: a completed/queued/
  in-progress run's details (`available: true, run: {...}`), "never run"
  (`available: true, run: null`), and "run details unavailable"
  (`available: false, run: null`) — never merging the latter two.

## Testability (Constitution Principle V)

Unit tests (`tests/workflows-classify.test.js`, vitest, fixtures) MUST cover:
`state === "active"` vs. every known disabled state vs. an unrecognized
future-looking state string (all → `isEnabled === false` except `active`);
zero vs. one vs. multiple `schedules` entries; `latestRun: { available: true,
run: null }` (never run, NOT a failure); `latestRun: { available: false, run:
null }` (detail failure, distinct from never-run); each of the six
`FAILED_CONCLUSIONS` values with `status === "completed"`; a `queued`/
`in_progress` run (never `isLatestFailed` regardless of conclusion being
`null`); and a `completed` run with a non-failure conclusion (`success`,
`neutral`, `skipped`) correctly NOT counted as latest failed.
