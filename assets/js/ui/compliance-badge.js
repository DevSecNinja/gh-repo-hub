// Pure render helper for the per-repository compliance badge: a single rolled-up
// status that expands to list each check with its pass/warn/fail/unknown result
// and a short reason (FR-208/FR-209). Returns an HTML string.

const STATUS_LABEL = {
  Compliant: "Compliant",
  Warning: "Warning",
  Deviating: "Deviating",
  Unmanaged: "Unmanaged",
};

const RESULT_SYMBOL = {
  pass: "✓",
  warn: "!",
  fail: "✕",
  unknown: "?",
};

export const CHECK_LABEL = {
  "renovate-config": "Renovate config",
  "renovate-dashboard": "Dependency Dashboard",
  "config-sync": "Config-sync workflow",
  codeowners: "CODEOWNERS",
  "repo-name-kebab": "Repo name (kebab-case)",
  description: "Description",
  readme: "README",
  license: "License",
  homepage: "Homepage",
  "ci-cd": "CI/CD workflows",
  devcontainer: "Devcontainer",
  "branch-protection": "Branch protection",
  "security-alerts": "Security alerts",
};

function escapeText(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function renderCheck(result) {
  const label = CHECK_LABEL[result.checkId] || result.checkId;
  const detail = result.detail
    ? `<span class="check__detail">${escapeText(result.detail)}</span>`
    : `<span class="check__detail"></span>`;
  return `<li class="check check--${result.status}">
    <span class="check__mark" aria-hidden="true">${RESULT_SYMBOL[result.status] || "?"}</span>
    <span class="check__label">${escapeText(label)}<span class="visually-hidden"> ${result.status}</span></span>
    ${detail}
  </li>`;
}

/**
 * @param {{ status: string, results: object[] }} compliance
 * @param {string} [repoName] Used to make the expander control uniquely labelled.
 * @param {object} [options]
 * @param {string} [options.leadingPills] HTML for extra pills (e.g. a "private"
 *   badge) shown inside the summary row, left of the status pill, so they stay
 *   horizontally aligned when the disclosure is expanded.
 * @returns {string}
 */
export function renderComplianceBadge(compliance, repoName = "", options = {}) {
  if (!compliance) return "";
  const status = compliance.status;
  const label = STATUS_LABEL[status] || status;
  const cls = `compliance-badge compliance-badge--${String(status).toLowerCase()}`;
  const leadingPills = options.leadingPills || "";

  if (status === "Unmanaged" || !Array.isArray(compliance.results) || compliance.results.length === 0) {
    return `${leadingPills}<span class="${cls}" title="${escapeText(label)}">${escapeText(label)}</span>`;
  }

  const summary = `${escapeText(label)} — ${escapeText(repoName)} compliance`;
  const checks = compliance.results.map(renderCheck).join("");
  return `<details class="compliance">
    <summary class="compliance__summary">${leadingPills}<span class="${cls}"><span class="visually-hidden">${summary}: </span>${escapeText(label)}</span></summary>
    <ul class="compliance__checks">${checks}</ul>
  </details>`;
}
