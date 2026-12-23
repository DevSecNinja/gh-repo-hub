# Tasks: GitHub Actions Workflow Pill

**Input**: Design documents from `/specs/003-actions-workflow-pill/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `quickstart.md`, and `contracts/`

**Tests**: Required. The implementation plan and quickstart explicitly require Vitest unit, DOM-rendering, GET-only, and axe accessibility coverage.

**Organization**: Tasks are grouped by user story so every increment has a clear deliverable and independently verifiable behavior.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Prepare the documented permission and shared configuration required by all workflow reads.

- [x] T001 [P] Document the fine-grained `Actions | Read-only` PAT permission and omitted-permission behavior in `README.md`
- [x] T002 [P] Export the six `WORKFLOW_FAILED_CONCLUSIONS` values from `assets/js/config.js`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Build the tested, read-only workflow data primitives shared by every user story.

**⚠️ CRITICAL**: Complete this phase before implementing user-facing workflow behavior.

- [x] T003 [P] Extend GET-only request coverage for `listWorkflowInventory` and `getWorkflowRunSummary` in `tests/readonly-access.test.js`
- [x] T004 [P] Add fixture-driven contract tests for scalar, sequence, mapping, multi-schedule, and unreadable `on:` YAML shapes in `tests/workflows-parse-triggers.test.js`
- [x] T005 [P] Add classification boundary tests for active/non-active state, schedules, failed conclusions, in-progress runs, never-run, and unavailable-run states in `tests/workflows-classify.test.js`
- [x] T006 [P] Add mocked-fetch inventory-contract tests for pagination, ordering, repository failures, detail failures, successful empties, and never-run workflows in `tests/workflows-inventory.test.js`
- [x] T007 [P] Implement GET-only, page-following `listWorkflowInventory` and tagged `getWorkflowRunSummary` methods without changing existing workflow client contracts in `assets/js/github/client.js`
- [x] T008 [P] Implement the dependency-free, non-throwing `parseWorkflowTriggers` scanner with readable-state reporting in `assets/js/workflows/parse-triggers.js`
- [x] T009 [P] Implement `classifyWorkflow` using `WORKFLOW_FAILED_CONCLUSIONS` while preserving never-run versus unavailable-run semantics in `assets/js/workflows/classify.js`
- [x] T010 Implement bounded-concurrency `gatherWorkflowInventory` with visible-repository scope, tagged partial/complete-failure handling, decoded file reads, and deterministic grouping in `assets/js/github/workflows.js`

**Checkpoint**: Shared data access is paginated, GET-only, in-memory, and unit-tested; user-story UI work can begin.

---

## Phase 3: User Story 1 - Inspect workflows by repository (Priority: P1) 🎯 MVP

**Goal**: Let an authenticated user open a Workflows section and inspect a repository-grouped, linked workflow inventory with useful status details.

**Independent Test**: Sign in to an account with workflows, select Workflows, and verify it is the sole active section; every retrievable workflow appears once in alphabetical repository/workflow order with paths, state, trigger/schedule, run details, and safe GitHub links.

### Tests for User Story 1

- [x] T011 [US1] Add render tests for repository/workflow ordering, escaped metadata, links, counts, workflow detail fields, and never-run/file-unavailable/run-unavailable labels in `tests/workflows-center-render.test.js`

### Implementation for User Story 1

- [x] T012 [US1] Implement pure workflow count, grouping, and base repository/workflow-row HTML renderers with escaped metadata and accessible links in `assets/js/ui/workflows-center.js`
- [x] T013 [US1] Add the authenticated Workflows pill and hidden section shell with title, refresh control, filter mount, and inventory mount in `index.html`
- [x] T014 [US1] Add workflow application state, sole-section selection support, initial render/setter API, and sign-out state clearing in `assets/js/main.js`
- [x] T015 [US1] Load the workflow inventory from the full visible repository set after authentication and expose an in-memory reload function in `assets/js/auth/init.js`
- [x] T016 [P] [US1] Add responsive, keyboard-visible, reduced-motion-compatible workflow group, row, link, status, and count styles in `assets/css/styles.css`
- [x] T017 [P] [US1] Add theme-specific workflow group, row, status, and responsive overrides in `assets/css/design-apple.css`
- [x] T018 [US1] Add axe-core coverage for the authenticated Workflows pill, inventory shell, repository groups, links, and representative workflow row in `tests/a11y.test.js`

**Checkpoint**: User Story 1 renders a safe, read-only, repository-grouped workflow inventory and can be validated without filters or recovery enhancements.

---

## Phase 4: User Story 2 - Find workflows needing attention (Priority: P2)

**Goal**: Let users narrow the loaded inventory through mutually exclusive operational filters without refetching data.

**Independent Test**: Load a fixture containing active, disabled, scheduled, successful, and failed workflows; select each filter and verify the visible workflows, full-inventory counts, and sole pressed state are correct, including a usable no-match state.

### Tests for User Story 2

- [x] T019 [US2] Extend filter render tests for All, Enabled, Disabled, Scheduled, Latest failed, stable category counts, selected ARIA state, and no-match output in `tests/workflows-center-render.test.js`

### Implementation for User Story 2

- [x] T020 [US2] Implement pure `applyWorkflowFilter`, full-inventory category counting, accessible filter-chip rendering, and filtered empty-state rendering in `assets/js/ui/workflows-center.js`
- [x] T021 [US2] Wire mutually exclusive workflow filter events to in-memory state and re-rendering without reloads in `assets/js/main.js`
- [x] T022 [P] [US2] Add accessible selected, focus, narrow-viewport, and non-color-only filter-chip styles in `assets/css/styles.css`
- [x] T023 [P] [US2] Add theme overrides for selected and focus-visible workflow filter chips in `assets/css/design-apple.css`

**Checkpoint**: User Stories 1 and 2 provide an accessible inventory whose filters retain the loaded data and accurately identify workflows needing attention.

---

## Phase 5: User Story 3 - Refresh and recover gracefully (Priority: P3)

**Goal**: Refresh workflow data safely and make loading, empty, partial, complete-failure, and authentication-loss states trustworthy and recoverable.

**Independent Test**: Exercise successful, empty, partial, and all-failed reload fixtures; confirm busy-state duplicate prevention, freshness feedback, correct distinct state messages, retained usability of other sections, and removal of workflow data on sign-out.

### Tests for User Story 3

- [x] T024 [P] [US3] Extend inventory tests for later-page partial results, all-repository failure, mixed failed-and-empty results, file/run detail failure propagation, and sign-out-safe empty state inputs in `tests/workflows-inventory.test.js`
- [x] T025 [P] [US3] Extend workflow render tests for loading, authoritative empty, partial-results notice, complete-failure retry, and refresh-success status output in `tests/workflows-center-render.test.js`
- [x] T026 [P] [US3] Extend accessibility state coverage for workflow loading, empty, partial, and complete-failure views in `tests/a11y.test.js`

### Implementation for User Story 3

- [x] T027 [US3] Render distinct loading, no-workflows, no-filter-match, partial-results, complete-failure retry, and refresh-freshness surfaces in `assets/js/ui/workflows-center.js`
- [x] T028 [US3] Wire the Workflows refresh button through existing busy/status conventions, prevent duplicate reloads, preserve the selected filter, and clear all workflow state when authentication ends in `assets/js/main.js`
- [x] T029 [US3] Make authenticated workflow loading/reloading replace inventory atomically, retain available partial groups, surface non-fatal failures, and remove reload references on sign-out in `assets/js/auth/init.js`
- [x] T030 [P] [US3] Add responsive and distinguishable loading, empty, partial, error, retry, and refresh-status styles in `assets/css/styles.css`
- [x] T031 [P] [US3] Add theme overrides for workflow loading, empty, partial, error, retry, and refresh-status surfaces in `assets/css/design-apple.css`

**Checkpoint**: All three user stories handle current data, incomplete data, failure, refresh, and sign-out without exposing private workflow information or disrupting other sections.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Verify end-to-end feature quality, documentation, read-only guarantees, and regressions.

- [x] T032 Reconcile the implementation and PAT guidance with the required manual validation scenarios in `specs/003-actions-workflow-pill/quickstart.md`
- [x] T033 Run the complete Vitest suite and resolve workflow-feature and existing-regression failures using `package.json`
- [x] T034 Manually verify GET-only network behavior, 320px/200% zoom usability, authentication clearing, and existing section regression scenarios in `specs/003-actions-workflow-pill/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies; T001 and T002 can proceed in parallel.
- **Foundational (Phase 2)**: Starts after shared configuration is available. T003–T006 define tests first; T007–T010 implement the tested primitives. This phase blocks all user-story UI work.
- **User Story 1 (Phase 3)**: Starts after T010. It establishes the inventory UI and authenticated-section integration.
- **User Story 2 (Phase 4)**: Depends on User Story 1's rendered inventory and in-memory state (T011–T018); it does not add network access.
- **User Story 3 (Phase 5)**: Depends on the User Story 1 loader/renderer and may proceed after the foundational state contracts are available; schedule after User Story 2 when a single shared UI implementation team is used to avoid concurrent edits to `assets/js/ui/workflows-center.js` and `assets/js/main.js`.
- **Polish (Phase 6)**: Depends on the desired user stories being complete.

### User Story Dependencies

- **US1 (P1)**: Depends only on the Foundational phase; it is the independently deliverable MVP.
- **US2 (P2)**: Depends on US1's loaded inventory and render surface; filtering remains independently testable with an in-memory fixture and performs no reload.
- **US3 (P3)**: Depends on US1's loader/render surface; recovery remains independently testable with successful, empty, partial, and failed gatherer fixtures.

### Within Each User Story

- Write or extend the listed tests before their related implementation task.
- Preserve the tagged data contracts: never-run is not a read failure, while file/run read failures mark the inventory incomplete.
- Keep all new GitHub API requests GET-only; do not alter existing client methods used by compliance.
- Keep workflow data in memory only and clear it on sign-out or authentication loss.

---

## Parallel Opportunities

### Foundational

- T003, T004, T005, and T006 create independent test files and can run in parallel.
- T007, T008, and T009 modify independent source files after their respective tests are in place; T010 follows them because it composes those primitives.

### User Story 1

- After the semantic class and element contract is agreed, T016 and T017 can proceed in parallel in separate stylesheet files.
- T018 can be prepared in parallel with styling but must validate the completed `index.html` surface.

### User Story 2

- T022 and T023 can run in parallel after T020 defines the filter class and selected-state contract.

### User Story 3

- T024, T025, and T026 can be written in parallel because they target separate test scenarios/files except for the shared renderer suite; coordinate T025 with the existing `tests/workflows-center-render.test.js` owner.
- T030 and T031 can run in parallel after T027 supplies the state class contract.

---

## Parallel Example: User Story 1

```text
Task: "Add workflow group, row, link, status, and count styles in assets/css/styles.css"
Task: "Add theme-specific workflow group, row, status, and responsive overrides in assets/css/design-apple.css"
```

## Parallel Example: User Story 3

```text
Task: "Extend inventory state tests in tests/workflows-inventory.test.js"
Task: "Extend workflow accessibility-state tests in tests/a11y.test.js"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Setup and the GET-only, paginated workflow primitives in Foundational.
2. Complete User Story 1 through its UI, authenticated loading, and accessibility task.
3. Run the User Story 1 tests and its quickstart inspection steps.
4. Demo the authenticated, repository-grouped read-only inventory before adding filters or refresh recovery.

### Incremental Delivery

1. Deliver US1: discover and inspect all retrievable workflows by repository.
2. Deliver US2: add fixture-tested operational filters over the already-loaded inventory.
3. Deliver US3: add resilient reload, partial/error state, and privacy-cleanup behavior.
4. Complete the cross-cutting test, responsive, read-only, and regression verification tasks.

### Parallel Team Strategy

1. One team member implements the foundational client/parser/classifier/orchestrator chain.
2. After its contracts are stable, one member owns the shared HTML/JavaScript workflow UI while separate members prepare stylesheet and accessibility work.
3. Assign US2 and US3 to separate contributors only after agreeing ownership of the shared renderer and main integration files; otherwise perform them sequentially to avoid conflicts.
