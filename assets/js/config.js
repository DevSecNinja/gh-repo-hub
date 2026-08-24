// Shared, non-secret configuration constants for the Phase 2 authenticated
// features. The app is fully static: authentication uses a user-supplied
// fine-grained, READ-ONLY Personal Access Token held entirely client-side
// (localStorage) and sent only to the GitHub API. There is no backend, no OAuth
// flow, and no secret (see contracts/pat-auth.md).

/** GitHub REST API base for live authenticated read-only reads. */
export const GITHUB_API_BASE = "https://api.github.com";

/** Compliance checks that require an authenticated session to evaluate. */
export const AUTH_GATED_CHECK_IDS = ["branch-protection", "security-alerts"];

/** Renovate's bot author login. */
export const RENOVATE_BOT_LOGIN = "renovate[bot]";

/** "Needs action" boundary for open Renovate PRs: strictly more than 7 days. */
export const RENOVATE_NEEDS_ACTION_HOURS = 168;

/** Completed workflow conclusions surfaced by the "Latest failed" filter. */
export const WORKFLOW_FAILED_CONCLUSIONS = Object.freeze([
  "failure",
  "cancelled",
  "timed_out",
  "stale",
  "startup_failure",
  "action_required",
]);

/** Where to create the fine-grained, read-only PAT (shown in the token-entry UI). */
export const PAT_CREATE_URL = "https://github.com/settings/personal-access-tokens/new";
