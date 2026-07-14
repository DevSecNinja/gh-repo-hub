// Pure mapper: raw GitHub API reads → the compliance engine's `evidence` object
// (see specs/002-authenticated-features/contracts/compliance-engine.md). No I/O —
// it takes already-fetched inputs so it stays testable with fixtures. `json5` is
// used to parse `renovate.json5` / `devcontainer.json` (which may contain comments
// or trailing commas).

import JSON5 from "../vendor/json5.min.js";

/** Decode a GitHub Contents API base64 payload to text. */
export function decodeContent(contentResponse) {
  if (!contentResponse || typeof contentResponse.content !== "string") return null;
  const encoding = contentResponse.encoding || "base64";
  try {
    if (encoding === "base64") {
      const clean = contentResponse.content.replace(/\n/g, "");
      if (typeof atob === "function") {
        const binary = atob(clean);
        try {
          const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
          return new TextDecoder().decode(bytes);
        } catch {
          return binary;
        }
      }
      return Buffer.from(clean, "base64").toString("utf-8");
    }
    return contentResponse.content;
  } catch {
    return null;
  }
}

function safeParse(text) {
  if (typeof text !== "string" || text.trim() === "") return null;
  try {
    return JSON5.parse(text);
  } catch {
    return null;
  }
}

/** Extract the `extends` array from a parsed Renovate config. */
export function parseRenovateExtends(text) {
  const config = safeParse(text);
  if (!config) return [];
  const value = config.extends;
  if (Array.isArray(value)) return value.filter((v) => typeof v === "string");
  if (typeof value === "string") return [value];
  return [];
}

/** Extract the container image from a parsed devcontainer config. */
export function parseDevcontainerImage(text) {
  const config = safeParse(text);
  if (!config) return null;
  if (typeof config.image === "string") return config.image;
  if (config.build || config.dockerFile || config.dockerfile) return null;
  return null;
}

/** Flatten a Git Trees API response into a set of present paths. */
export function treeToFileSet(tree) {
  const files = new Set();
  const entries = Array.isArray(tree?.tree) ? tree.tree : [];
  for (const entry of entries) {
    if (entry && typeof entry.path === "string") files.add(entry.path);
  }
  return files;
}

/**
 * Build the engine `evidence` object from raw GitHub reads.
 * @param {object} inputs
 * @param {object} [inputs.tree] Git Trees API response (recursive).
 * @param {string|null} [inputs.renovateConfigText] Raw text of the Renovate config.
 * @param {string|null} [inputs.devcontainerText] Raw text of the devcontainer config.
 * @param {string|null} [inputs.configSyncLatestRunAt] ISO datetime of the latest config-sync run.
 * @param {boolean} [inputs.hasDependencyDashboard]
 * @param {boolean|null} [inputs.branchProtected] null = insufficient access.
 * @param {number|null} [inputs.openSecurityAlertCount] null = insufficient access.
 * @returns {object} evidence
 */
export function buildEvidence(inputs = {}) {
  return {
    files: treeToFileSet(inputs.tree),
    renovateExtends: parseRenovateExtends(inputs.renovateConfigText),
    devcontainerImage: parseDevcontainerImage(inputs.devcontainerText),
    configSyncLatestRunAt: inputs.configSyncLatestRunAt ?? null,
    hasDependencyDashboard: Boolean(inputs.hasDependencyDashboard),
    branchProtected:
      inputs.branchProtected === undefined ? null : inputs.branchProtected,
    openSecurityAlertCount:
      inputs.openSecurityAlertCount === undefined ? null : inputs.openSecurityAlertCount,
  };
}
