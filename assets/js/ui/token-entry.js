// Token-entry UI: a small form where the owner pastes a fine-grained, read-only
// GitHub Personal Access Token (contracts/pat-auth.md). Pure HTML-string builder;
// the caller (auth/init.js) wires submit/validation. No token is ever sent
// anywhere except the GitHub API by the auth layer.

import { PAT_CREATE_URL } from "../config.js";

function escapeText(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * @param {object} [state]
 * @param {string} [state.message] Non-fatal status/error message (e.g. "Invalid token").
 * @param {boolean} [state.busy] Whether validation is in progress.
 * @returns {string}
 */
export function renderTokenEntry(state = {}) {
  const { message, busy } = state;
  const status = message
    ? `<p class="token-entry__msg" role="alert">${escapeText(message)}</p>`
    : "";

  return `<form class="token-entry" data-token-entry aria-label="Sign in with a token">
    <label class="token-entry__label" for="pat-input">
      Fine-grained, read-only personal access token
    </label>
    <p class="token-entry__hint">
      Paste a
      <a href="${PAT_CREATE_URL}" rel="noopener noreferrer">fine-grained token</a>
      with read-only access to your repositories. It is stored only in your
      browser and sent only to GitHub.
    </p>
    <div class="token-entry__row">
      <input
        id="pat-input"
        class="token-entry__input"
        type="password"
        name="token"
        autocomplete="off"
        spellcheck="false"
        placeholder="github_pat_…"
        ${busy ? "disabled" : ""}
      />
      <button type="submit" class="token-entry__submit" ${busy ? "disabled" : ""}>
        ${busy ? "Checking…" : "Sign in"}
      </button>
      <button type="button" class="token-entry__cancel" data-token-cancel ${busy ? "disabled" : ""}>
        Cancel
      </button>
    </div>
    ${status}
  </form>`;
}
