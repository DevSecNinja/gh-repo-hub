// Pure rendering helpers for repository showcase cards. They return HTML strings
// so they can be unit-tested in Node without a DOM. Callers inject via innerHTML.

import { githubIcon, starIcon, globeIcon, forkIcon, languageColor } from "./icons.js";
import { renderComplianceBadge } from "./compliance-badge.js";

/**
 * Escape a string for safe interpolation into HTML.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** @param {string[]} topics */
export function renderTopics(topics) {
  const visible = (topics || []).filter((t) => t !== "unmanaged");
  if (visible.length === 0) return "";
  const items = visible
    .map((t) => `<li class="topic">${escapeHtml(t)}</li>`)
    .join("");
  return `<ul class="repo-card__topics">${items}</ul>`;
}

/**
 * Build the card footer as a 2-column table:
 *   row 1: language | stars
 *   row 2: Visit site | View on GitHub
 * Columns are auto-sized (column 1 = the width of its widest item), so a shorter
 * left item like "Shell" is padded to line up with a longer one like "Visit
 * site" — stars and "View on GitHub" then align. When an optional item
 * (language / homepage) is absent, its always-present partner (stars / View on
 * GitHub) moves into column 1, so there are never blank cells.
 * @param {object} repo
 */
function renderStats(repo) {
  const hasLang = Boolean(repo.language);
  const hasSite = Boolean(repo.homepage);
  const cells = [];

  if (hasLang) {
    cells.push(
      `<span class="stat repo-card__lang" style="grid-area:1/1"><span class="lang-dot" style="background:${languageColor(
        repo.language,
      )}" aria-hidden="true"></span>${escapeHtml(repo.language)}</span>`,
    );
  }

  const stars = Number(repo.stars) || 0;
  cells.push(
    `<span class="stat repo-card__stars" style="grid-area:1/${hasLang ? 2 : 1}">${starIcon(
      14,
    )}<span>${stars}</span><span class="visually-hidden"> stars</span></span>`,
  );

  const repoUrl = `https://github.com/${escapeHtml(repo.fullName)}`;
  if (hasSite) {
    cells.push(
      `<a class="stat stat--link stat--primary" style="grid-area:2/1" href="${escapeHtml(
        repo.homepage,
      )}" rel="noopener noreferrer">${globeIcon(14)}<span>Visit site</span></a>`,
    );
  }
  cells.push(
    `<a class="stat stat--link" style="grid-area:2/${hasSite ? 2 : 1}" href="${repoUrl}" rel="noopener noreferrer">${githubIcon(
      14,
    )}<span>View on GitHub</span></a>`,
  );

  return `<div class="repo-card__foot">${cells.join("")}</div>`;
}

/**
 * Render a single repository showcase card.
 * @param {object} repo A PublicRepository (see data-model.md).
 * @param {object} [options]
 * @param {boolean} [options.private] Mark the card as a private repo (authenticated view).
 * @param {object} [options.compliance] Optional compliance evaluation ({ status, results })
 *   for the repo (authenticated view). Rendered as a status pill / disclosure.
 * @returns {string} HTML string.
 */
export function renderRepoCard(repo, options = {}) {
  const unmanaged = Array.isArray(repo.topics) && repo.topics.includes("unmanaged");
  const badge = unmanaged
    ? '<span class="badge-unmanaged" title="Excluded from management">unmanaged</span>'
    : "";

  const isPrivate = options.private || repo.visibility === "private";
  const privateBadge = isPrivate
    ? '<span class="badge-private" title="Private repository">private</span>'
    : "";

  // Unmanaged repos are excluded from management, so they surface only the
  // `unmanaged` pill — never a compliance evaluation (which would otherwise
  // duplicate the label as "Unmanaged" or mislead with an evaluated status).
  const compliance = unmanaged ? null : options.compliance || null;
  const isExpandable =
    compliance &&
    compliance.status !== "Unmanaged" &&
    Array.isArray(compliance.results) &&
    compliance.results.length > 0;

  const description = repo.description
    ? `<p class="repo-card__desc">${escapeHtml(repo.description)}</p>`
    : "";

  const fork = repo.isFork
    ? `<span class="fork-badge" title="Forked repository">${forkIcon(14)}<span class="visually-hidden"> (fork)</span></span>`
    : "";

  const repoUrl = `https://github.com/${escapeHtml(repo.fullName)}`;

  // When the compliance disclosure can expand, the leading pills (private /
  // unmanaged) live INSIDE its <summary> so they stay on the same row as the
  // status pill when the check list is expanded, with the list dropping to its
  // own full-width line below (rather than the status pill wrapping under them).
  let status = "";
  if (isExpandable) {
    const disclosure = renderComplianceBadge(compliance, repo.name, {
      leadingPills: `${privateBadge}${badge}`,
    });
    status = `<div class="repo-card__status">${disclosure}</div>`;
  } else {
    const complianceSpan = compliance ? renderComplianceBadge(compliance, repo.name) : "";
    const statusBadges = `${privateBadge}${badge}${complianceSpan}`;
    status = statusBadges.trim()
      ? `<div class="repo-card__status">${statusBadges}</div>`
      : "";
  }

  return `
    <article class="repo-card${isPrivate ? " repo-card--private" : ""}">
      <div class="repo-card__header">
        <h3 class="repo-card__name"><a href="${repoUrl}" rel="noopener noreferrer">${escapeHtml(
          repo.name,
        )}</a>${fork}</h3>
      </div>
      ${description}
      ${renderTopics(repo.topics)}
      ${renderStats(repo)}
      ${status}
    </article>
  `.trim();
}
