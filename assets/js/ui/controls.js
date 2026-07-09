// Search + sort controls. Pure HTML builder; wiring lives in main.js.

/**
 * @param {string} [currentSort]
 * @returns {string}
 */
export function renderControls(currentSort = "name") {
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

  return `
    <form class="controls" role="search" aria-label="Filter projects">
      <div class="controls__field controls__field--search">
        <label class="visually-hidden" for="search-input">Search projects</label>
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
      <div class="controls__field">
        <label for="sort-select">Sort by</label>
        <select id="sort-select" class="controls__select" name="sort">
          ${options}
        </select>
      </div>
    </form>
  `.trim();
}
