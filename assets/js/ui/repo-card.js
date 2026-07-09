// Pure rendering helpers for repository showcase cards. They return HTML strings
// so they can be unit-tested in Node without a DOM. Callers inject via innerHTML.

import { githubIcon, starIcon, globeIcon, languageColor } from "./icons.js";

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
 * Build the card footer: a metadata row (language + stars) above an actions row
 * (Visit site + View on GitHub). Items are left-packed, so optional items
 * (language / homepage) simply don't take space — no empty cells or gaps. Stars
 * and "View on GitHub" are always present, so neither row is ever empty.
 * @param {object} repo
 */
function renderStats(repo) {
  const lang = repo.language
    ? `<span class="stat repo-card__lang"><span class="lang-dot" style="background:${languageColor(
        repo.language,
      )}" aria-hidden="true"></span>${escapeHtml(repo.language)}</span>`
    : "";

  const stars = Number(repo.stars) || 0;
  const starStat = `<span class="stat repo-card__stars">${starIcon(14)}<span>${stars}</span><span class="visually-hidden"> stars</span></span>`;

  const repoUrl = `https://github.com/${escapeHtml(repo.fullName)}`;
  const site = repo.homepage
    ? `<a class="stat stat--link stat--primary" href="${escapeHtml(repo.homepage)}" rel="noopener noreferrer">${globeIcon(14)}<span>Visit site</span></a>`
    : "";
  const gh = `<a class="stat stat--link" href="${repoUrl}" rel="noopener noreferrer">${githubIcon(14)}<span>View on GitHub</span></a>`;

  return `
    <div class="repo-card__foot">
      <div class="repo-card__meta">${lang}${starStat}</div>
      <div class="repo-card__actions">${site}${gh}</div>
    </div>
  `.trim();
}

/**
 * Render a single repository showcase card.
 * @param {object} repo A PublicRepository (see data-model.md).
 * @returns {string} HTML string.
 */
export function renderRepoCard(repo) {
  const unmanaged = Array.isArray(repo.topics) && repo.topics.includes("unmanaged");
  const badge = unmanaged
    ? '<span class="badge-unmanaged" title="Excluded from management">unmanaged</span>'
    : "";

  const description = repo.description
    ? `<p class="repo-card__desc">${escapeHtml(repo.description)}</p>`
    : "";

  return `
    <article class="repo-card">
      <div class="repo-card__header">
        <h3 class="repo-card__name">${escapeHtml(repo.name)}</h3>
        ${badge}
      </div>
      ${description}
      ${renderTopics(repo.topics)}
      ${renderStats(repo)}
    </article>
  `.trim();
}
