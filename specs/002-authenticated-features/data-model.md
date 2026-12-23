# Phase 2 Data Model: Authenticated Features (fine-grained PAT)

**Feature**: 002-authenticated-features
**Date**: 2026-07-11

These are logical **client-side, in-memory** domain models (not a persisted
database — the app remains static-first per Constitution Principle II). They describe
the shapes the authenticated UI and the pure compliance engine operate on, derived
from **live authenticated GitHub API reads**. This model reuses and consolidates the
Phase 2 entities drafted in `specs/001-repo-dashboard/data-model.md`
(`Repository`, `ComplianceCheck`, `CheckResult`, `ComplianceStatus`, `RenovatePR`)
and adds the **AuthenticatedSession** entity introduced by this phase.

> **Privacy invariant (FR-210, FR-202)**: Private repository data and all objects
> below exist **only in memory during the authenticated session**. They are NEVER
> written to `data/snapshot.json` or any other persisted/static artifact. The
> public snapshot (Phase 1) stays public-only and unchanged.

## Entity: AuthenticatedSession

The signed-in user's read-only authenticated context. Gates private repositories and
auth-gated compliance checks. Established when the user pastes a user-supplied,
fine-grained, **read-only GitHub Personal Access Token (PAT)** into the app and it is
validated with a read-only `GET /user` call (see `contracts/pat-auth.md`). GitHub
inherently scopes the PAT to the token creator, so there is **no owner-identity
check**. Held **client-side in `localStorage`** (token) + memory (derived state).
**Nothing about this session — the token or the user's login — is ever persisted to
any backend (there is none) or third party; the token lives only in the user's own
browser.**

| Field           | Type    | Notes                                                                                                                                                                                                                                                          |
| --------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `token`         | string  | User-supplied, fine-grained, **read-only** GitHub PAT (`github_pat_…`, bearer). Pasted by the user; sent ONLY to `api.github.com` for read-only requests. No client secret and no server exchange is involved.                                                 |
| `userLogin`     | string  | The authenticated user's GitHub login, captured from `GET /user`. **Informational only** (e.g. for display) — it is NOT used as an access gate. Private data is scoped to this user inherently by GitHub, not by comparing this login to any configured owner. |
| `authenticated` | boolean | Derived: `true` when a token is present and last validated successfully (no observed `401`).                                                                                                                                                                   |

**Rules**:

- Stored in `localStorage` — persists across reloads and browser restarts, cleared
  on sign-out (FR-203).
- A fine-grained PAT carries its own GitHub-side expiry; the app does **not** track a
  separate `expiresAt`. When any GitHub request (or the `GET /user` re-validation on
  load) returns `401`, the session is treated as expired/revoked: the view degrades to
  public-only and prompts re-entry (FR-203, FR-218).
- Sign-out clears `localStorage` and drops all in-memory private state (FR-203).
- The token grants **read-only** access only; the app performs no writes (FR-204).
- A signed-in user only ever sees their OWN private repositories: GitHub scopes the
  fine-grained PAT to the token creator, so no owner-identity check is required or
  performed (FR-206). The token and the user's login are never persisted to any
  backend (there is none).
- A strict Content-Security-Policy is enforced to reduce the XSS blast radius of the
  stored token; the token is sent ONLY to `api.github.com`.

## Entity: Repository (private + public)

A repository — the owner's public repositories (from the snapshot) plus,
when authenticated, the signed-in user's OWN repositories (including archived
ones). Same shape as Phase 1, now including `private` repositories when
authenticated.

| Field           | Type                     | Notes                                                                         |
| --------------- | ------------------------ | ----------------------------------------------------------------------------- |
| `name`          | string                   | Repo name (used for lowercase-kebab-case check)                               |
| `fullName`      | string                   | `owner/name`                                                                  |
| `visibility`    | enum(`public`,`private`) | Drives access gating                                                          |
| `archived`      | boolean                  | Surfaced in the signed-in view; hidden by default via the `archived` hide tag |
| `description`   | string \| null           | Null/empty → description check fails                                          |
| `homepage`      | string \| null           | The ONLY source of the hosted-site link                                       |
| `topics`        | string[]                 | Includes `unmanaged` when present                                             |
| `defaultBranch` | string                   | Target of the branch-protection check                                         |
| `lastPushAt`    | ISO datetime             | Repo `pushed_at`                                                              |
| `license`       | string \| null           | SPDX id or null → license check fails                                         |
| `stars`         | integer                  | Stargazers count (shown on cards)                                             |
| `language`      | string \| null           | Primary language (shown on cards)                                             |
| `isFork`        | boolean                  | Whether the repo is a fork (title badge)                                      |
| `isUnmanaged`   | boolean                  | Derived: `topics` includes `unmanaged`                                        |

**Validation / rules**:

- The signed-in view surfaces the owner's repositories regardless of `archived`
  status; archived repos are hidden by default via the `archived` hide tag (they
  remain excluded from the public snapshot — see FR-205 / snapshot contract).
- Signed-out (public snapshot): only the owner's `visibility == public`, non-archived repos appear (FR-202).
- Signed-in: the owner's `public` snapshot + the signed-in user's OWN `private` repos (archived included) appear (FR-201, FR-202).
- `isUnmanaged` repositories are exempt from compliance scoring (FR-211).

## Entity: ComplianceCheck (definition)

A named rule with a severity policy. Static catalogue, evaluated per repository by
the pure client-side engine.

| Field          | Type    | Notes                                           |
| -------------- | ------- | ----------------------------------------------- |
| `id`           | string  | e.g. `renovate-config`, `devcontainer`, `ci-cd` |
| `label`        | string  | Human-readable name                             |
| `requiresAuth` | boolean | True for `branch-protection`, `security-alerts` |
| `failWhen`     | rule    | Condition producing a `fail` result             |
| `warnWhen`     | rule    | Optional condition producing a `warn` result    |

**Check catalogue** (maps to FR-210):

| id                   | fail when                                             | warn when                                                                             |
| -------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `renovate-config`    | missing OR not extending `github>DevSecNinja/.github` | —                                                                                     |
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

| Field     | Type                                 | Notes                                                      |
| --------- | ------------------------------------ | ---------------------------------------------------------- |
| `checkId` | string                               | FK → ComplianceCheck.id                                    |
| `status`  | enum(`pass`,`warn`,`fail`,`unknown`) | `unknown` = auth-gated & unavailable                       |
| `detail`  | string \| null                       | Short human-readable reason, e.g. "latest run 21 days ago" |

**Rules**:

- `unknown` NEVER counts toward badge failure or warning (FR-212).
- Auth-gated checks resolve to `unknown` with detail "insufficient access" (or
  "requires sign-in" when signed out) when they cannot be evaluated (FR-212).

## Entity: RepositoryCompliance / ComplianceStatus (roll-up)

Per-repository summary derived from its `CheckResult`s. (`RepositoryCompliance` is
the engine's return object: `{ status, results }`; `ComplianceStatus` is the badge
value.)

| Value       | Derivation                                           |
| ----------- | ---------------------------------------------------- |
| `Unmanaged` | `repository.isUnmanaged` is true (checks not scored) |
| `Deviating` | any applicable check `status == fail`                |
| `Warning`   | no fails, at least one `status == warn`              |
| `Compliant` | all applicable checks `pass` (ignoring `unknown`)    |

Precedence: `Unmanaged` > `Deviating` > `Warning` > `Compliant` (FR-208).

## Entity: RenovatePR

An open pull request authored by Renovate, aggregated by the command-center.

| Field          | Type         | Notes                                                          |
| -------------- | ------------ | -------------------------------------------------------------- |
| `repoFullName` | string       | Owning repository (basis for per-repo counts)                  |
| `number`       | integer      | PR number                                                      |
| `title`        | string       | Used for `[automerge]` prefix detection                        |
| `url`          | string       | Link to the PR on GitHub                                       |
| `createdAt`    | ISO datetime | Basis for age                                                  |
| `ageDays`      | integer      | Derived: `floor((now − createdAt) / 1 day)` — **display only** |
| `hoursOpen`    | number       | Derived: `(now − createdAt) / 1 hour` (fractional-precise)     |
| `isAutomerge`  | boolean      | Derived: title starts with `[automerge]`                       |
| `needsAction`  | boolean      | Derived: `!isAutomerge && hoursOpen > 168` (strictly > 7×24h)  |

**Rules**:

- Only PRs whose author login is `renovate[bot]` are included (FR-217).
- `needsAction` and `isAutomerge` power the two filters (FR-214, FR-215).
- The `needsAction` boundary uses the fractional-precise `hoursOpen > 168`
  (elapsed time strictly greater than 7×24h), NOT the floored `ageDays`. `ageDays`
  is exposed for display only. A PR open exactly 168h is NOT `needsAction`; one
  open 7 days + a few hours (`ageDays == 7`) IS `needsAction` (edge case).

## Derived relationships

- An `AuthenticatedSession` gates whether `private` `Repository` objects and
  auth-gated `CheckResult`s exist at all.
- A `Repository` has many `CheckResult`s (one per applicable `ComplianceCheck`) and a
  single derived `RepositoryCompliance` / `ComplianceStatus` badge.
- A `Repository` has zero or more `RenovatePR`s; the command-center aggregates
  `RenovatePR`s across all repositories and groups them for per-repo counts.

## Persistence & privacy

- **Nothing here is persisted** beyond the token in `localStorage`. All
  `Repository` (private), `CheckResult`, `RepositoryCompliance`, and `RenovatePR`
  objects are in-memory for the session only and are dropped on sign-out or on a
  `401` (expiry/revocation).
- The Phase 1 `PublicSnapshot` (`data/snapshot.json`) is unchanged and remains
  public-only; see `specs/001-repo-dashboard/contracts/snapshot.schema.json`.
