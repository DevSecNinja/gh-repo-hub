// Renovate PR command-center view: aggregates open Renovate-authored PRs across
// repositories with "needs action" / "auto-merge" filters and per-repo counts
// (FR-213..FR-216). Rendering is pure HTML-string building; the caller wires the
// filter buttons. Classification comes from renovate/classify.js.

import { classifyRenovatePR } from "../renovate/classify.js";

function escapeText(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * Attach classification to each PR for the current time.
 * @param {object[]} prs
 * @param {Date|number} [now]
 */
export function classifyAll(prs, now = Date.now()) {
  return (prs || []).map((pr) => ({ ...pr, ...classifyRenovatePR(pr, now) }));
}

/** Count open PRs per repository (FR-216). */
export function countByRepo(prs) {
  const counts = {};
  for (const pr of prs || []) {
    counts[pr.repoFullName] = (counts[pr.repoFullName] || 0) + 1;
  }
  return counts;
}

function applyFilter(prs, filter) {
  if (filter === "needs-action") return prs.filter((pr) => pr.needsAction);
  if (filter === "auto-merge") return prs.filter((pr) => pr.isAutomerge);
  if (filter === "manual") return prs.filter((pr) => !pr.isAutomerge);
  return prs;
}

function renderRow(pr) {
  const tags = [];
  if (pr.needsAction) tags.push('<span class="renovate-pr__tag renovate-pr__tag--action">needs action</span>');
  if (pr.isAutomerge) tags.push('<span class="renovate-pr__tag renovate-pr__tag--auto">auto-merge</span>');
  const age = pr.ageDays === 0 ? "today" : `${pr.ageDays}d open`;
  return `<li class="renovate-pr">
    <a class="renovate-pr__link" href="${escapeText(pr.url)}" target="_blank" rel="noopener noreferrer">
      <span class="renovate-pr__repo">${escapeText(pr.repoFullName)}</span>
      <span class="renovate-pr__title">${escapeText(pr.title)}</span>
    </a>
    <span class="renovate-pr__meta">${escapeText(age)}${tags.join("")}</span>
  </li>`;
}

/**
 * Render the command-center for a set of (already classified) Renovate PRs.
 * @param {object[]} prs PRs augmented with classification fields.
 * @param {{ filter?: string, repo?: string|null }} [options] Active status
 *   filter ("all" | "needs-action" | "auto-merge" | "manual") and optional repo
 *   full-name to narrow the list to a single repository.
 * @returns {string}
 */
export function renderRenovateCenter(prs, { filter = "all", repo = null } = {}) {
  const all = prs || [];
  // Per-repo counts reflect the active status filter so the chips update when the
  // user switches between All / Needs action / Auto-merge / Manual.
  const statusFiltered = applyFilter(all, filter);
  const counts = countByRepo(statusFiltered);
  let filtered = statusFiltered;
  if (repo) filtered = filtered.filter((pr) => pr.repoFullName === repo);
  const needsActionCount = all.filter((pr) => pr.needsAction).length;
  const autoCount = all.filter((pr) => pr.isAutomerge).length;
  const manualCount = all.filter((pr) => !pr.isAutomerge).length;

  const filterBtn = (value, label) =>
    `<button type="button" class="renovate-filter" data-renovate-filter="${value}" aria-pressed="${
      filter === value ? "true" : "false"
    }">${escapeText(label)}</button>`;

  const filters = `<div class="renovate-filters" role="group" aria-label="Filter Renovate PRs">
    ${filterBtn("all", `All (${all.length})`)}
    ${filterBtn("needs-action", `Needs action (${needsActionCount})`)}
    ${filterBtn("auto-merge", `Auto-merge (${autoCount})`)}
    ${filterBtn("manual", `Manual (${manualCount})`)}
  </div>`;

  if (all.length === 0) {
    return `${filters}<div class="state state--empty"><p>No open Renovate PRs. You're all caught up.</p></div>`;
  }

  const repoSummary = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([repoName, n]) => {
      const active = repoName === repo;
      return `<li><button type="button" class="renovate-repo-count${
        active ? " renovate-repo-count--active" : ""
      }" data-renovate-repo="${escapeText(repoName)}" aria-pressed="${
        active ? "true" : "false"
      }">${escapeText(repoName)} <span>${n}</span></button></li>`;
    })
    .join("");

  const list =
    filtered.length === 0
      ? `<div class="state state--empty"><p>No PRs match this filter.</p></div>`
      : `<ul class="renovate-list">${filtered.map(renderRow).join("")}</ul>`;

  return `${filters}
    <ul class="renovate-repo-counts" aria-label="Open Renovate PRs per repository">${repoSummary}</ul>
    ${list}`;
}
