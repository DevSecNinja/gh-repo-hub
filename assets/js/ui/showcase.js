import { renderRepoCard } from "./repo-card.js";
import { renderEmptyState } from "./states.js";

/**
 * Render the repository grid and the snapshot freshness header.
 * @param {{ gridEl: Element, metaEl: Element }} refs
 * @param {{ generatedAt: string|null, repositories: object[] }} snapshot
 */
export function renderShowcase(refs, snapshot) {
  const { gridEl, metaEl } = refs;
  const repos = snapshot.repositories || [];

  if (metaEl) {
    metaEl.textContent = snapshot.generatedAt
      ? `${repos.length} repositories · updated ${formatFreshness(snapshot.generatedAt)}`
      : `${repos.length} repositories`;
  }

  gridEl.innerHTML =
    repos.length === 0
      ? renderEmptyState()
      : repos.map(renderRepoCard).join("");
}

/** @param {string} iso */
function formatFreshness(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "unknown";
  return date.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}
