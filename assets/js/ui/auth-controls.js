// Pure render helpers for the sign-in / sign-out control and its status states.
// Returns HTML strings (unit-testable without a DOM). Any user may sign in;
// GitHub scopes their token to their own repositories, so there is no owner-only
// gating here (FR-206).

import { githubIcon } from "./icons.js";

function escapeText(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * @param {object} [state]
 * @param {boolean} [state.authenticated]
 * @param {string} [state.userLogin] Informational display only.
 * @param {boolean} [state.available] Whether sign-in is configured/available.
 * @param {string} [state.message] A non-fatal status message (e.g. after failure).
 * @returns {string}
 */
export function renderAuthControls(state = {}) {
  const { authenticated, userLogin, available = true, message } = state;

  if (!available) {
    return `<div class="auth-controls" role="status">
      <span class="auth-controls__hint">Sign-in unavailable</span>
    </div>`;
  }

  const status = message
    ? `<span class="auth-controls__msg" role="status">${escapeText(message)}</span>`
    : "";

  if (authenticated) {
    const who = userLogin
      ? `<span class="auth-controls__user">${githubIcon(14)}<span>${escapeText(userLogin)}</span></span>`
      : "";
    return `<div class="auth-controls">
      ${who}
      <button type="button" class="auth-controls__btn" data-auth-action="sign-out">Sign out</button>
      ${status}
    </div>`;
  }

  return `<div class="auth-controls">
    <button type="button" class="auth-controls__btn auth-controls__btn--primary" data-auth-action="sign-in">${githubIcon(
      14,
    )}<span>Sign in to see your private repos</span></button>
    ${status}
  </div>`;
}
