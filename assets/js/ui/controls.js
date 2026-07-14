// Search + sort + hide controls. Pure HTML builder; wiring lives in main.js.

/** The tags the "Hide" dropdown can filter out, in display order. */
export const HIDE_TAGS = [
  { value: "private", label: "Private" },
  { value: "public", label: "Public" },
  { value: "deviating", label: "Deviating" },
  { value: "non-deviating", label: "Non-deviating" },
  { value: "unmanaged", label: "Unmanaged" },
  { value: "managed", label: "Managed" },
  { value: "archived", label: "Archived" },
];

function hideOption(tag, hiddenTags) {
  const checked = hiddenTags.has(tag.value) ? " checked" : "";
  return `<label class="hide-tags__option">
    <input type="checkbox" class="hide-tags__checkbox" data-hide-tag="${tag.value}"${checked} />
    <span>${tag.label}</span>
  </label>`;
}

/**
 * @param {string} [currentSort]
 * @param {Set<string>} [hiddenTags] Tags that should start checked (hidden).
 * @returns {string}
 */
export function renderControls(currentSort = "name", hiddenTags = new Set()) {
  const options = [
    { value: "name", label: "Name (A–Z)" },
    { value: "activity", label: "Recent activity" },
    { value: "stars", label: "Stars" },
  ]
    .map(
      (o) =>
        `<option value="${o.value}"${o.value === currentSort ? " selected" : ""}>${o.label}</option>`,
    )
    .join("");

  const hideOptions = HIDE_TAGS.map((tag) => hideOption(tag, hiddenTags)).join("");
  const hiddenCount = HIDE_TAGS.filter((tag) => hiddenTags.has(tag.value)).length;
  const hiddenSummary = hiddenCount === 0 ? "None hidden" : `${hiddenCount} hidden`;

  return `
    <form class="controls" role="search" aria-label="Filter projects">
      <div class="controls__field controls__field--search">
        <label for="search-input">Search</label>
        <input
          id="search-input"
          class="controls__input"
          type="search"
          name="q"
          placeholder="Search projects…"
          autocomplete="off"
          spellcheck="false"
        />
      </div>
      <div class="controls__field controls__field--sort">
        <label for="sort-select">Sort by</label>
        <select id="sort-select" class="controls__select" name="sort">
          ${options}
        </select>
      </div>
      <div class="controls__field controls__field--hide">
        <span class="controls__label" id="hide-tags-label">Hide</span>
        <details class="hide-tags" id="hide-tags">
          <summary class="hide-tags__summary">
            <span class="hide-tags__text" id="hide-tags-text">${hiddenSummary}</span>
            <svg class="hide-tags__chevron" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path fill="currentColor" d="M4.22 6.22a.75.75 0 0 1 1.06 0L8 8.94l2.72-2.72a.75.75 0 1 1 1.06 1.06l-3.25 3.25a.75.75 0 0 1-1.06 0L4.22 7.28a.75.75 0 0 1 0-1.06Z"/>
            </svg>
          </summary>
          <div class="hide-tags__menu" role="group" aria-labelledby="hide-tags-label">
            ${hideOptions}
          </div>
        </details>
      </div>
    </form>
  `.trim();
}
