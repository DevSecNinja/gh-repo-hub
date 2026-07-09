// Empty and error state rendering (pure HTML string builders).

/** @returns {string} */
export function renderEmptyState() {
  return `
    <div class="state state--empty">
      <p>No public repositories to show yet.</p>
    </div>
  `.trim();
}

/**
 * @param {string} [message]
 * @returns {string}
 */
export function renderErrorState(message = "Could not load the project snapshot.") {
  return `
    <div class="state state--error" role="alert">
      <p>${message}</p>
      <p>Please try again later.</p>
    </div>
  `.trim();
}
