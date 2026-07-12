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
  return prs;
}

function renderRow(pr) {
  const tags = [];
  if (pr.needsAction) tags.push('<span class="renovate-pr__tag renovate-pr__tag--action">needs action</span>');
  if (pr.isAutomerge) tags.push('<span class="renovate-pr__tag renovate-pr__tag--auto">auto-merge</span>');
  const age = pr.ageDays === 0 ? "today" : `${pr.ageDays}d open`;
  return `<li class="renovate-pr">
    <a class="renovate-pr__link" href="${escapeText(pr.url)}" rel="noopener noreferrer">
      <span class="renovate-pr__repo">${escapeText(pr.repoFullName)}</span>
      <span class="renovate-pr__title">${escapeText(pr.title)}</span>
    </a>
    <span class="renovate-pr__meta">${escapeText(age)}${tags.join("")}</span>
  </li>`;
}

/**
 * Render the command-center for a set of (already classified) Renovate PRs.
 * @param {object[]} prs PRs augmented with classification fields.
 * @param {{ filter?: string }} [options] Active filter: "all" | "needs-action" | "auto-merge".
 * @returns {string}
 */
export function renderRenovateCenter(prs, { filter = "all" } = {}) {
  const all = prs || [];
  const counts = countByRepo(all);
  const filtered = applyFilter(all, filter);
  const needsActionCount = all.filter((pr) => pr.needsAction).length;
  const autoCount = all.filter((pr) => pr.isAutomerge).length;

  const filterBtn = (value, label) =>
    `<button type="button" class="renovate-filter" data-renovate-filter="${value}" aria-pressed="${
      filter === value ? "true" : "false"
    }">${escapeText(label)}</button>`;

  const filters = `<div class="renovate-filters" role="group" aria-label="Filter Renovate PRs">
    ${filterBtn("all", `All (${all.length})`)}
    ${filterBtn("needs-action", `Needs action (${needsActionCount})`)}
    ${filterBtn("auto-merge", `Auto-merge (${autoCount})`)}
  </div>`;

  if (all.length === 0) {
    return `${filters}<div class="state state--empty"><p>No open Renovate PRs. You're all caught up.</p></div>`;
  }

  const repoSummary = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([repo, n]) => `<li class="renovate-repo-count">${escapeText(repo)} <span>${n}</span></li>`)
    .join("");

  const list =
    filtered.length === 0
      ? `<div class="state state--empty"><p>No PRs match this filter.</p></div>`
      : `<ul class="renovate-list">${filtered.map(renderRow).join("")}</ul>`;

  return `${filters}
    <ul class="renovate-repo-counts" aria-label="Open Renovate PRs per repository">${repoSummary}</ul>
    ${list}`;
}
