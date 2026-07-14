import { escapeHtml } from "./repo-card.js";
import { githubIcon, globeIcon } from "./icons.js";

/**
 * Render the owner's profile header. Returns "" when no profile is available.
 * @param {object|null} profile
 * @returns {string}
 */
export function renderProfile(profile) {
  if (!profile) return "";

  const avatar = profile.avatarUrl
    ? `<img class="profile__avatar" src="${escapeHtml(profile.avatarUrl)}" width="88" height="88" alt="${escapeHtml(profile.name)}'s avatar" loading="eager" />`
    : "";

  const bio = profile.bio
    ? `<p class="profile__bio">${escapeHtml(profile.bio)}</p>`
    : "";

  const facts = [];
  if (profile.company) facts.push(`🏢 ${escapeHtml(profile.company)}`);
  if (profile.location) facts.push(`📍 ${escapeHtml(profile.location)}`);
  facts.push(`👥 ${Number(profile.followers) || 0} followers`);
  const archived = Number(profile.archivedCount) || 0;
  const reposFact =
    archived > 0
      ? `📦 ${Number(profile.publicRepos) || 0} public repos (${archived} archived)`
      : `📦 ${Number(profile.publicRepos) || 0} public repos`;
  facts.push(reposFact);

  const links = [];
  if (profile.htmlUrl) {
    links.push(
      `<a class="profile__link" href="${escapeHtml(profile.htmlUrl)}" rel="noopener noreferrer">${githubIcon(15)}<span>@${escapeHtml(profile.login)}</span></a>`,
    );
  }
  if (profile.blog) {
    const href = profile.blog.startsWith("http") ? profile.blog : `https://${profile.blog}`;
    links.push(
      `<a class="profile__link" href="${escapeHtml(href)}" rel="noopener noreferrer">${globeIcon(15)}<span>${escapeHtml(profile.blog)}</span></a>`,
    );
  }

  return `
    <div class="profile">
      ${avatar}
      <div class="profile__body">
        <h1 class="profile__name">${escapeHtml(profile.name)}</h1>
        ${bio}
        <p class="profile__facts">${facts.join(" · ")}</p>
        <p class="profile__links">${links.join("")}</p>
        <div id="auth-controls" class="profile__auth"></div>
      </div>
    </div>
  `.trim();
}
