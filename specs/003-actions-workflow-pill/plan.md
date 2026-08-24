# Implementation Plan: GitHub Actions Workflow Pill

**Branch**: `devsecninja-add-workflow-status-pill` | **Date**: 2026-08-18 | **Spec**: [spec.md](./spec.md)

> The `/speckit.plan` tooling's own feature identifier for this work is
> `003-actions-workflow-pill` (the directory name under `specs/`, used for
> cross-references within this document set); the actual git branch this
> feature is implemented on, and the value that belongs in this front-matter
> `Branch` field, is `devsecninja-add-workflow-status-pill`. The two are
> independent identifiers and are not expected to match.

**Input**: Feature specification from `specs/003-actions-workflow-pill/spec.md`

## Summary

Add a fourth authenticated section pill, **Workflows**, alongside the existing
Projects, Deviations, and Renovate PRs pills (`assets/js/main.js` `view-nav` /
`showSection`). Selecting it shows a repository-grouped inventory of every
retrievable GitHub Actions workflow across the repositories already visible in
the authenticated Projects view (public showcase + the signed-in user's own
private repos), each workflow showing its name, workflow-file path,
enabled/disabled state, known trigger types, schedule expressions (UTC), and
latest-run status/conclusion/time. Mutually exclusive filters (All, Enabled,
Disabled, Scheduled, Latest failed) with visible counts narrow the view, and a
refresh control follows the same progress/duplicate-prevention/success/retry
convention as Projects/Deviations/Renovate. All access is read-only
(`GET`-only), reuses the existing client-side, session-scoped authenticated
data flow (no backend, no persistence of private data — Constitution
Principles II & IV), and adds **no new runtime dependency**: trigger/schedule
extraction from a workflow's YAML is done by a small, pure, best-effort
line-based scanner rather than a full YAML parser, because the spec itself
treats unreadable trigger/schedule detail as a normal, tolerated edge case
(not a hard requirement for 100% YAML-shape coverage). Workflow inventory
gathering uses a new, fully paginated, status-preserving client method
(`listWorkflowInventory`, `research.md` R9) so 100% of a repository's
retrievable workflows are read regardless of page count, and every read that
can fail (a repository's workflow list, a workflow's file content, a
workflow's latest-run summary) returns a tagged result that keeps "genuinely
empty/never happened" distinguishable from "the read failed" (`research.md`
R10), rather than collapsing both into the same falsy value. This feature
also requires ONE new, disclosed, read-only PAT repository permission —
**Actions: Read-only**, distinct from and not implied by Metadata
(`research.md` R11) — and the plan updates `README.md`'s PAT permission table
and sign-in guidance accordingly; this remains least-privilege and a full
Constitution gate PASS.

## Technical Context

**Language/Version**: JavaScript (ES2022 modules) for the browser client
(vanilla, no framework); Node.js ≥24 for tests/tooling. No server-side code —
the app remains fully static (unchanged from Phase 2).

**Primary Dependencies**: Zero NEW runtime dependencies. Reuses the existing
zero-dependency browser client plus the single existing small, trusted,
pinned, Renovate-managed `json5` dependency (unrelated to this feature — it is
only used for `renovate.json5`/`devcontainer.json` compliance parsing). This
feature adds a pure, dependency-free trigger/schedule scanner instead of a
YAML-parsing library (see `research.md` R1). Dev/test: existing `vitest`,
`jsdom`, `axe-core`.

**Storage**: N/A. Nothing new is persisted anywhere. Workflow inventory data
is held **in memory only** for the authenticated session (same privacy
boundary as private repos, compliance, and Renovate PRs — FR-019) and is
dropped on sign-out/expiry, exactly like `state.privateRepos` /
`state.complianceByFullName` / `app._renovate` in `assets/js/main.js` /
`assets/js/auth/init.js` today.

**Testing**: `vitest` unit tests (pure logic, fixture-driven, no network) for:
the trigger/schedule scanner (`parseWorkflowTriggers`), the workflow
classifier (`classifyWorkflow` — enabled/disabled, scheduled, latest-failed),
the repository-grouping/sort/filter builders, and the read-only
workflow-inventory gatherer (mocked `fetch`; pagination across multiple pages;
a single failing repository among succeeding ones → `incomplete`; every
repository failing → the distinct `unavailable` complete-failure state; every
repository succeeding with zero workflows → the distinct, non-error empty
state; a never-run workflow vs. a run-summary read failure; a workflow
file-fetch failure vs. an unsupported-but-successfully-read YAML shape — see
`research.md` R9/R10 and `contracts/workflow-inventory.md`), and the render
builders (HTML-string output, escaping, ARIA state, and the distinct
empty/partial/complete-failure/never-run/unavailable state strings). Extends
the existing `tests/readonly-access.test.js` (GET-only assertion, covering
both new client methods) and `tests/a11y.test.js` (axe-core) to cover the new
pill/section/filters/states.

**Target Platform**: Modern evergreen browsers (PWA), Cloudflare Pages static
hosting. Unchanged.

**Project Type**: Fully static PWA — no backend of any kind (unchanged).

**Performance Goals**: Signed-out first paint is completely unaffected (the
Workflows pill/section only exists in the authenticated DOM and its data is
only fetched after sign-in, mirroring Renovate/Deviations). Authenticated
workflow reads run at a small bounded concurrency (existing `pool(items, 4,
worker)` helper from `assets/js/github/insights.js`) to stay within the
signed-in user's 5,000 req/hr GitHub budget and to avoid head-of-line blocking
Renovate/compliance loading, which run concurrently in the existing
`Promise.all([...])` in `loadAuthenticated`.

**Constraints**: Strictly read-only against GitHub — every new client method is
`GET`-only, per the existing `client.js` invariant (asserted by
`tests/readonly-access.test.js`). No workflow/run write, dispatch, cancel,
rerun, enable/disable, or approval capability is introduced (FR-018). Private
workflow/run data never leaves the browser and is never added to the public
snapshot (FR-019). No new Content-Security-Policy relaxation is needed — all
new reads target `https://api.github.com`, already the sole allowed
`connect-src` origin. **One new fine-grained PAT repository permission IS
required**: `Actions: Read-only` (`research.md` R11) — separate from, and not
implied by, the Metadata permission the existing PAT setup already documents.
This is disclosed, read-only, and strictly least-privilege (no write scope is
requested), so it does not change the Constitution IV gate result, but it MUST
be reflected in `README.md`'s PAT permission table and sign-in guidance (see
Project Structure below).

**Scale/Scope**: One new pill, one new section, ~3 new pure modules, one new
UI render module, small additions to `client.js`/`main.js`/`auth/init.js`/
`index.html`, and a documentation-only update to `README.md`'s PAT permission
table (new `Actions: Read-only` row) and sign-in guidance. Same repository
scale as Renovate/Deviations (the owner's public showcase + a signed-in
visitor's own repos — tens to low-hundreds of repos, each with a handful of
workflow files, plus pagination support for the rare repository with more
than 100).

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.
Evaluated against Constitution **v1.4.0** — unchanged by this feature._

| Principle                                 | Status  | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| I. Spec-Driven Development                | ✅ Pass | Full cycle followed: `spec.md` (drafted) → checklist validated (0 unresolved items) → this plan. No ambiguity required `/speckit.clarify`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| II. Static-First & Serverless             | ✅ Pass | No backend, Worker, or server-side code is introduced. The Workflows inventory is fetched with **live, client-side, read-only GitHub API reads** using the already-authenticated session's PAT, exactly like Renovate PRs and compliance evidence today. Nothing is added to the prebuilt public snapshot.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| III. Minimal, Trusted Dependencies        | ✅ Pass | **Zero new runtime dependencies.** Trigger/schedule extraction uses a small pure, dependency-free scanner instead of a YAML-parsing library (see research.md R1) — the spec explicitly tolerates unreadable trigger/schedule detail as a normal edge case, so a full parser dependency is not justified for this secondary/optional display detail.                                                                                                                                                                                                                                                                                                                                                                            |
| IV. Least-Privilege, Privacy-Aware Access | ✅ Pass | Reuses the existing user-supplied, fine-grained, read-only PAT and the existing two-tier scope (public showcase + the signed-in user's own repos). **One new repository permission IS required and is disclosed**: `Actions: Read-only` — per GitHub's own REST reference docs for `GET .../actions/workflows` and `GET .../actions/workflows/{id}/runs`, this is separate from, and NOT implied by, the Metadata permission (research.md R11); it is still read-only, still the minimum needed for the feature to function at all, and the plan schedules a `README.md` PAT-table update to document it (see Project Structure). Workflow/run data is held in memory only, cleared on sign-out (FR-019), and never persisted. |
| V. Quality Gates & Conventional Workflow  | ✅ Pass | New pure logic (`parseWorkflowTriggers`, `classifyWorkflow`, grouping/sort/filter, render builders) is unit-tested with `vitest`, mirroring `renovate/classify.js` + `ui/renovate-center.js` conventions. Conventional Commits; spaces; single `ci-cd.yml` unchanged (no new deploy step).                                                                                                                                                                                                                                                                                                                                                                                                                                     |

**Gate result**: PASS against Constitution v1.4.0. No principle is violated —
the one new PAT repository permission (`Actions: Read-only`, Principle IV) is
a disclosed, read-only, strictly-necessary addition, not a violation, and no
exception needs to be recorded — see **Complexity Tracking** below, which is
intentionally empty.

## Project Structure

### Documentation (this feature)

```text
specs/003-actions-workflow-pill/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md         # Phase 1 output (/speckit.plan command)
├── contracts/            # Phase 1 output (/speckit.plan command)
│   ├── workflow-inventory.md
│   ├── workflow-classification.md
│   └── trigger-parsing.md
├── checklists/
│   └── requirements.md  # Already validated (spec quality gate)
└── tasks.md              # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

This is a single, fully static PWA project (unchanged shape from Phase 1/2) —
vanilla HTML/CSS/JS ES modules, no backend, no framework, no bundler:

```text
README.md                        # Update the existing PAT permission table: add
                                  # `Actions | Read-only | Workflow inventory and latest-run
                                  # status` and review the surrounding
                                  # sign-in guidance text (research.md R11) — the ONLY
                                  # documentation-only change in this feature
index.html                       # Add the `Workflows` pill button + `#workflows-section`
                                  # (title, refresh button, filters mount point, center
                                  # mount point), mirroring the existing Renovate PRs section
assets/
├── css/
│   ├── styles.css               # Additive rules only: workflow repo-group / row / filter
│   │                             # / state classes, reusing existing pill, filter-chip,
│   │                             # and disclosure conventions (renovate-filters,
│   │                             # deviation-group, badge-*)
│   └── design-apple.css         # Additive theme overrides for the same new classes
└── js/
    ├── main.js                  # Add `workflows` to `showSection`; wire the workflows
    │                             # refresh button; extend `setAuthenticated(false)` to
    │                             # clear in-memory workflow state; add
    │                             # `setWorkflows`/workflow filter state to the `app` surface
    ├── config.js                 # Add `WORKFLOW_FAILED_CONCLUSIONS` constant (the
    │                             # conclusion values that count as "Latest failed")
    ├── auth/
    │   └── init.js               # Add `loadWorkflows(app, client, repos)`, wired into the
    │                             # existing `Promise.all([...])` alongside compliance/Renovate;
    │                             # expose `app.reloadWorkflows`; clear it on sign-out
    ├── github/
    │   ├── client.js             # Add TWO new read-only methods (research.md R9/R10):
    │                             # `listWorkflowInventory(owner, repo)` — GET-only, fully
    │                             # paginated (per_page=100, follows every page), returns
    │                             # `{ workflows, incomplete, unavailable }`, distinguishing a
    │                             # valid empty list from a partial page failure from a
    │                             # complete read failure; and
    │                             # `getWorkflowRunSummary(owner, repo, workflowId)` — GET-only,
    │                             # returns the tagged `{ available, run } ` shape distinguishing
    │                             # never-run from a failed read (NEVER a bare nullable value).
    │                             # The existing `listWorkflows` (single-page, `[]`-on-any-
    │                             # outcome) is left completely UNCHANGED and is NOT reused for
    │                             # this feature. Existing `getFileContent` IS reused unchanged:
    │                             # a non-null response means the file was fetched, while null
    │                             # sets `fileAvailable: false`;
    │                             # the existing `getLatestWorkflowRun` used by the compliance
    │                             # evidence mapper is also untouched.
    │   └── workflows.js          # NEW: `gatherWorkflowInventory(client, repos)` — read-only
    │                             # orchestration using `listWorkflowInventory` (not
    │                             # `listWorkflows`), fetching each workflow's file text +
    │                             # latest-run summary via the tagged/status-preserving reads
    │                             # above, using the existing bounded `pool()` helper; returns
    │                             # `{ groups, incomplete, unavailable }` (see
    │                             # contracts/workflow-inventory.md)
    ├── workflows/
    │   ├── parse-triggers.js     # NEW: pure `parseWorkflowTriggers(yamlText)` — best-effort,
    │   │                         # dependency-free trigger/schedule scanner (see
    │   │                         # contracts/trigger-parsing.md); fetch-availability is tracked
    │   │                         # separately by `github/workflows.js`, not by this parser
    │   └── classify.js           # NEW: pure `classifyWorkflow(workflow, now)` — enabled/
    │                             # disabled/scheduled/latest-failed flags, preserving the
    │                             # never-run vs. run-unavailable distinction (see
    │                             # contracts/workflow-classification.md)
    └── ui/
        └── workflows-center.js   # NEW: pure render/group/filter/sort builders for the
                                  # Workflows section (mirrors `ui/renovate-center.js`),
                                  # including distinct empty/partial/complete-failure/never-run/
                                  # run-unavailable/file-unavailable render states

tests/
├── workflows-parse-triggers.test.js  # NEW: trigger/schedule scanner (fixtures, edge cases)
├── workflows-classify.test.js       # NEW: enabled/disabled/scheduled/latest-failed boundaries,
│                                     #      never-run vs. run-unavailable
├── workflows-inventory.test.js      # NEW: gatherWorkflowInventory (mocked fetch; multi-page
│                                     #      pagination; one repo unavailable → incomplete;
│                                     #      every repo unavailable → complete-failure state;
│                                     #      every repo empty → non-error empty state; per-
│                                     #      workflow file/run detail failures → incomplete;
│                                     #      unsupported YAML shape → NOT incomplete; grouping/
│                                     #      ordering)
├── workflows-center-render.test.js  # NEW: render builders (filters/counts, escaping, empty/
│                                     #      partial/complete-failure/never-run/unavailable
│                                     #      states, ARIA pressed state)
├── readonly-access.test.js          # EXTEND: assert both new client methods
│                                     #      (`listWorkflowInventory`, `getWorkflowRunSummary`)
│                                     #      are GET-only
└── a11y.test.js                     # EXTEND: axe-core pass for the Workflows pill/section/
                                      #         filters/loading/empty/partial/complete-failure
                                      #         states
```

**Structure Decision**: Keep the existing single static-PWA structure exactly
as-is; add four small, focused, dependency-free ES modules
(`github/workflows.js`, `workflows/parse-triggers.js`, `workflows/classify.js`,
`ui/workflows-center.js`) that mirror the already-established Renovate/
Deviations pattern (`github/insights.js` + `renovate/classify.js` +
`ui/renovate-center.js` + `ui/deviations.js`), plus small, additive changes to
`client.js`, `main.js`, `auth/init.js`, `index.html`, `config.js`, the two
stylesheets, and the `README.md` PAT permission table/sign-in guidance
(documentation only — see `research.md` R11). No new directory root, no new
build step, no new backend, and no new runtime dependency.

## Complexity Tracking

_No entries — the Constitution Check above reports a full PASS with no
violation to justify._
