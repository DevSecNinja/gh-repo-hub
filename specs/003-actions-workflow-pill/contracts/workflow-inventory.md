# Contract: Workflow Inventory Gathering (internal client-side module)

**Feature**: 003-actions-workflow-pill
**Status**: Active — Phase 3 (this feature).

**Component**: `assets/js/github/workflows.js` — read-only, client-side
orchestration over the existing `createGitHubClient()` (`assets/js/github/
client.js`). Mirrors the shape of `assets/js/github/insights.js`'s
`gatherEvidence(client, repo)` + `pool(items, limit, worker)` pattern used by
compliance evidence gathering.

## Interface

```text
gatherWorkflowInventory(client, repos) ->
  Promise<{ groups: RepositoryWorkflowGroup[], incomplete: boolean, unavailable: boolean }>
```

### Inputs

- `client`: a `createGitHubClient({ token })` instance (see
  `contracts/pat-auth.md` in `specs/002-authenticated-features/` for how the
  token reaches it). Requires the fine-grained PAT repository permission
  **Actions: Read-only** in addition to Metadata (see `research.md` R11) — the
  README.md PAT permission table is updated for this feature. Uses
  `client.listWorkflowInventory` (new, paginated), `client.getFileContent`
  (existing, unchanged), and `client.getWorkflowRunSummary` (new,
  status-preserving) — see below. Does **not** use the existing
  `client.listWorkflows` (single-page, `[]`-on-any-outcome), which is left
  unchanged for API stability (`research.md` R9).
- `repos`: the `visible` repository array (`[...publicRepos, ...privateRepos]`
  — see `research.md` R4), each with at least `{ fullName, visibility }`.

### Output

```text
{
  groups: [
    {
      repoFullName: string,
      visibility: "public" | "private",
      actionsUrl: string,
      workflows: [
        {
          id: number,
          repoFullName: string,
          name: string,
          path: string,
          url: string,
          state: string,
          isEnabled: boolean,
          fileAvailable: boolean,
          triggers: string[],
          schedules: string[],
          triggersReadable: boolean,
          isScheduled: boolean,
          latestRun: {
            available: boolean,
            run: {
              event: string | null,
              status: "queued" | "in_progress" | "completed",
              conclusion: string | null,
              startedAt: string,      // ISO datetime
              url: string,
              isLatestFailed: boolean,
            } | null,
          },
        },
        ...
      ],   // alphabetical by name, path as tiebreaker
    },
    ...
  ],       // alphabetical by repoFullName
  incomplete: boolean,   // true = at least one repo/workflow detail read failed and unavailable is false
  unavailable: boolean,  // true = every visible repository's workflow read failed; groups is []
}
```

`incomplete` and `unavailable` are separate fields but the gatherer normalizes
them into mutually exclusive render states: `unavailable: true` (complete
failure — retry state); otherwise `incomplete: true` (partial — visible with a
"results may be incomplete" notice); otherwise a plain, non-error empty state
when `groups` is `[]`. A partial result can have no groups when at least one
repository read failed and every successful repository read was genuinely
empty.

## New client methods (both GET-only)

### `client.listWorkflowInventory(owner, repo)`

```text
Promise<{ workflows: object[], incomplete: boolean, unavailable: boolean }>
```

- Calls `GET /repos/{owner}/{repo}/actions/workflows` with `per_page=100`,
  following every `Link: rel="next"` page (see `research.md` R9). Each page's
  `workflows` array is unwrapped and accumulated.
- `unavailable: true` when the FIRST page could not be read at all (network
  error, 403, 404, rate limit) — `workflows` is `[]`; nothing is known about
  this repository.
- `incomplete: true` when a LATER page fails after at least one earlier page
  succeeded — `workflows` contains the partial result gathered so far.
- `incomplete: false, unavailable: false` when every page succeeded —
  `workflows` is the complete, authoritative list for the repository (which
  may legitimately be `[]` when the repository has no workflow files).
- NEVER throws.
- Does NOT replace or change `client.listWorkflows(owner, repo)` — that
  existing single-page, `[]`-on-any-outcome method is left unchanged and is
  not used by this feature (`research.md` R9).
- Asserted GET-only by `tests/readonly-access.test.js`, exactly like every
  other `client.js` method.

### `client.getWorkflowRunSummary(owner, repo, workflowId)`

```text
Promise<{ available: boolean, run: { event, status, conclusion, startedAt, url, isLatestFailed } | null }>
```

- Calls `GET /repos/{owner}/{repo}/actions/workflows/{workflow_id}/runs?per_page=1`.
- `{ available: true, run: null }` — read succeeded; the workflow has never
  run (FR-007). NOT a failure; does NOT set `incomplete`.
- `{ available: true, run: {...} }` — read succeeded; a latest run exists.
- `{ available: false, run: null }` — the read failed (403/404/network/
  rate-limit). A detail failure: the workflow stays in its group, but this
  contributes to the overall inventory's `incomplete: true` (`research.md`
  R10).
- NEVER throws.
- Does NOT replace or change `client.getLatestWorkflowRun(owner, repo,
  workflowFile)` — that method keeps returning only an ISO string for the
  `compliance/evidence.js` `config-sync` check, unchanged (FR-022).
- Asserted GET-only by `tests/readonly-access.test.js`, exactly like every
  other `client.js` method.

## Behavior / rules (must hold; covered by unit tests)

1. **Per-repository isolation (FR-016)**: a repository whose
   `listWorkflowInventory` call returns `unavailable: true` MUST NOT prevent
   other repositories from appearing in `groups`. That repository is simply
   omitted from `groups`, and the overall `incomplete` is set to `true`.
2. **Complete failure (FR-015)**: when EVERY visible repository's
   `listWorkflowInventory` call returns `unavailable: true` (or `repos` is
   non-empty but the orchestration itself cannot proceed), the overall result
   is `{ groups: [], incomplete: true, unavailable: true }` — a distinct
   complete-failure state, never rendered the same way as a genuinely empty,
   successful result.
3. **Genuine empty state (FR-015, Acceptance Scenario 3 of User Story 3)**:
   when every repository read succeeds and legitimately yields zero workflows
   (or `repos` is empty), the result is `{ groups: [], incomplete: false,
   unavailable: false }` — rendered as a friendly "no workflows found" state,
   never as an error.
   If one repository fails while another succeeds with zero workflows, the
   result instead has `groups: [], incomplete: true, unavailable: false` and
   MUST show both the no-known-workflows state and the incompleteness notice.
4. **Partial page results included (FR-015/FR-016)**: a repository whose
   `listWorkflowInventory` call returns `incomplete: true` (partial pages, not
   `unavailable`) contributes its group with the workflows that WERE
   retrieved; the overall `incomplete` is set to `true`.
5. **Per-workflow detail isolation, and its effect on `incomplete`**:
   - A workflow file-fetch failure (`fileAvailable: false`) or a run-summary
     read failure (`latestRun.available === false`) MUST NOT drop the workflow
     from its group — it stays visible with the corresponding field set to its
     unavailable state — but DOES set the overall `incomplete` to `true`
     (`research.md` R10; this differs from an earlier draft, which did not
     propagate per-workflow detail failures to `incomplete`).
   - An unsupported-but-successfully-read YAML shape (`fileAvailable: true,
     triggersReadable: false`) is NOT a failure and does NOT set `incomplete`.
   - A never-run workflow (`latestRun: { available: true, run: null }`) is NOT
     a failure and does NOT set `incomplete` (FR-007).
6. **Grouping/ordering (FR-005)**: `groups` are sorted alphabetically by
   `repoFullName` (locale-aware, case-insensitive, mirroring
   `String.prototype.localeCompare` usage elsewhere in the codebase, e.g.
   `ui/deviations.js`); `workflows` within a group are sorted alphabetically by
   `name`, then by `path` when `name`s tie (duplicate-name edge case).
7. **Bounded concurrency**: repository-level and workflow-level reads use the
   existing `pool(items, limit, worker)` helper (imported from
   `github/insights.js`, limit `4`, matching `loadCompliance`/`loadRenovate`)
   to respect the signed-in user's rate limit and avoid one feature starving
   another when all three run inside the same `Promise.all([...])` in
   `auth/init.js`.
8. **Read-only (FR-018)**: every request issued by this module is `GET`. No
   code path in this module (or the two new client methods) sends POST/PUT/
   PATCH/DELETE, and none dispatches/enables/disables/reruns/cancels/approves a
   workflow or run.
9. **No persistence (FR-019)**: the returned `groups`/`incomplete`/
   `unavailable` are held by the caller only in the in-memory
   `WorkflowInventory` view-state (`app._workflows`); this module performs no
   writes to `localStorage`, `data/snapshot.json`, or any other artifact.

## Testability (Constitution Principle V)

Unit tests (`tests/workflows-inventory.test.js`, vitest, mocked `fetch`) MUST
cover: successful multi-repo/multi-workflow gathering with correct alphabetical
grouping/ordering (including a duplicate-name-different-path case); multi-page
pagination for a repository with more than 100 workflows; a single repository
whose FIRST page fails among succeeding repositories (→ `unavailable: false`
overall, `incomplete: true`, other groups intact, failed repo's group absent);
a single repository whose LATER page fails after some pages succeeded (→ its
partial workflows ARE included, overall `incomplete: true`); every repository
failing (→ `groups: [], incomplete: true, unavailable: true`); every repository
succeeding with zero workflows (→ `groups: [], incomplete: false, unavailable:
false`); one repository failing while another succeeds with zero workflows
(→ `groups: [], incomplete: true, unavailable: false`); a workflow with no runs
(`latestRun: { available: true, run: null }`,
overall `incomplete` unaffected by it); a workflow run-summary read failure
(`latestRun: { available: false, run: null }`, overall `incomplete: true`); a
workflow file-fetch failure (`fileAvailable: false`, `triggersReadable: false`,
overall `incomplete: true`); and an unsupported-but-successfully-read YAML
shape (`fileAvailable: true`, `triggersReadable: false`, overall `incomplete`
unaffected by it).
