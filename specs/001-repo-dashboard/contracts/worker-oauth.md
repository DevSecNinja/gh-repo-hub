# Contract: OAuth Token-Exchange Worker — [Phase 2 — GitHub App]

> **Not part of v1.** v1 is fully static with no authentication or backend. This
> contract is retained as the starting point for the Phase 2 authenticated
> features and will be re-validated via a new spec/plan cycle before use.

**Component**: Cloudflare Worker (stateless) — the ONLY backend permitted by
Constitution Principle II, used solely for the GitHub OAuth Authorization Code
exchange.

## Responsibilities

- Exchange an OAuth `code` for a GitHub access token, keeping the client secret
  server-side.
- Hold no persistent state. Perform no GitHub data reads/writes beyond the token
  exchange.

## Configuration (Worker environment)

| Variable               | Description                                                      |
| ---------------------- | ---------------------------------------------------------------- |
| `GITHUB_CLIENT_ID`     | OAuth App client id (also embedded in the SPA for the redirect)  |
| `GITHUB_CLIENT_SECRET` | OAuth App client secret (secret binding; never sent to browser)  |
| `ALLOWED_ORIGIN`       | Exact origin allowed via CORS (the Pages production/preview URL) |

## Endpoint: `POST /api/oauth/token`

**Request** (JSON):

```json
{
  "code": "string (required) — the OAuth authorization code",
  "redirect_uri": "string (required) — must match the SPA redirect URI"
}
```

**Behaviour**:

- Validates `Origin` against `ALLOWED_ORIGIN`; rejects otherwise (403).
- Calls `POST https://github.com/login/oauth/access_token` with client id/secret
  and `code`.
- Returns only the access token and metadata; never returns the client secret.

**Success response** (200, JSON):

```json
{
  "access_token": "string",
  "token_type": "bearer",
  "scope": "string (granted scopes)"
}
```

**Error responses**:

| Status | Condition                                | Body                             |
| ------ | ---------------------------------------- | -------------------------------- |
| 400    | Missing/invalid `code` or `redirect_uri` | `{ "error": "invalid_request" }` |
| 403    | Origin not allowed                       | `{ "error": "forbidden" }`       |
| 502    | GitHub token endpoint failure            | `{ "error": "upstream_error" }`  |

## Security requirements

- CORS restricted to `ALLOWED_ORIGIN`; no wildcard.
- Response is never cached.
- The Worker performs no other routes and stores nothing.
- Requested scopes (set on the SPA authorize redirect, documented here for
  reference): `repo`, `read:org`, `security_events` (see research R4).
