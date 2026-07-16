// Pure builders for the "Deviations" view: a per-deviation roll-up so the owner
// can tackle the same problem across many repos at once. Instead of showing one
// card per repo, checks that fail (or warn) are grouped by deviation type, each
// listing every repository that deviates on it and the specific reason.
//
// Deviations only make sense for the showcase owner's repositories, so callers
// pass the owner login to scope the roll-up (see init.js loadAuthenticated).

import { CHECK_LABEL } from "./compliance-badge.js";
import { escapeHtml } from "./repo-card.js";

const GROUP_SYMBOL = { fail: "✕", warn: "!" };

/** Order groups by severity (fails first), then by how many repos deviate. */
function severityRank(status) {
  return status === "fail" ? 0 : 1;
}

/**
 * Roll compliance results up by deviation type.
 * @param {object[]} repos Repositories currently in view.
 * @param {Record<string, { status: string, results: object[] }>} complianceByFullName
 * @param {string} [ownerLogin] When set, only repos owned by this login count.
 * @returns {{ checkId: string, label: string, status: string, repos: object[] }[]}
 */
export function collectDeviations(repos, complianceByFullName, ownerLogin = "") {
  const owner = String(ownerLogin || "").toLowerCase();
  const groups = new Map();

  for (const repo of repos || []) {
    const fullName = repo?.fullName;
    if (!fullName) continue;
    if (owner && String(fullName).split("/")[0].toLowerCase() !== owner) continue;

    const compliance = complianceByFullName?.[fullName];
    const results = compliance?.results;
    if (!Array.isArray(results)) continue;

    for (const result of results) {
      if (result.status !== "fail" && result.status !== "warn") continue;
      let group = groups.get(result.checkId);
      if (!group) {
        group = {
          checkId: result.checkId,
          label: CHECK_LABEL[result.checkId] || result.checkId,
          status: result.status,
          repos: [],
        };
        groups.set(result.checkId, group);
      }
      // A group is a "fail" if any repo fails it; warns otherwise.
      if (result.status === "fail") group.status = "fail";
      group.repos.push({
        fullName,
        name: repo.name || String(fullName).split("/")[1] || fullName,
        visibility: repo.visibility || "public",
        status: result.status,
        detail: result.detail || "",
      });
    }
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      repos: group.repos.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      ),
    }))
    .sort(
      (a, b) =>
        severityRank(a.status) - severityRank(b.status) ||
        b.repos.length - a.repos.length ||
        a.label.localeCompare(b.label),
    );
}

function renderRepoItem(item) {
  const url = `https://github.com/${escapeHtml(item.fullName)}`;
  const priv = item.visibility === "private"
    ? '<span class="badge-private" title="Private repository">private</span>'
    : "";
  const detail = item.detail
    ? `<span class="deviation-repo__detail">${escapeHtml(item.detail)}</span>`
    : "";
  return `<li class="deviation-repo deviation-repo--${item.status}">
    <a class="deviation-repo__name" href="${url}" rel="noopener noreferrer">${escapeHtml(item.name)}</a>
    ${priv}${detail}
  </li>`;
}

function renderGroup(group) {
  const count = group.repos.length;
  const items = group.repos.map(renderRepoItem).join("");
  return `<section class="deviation-group deviation-group--${group.status}">
    <h3 class="deviation-group__title">
      <span class="deviation-group__mark" aria-hidden="true">${GROUP_SYMBOL[group.status] || "?"}</span>
      <span class="deviation-group__label">${escapeHtml(group.label)}</span>
      <span class="deviation-group__count">${count} repo${count === 1 ? "" : "s"}</span>
    </h3>
    <ul class="deviation-repos">${items}</ul>
  </section>`;
}

/**
 * Render the Deviations view.
 * @param {ReturnType<typeof collectDeviations>} groups
 * @param {object} [options]
 * @param {boolean} [options.authenticated]
 * @returns {string}
 */
export function renderDeviations(groups, options = {}) {
  if (!options.authenticated) {
    return `<p class="deviations__empty">Sign in as the showcase owner to review compliance deviations.</p>`;
  }
  if (!Array.isArray(groups) || groups.length === 0) {
    return `<p class="deviations__empty">🎉 No deviations — every managed repository is compliant.</p>`;
  }
  const totalRepos = new Set(groups.flatMap((g) => g.repos.map((r) => r.fullName))).size;
  const summary = `${groups.length} deviation type${groups.length === 1 ? "" : "s"} across ${totalRepos} repo${totalRepos === 1 ? "" : "s"}`;
  return `<p class="deviations__summary" role="status">${summary}</p>
    <div class="deviations">${groups.map(renderGroup).join("")}</div>`;
}
