# Phase 1 Data Model: Personal GitHub Repo Dashboard

**Feature**: 001-repo-dashboard
**Date**: 2026-07-09

These are logical client-side domain models (not a persisted database — the app
is stateless per Constitution Principle II). They describe the shapes the UI and
compliance engine operate on, derived from GitHub API responses and the prebuilt
snapshot.

> **Scope note**: For **v1**, only `Repository` (public fields) and
> `PublicSnapshot` are used. `ComplianceCheck`, `CheckResult`,
> `ComplianceStatus`, and `RenovatePR` are **[Phase 2 — GitHub App]** and are not
> implemented in v1.

## Entity: Repository

Represents one of the owner's repositories.

| Field           | Type                     | Notes                                               |
| --------------- | ------------------------ | --------------------------------------------------- |
| `name`          | string                   | Repo name (used for lowercase-kebab-case check)     |
| `fullName`      | string                   | `owner/name`                                        |
| `visibility`    | enum(`public`,`private`) | Drives access gating                                |
| `archived`      | boolean                  | Archived repos are excluded from all listings       |
| `description`   | string \| null           | Null/empty → description check fails                |
| `homepage`      | string \| null           | The ONLY source of the hosted-site link             |
| `topics`        | string[]                 | Includes `unmanaged` when present                   |
| `defaultBranch` | string                   | Target of branch-protection check                   |
| `lastPushAt`    | ISO datetime             | Repo `pushed_at`                                    |
| `license`       | string \| null           | SPDX id or null → license check fails               |
| `stars`         | integer                  | Stargazers count (shown on cards)                   |
| `language`      | string \| null           | Primary programming language (shown on cards)       |
| `isFork`        | boolean                  | Whether the repo is a fork (shown as a title badge) |
| `isUnmanaged`   | boolean                  | Derived: `topics` includes `unmanaged`              |

**Validation / rules**:

- Only non-`archived` repositories are surfaced (FR-001).
- In the public snapshot, only `visibility == public` repositories appear
  (FR-002, FR-032).
- `isUnmanaged` repositories are exempt from compliance scoring (FR-009).

## Entity: ComplianceCheck (definition)

A named rule with a severity policy. Static catalogue, evaluated per repository.

| Field          | Type    | Notes                                           |
| -------------- | ------- | ----------------------------------------------- |
| `id`           | string  | e.g. `renovate-config`, `devcontainer`, `ci-cd` |
| `label`        | string  | Human-readable name                             |
| `requiresAuth` | boolean | True for branch-protection, security-alerts     |
| `failWhen`     | rule    | Condition producing a `fail` result             |
| `warnWhen`     | rule    | Optional condition producing a `warn` result    |

**Check catalogue** (maps to FR-011…FR-023):

| id                   | fail when                                             | warn when                                                                             |
| -------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `renovate-config`    | missing or not extending `github>DevSecNinja/.github` | —                                                                                     |
| `renovate-dashboard` | no Dependency Dashboard issue                         | —                                                                                     |
| `config-sync`        | workflow missing OR latest run > 14 days              | —                                                                                     |
| `codeowners`         | CODEOWNERS absent                                     | —                                                                                     |
| `repo-name-kebab`    | name not lowercase-kebab-case                         | —                                                                                     |
| `description`        | description unset/empty                               | —                                                                                     |
| `readme`             | no README                                             | —                                                                                     |
| `license`            | no license                                            | —                                                                                     |
| `homepage`           | homepage unset                                        | —                                                                                     |
| `ci-cd`              | lint OR test workflow missing                         | release-please OR `ci-cd.yml` missing                                                 |
| `devcontainer`       | no devcontainer file                                  | present but image ≠ `ghcr.io/devsecninja/dotfiles-devcontainer` pinned with `@sha256` |
| `branch-protection`  | default branch not protected                          | — (auth-gated)                                                                        |
| `security-alerts`    | open Dependabot/secret-scanning alerts exist          | — (auth-gated)                                                                        |

## Entity: CheckResult

Outcome of evaluating one `ComplianceCheck` against one `Repository`.

| Field     | Type                                 | Notes                                       |
| --------- | ------------------------------------ | ------------------------------------------- |
| `checkId` | string                               | FK → ComplianceCheck.id                     |
| `status`  | enum(`pass`,`warn`,`fail`,`unknown`) | `unknown` = auth-gated & unavailable        |
| `detail`  | string \| null                       | Short reason, e.g. "latest run 21 days ago" |

**Rules**:

- `unknown` never counts toward badge failure (FR-024).
- Auth-gated checks resolve to `unknown` with detail "requires sign-in" when
  signed out (FR-022, FR-023).

## Entity: ComplianceStatus (roll-up)

Per-repository summary derived from its `CheckResult`s.

| Value       | Derivation                                           |
| ----------- | ---------------------------------------------------- |
| `Unmanaged` | `repository.isUnmanaged` is true (checks not scored) |
| `Deviating` | any applicable check `status == fail`                |
| `Warning`   | no fails, at least one `status == warn`              |
| `Compliant` | all applicable checks `pass` (ignoring `unknown`)    |

Precedence: `Unmanaged` > `Deviating` > `Warning` > `Compliant`.

## Entity: RenovatePR

An open pull request authored by Renovate.

| Field          | Type         | Notes                                    |
| -------------- | ------------ | ---------------------------------------- |
| `repoFullName` | string       | Owning repository                        |
| `number`       | integer      | PR number                                |
| `title`        | string       | Used for `[automerge]` prefix detection  |
| `url`          | string       | Link to the PR on GitHub                 |
| `createdAt`    | ISO datetime | Basis for age                            |
| `ageDays`      | integer      | Derived: now − createdAt in days         |
| `isAutomerge`  | boolean      | Derived: title starts with `[automerge]` |
| `needsAction`  | boolean      | Derived: `!isAutomerge && ageDays > 7`   |

**Rules**:

- Only PRs whose author login is `renovate[bot]` are included (FR-025, edge case).
- `needsAction` and `isAutomerge` power the two filters (FR-027, FR-028).

## Entity: PublicSnapshot

The prebuilt artifact powering the signed-out showcase.

| Field          | Type            | Notes                                         |
| -------------- | --------------- | --------------------------------------------- |
| `generatedAt`  | ISO datetime    | Freshness indicator (cache-busting/debug)     |
| `profile`      | Profile \| null | Owner's public GitHub profile                 |
| `repositories` | Repository[]    | Public, non-archived only; no compliance data |

**Profile** fields: `login`, `name`, `bio`, `avatarUrl`, `htmlUrl`, `company`,
`location`, `blog`, `followers`, `publicRepos`, `archivedCount` (count of the
owner's public archived repos).

**Rules**:

- Contains no private repositories and no `CheckResult`s (FR-032).
- Regenerated on deploy and on schedule (research R9).

## Derived relationships

- A `Repository` has many `CheckResult`s (one per applicable `ComplianceCheck`)
  and a single derived `ComplianceStatus`.
- A `Repository` has zero or more `RenovatePR`s; the Renovate command-center view
  aggregates `RenovatePR`s across all repositories.
