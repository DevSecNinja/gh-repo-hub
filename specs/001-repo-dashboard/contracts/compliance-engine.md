# Contract: Compliance Engine (internal module) — [Phase 2 — GitHub App]

> **Not part of v1.** Compliance is deferred to Phase 2. This contract is retained
> for that phase.

**Component**: Pure client-side module that evaluates a repository against the
compliance check catalogue. No I/O — it receives already-fetched inputs and
returns results, so it is fully unit-testable (Constitution Principle V).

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
  - `branchProtected`: boolean | null (null = unknown)
  - `openSecurityAlertCount`: integer | null (null = unknown)
- `context`: `{ authenticated: boolean }`.

### Output: `RepositoryCompliance`

```text
{
  status: 'Compliant' | 'Warning' | 'Deviating' | 'Unmanaged',
  results: CheckResult[]   // one per applicable check
}
```

## Rules (must hold; covered by unit tests)

1. If `repo.isUnmanaged`, return `status = 'Unmanaged'` and do not score checks
   (FR-009).
2. Each check yields `pass` | `warn` | `fail` | `unknown` per the catalogue in
   data-model.md.
3. Auth-gated checks (`branch-protection`, `security-alerts`) return `unknown`
   with detail `requires sign-in` when `context.authenticated == false`
   (FR-022–FR-024).
4. `unknown` results never contribute to `Deviating`/`Warning` (FR-024).
5. Roll-up precedence: `Unmanaged` > `Deviating` (any `fail`) > `Warning` (any
   `warn`, no `fail`) > `Compliant` (all `pass`).
6. `devcontainer`: `fail` if no devcontainer file; `warn` if present but image is
   not `ghcr.io/devsecninja/dotfiles-devcontainer` pinned with a `@sha256`
   digest; `pass` otherwise (FR-021).
7. `ci-cd`: `fail` if lint or test workflow missing; `warn` if release-please or
   `ci-cd.yml` missing; else `pass` (FR-020).
8. `config-sync`: `fail` if the workflow is missing or its latest run is older
   than 14 days; else `pass` (FR-013).

## Renovate classification helper

```text
classifyRenovatePR(pr, now) -> { isAutomerge, needsAction, ageDays }
```

- `isAutomerge = pr.title starts with '[automerge]'` (FR-028).
- `ageDays = floor((now - pr.createdAt) / 1 day)`.
- `needsAction = !isAutomerge && ageDays > 7` (FR-027).
