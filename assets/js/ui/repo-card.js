// Pure rendering helpers for repository cards. They return HTML strings so they
// can be unit-tested in Node without a DOM. Callers inject via innerHTML.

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

/**
 * Format an ISO datetime as a short readable date, or a dash when absent.
 * @param {string|null|undefined} iso
 * @returns {string}
 */
export function formatDate(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toISOString().slice(0, 10);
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
 * Render a single repository card.
 * @param {object} repo A PublicRepository (see data-model.md).
 * @returns {string} HTML string.
 */
export function renderRepoCard(repo) {
  const unmanaged = Array.isArray(repo.topics) && repo.topics.includes("unmanaged");
  const badge = unmanaged
    ? '<span class="badge-unmanaged" title="Excluded from management">unmanaged</span>'
    : "";

  const repoUrl = `https://github.com/${escapeHtml(repo.fullName)}`;

  const site = repo.homepage
    ? `<span class="repo-card__site">🔗 <a href="${escapeHtml(repo.homepage)}" rel="noopener noreferrer">Site</a></span>`
    : "";

  const description = repo.description
    ? `<p class="repo-card__desc">${escapeHtml(repo.description)}</p>`
    : "";

  return `
    <article class="repo-card">
      <div class="repo-card__header">
        <h3 class="repo-card__name">
          <a href="${repoUrl}" rel="noopener noreferrer">${escapeHtml(repo.name)}</a>
        </h3>
        ${badge}
      </div>
      ${description}
      ${renderTopics(repo.topics)}
      <div class="repo-card__meta">
        <span title="Last commit">✎ ${formatDate(repo.lastCommitAt)}</span>
        <span title="Last push">⇡ ${formatDate(repo.lastPushAt)}</span>
        ${site}
      </div>
    </article>
  `.trim();
}
