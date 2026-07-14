// Pure Renovate PR classification (see
// specs/002-authenticated-features/contracts/renovate-classification.md).
//
// No I/O: receives an already-fetched PR object + the current time and returns
// derived classification fields. The "needs action" boundary is the
// fractional-precise `hoursOpen > 168` (elapsed time strictly greater than 7×24h),
// NOT the floored `ageDays` (which is exposed for display only).

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Needs-action boundary: strictly more than 7 days measured as elapsed hours. */
export const NEEDS_ACTION_HOURS = 168;

function toMillis(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Classify one open Renovate PR.
 * @param {{ title: string, createdAt: string|number|Date }} pr
 * @param {Date|number|string} [now]
 * @returns {{ isAutomerge: boolean, ageDays: number, hoursOpen: number, needsAction: boolean }}
 */
export function classifyRenovatePR(pr, now = Date.now()) {
  const elapsed = Math.max(0, toMillis(now) - toMillis(pr?.createdAt));
  const hoursOpen = elapsed / HOUR_MS;
  const ageDays = Math.floor(elapsed / DAY_MS);
  // Renovate appends the `[automerge]` marker to the PR title (usually as a
  // trailing tag, e.g. "chore(deps): update foo [automerge]"), so match it
  // anywhere in the title rather than only as a prefix.
  const isAutomerge = typeof pr?.title === "string" && pr.title.includes("[automerge]");
  const needsAction = !isAutomerge && hoursOpen > NEEDS_ACTION_HOURS;
  return { isAutomerge, ageDays, hoursOpen, needsAction };
}
