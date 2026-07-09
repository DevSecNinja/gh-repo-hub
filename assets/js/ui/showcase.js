import { renderRepoCard } from "./repo-card.js";
import { renderEmptyState } from "./states.js";

/**
 * Render the repository showcase grid. This is a showcase — it lists projects
 * only, with no activity statistics.
 * @param {Element} gridEl
 * @param {{ repositories: object[] }} snapshot
 */
export function renderShowcase(gridEl, snapshot) {
  const repos = snapshot.repositories || [];
  gridEl.innerHTML =
    repos.length === 0 ? renderEmptyState() : repos.map(renderRepoCard).join("");
}
