import { escapeHtml } from "./repo-card.js";

const REPO_URL = "https://github.com/DevSecNinja/gh-repo-hub";

/**
 * Render the build-info footer with a link to the deployed commit.
 * BUILD_ID format (stamped at deploy): `<12-char-sha>-<YYYYMMDDHHmmss>`.
 * @param {string} buildId
 * @returns {string}
 */
export function renderFooter(buildId) {
  const shortHash = buildId.includes("-") ? buildId.split("-")[0] : buildId;
  const isPlaceholder = shortHash === "__BUILD_ID__" || shortHash === "";

  const commit = isPlaceholder
    ? '<span class="commit-link">dev build</span>'
    : `<a class="commit-link" href="${REPO_URL}/commit/${escapeHtml(shortHash)}" rel="noopener noreferrer">${escapeHtml(shortHash)}</a>`;

  return `
    <p class="build-info">
      <a href="${REPO_URL}" rel="noopener noreferrer">gh-repo-hub</a>
      · build ${commit}
    </p>
  `.trim();
}
