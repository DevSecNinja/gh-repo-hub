// Empty and error state rendering (pure HTML string builders).

/**
 * @param {string} [query] When set, shows a "no results for query" message.
 * @returns {string}
 */
export function renderEmptyState(query = "") {
  const q = (query || "").trim();
  const message = q
    ? `No projects match “${escapeText(q)}”.`
    : "No public projects to show yet.";
  return `
    <div class="state state--empty">
      <p>${message}</p>
    </div>
  `.trim();
}

/**
 * @param {string} [message]
 * @returns {string}
 */
export function renderErrorState(message = "Could not load the project data.") {
  return `
    <div class="state state--error" role="alert">
      <p>${escapeText(message)}</p>
      <p>Please try again later.</p>
    </div>
  `.trim();
}

function escapeText(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
