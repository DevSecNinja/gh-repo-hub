import { cardsIcon, listIcon } from "./icons.js";

/** Valid view modes. */
export const VIEWS = ["cards", "list"];

/**
 * Render the card/list view toggle as a segmented button group.
 * @param {string} view The current view ("cards" | "list").
 * @returns {string}
 */
export function renderViewToggle(view) {
  const button = (value, label, icon) =>
    `<button type="button" class="view-toggle__btn" data-view="${value}" aria-pressed="${
      view === value ? "true" : "false"
    }" title="${label} view">${icon}<span class="visually-hidden">${label} view</span></button>`;

  return `<div class="view-toggle__group" role="group" aria-label="View">${button(
    "cards",
    "Cards",
    cardsIcon(16),
  )}${button("list", "List", listIcon(16))}</div>`;
}
