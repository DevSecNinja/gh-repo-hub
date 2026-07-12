# Contract: Compliance Engine (internal client-side module)

**Feature**: 002-authenticated-features
**Status**: Active — Phase 2.

> Reuses `specs/001-repo-dashboard/contracts/compliance-engine.md` (drafted for
> Phase 2) with FR references updated to this spec (FR-207…FR-212). The intent and
> rules are unchanged.

**Component**: Pure client-side module (`assets/js/compliance/engine.js`) that
evaluates a repository against the compliance check catalogue. **No I/O** — it
receives already-fetched inputs and returns results, so it is fully unit-testable
(Constitution Principle V). Compliance is computed **CLIENT-SIDE at view time** over
live authenticated reads; private data feeding it is **in-memory only** and never
persisted (FR-210).

## Interface

```text
evaluateRepository(repo, evidence, context) -> RepositoryCompliance
```

### Inputs

- `repo`: Repository (see data-model.md).
- `evidence`: object with the fetched signals needed by checks, e.g.:
  - `files`: set of present paths (renovate config, CODEOWNERS, README, LICENSE,
    devcontainer, workflow files)
  - `renovateExtends`: string[] parsed from the Renovate `extends` array
  - `devcontainerImage`: string | null
  - `configSyncLatestRunAt`: ISO datetime | null
  - `hasDependencyDashboard`: boolean
  - `branchProtected`: boolean | null (null = unknown / insufficient access)
  - `openSecurityAlertCount`: integer | null (null = unknown / insufficient access)
- `context`: `{ authenticated: boolean }`.

> The mapping from raw GitHub API responses to this `evidence` object lives in a
> separate, also-pure module (`assets/js/compliance/evidence.js`) so the engine stays
> I/O-free and testable with fixtures.

### Output: `RepositoryCompliance`

```text
{
  status: 'Compliant' | 'Warning' | 'Deviating' | 'Unmanaged',
  results: CheckResult[]   // one per applicable check
}
```

## Rules (must hold; covered by unit tests)

1. If `repo.isUnmanaged`, return `status = 'Unmanaged'` and do NOT score checks
   (FR-211).
2. Each check yields `pass` | `warn` | `fail` | `unknown` per the catalogue in
   data-model.md (FR-207).
3. Auth-gated checks (`branch-protection`, `security-alerts`) return `unknown` with
   detail "insufficient access" (or "requires sign-in" when signed out) when they
   cannot be evaluated (FR-212).
4. `unknown` results NEVER contribute to `Deviating`/`Warning` (FR-212).
5. Roll-up precedence: `Unmanaged` > `Deviating` (any `fail`) > `Warning` (any
   `warn`, no `fail`) > `Compliant` (all applicable `pass`, ignoring `unknown`)
   (FR-208).
6. `devcontainer`: `fail` if no devcontainer file; `warn` if present but image is not
   `ghcr.io/devsecninja/dotfiles-devcontainer` pinned with a `@sha256` digest; `pass`
   otherwise (FR-210).
7. `ci-cd`: `fail` if lint OR test workflow missing; `warn` if release-please OR
   `ci-cd.yml` missing; else `pass` (FR-210).
8. `config-sync`: `fail` if the workflow is missing OR its latest run is older than
   14 days; else `pass` (FR-210).
9. Each `CheckResult` carries a short human-readable `detail` reason (FR-209).

## Testability (Constitution Principle V)

Unit tests (vitest, fixtures) MUST cover: each check's pass/warn/fail/unknown paths,
the roll-up precedence table, `unmanaged` short-circuit, and the auth-gated →
`unknown` behaviour (both signed-out and insufficient-access cases). The engine
performs no network or filesystem access.
