// Pure client-side compliance engine (see
// specs/002-authenticated-features/contracts/compliance-engine.md).
//
// No I/O: `evaluateRepository(repo, evidence, context)` receives already-fetched
// signals and returns `{ status, results }`. Fully unit-testable. Compliance is
// computed CLIENT-SIDE at view time; the data feeding it is in-memory only and is
// never persisted (FR-210).

import { AUTH_GATED_CHECK_IDS } from "../config.js";

const REQUIRED_RENOVATE_EXTENDS = "github>DevSecNinja/.github";
const DEVCONTAINER_IMAGE = "ghcr.io/devsecninja/dotfiles-devcontainer";
const CONFIG_SYNC_MAX_AGE_DAYS = 14;
const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function pass(checkId, detail = null) {
  return { checkId, status: "pass", detail };
}
function warn(checkId, detail) {
  return { checkId, status: "warn", detail };
}
function fail(checkId, detail) {
  return { checkId, status: "fail", detail };
}
function unknown(checkId, detail) {
  return { checkId, status: "unknown", detail };
}

function toFileList(files) {
  if (!files) return [];
  if (files instanceof Set) return [...files];
  if (Array.isArray(files)) return files;
  return [];
}

function hasFile(files, predicate) {
  return toFileList(files).some(predicate);
}

const isRenovateConfig = (p) =>
  /(^|\/)(renovate\.json5?|\.renovaterc(\.json5?)?)$/i.test(p) ||
  /(^|\/)\.github\/renovate\.json5?$/i.test(p);
const isCodeowners = (p) => /(^|\/)CODEOWNERS$/.test(p);
const isReadme = (p) => /(^|\/)README(\.[a-z]+)?$/i.test(p);
const isDevcontainer = (p) =>
  /(^|\/)\.devcontainer(\.json)?$/i.test(p) || /(^|\/)\.devcontainer\/.*devcontainer\.json$/i.test(p);
const isWorkflow = (p) => /(^|\/)\.github\/workflows\/.+\.ya?ml$/i.test(p);

function workflowMatches(files, keyword) {
  return hasFile(files, (p) => isWorkflow(p) && p.toLowerCase().includes(keyword));
}

function daysBetween(fromIso, now) {
  const then = Date.parse(fromIso);
  if (Number.isNaN(then)) return Infinity;
  return (now - then) / (24 * 60 * 60 * 1000);
}

/** Evaluate the full check catalogue against one repository. */
function evaluateChecks(repo, evidence, context, now) {
  const files = evidence?.files;
  const authenticated = Boolean(context?.authenticated);
  const results = [];

  // renovate-config
  const hasRenovate = hasFile(files, isRenovateConfig);
  const extendsList = Array.isArray(evidence?.renovateExtends) ? evidence.renovateExtends : [];
  if (!hasRenovate) {
    results.push(fail("renovate-config", "no Renovate config found"));
  } else if (!extendsList.includes(REQUIRED_RENOVATE_EXTENDS)) {
    results.push(fail("renovate-config", `does not extend ${REQUIRED_RENOVATE_EXTENDS}`));
  } else {
    results.push(pass("renovate-config"));
  }

  // renovate-dashboard
  results.push(
    evidence?.hasDependencyDashboard
      ? pass("renovate-dashboard")
      : fail("renovate-dashboard", "no Dependency Dashboard issue"),
  );

  // config-sync
  const configSyncPresent = workflowMatches(files, "config-sync");
  if (!configSyncPresent) {
    results.push(fail("config-sync", "config-sync workflow missing"));
  } else if (!evidence?.configSyncLatestRunAt) {
    results.push(fail("config-sync", "config-sync has no recorded run"));
  } else {
    const age = daysBetween(evidence.configSyncLatestRunAt, now);
    results.push(
      age > CONFIG_SYNC_MAX_AGE_DAYS
        ? fail("config-sync", `latest run ${Math.floor(age)} days ago`)
        : pass("config-sync"),
    );
  }

  // codeowners
  results.push(
    hasFile(files, isCodeowners) ? pass("codeowners") : fail("codeowners", "CODEOWNERS absent"),
  );

  // repo-name-kebab
  results.push(
    KEBAB_CASE.test(repo.name || "")
      ? pass("repo-name-kebab")
      : fail("repo-name-kebab", "name is not lowercase-kebab-case"),
  );

  // description
  results.push(
    repo.description && String(repo.description).trim() !== ""
      ? pass("description")
      : fail("description", "description unset"),
  );

  // readme
  results.push(hasFile(files, isReadme) ? pass("readme") : fail("readme", "no README"));

  // license
  results.push(repo.license ? pass("license") : fail("license", "no license"));

  // homepage
  results.push(
    repo.homepage && String(repo.homepage).trim() !== ""
      ? pass("homepage")
      : fail("homepage", "homepage unset"),
  );

  // ci-cd
  const hasLint = workflowMatches(files, "lint");
  const hasTest = workflowMatches(files, "test");
  const hasReleasePlease = workflowMatches(files, "release-please") || workflowMatches(files, "release");
  const hasCiCd = hasFile(files, (p) => /(^|\/)\.github\/workflows\/ci-cd\.ya?ml$/i.test(p));
  if (!hasLint || !hasTest) {
    results.push(fail("ci-cd", `${!hasLint ? "lint" : "test"} workflow missing`));
  } else if (!hasReleasePlease || !hasCiCd) {
    results.push(warn("ci-cd", `${!hasReleasePlease ? "release-please" : "ci-cd.yml"} workflow missing`));
  } else {
    results.push(pass("ci-cd"));
  }

  // devcontainer
  const hasDevcontainer = hasFile(files, isDevcontainer);
  const image = evidence?.devcontainerImage || null;
  const pinnedOwnImage =
    typeof image === "string" &&
    image.startsWith(`${DEVCONTAINER_IMAGE}@sha256:`);
  if (!hasDevcontainer) {
    results.push(fail("devcontainer", "no devcontainer file"));
  } else if (!pinnedOwnImage) {
    results.push(warn("devcontainer", "image is not the pinned dotfiles-devcontainer"));
  } else {
    results.push(pass("devcontainer"));
  }

  // branch-protection (auth-gated)
  if (!authenticated) {
    results.push(unknown("branch-protection", "requires sign-in"));
  } else if (evidence?.branchProtected === null || evidence?.branchProtected === undefined) {
    results.push(unknown("branch-protection", "insufficient access"));
  } else {
    results.push(
      evidence.branchProtected
        ? pass("branch-protection")
        : fail("branch-protection", "default branch not protected"),
    );
  }

  // security-alerts (auth-gated)
  if (!authenticated) {
    results.push(unknown("security-alerts", "requires sign-in"));
  } else if (evidence?.openSecurityAlertCount === null || evidence?.openSecurityAlertCount === undefined) {
    results.push(unknown("security-alerts", "insufficient access"));
  } else {
    results.push(
      evidence.openSecurityAlertCount > 0
        ? fail("security-alerts", `${evidence.openSecurityAlertCount} open security alert(s)`)
        : pass("security-alerts"),
    );
  }

  return results;
}

/** Roll up check results to a single badge value (ignoring `unknown`). */
export function rollUp(results) {
  if (results.some((r) => r.status === "fail")) return "Deviating";
  if (results.some((r) => r.status === "warn")) return "Warning";
  return "Compliant";
}

/**
 * Evaluate a repository against the compliance catalogue.
 * @param {object} repo Repository (data-model.md).
 * @param {object} evidence Fetched signals (see contract).
 * @param {{ authenticated?: boolean }} [context]
 * @param {{ now?: number }} [options]
 * @returns {{ status: string, results: object[] }}
 */
export function evaluateRepository(repo, evidence = {}, context = {}, options = {}) {
  if (repo?.isUnmanaged) {
    return { status: "Unmanaged", results: [] };
  }
  const now = typeof options.now === "number" ? options.now : Date.now();
  const results = evaluateChecks(repo, evidence, context, now);
  return { status: rollUp(results), results };
}

export { AUTH_GATED_CHECK_IDS };
