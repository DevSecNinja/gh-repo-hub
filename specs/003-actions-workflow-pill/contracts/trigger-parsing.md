# Contract: Workflow Trigger/Schedule Parsing (internal client-side module)

**Feature**: 003-actions-workflow-pill
**Status**: Active — Phase 3 (this feature).

**Component**: Pure client-side module (`assets/js/workflows/parse-
triggers.js`). **No I/O** — it receives the already-fetched, already-decoded
text content of a workflow YAML file (via the existing
`client.getFileContent(owner, repo, workflow.path)` +
`compliance/evidence.js`'s existing `decodeContent(content)` base64 helper,
reused unchanged) and returns a best-effort structural summary. This is
intentionally **not a general-purpose YAML parser** — see `research.md` R1 for
why a full parser dependency is not justified for this feature.

> **Fetch-availability is NOT this module's concern.** This parser only ever
> sees text that the orchestrator (`github/workflows.js`) already attempted to
> fetch. The orchestrator keeps a separate `fileAvailable` flag for "the file
> could not be fetched at all" (a detail failure that raises the overall
> inventory's `incomplete`, see `research.md` R10 and `contracts/workflow-
> inventory.md`), which is distinct from this parser's `readable: false`
> ("the file WAS fetched, but its `on:` block isn't a shape we model" — a
> normal, tolerated edge case that does NOT raise `incomplete`). This module's
> `readable` field alone must never be read as a fetch-success signal.

## Interface

```text
parseWorkflowTriggers(yamlText) -> { triggers: string[], schedules: string[], readable: boolean }
```

### Inputs

- `yamlText`: string — the raw text of a `.github/workflows/*.yml`/`*.yaml`
  file. The orchestrator only calls this function when the file WAS
  successfully fetched (`fileAvailable: true`, see `research.md` R10); a
  fetch failure is tracked separately by the orchestrator and never routed
  through this parser. `null`/empty is still accepted defensively (for
  interface symmetry and standalone/unit-test callers) and treated the same as
  an unrecognized shape — it does not, on its own, imply a fetch failure.

### Output

```text
{
  triggers: string[],   // recognized top-level trigger keys, e.g. ["push", "pull_request", "schedule"]
  schedules: string[],  // raw cron expressions found under a "schedule:" trigger, e.g. ["0 3 * * *"]
  readable: boolean,    // false when the "on:" block could not be confidently parsed
}
```

- `yamlText == null` or empty → `{ triggers: [], schedules: [], readable: false }`.

## Recognized shapes (best-effort; MUST parse correctly)

1. **Bare scalar**: `on: push` → `triggers: ["push"]`, `schedules: []`,
   `readable: true`.
2. **Flow sequence**: `on: [push, pull_request]` (with or without quotes,
   arbitrary whitespace) → `triggers: ["push", "pull_request"]`,
   `readable: true`.
3. **Block mapping**: a top-level `on:` line followed by more-indented trigger
   keys, e.g.:

   ```yaml
   on:
     push:
       branches: [main]
     pull_request:
     workflow_dispatch:
     schedule:
       - cron: '0 3 * * *'
       - cron: '30 12 * * 1-5'
   ```

   → `triggers: ["push", "pull_request", "workflow_dispatch", "schedule"]`,
   `schedules: ["0 3 * * *", "30 12 * * 1-5"]` (one entry per `cron:` line
   found while still inside the `schedule:` block, supporting multiple
   schedules per the edge case "a workflow has multiple triggers or multiple
   schedules"), `readable: true`.
4. Trigger-key detection stops at the first line whose indentation returns to
   or below the `on:` key's own indentation (end of the block) or at the next
   top-level YAML key (e.g. `name:`, `jobs:`), whichever comes first.

## Unreadable / fallback cases (MUST NOT guess; MUST report `readable: false`)

- No `on:` key found at all (unusual, but tolerated rather than throwing).
- The `on:` block uses YAML anchors/aliases, flow mappings (`on: {push: {}}`),
  multi-document markers, or any other structure the scanner does not
  recognize with confidence.
- `yamlText` is `null`/empty. The parser reports only that the input is
  unreadable; it does not infer whether this came from a defensive direct call,
  empty decoded content, or a fetch failure. In normal orchestration, fetch
  failures bypass this parser and are represented by `fileAvailable: false`.
- In every unreadable case, the function returns `{ triggers: [], schedules:
  [], readable: false }` rather than a partial or best-guess list — the caller
  (`Workflow.triggersReadable`) surfaces this as "trigger details unavailable"
  (an explicit, tolerated edge case per the spec), never as an incorrect
  trigger/schedule value.

## Rules (must hold; covered by unit tests)

1. The function performs **no network or filesystem access** and never
   throws — malformed input degrades to `readable: false`, never an exception.
2. ## `schedules` entries are the raw cron string exactly as written (e.g. `"0 3
   - *"`), unmodified — the UI is responsible for labelling them as UTC
     (FR-013), not this parser.
3. Multiple `schedule:` cron lines within one workflow are ALL captured
   (edge case: "a workflow has multiple triggers or multiple schedules").
4. Recognized trigger keys are returned in the order they appear in the file
   (not re-sorted), so `triggers` reads naturally when rendered.
5. A workflow with `triggers: []` and `readable: true` (e.g. an `on:` block
   whose only content the scanner intentionally does not model, such as an
   empty mapping) is displayed as "no known triggers" rather than "trigger
   details unavailable" — `readable` distinguishes "we understood the
   structure but it named nothing" from "we could not confidently parse it".

## Testability (Constitution Principle V)

Unit tests (`tests/workflows-parse-triggers.test.js`, vitest, inline YAML
fixtures) MUST cover: bare scalar, flow sequence, block mapping with a single
trigger, block mapping with multiple triggers including `schedule`, multiple
`cron:` entries under one `schedule:` block, a file with no `on:` key, a file
using an anchor/alias or flow mapping in the `on:` block (→ `readable:
false`), and `null`/empty input.
