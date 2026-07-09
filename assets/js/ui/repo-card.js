// Pure rendering helpers for repository showcase cards. They return HTML strings
// so they can be unit-tested in Node without a DOM. Callers inject via innerHTML.
// This is a showcase: it presents projects (name, description, topics, site link)
// and intentionally shows no activity statistics.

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
 * Render a single repository showcase card.
 * @param {object} repo A PublicRepository (see data-model.md).
 * @returns {string} HTML string.
 */
export function renderRepoCard(repo) {
  const unmanaged = Array.isArray(repo.topics) && repo.topics.includes("unmanaged");
  const badge = unmanaged
    ? '<span class="badge-unmanaged" title="Excluded from management">unmanaged</span>'
    : "";

  const repoUrl = `https://github.com/${escapeHtml(repo.fullName)}`;

  const description = repo.description
    ? `<p class="repo-card__desc">${escapeHtml(repo.description)}</p>`
    : "";

  const links = [
    `<a class="repo-card__link" href="${repoUrl}" rel="noopener noreferrer">View on GitHub</a>`,
  ];
  if (repo.homepage) {
    links.unshift(
      `<a class="repo-card__link repo-card__link--primary" href="${escapeHtml(repo.homepage)}" rel="noopener noreferrer">Visit site →</a>`,
    );
  }

  return `
    <article class="repo-card">
      <div class="repo-card__header">
        <h3 class="repo-card__name">${escapeHtml(repo.name)}</h3>
        ${badge}
      </div>
      ${description}
      ${renderTopics(repo.topics)}
      <div class="repo-card__links">${links.join("")}</div>
    </article>
  `.trim();
}
