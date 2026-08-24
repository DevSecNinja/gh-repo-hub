# Feature Specification: GitHub Actions Workflow Pill

**Feature Branch**: `devsecninja-add-workflow-status-pill`

**Created**: 2026-08-18

**Status**: Draft

**Input**: User description: "Add a repository-card pill for GitHub Actions workflows, visually and behaviorally similar to the existing Projects and Renovate PRs pills. Infer intended behavior from the current codebase and existing pills, preserve established UI conventions, and make the feature testable."

**Scope note**: The current interface presents authenticated account-wide tools as
pill-shaped section controls, including Projects and Renovate PRs. This feature adds
a Workflows pill to that same section selector and opens a repository-centric
GitHub Actions inventory. It does not add workflow execution, editing, dispatching,
or other write capabilities.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Inspect workflows by repository (Priority: P1)

As an authenticated user, I can select a Workflows pill alongside the existing
section pills and inspect GitHub Actions workflows grouped by repository, so I can
understand automation coverage and health without opening every repository
individually.

**Why this priority**: Discovering and opening the workflow inventory is the core
user value. Without it, the additional workflow information is not reachable.

**Independent Test**: Sign in with access to repositories that have workflows,
select the Workflows pill, and verify that the Workflows section alone is active
and that every retrievable workflow is grouped under its repository with useful
state and recent-run information.

**Acceptance Scenarios**:

1. **Given** an authenticated user is viewing Projects, **When** the user selects
   the Workflows pill, **Then** the Projects section is hidden, the Workflows
   section is shown, and only the Workflows pill is indicated as selected.
2. **Given** multiple visible repositories contain GitHub Actions workflows,
   **When** the Workflows section finishes loading, **Then** workflows are grouped
   by repository and each repository and workflow is presented once.
3. **Given** a workflow is available, **When** it is displayed, **Then** the user
   can see its name, workflow-file path, enabled state, known triggers, schedules,
   and latest-run outcome and timing when those details are available.
4. **Given** a displayed repository or workflow, **When** the user follows its
   link, **Then** the corresponding GitHub Actions page opens without changing
   repository or workflow state.
5. **Given** the user selects Projects, Deviations, or Renovate PRs after viewing
   Workflows, **When** the selection changes, **Then** the Workflows section is
   hidden and the chosen section becomes the sole selected section.

---

### User Story 2 - Find workflows needing attention (Priority: P2)

As an authenticated user, I can filter the workflow inventory by operationally
useful states, so I can quickly find disabled, scheduled, or recently failing
workflows.

**Why this priority**: Account-wide visibility becomes actionable only when users
can reduce a large workflow set to the cases they need to review.

**Independent Test**: Load a fixture containing active, disabled, scheduled,
successful, and failed workflows; apply each filter; and verify that only matching
workflows remain while counts and selected-filter state stay accurate.

**Acceptance Scenarios**:

1. **Given** a mixed workflow inventory, **When** the user selects All, Enabled,
   Disabled, Scheduled, or Latest failed, **Then** only workflows matching the
   selected filter are displayed.
2. **Given** the workflow inventory has loaded, **When** filter controls are
   displayed, **Then** each control shows the total number of workflows in its
   category and exactly one filter is indicated as selected.
3. **Given** a workflow has one or more schedule expressions, **When** it appears,
   **Then** each schedule is displayed and identified as using UTC.
4. **Given** a workflow has a completed latest run whose outcome indicates
   failure, cancellation, timeout, staleness, start-up failure, or required
   action, **When** Latest failed is selected, **Then** that workflow is included.
5. **Given** no workflow matches a selected filter, **When** the filtered view is
   rendered, **Then** a clear, non-error empty state is shown and the filters
   remain usable.

---

### User Story 3 - Refresh and recover gracefully (Priority: P3)

As an authenticated user, I can refresh workflow information and receive clear
loading, empty, partial, and failure feedback, so I know whether the information
is current and trustworthy.

**Why this priority**: Workflow state changes frequently. Refresh and resilient
feedback make the inventory reliable without blocking the core browsing journey.

**Independent Test**: Exercise successful, empty, partially available, and failed
refresh results; verify that the control follows existing refresh conventions,
successful data is updated, and a failure does not break other dashboard
sections.

**Acceptance Scenarios**:

1. **Given** the user is authenticated, **When** the user refreshes Workflows,
   **Then** the refresh control indicates progress, duplicate refreshes are
   prevented, and the workflow inventory is replaced with the latest retrievable
   information.
2. **Given** a refresh succeeds, **When** it completes, **Then** the user receives
   a concise freshness confirmation consistent with the other authenticated
   sections.
3. **Given** no visible repository has a retrievable workflow, **When** loading
   completes, **Then** the section shows a friendly "no workflows found" state
   rather than an error.
4. **Given** one repository cannot be read while others can, **When** loading
   completes, **Then** available repositories remain usable and the view indicates
   that results may be incomplete.
5. **Given** workflow loading fails completely, **When** the failure is handled,
   **Then** the user sees a non-fatal retry message and can continue using
   Projects, Deviations, and Renovate PRs.
6. **Given** the user signs out, **When** authenticated data is cleared, **Then**
   the Workflows pill and section are no longer available and no private workflow
   information remains visible.

### Edge Cases

- A repository has no workflows, or a workflow has never run.
- A workflow is disabled for an unfamiliar reason or has an unrecognized state.
- Trigger or schedule details cannot be read even though the workflow itself is
  visible.
- A workflow has multiple triggers or multiple schedules.
- The latest run is queued or in progress and therefore has no final conclusion.
- Several workflows share a display name but have different workflow-file paths.
- A repository becomes inaccessible, is archived, or is removed during refresh.
- The signed-in token lacks permission for some private workflow or run details.
- A rate limit or network interruption produces only a partial inventory.
- Workflow, repository, trigger, or status text contains characters that could
  otherwise be interpreted as page markup.
- The inventory or pill row must fit on a narrow viewport or at high text zoom.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The authenticated section selector MUST include a pill labelled
  `Workflows`, presented alongside the existing Projects, Deviations, and Renovate
  PRs controls using the same selected, hover, focus, responsive, and
  reduced-motion conventions.
- **FR-002**: The Workflows pill MUST be unavailable to signed-out visitors,
  consistent with other authenticated account-wide tools.
- **FR-003**: Selecting Workflows MUST show the workflow inventory, hide the other
  primary sections, and expose a single unambiguous selected state to both visual
  and assistive-technology users.
- **FR-004**: The inventory MUST cover every retrievable workflow belonging to the
  repositories visible in the authenticated Projects view, including the public
  showcase repositories and the signed-in user's own accessible private
  repositories.
- **FR-005**: Workflows MUST be grouped by repository; repository groups MUST be
  ordered alphabetically, and workflows within each group MUST be ordered
  alphabetically by display name with workflow-file path available to distinguish
  duplicate names.
- **FR-006**: Each workflow MUST display its name, workflow-file path, enabled or
  disabled state, known trigger types, schedule expressions, and latest-run event,
  status or conclusion, and time when available.
- **FR-007**: A workflow with no run history MUST be identified as never run rather
  than treated as an error.
- **FR-008**: The inventory MUST provide links to the repository's Actions area,
  each workflow, and the latest run when available; following these links MUST NOT
  perform a write action.
- **FR-009**: The section MUST display overall workflow and repository counts.
- **FR-010**: The section MUST provide mutually exclusive filters for All, Enabled,
  Disabled, Scheduled, and Latest failed workflows, with visible category counts
  and an assistive-technology-readable selected state.
- **FR-011**: Enabled MUST include workflows reported as active; Disabled MUST
  include all known non-active workflow states; Scheduled MUST include workflows
  with at least one schedule; Latest failed MUST include workflows whose most
  recent completed run concluded with failure, cancellation, timeout, staleness,
  start-up failure, or required action.
- **FR-012**: Changing a filter MUST update the displayed workflow groups without
  discarding the loaded inventory, and the active filter MUST remain selected
  until the user chooses another filter or signs out.
- **FR-013**: Schedule expressions MUST be labelled as UTC, and latest-run times
  MUST be presented in a human-readable relative form with an exact timestamp
  available.
- **FR-014**: The Workflows section MUST offer a refresh action that follows the
  established authenticated-section refresh behavior: progress indication,
  prevention of duplicate submissions, success confirmation, and retry guidance
  on failure.
- **FR-015**: The section MUST provide distinct, understandable states for loading,
  no workflows, no filter matches, partial results, and complete failure.
- **FR-016**: Failure to retrieve one repository's workflow information MUST NOT
  suppress successfully retrieved repositories or prevent use of other dashboard
  sections.
- **FR-017**: Signing out or losing authentication MUST remove the Workflows
  section and clear all private workflow and run information from the displayed
  interface and authenticated session.
- **FR-018**: All workflow access MUST remain read-only. The feature MUST NOT
  dispatch, enable, disable, edit, rerun, cancel, approve, or delete workflows or
  runs.
- **FR-019**: Private workflow and run information MUST remain within the existing
  authenticated session boundary and MUST NOT be added to public dashboard data
  or retained after sign-out.
- **FR-020**: Displaying repository and workflow information MUST NOT allow
  untrusted metadata to alter page structure or execute content.
- **FR-021**: The Workflows pill, filters, links, status labels, refresh control,
  and empty/error states MUST remain keyboard operable, understandable without
  color alone, and usable on narrow screens and at 200% text zoom.
- **FR-022**: Existing Projects, Deviations, Renovate PRs, compliance, sign-in, and
  public showcase behavior MUST remain unchanged except for the addition of the
  Workflows section control.

### Key Entities

- **Workflow Inventory**: The current authenticated collection of retrievable
  workflows, its completeness state, active filter, aggregate workflow count, and
  represented repository count.
- **Repository Workflow Group**: A visible repository and the workflows associated
  with it; identified by full repository name and linked to its GitHub Actions
  area.
- **Workflow**: A GitHub Actions definition identified by repository and
  workflow-file path, with display name, enabled state, triggers, schedules, link,
  and optional latest run.
- **Workflow Run Summary**: The most recent known run for a workflow, including
  event, current status, final conclusion when known, start/create time, and link.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: In acceptance fixtures, 100% of retrievable workflows appear exactly
  once under the correct repository, with zero workflows from repositories outside
  the authenticated Projects scope.
- **SC-002**: For every acceptance fixture, each workflow is classified correctly
  by all five filters, and displayed filter counts match the underlying inventory
  exactly.
- **SC-003**: At least 90% of first-time test participants can locate a disabled or
  latest-failed workflow in under 30 seconds without instructions.
- **SC-004**: Users can move from any authenticated primary section to Workflows
  with one selection and can identify the active section within 5 seconds.
- **SC-005**: A single-repository read failure leaves 100% of successfully
  retrieved repository groups usable and clearly identifies the result as
  incomplete.
- **SC-006**: Automated accessibility validation reports no serious or critical
  violations for the Workflows pill, inventory, filters, loading state, and
  empty/error states.
- **SC-007**: At a 320-pixel-wide viewport and at 200% text zoom, all workflow controls
  and information remain available without horizontal page scrolling.
- **SC-008**: Security verification observes zero state-changing GitHub operations
  during initial load, filtering, link navigation, refresh, and sign-out.
- **SC-009**: Existing automated acceptance coverage for Projects, Deviations,
  Renovate PRs, authentication, and the public showcase continues to pass without
  changed user-visible behavior.

## Assumptions

- "Pill" refers to the existing pill-shaped authenticated section selector, not a
  new compliance-status badge inside each repository card. The resulting workflow
  view remains repository-centric by grouping workflows under repository cards or
  equivalent repository groups.
- Workflow inspection is authenticated because live workflow and run information
  is not part of the logged-out public snapshot.
- The feature uses the same repository scope already visible in Projects and the
  same authentication/session boundary already used by compliance and Renovate
  information.
- GitHub is the source of truth for workflow state and run outcomes; unavailable
  optional details are shown as unavailable or unknown rather than inferred.
- "Latest failed" describes the latest known completed run only; a currently
  queued or running workflow without a final conclusion does not qualify solely
  because it is incomplete.
- Workflow schedules are defined and displayed in UTC.
- Editing workflow definitions, viewing run logs inline, branch-specific run
  history, historical trend reporting, notifications, and all workflow write
  operations are out of scope.
- Existing visual tokens, refresh messaging, link behavior, responsive patterns,
  and accessibility conventions are the baseline for this feature.
