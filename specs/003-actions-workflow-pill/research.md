# Phase 0 Research: GitHub Actions Workflow Pill

**Feature**: 003-actions-workflow-pill
**Date**: 2026-08-18

This document resolves every technical unknown needed to design the Workflows
pill/section. There are no unresolved clarification placeholders in the spec or
in the Technical Context, so this research focuses on the data-source, parsing,
permission, and UI-integration decisions the plan depends on.

## R1. Trigger/schedule extraction — pure, dependency-free scanner (no YAML library)

- **Decision**: Extract a workflow's trigger types and `schedule.cron`
  expressions with a small, pure, dependency-free function,
  `parseWorkflowTriggers(yamlText)` (`assets/js/workflows/parse-triggers.js`),
  that performs a best-effort, line-oriented scan of the workflow file's `on:`
  block (fetched via the new status-preserving workflow-file read described in
  R10 below, layered over the existing `client.getFileContent(owner, repo,
  workflow.path)`). It recognizes the common, well-formed shapes GitHub Actions
  workflows actually use — a bare scalar (`on: push`), a flow sequence (`on:
  [push, pull_request]`), and a block mapping with nested keys including one or
  more `cron:` lines under `schedule:` — and returns `{ triggers: string[],
  schedules: string[], readable: boolean }`. When the `on:` block cannot be
  confidently located or parsed (e.g. YAML anchors/aliases, flow mappings,
  unusual indentation), it returns `readable: false` with empty arrays rather
  than guessing. Per R10, this "unsupported YAML shape" result is intentionally
  distinct from a **file-fetch failure** — the parser itself only ever sees text
  that was already successfully fetched (or `null`/empty, used only for
  interface symmetry); the orchestrator (`github/workflows.js`) is responsible
  for keeping the fetch-availability signal separate so the UI can distinguish
  "trigger details unavailable because the file could not be read" from
  "trigger details unavailable because the `on:` block's shape isn't modelled"
  — both are normal, tolerated edge cases per the spec, but they are not the
  same fact and must not be merged into one flag.
- **Rationale**: Adding a full YAML-parsing dependency solely to extract a
  secondary/optional display detail (triggers/schedules — FR-006, not required
  for the pill to exist, for grouping, for enabled/disabled state, or for the
  Latest failed filter) does not clear Constitution Principle III's bar
  ("prefer zero runtime dependencies … any dependency added MUST be … justified
  in the plan") when the spec itself already tolerates a partial/unreadable
  result for exactly this data. A small, pure, unit-tested scanner keeps the
  feature at **zero new runtime dependencies**, is trivially testable with
  fixtures (mirroring `renovate/classify.js`), and correctly covers the
  overwhelming majority of real-world workflow files (simple `on:` blocks),
  degrading gracefully — never incorrectly — on the rest.
- **Alternatives considered**:
  - **Add a full YAML parser (e.g. a trusted, MIT-licensed library) and read
    `on`/`schedule` structurally** — rejected: a new runtime dependency for a
    feature whose own spec tolerates "unreadable" trigger/schedule detail is
    not justified over a pure, dependency-free scanner; would also require
    updating the plan's Complexity Tracking with a dependency the spec doesn't
    require.
  - **Parse triggers server-side / at snapshot-build time** — rejected:
    triggers/schedules are per-repository-workflow, live, and repository-scoped
    to the signed-in user's own private repos; the public snapshot build must
    never see private repository content (Principle IV/FR-019).
  - **Skip triggers/schedules entirely** — rejected: FR-006 and FR-013
    explicitly require them when available; the scanner satisfies this for the
    common case while the edge case (unreadable) is explicitly allowed.

## R2. Enabled/disabled state — from the paginated workflow-inventory `state` field

- **Decision**: `GET /repos/{owner}/{repo}/actions/workflows` returns each
  workflow's `state`. This feature reads that field via the new, fully
  paginated `client.listWorkflowInventory(owner, repo)` (see R9 below), **not**
  via the existing single-page `client.listWorkflows(owner, repo)` (which is
  preserved unchanged for its current, unrelated caller — see R9). Enabled =
  `state === "active"`. Disabled = any other known or unrecognized state value
  (`disabled_manually`, `disabled_inactivity`, `disabled_fork`, or anything
  else GitHub might report in the future) — i.e. "not active" is the single,
  tolerant rule, per FR-011 ("Disabled MUST include all known non-active
  workflow states") and the edge case "a workflow is disabled for an unfamiliar
  reason or has an unrecognized state."
- **Rationale**: Matches FR-011 exactly. Reading `state` from the new paginated
  method (rather than the existing single-page one) is required so that every
  workflow in a repository with more than 100 workflow files is actually
  retrieved — see R9 for why the existing method cannot be reused unchanged for
  this feature. Treating "not active" as the single disabled bucket (rather
  than enumerating known disabled reasons and erroring on anything else)
  satisfies the edge case tolerantly.
- **Alternatives considered**: Enumerate an explicit allow-list of "disabled"
  states and treat anything else as an error/unknown — rejected: FR-011 asks
  for the inverse (active vs. everything else), and an allow-list would break
  on any future GitHub-added disabled reason.

## R3. Latest-run status/conclusion — one extra, status-preserving read per workflow

- **Decision**: Add ONE new read-only client method,
  `client.getWorkflowRunSummary(owner, repo, workflowId)`, calling
  `GET /repos/{owner}/{repo}/actions/workflows/{workflow_id}/runs?per_page=1`
  (GET-only, mirroring the existing `paginate`/`get` primitives and the
  existing `getLatestWorkflowRun` helper's endpoint shape). Full design and
  return shape are specified in **R10** below: the result is a tagged,
  status-preserving object that keeps "no runs yet" (`available: true, run:
  null`) and "the read failed" (`available: false, run: null`) as two distinct,
  never-confused outcomes — not a single `null` used for both, because the UI
  must show "never run" (FR-007, a normal state) and "run details unavailable"
  (an edge case / failure, contributing to `incomplete`) differently. This is a
  **new** method, not a change to the existing
  `client.getLatestWorkflowRun(owner, repo, workflowFile)` (which returns only
  an ISO string and is relied on, unchanged, by `compliance/evidence.js`'s
  `config-sync` check) — keeping that contract stable avoids any risk to Phase
  2 compliance behavior (FR-022: existing behavior must remain unchanged).
- **"Latest failed" conclusion set**: A workflow's most recent **completed**
  run (`status === "completed"`) counts as Latest failed when its `conclusion`
  is one of `failure`, `cancelled`, `timed_out`, `stale`, `startup_failure`, or
  `action_required` — the exact six outcomes User Story 2's acceptance
  scenario 4 lists (failure, cancellation, timeout, staleness, start-up
  failure, required action). A run that is `queued`/`in_progress` (no final
  `conclusion` yet) never counts, matching the Assumptions section ("a
  currently queued or running workflow without a final conclusion does not
  qualify solely because it is incomplete"). Only reachable when
  `available: true` and `run` is non-null.
- **Branch scope**: The single latest run (any branch) is used, not a
  default-branch-only or per-branch history — the spec explicitly puts
  "branch-specific run history" and "historical trend reporting" out of scope,
  so the simplest "one latest run" reading is sufficient and avoids an extra
  `branch=` filtered request per workflow.
- **Rationale**: One additional GET per workflow (bounded by the existing
  concurrency pool) is the minimum read needed to satisfy FR-006's "latest-run
  event, status or conclusion, and time"; reusing `per_page=1` avoids
  over-fetching run history that is out of scope. Preserving the
  available/unavailable distinction (R10) is required so a per-workflow read
  failure can correctly mark the overall inventory `incomplete` (FR-015/
  FR-016) without being mistaken for the equally valid "never run" state.
- **Alternatives considered**: Reuse/repurpose `getLatestWorkflowRun` to return
  the full object — rejected: would change an existing, relied-upon contract
  for a different consumer (compliance evidence) with no benefit, risking a
  regression against FR-022. Fetch full run history per workflow — rejected:
  unnecessary I/O and out of scope (no trend reporting). Collapse "never run"
  and "read failed" into a single `null` — rejected: this is the exact defect
  this research corrects; it would make a workflow that simply has no runs
  indistinguishable from one whose run data could not be retrieved, contrary to
  FR-007 and FR-015's distinct-states requirement.

## R4. Repository scope — reuse the full "visible" set, not the compliance-only owner subset

- **Decision**: The Workflows inventory covers the same repository set as
  Renovate PRs today: `[...state.publicRepos, ...state.privateRepos]` (the
  `visible` array already computed in `auth/init.js`'s `loadAuthenticated`) —
  i.e. the public showcase repositories **and** the signed-in user's own
  accessible private repositories — NOT the narrower `ownedVisible` subset used
  only for compliance/deviations scoring (which is restricted to the showcase
  owner's login).
- **Rationale**: FR-004 explicitly requires "every retrievable workflow
  belonging to the repositories visible in the authenticated Projects view,
  including the public showcase repositories and the signed-in user's own
  accessible private repositories" — this is the same scope already used for
  the Renovate command-center (`loadRenovate(app, client, visible)`), not the
  compliance-only owner filter.
- **Alternatives considered**: Reuse the compliance `ownedVisible` filter —
  rejected: would silently hide a non-owner signed-in visitor's own
  repositories' workflows, contradicting FR-004.

## R5. Grouping, ordering, and filtering — pure builders mirroring Deviations/Renovate

- **Decision**: `assets/js/ui/workflows-center.js` exposes pure functions:
  `groupWorkflowsByRepo(workflows)` (alphabetical by `repoFullName`, workflows
  within a group alphabetical by display `name` with `path` used as a
  tiebreaker/disambiguator for duplicate names — FR-005), `applyWorkflowFilter
  (groups, filter)` for the five mutually exclusive filters (`all`, `enabled`,
  `disabled`, `scheduled`, `latest-failed` — FR-010/FR-011), and
  `renderWorkflowsCenter(groups, { filter })` producing the filter chips (with
  live counts, `aria-pressed`, mirroring `renovate-filters`/`renovate-filter`),
  the repository groups, and the workflow rows (mirroring
  `deviation-group`/`deviation-repo` and `renovate-repo-counts` markup
  patterns), plus distinct empty/partial/error states, and distinct per-row
  never-run / run-unavailable states (R10).
- **Rationale**: Reusing the established filter-chip + grouped-list + counts
  pattern from `ui/renovate-center.js` and `ui/deviations.js` keeps the new
  section visually and behaviorally consistent (FR-001, FR-010, FR-021)
  without inventing new interaction conventions, and keeps every builder pure
  and unit-testable (Principle V), exactly like the two existing sections.
- **Alternatives considered**: A single flat, ungrouped workflow list with a
  repo column — rejected: FR-005 explicitly requires repository grouping;
  users need to scan "automation coverage per repository" (User Story 1), not
  a flat table.

## R6. Refresh, loading, and incomplete/complete-failure states

- **Decision**: The Workflows refresh button (`#workflows-refresh`) follows the
  exact `withBusy` + `app.setStatus(...)` convention already used by
  `#projects-refresh`/`#deviations-refresh`/`#renovate-refresh` in `main.js`.
  `gatherWorkflowInventory(client, repos)` (in the new
  `github/workflows.js`) returns `{ groups, incomplete, unavailable }` (see
  R9's per-repository contract and `contracts/workflow-inventory.md`):
  - `unavailable: true` is a **complete failure** — set only when every visible
    repository's workflow read failed (or the gathering call could not even
    start), so **zero** groups could be built. This renders the existing
    non-fatal error-state convention (`ui/states.js`'s `renderErrorState`
    pattern) with retry guidance, and never blocks Projects/Deviations/Renovate
    (User Story 3, FR-015).
  - `incomplete: true` (with `unavailable: false`) is a **partial** result —
    set when at least one repository's workflow read failed, or at least one
    workflow's file/run detail read failed, while others succeeded (FR-016).
    Successfully retrieved groups/workflows remain fully visible and usable; a
    distinct "results may be incomplete" notice is surfaced alongside them.
    This state can still have `groups: []` when one repository failed and every
    successful repository read was genuinely empty; the UI then combines the
    no-known-workflows message with the incompleteness notice. This is a
    genuinely new UI surface, since
    `loadCompliance`/`loadRenovate`'s per-repo `try/catch` today silently drops
    the failed repo without telling the user.
  - `incomplete: false, unavailable: false, groups: []` is a **friendly empty
    state** — every read succeeded and legitimately found zero workflows (no
    visible repository has any, or there are no visible repositories at all).
    This MUST NOT be rendered the same way as `unavailable: true`; a
    successful-but-empty result is not an error (Acceptance Scenario 3, User
    Story 3).
- **Rationale**: Directly satisfies FR-014/FR-015/FR-016 and User Story 3's
  Independent Test (successful/empty/partial/failed refresh outcomes) using
  the exact refresh/status conventions already established, while making sure
  a true "we could not read anything" failure is never confused with a true
  "there is genuinely nothing to show" empty state — collapsing those two into
  one `incomplete`/`groups: []` signal (as an earlier draft of this plan did)
  cannot distinguish them, which is the defect this decision corrects.
- **Alternatives considered**: Fail the whole Workflows load if any repo fails
  — rejected: violates FR-016 (one repo's failure must not suppress others).
  Silently drop failures with no "incomplete" indicator (matching today's
  Renovate/compliance behavior) — rejected: FR-015 explicitly requires a
  distinct "partial results" state for Workflows. Use a single `incomplete`
  boolean for both "some data missing" and "no data at all" — rejected: it
  cannot satisfy FR-015's requirement for distinct "no workflows", "partial
  results", and "complete failure" states, and would render a genuinely empty,
  successful inventory as if it were broken.

## R7. Session boundary, privacy, and security — no new attack surface (permission scope updated — see R11)

- **Decision**: Workflow/run data lives **only in memory** for the duration of
  the authenticated session, in a new `state.workflows`/equivalent field on
  the same `state` object in `main.js` that already holds `privateRepos`/
  `complianceByFullName`/`app._renovate`, and is cleared inside the existing
  `setAuthenticated(false)` sign-out path (FR-017, FR-019). No new
  Content-Security-Policy `connect-src` origin is needed — every new read
  targets `https://api.github.com`, already the sole permitted origin. The app
  performs no write/dispatch/cancel/rerun/enable/disable call anywhere
  (FR-018), enforced the same way the existing `tests/readonly-access.test.js`
  asserts every `client.js` method is `GET`-only. **This feature does require
  one new PAT repository permission** — see R11 — which is a disclosure/
  documentation change, not a new attack surface: the permission is read-only
  and additive to the existing least-privilege PAT model.
- **Rationale**: Reuses the exact privacy/security posture validated for
  Phase 2 (Principle IV) with zero new write capability or CSP relaxation;
  adding the new workflow reads to the same `GET`-only client object means the
  existing read-only test automatically covers them once added.
- **Alternatives considered**: A separate token/scope prompt just for
  Workflows — rejected: unnecessary; the single existing fine-grained PAT
  sign-in flow already used for Projects/Deviations/Renovate is extended with
  one additional permission line in the same README table (R11) rather than a
  second prompt.

## R8. Testing approach

- **Decision**: `vitest` unit tests, fixture-driven, no network, mirroring the
  existing `renovate-classify.test.js`/`github-evidence.test.js` style:
  - `tests/workflows-parse-triggers.test.js` — bare scalar, flow-sequence,
    block-mapping, multiple schedules, and unreadable/unknown-shape fixtures.
  - `tests/workflows-classify.test.js` — enabled/disabled (active vs. every
    other/unknown state), scheduled (0 vs. ≥1 schedules), the Latest-failed
    conclusion set including the "still queued/in-progress" and "never run"
    edge cases, and the never-run vs. run-unavailable distinction (R10).
  - `tests/workflows-inventory.test.js` — mocked `fetch`, grouping/ordering
    (including duplicate display names disambiguated by path), multi-page
    pagination (R9) for a repository with >100 workflows, a single failing
    repository among succeeding ones (→ `incomplete: true`, `unavailable:
    false`, other groups intact), every repository failing (→ `unavailable:
    true`), a genuinely empty but successful result (→ `groups: [],
    incomplete: false, unavailable: false`), a workflow file-fetch failure vs.
    an unsupported-but-successfully-read YAML shape (R10), and a workflow
    run-summary read failure vs. a never-run workflow (R10).
  - `tests/workflows-center-render.test.js` — filter chip counts/`aria-pressed`
    state, HTML-escaping of untrusted repo/workflow/trigger/status text
    (FR-020), and the empty/no-match/partial/complete-failure/never-run/
    run-unavailable state strings.
  - Extend `tests/readonly-access.test.js` (assert both new client methods,
    `getWorkflowRunSummary` and `listWorkflowInventory`, issue only `GET`) and
    `tests/a11y.test.js` (axe-core over the rendered Workflows pill/section/
    filters/states).
- **Rationale**: Matches Constitution Principle V and the established test
  layout/naming for this repository; every new module is pure and I/O-free
  except the thin `github/workflows.js` orchestrator, which is tested via an
  injected/mocked `fetch` exactly like `client.js`'s own tests.
- **Alternatives considered**: End-to-end/browser tests — rejected as
  unnecessary for this feature; the existing `cli-e2e.test.js` pattern already
  covers the CLI, and the UI/DOM wiring in `main.js`/`auth/init.js` is thin
  glue over already-tested pure builders, matching how Renovate/Deviations were
  verified.

## R9. Fully paginated, status-preserving workflow-inventory read (new method, existing method untouched)

- **Decision**: Add a new read-only client method,
  `client.listWorkflowInventory(owner, repo)`, that follows **every** page of
  `GET /repos/{owner}/{repo}/actions/workflows` (`per_page=100`, following
  `Link: rel="next"` exactly like the existing `paginate()` primitive, extended
  to unwrap each page's `workflows` array rather than assuming a bare JSON
  array — the Workflows list endpoint wraps each page as `{ total_count,
  workflows: [...] }`, unlike `/user/repos` or `/issues`) and returns
  `{ workflows: object[], incomplete: boolean, unavailable: boolean }`:
  - `unavailable: true` when the very first page could not be read at all
    (network error, 403, 404, rate limit) — nothing is known about this
    repository's workflows. `workflows` is `[]`.
  - `incomplete: true` when at least one page failed **after** at least one
    earlier page succeeded — `workflows` contains the pages that WERE
    retrieved (a genuine partial result), and the caller must not treat the
    list as exhaustive.
  - `incomplete: false, unavailable: false` when every page was read
    successfully — `workflows` is the complete, authoritative list (which may
    legitimately be empty).
  - The existing `client.listWorkflows(owner, repo)` (single page, `[]` on any
    failure) is **left completely unchanged** and keeps being used, as today,
    by any existing caller that only needs a best-effort first page (none
    currently exist outside this feature's own earlier draft; it is preserved
    solely for API stability and to avoid an unrelated behavior change).
    `gatherWorkflowInventory` (this feature) uses ONLY the new
    `listWorkflowInventory`, never the old `listWorkflows`.
- **Rationale**: `client.listWorkflows` returns `[]` both when a repository
  genuinely has zero workflows and when the read fails outright, and it only
  ever requests the first page — so it cannot satisfy FR-004's "every
  retrievable workflow" for a repository with more than 100 workflow files,
  and it cannot satisfy FR-015's requirement to distinguish a valid empty
  result from a failed one. Designing a new method rather than changing
  `listWorkflows` in place avoids any risk of an unrelated regression (nothing
  else in the codebase currently depends on `listWorkflows`'s exact shape, but
  the plan treats it as a stable, reusable primitive per Constitution
  Principle V's "existing behavior must remain unchanged" discipline, mirrored
  from FR-022).
- **Alternatives considered**: Change `listWorkflows` in place to add
  pagination and status-preserving fields — rejected: broadens an existing
  method's contract for a single new caller, which the plan avoids on
  principle (mirrors the R3 decision not to repurpose
  `getLatestWorkflowRun`). Reuse `listWorkflows` unchanged and treat `[]` as
  "either empty or failed, doesn't matter" — rejected: this is the exact
  defect being corrected; it silently fails FR-004 (100% of retrievable
  workflows) for any repository with more than 100 workflows, and it cannot
  support the distinct empty/partial/complete-failure states FR-015 requires.

## R10. Tagged, status-preserving results for per-workflow run summaries and file reads

- **Decision**: Two per-workflow reads are redesigned as explicit tagged
  results so that "successfully read, and the answer is 'nothing here'" is
  never confused with "the read failed":
  1. **`client.getWorkflowRunSummary(owner, repo, workflowId)`** →
     `Promise<{ available: boolean, run: WorkflowRunSummary | null }>`, NEVER
     throws:
     - `{ available: true, run: null }` — the read succeeded and the workflow
       has never run (FR-007's "never run", a normal state).
     - `{ available: true, run: { event, status, conclusion, startedAt, url,
       isLatestFailed } }` — the read succeeded and a latest run exists.
     - `{ available: false, run: null }` — the read failed (403, 404, network
       error, rate limit). This is a **detail failure**: the workflow stays
       visible in its group, but this specific per-workflow detail is shown as
       "run details unavailable" (not "never run"), and it contributes to the
       overall inventory's `incomplete: true` (unlike a genuine never-run
       result, which does not).
  2. **Workflow-file read** (used to source `parseWorkflowTriggers`'s input):
     the orchestrator (`github/workflows.js`) wraps the existing
     `client.getFileContent(owner, repo, workflow.path)` call and keeps a
     `fileAvailable: boolean` alongside the parsed result, so three cases stay
     distinguishable end-to-end:
     - **File fetch failed** (404/403/network error) → `fileAvailable: false`,
       `triggers: [], schedules: [], triggersReadable: false`. UI: "workflow
       file could not be read". Detail failure — contributes to `incomplete:
       true`.
     - **File fetched successfully, but the `on:` block's shape isn't one the
       scanner models** (anchors/aliases, flow mappings, unusual indentation)
       → `fileAvailable: true`, `parseWorkflowTriggers` returns `readable:
       false` → `triggers: [], schedules: [], triggersReadable: false`. UI:
       "trigger details unavailable" (the spec's own tolerated edge case, NOT
       a failure) — does NOT contribute to `incomplete`.
     - **File fetched and parsed successfully** → `fileAvailable: true`,
       `triggersReadable: true`, `triggers`/`schedules` populated (possibly
       empty, meaning "no known triggers" rather than "unavailable").
- **Rationale**: FR-007 requires "never run" to be a non-error state, and
  FR-015 requires distinct states for loading/empty/partial/complete-failure;
  collapsing "never run" and "read failed" into a single `null` (as an earlier
  draft of this plan did for `getWorkflowRunSummary`) makes those two
  requirements impossible to satisfy simultaneously — a UI cannot show "never
  run" as calm and "read failed" as an incompleteness signal if both produce
  the same value. The same reasoning applies to file reads: the spec's edge
  case "trigger or schedule details cannot be read even though the workflow
  itself is visible" describes an unsupported YAML shape on a **successfully
  read** file, which is materially different from the file itself being
  unreachable, and only the latter should count against `incomplete`.
- **Alternatives considered**: Keep `getWorkflowRunSummary` returning
  `{...} | null` for both never-run and failure (original draft) — rejected;
  this is the defect being corrected. Fold `fileAvailable` into
  `triggersReadable` as a single flag — rejected: it would make "unsupported
  YAML" (normal, non-incomplete) indistinguishable from "file unreachable"
  (a real detail failure that must raise `incomplete`), which is exactly the
  ambiguity this decision removes.

## R11. New required PAT permission — Actions (Read-only), distinct from Metadata

- **Decision**: Reading `GET /repos/{owner}/{repo}/actions/workflows` and
  `GET /repos/{owner}/{repo}/actions/workflows/{workflow_id}/runs` requires the
  fine-grained PAT repository permission **Actions: Read-only**. Per GitHub's
  own REST reference documentation for these two endpoints (["List repository workflows"](https://docs.github.com/en/rest/actions/workflows#list-repository-workflows)
  and ["List workflow runs for a workflow"](https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-workflow)),
  this permission is **separate from, and not implied by, the Metadata
  permission** the app's PAT already requests for the repository list and
  compliance/Renovate reads. This is a genuinely **new** requirement introduced
  by this feature, not something already covered by the existing token setup.
  The implementation plan (see `plan.md` Project Structure) MUST update
  `README.md`'s existing PAT permission table to add an `Actions | Read-only |
  Workflow inventory and latest-run status` row, and MUST
  review the surrounding sign-in guidance text for any statement that would
  otherwise need this permission's absence to degrade gracefully (mirroring
  the existing "Checks whose permission you omit degrade to _unknown_ rather
  than failing" convention: with Actions omitted, the Workflows section shows
  its complete-failure/`unavailable` state, not a crash).
- **Rationale**: Accurately documenting a new required permission is a
  transparency obligation, not a Constitution violation — Principle IV
  ("Least-Privilege, Privacy-Aware Access") is about requesting the minimum
  necessary read-only access and disclosing it clearly, both of which this
  decision satisfies: the permission is read-only, strictly necessary for the
  feature's core function (without it, no workflow or run data can ever be
  retrieved), and now explicitly documented rather than assumed to already be
  covered.
- **Alternatives considered**: Claim the existing Metadata permission already
  covers Actions reads — rejected: contradicted by GitHub's own REST reference
  documentation for both endpoints used by this feature; shipping that claim
  in the README would cause every user who follows it literally to see the
  Workflows section permanently report a complete failure. Silently omit the
  new permission from the README table — rejected: violates the existing
  "Used for" documentation convention and Principle IV's disclosure
  expectation; a user would have no way to know why Workflows never loads.

## Resolved unknowns

All Technical Context items are resolved; no unresolved clarification
placeholders remain, and the spec's own checklist
(`checklists/requirements.md`) already confirms zero open items of that kind.
No new runtime dependency, no new backend, and no new CSP origin are required.
This feature DOES require one new, read-only PAT repository permission
(**Actions: Read-only** — R11), which the plan discloses and schedules a
README.md update for; this is additive and still least-privilege, not a
Constitution exception.
