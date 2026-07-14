# Contract: Renovate PR Classification (internal client-side module)

**Feature**: 002-authenticated-features
**Status**: Active — Phase 2.

> Reuses the `classifyRenovatePR` helper design from
> `specs/001-repo-dashboard/contracts/compliance-engine.md`, promoted to its own
> contract for the Renovate PR command-center (User Story 3, FR-213…FR-217).

**Component**: Pure client-side module (`assets/js/renovate/classify.js`). **No I/O**
— it receives an already-fetched PR object and the current time, and returns derived
classification fields. Fully unit-testable (Constitution Principle V).

## Interface

```text
classifyRenovatePR(pr, now) -> { isAutomerge, needsAction, ageDays, hoursOpen }
```

### Inputs

- `pr`: object with at least `{ title: string, createdAt: ISO datetime, author: string }`.
- `now`: reference `Date`/ISO datetime for age calculation (injected for testability).

### Output

```text
{
  isAutomerge: boolean,   // pr.title contains the '[automerge]' marker
  ageDays: integer,       // floor((now - pr.createdAt) / 1 day) — for DISPLAY only
  hoursOpen: number,      // fractional-precise (now - pr.createdAt) / 1 hour
  needsAction: boolean    // !isAutomerge && hoursOpen > 168  (strictly > 7×24h)
}
```

## Rules (must hold; covered by unit tests)

1. `isAutomerge = pr.title` contains the literal `[automerge]` marker anywhere in
   the title (FR-215). Renovate emits it as a trailing tag, e.g.
   `chore(deps): lock file maintenance [automerge]`.
2. `ageDays = floor((now − pr.createdAt) / one day)` — exposed for **display** only.
3. `hoursOpen = (now − pr.createdAt) / one hour` (fractional, not floored).
4. `needsAction = !isAutomerge && hoursOpen > 168` — **strictly greater than 7 days**
   measured as elapsed time (7×24 = 168h), per FR-214 ("open longer than 7 days").
   The boundary is the fractional-precise `hoursOpen` comparison, NOT the floored
   `ageDays`, so a PR open 7 days + a few hours (still `ageDays == 7`) correctly
   counts as `needsAction`, while a PR open exactly 168h does NOT (edge case).
5. Only PRs whose author login is `renovate[bot]` are aggregated into the
   command-center; non-Renovate PRs are excluded upstream before classification
   (FR-217).

## Aggregation (command-center view)

- The command-center lists all open Renovate-authored PRs across repositories, each
  linking to the PR on GitHub (FR-213).
- The **"needs action"** filter shows only PRs with `needsAction == true` (FR-214).
- The **"auto-merge"** filter shows only PRs with `isAutomerge == true` (FR-215).
- A **per-repository open-PR count** is derived by grouping PRs on `repoFullName`
  (FR-216).
- Empty state: when there are no open Renovate PRs, show a friendly empty state, not
  an error (edge case).

## Testability (Constitution Principle V)

Unit tests (vitest, fixtures) MUST cover: `[automerge]` marker detection (present as
a leading or trailing tag / absent), `ageDays` computation, the `needsAction` boolean
across the
7-day boundary measured by `hoursOpen` (167h, exactly 168h, 169h, and the
`ageDays == 7` but `hoursOpen > 168` case), the author filter, and per-repo count
grouping. The helper performs no network or filesystem access.
