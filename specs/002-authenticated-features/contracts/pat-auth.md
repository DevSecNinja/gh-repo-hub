# Contract: Client-Side PAT Authentication (fully static — no backend)

**Feature**: 002-authenticated-features
**Status**: Active — this is the Phase 2 authentication contract.

> **Supersedes** the previous `contracts/github-app-token.md` (a stateless
> Cloudflare Worker performing a GitHub App OAuth user-to-server code exchange) and
> `specs/001-repo-dashboard/contracts/worker-oauth.md` (broad OAuth `repo`-scope
> Authorization-Code exchange). Phase 2 now uses a **user-supplied, fine-grained,
> READ-ONLY GitHub Personal Access Token (PAT)** that the owner pastes into the app
> and that is held **entirely client-side**. There is **NO backend, NO Worker, NO
> OAuth flow, NO `code`/`state`/CSRF exchange, and NO client secret**. The change
> returns the app to a fully static posture (Constitution Principle II) while keeping
> the strongest least-privilege stance (Principle IV).

**Component**: None (fully static). Authentication is performed entirely in the
browser. The app never talks to any backend — there is none. The PAT is sent ONLY
to the GitHub REST API (`api.github.com`) for read-only requests, and never to any
server or third party.

> There is **NO owner-identity check**. GitHub inherently scopes a fine-grained PAT
> to the token creator, so a non-owner who pastes their own PAT can only ever see
> their OWN repositories — never anyone else's private data. No `login == REPO_OWNER`
> gate is involved.

## Auth architecture / data flow

1. **Token entry** — the user opens a sign-in control and pastes a fine-grained,
   read-only GitHub PAT into an input. There is no redirect and no server round-trip.
2. **Validation** — the app validates the token with a single read-only
   `GET https://api.github.com/user` call (Authorization: `Bearer <PAT>`). On `200`
   the token is accepted and the returned `login` is captured (informational only);
   on `401`/`403` the token is rejected and the app prompts re-entry.
3. **Storage** — a valid token is stored in the browser's **`localStorage`** so it
   persists across reloads and browser restarts until the user signs out or the token
   expires/is revoked GitHub-side.
4. **Authenticated reads** — the browser performs live **read-only** GitHub REST
   reads of the signed-in user's own repositories (public + private they can access),
   compliance evidence, and Renovate PRs, using that token directly. Any `401`
   (expired/revoked token) degrades the app to the public view and prompts re-entry.

The app stays **fully static**. There is no persistence of the token anywhere other
than the user's own browser `localStorage`, and the token is never transmitted to any
backend (there is none) or third party.

## Responsibilities (client-side only)

- Provide a token-entry UI (paste a fine-grained read-only PAT) and a sign-out
  control that clears the stored token and all in-memory private state.
- Validate a pasted or restored token via `GET /user`; capture `login` for display.
- Store a valid token in `localStorage`; drop it on sign-out or on any `401`.
- Send the token ONLY to `api.github.com` for read-only requests; never to any
  backend or third party.
- Perform **no** write or state-changing GitHub operations (FR-204).

## Configuration

**None.** There are **no auth deploy secrets** and no server configuration. The
following are all **removed / no longer used**: the Cloudflare Worker, the
`POST /api/app/token` endpoint, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`,
`ALLOWED_ORIGIN`, `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`,
`GITHUB_APP_INSTALLATION_ID`, and `REPO_OWNER`.

## Token validation: `GET /user`

**Request**: `GET https://api.github.com/user` with header
`Authorization: Bearer <PAT>` (and the standard `Accept:
application/vnd.github+json`). No request body.

**Behaviour**:

- `200 OK` → token is valid; capture `login` (informational display only — NOT an
  access gate). Store the token in `localStorage` and enter the authenticated view.
- `401 Unauthorized` → token is missing/invalid/expired/revoked → clear any stored
  token, degrade to the public view, and prompt re-entry.
- `403 Forbidden` → treated as insufficient/blocked access → prompt re-entry; the
  app continues to function in the public view.

**Success response shape** (only `login` is used):

```json
{ "login": "<the token creator's GitHub login>" }
```

## Least-privilege fine-grained PAT permissions

The user MUST create a **fine-grained** PAT scoped to their own account with
**read-only** repository permissions and **no write scopes**. Select exactly:

| Fine-grained permission                 | Access    | Used for                                                                                          |
| --------------------------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| Repository → **Metadata**               | Read-only | Repo list, names, topics, visibility, homepage, license, language (mandatory base permission)     |
| Repository → **Contents**               | Read-only | File-presence checks (renovate config, CODEOWNERS, README, LICENSE, devcontainer, workflow files) |
| Repository → **Pull requests**          | Read-only | Renovate PR command-center (open PRs, titles, ages)                                               |
| Repository → **Administration**         | Read-only | Branch-protection check (auth-gated)                                                              |
| Repository → **Dependabot alerts**      | Read-only | Security-alerts check (auth-gated)                                                                |
| Repository → **Secret scanning alerts** | Read-only | Security-alerts check (auth-gated)                                                                |

No write, delete, or admin-write permissions are ever requested. Auth-gated checks
whose permission is absent degrade to `unknown` ("insufficient access") rather than
failing the roll-up (FR-212).

## Security requirements

- **Access inherently scoped by GitHub** (Principle IV, FR-206): a fine-grained PAT
  grants access ONLY to the token creator's own resources. A non-owner pasting their
  own PAT can never see another user's private repositories — GitHub enforces this,
  so no owner-identity check is needed.
- **Read-only, least privilege**: the PAT MUST be fine-grained and read-only with the
  permissions above and no write scopes; the app performs no write operations
  (FR-204).
- **Client-side custody only**: the token is stored in `localStorage` and sent ONLY
  to `api.github.com`. It is NEVER transmitted to any backend (there is none) or third
  party.
- **Strict Content-Security-Policy**: `index.html` MUST enforce a strict CSP to reduce
  the XSS blast radius of the stored token — e.g. `default-src 'self'`; restrict
  `connect-src` to `'self' https://api.github.com`; disallow inline/eval script
  (`script-src 'self'`); `object-src 'none'`; `base-uri 'none'`; `frame-ancestors
  'none'`. No third-party origins are permitted.
- **Revocation**: the owner can revoke the PAT at any time on GitHub
  (Settings → Developer settings → Fine-grained tokens); the app treats a subsequent
  `401` as "re-enter token".
- **Persistence**: the token persists in `localStorage` across reloads and browser
  restarts until sign-out or GitHub-side expiry/revocation (see data-model
  `AuthenticatedSession`). A fine-grained PAT carries its own GitHub-side expiry; the
  app does not track a separate `expiresAt` and instead treats a `401` as expiry.

## Testability (Constitution Principle V)

- Unit test (vitest, GitHub mocked): token store round-trips through `localStorage`;
  a `200` from `GET /user` accepts the token and captures `login`; a `401` clears the
  token and degrades to public view; a `403` prompts re-entry.
- Assert the token is sent ONLY to `api.github.com` (Authorization header present) and
  to no other origin.
- There is no backend, no `POST /api/app/token`, no OAuth `code`/`state` exchange, and
  no client secret — none of those exist to test; those steps were removed.
