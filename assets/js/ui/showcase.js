import { renderRepoCard } from "./repo-card.js";
import { renderEmptyState } from "./states.js";

/**
 * Render the repository showcase grid and update the live result count.
 * @param {Element} gridEl
 * @param {Element|null} countEl
 * @param {object[]} repos Already sorted/filtered repositories.
 * @param {string} [query] Current search query (affects the empty message).
 * @param {object} [options]
 * @param {(repo: object) => object} [options.badgeFor] Optional per-repo compliance evaluation object.
 */
export function renderShowcase(gridEl, countEl, repos, query = "", options = {}) {
  const list = repos || [];
  const badgeFor = typeof options.badgeFor === "function" ? options.badgeFor : null;
  gridEl.innerHTML =
    list.length === 0
      ? renderEmptyState(query)
      : list
          .map((repo) =>
            renderRepoCard(repo, {
              private: repo.visibility === "private",
              compliance: badgeFor ? badgeFor(repo) : null,
            }),
          )
          .join("");

  if (countEl) {
    const q = (query || "").trim();
    countEl.textContent = q
      ? `${list.length} project${list.length === 1 ? "" : "s"} matching “${q}”`
      : `${list.length} project${list.length === 1 ? "" : "s"}`;
  }
}
