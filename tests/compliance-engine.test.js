import { describe, it, expect } from "vitest";
import { evaluateRepository, rollUp } from "../assets/js/compliance/engine.js";

// FR-207..FR-212: pure engine — pass/warn/fail/unknown per check, roll-up
// precedence, unmanaged short-circuit, auth-gated unknown handling.

const NOW = Date.parse("2026-07-11T12:00:00Z");

function compliantRepo(overrides = {}) {
  return {
    name: "gh-repo-hub",
    fullName: "DevSecNinja/gh-repo-hub",
    description: "A dashboard",
    homepage: "https://example.com",
    license: "MIT",
    topics: [],
    isUnmanaged: false,
    ...overrides,
  };
}

function compliantEvidence(overrides = {}) {
  return {
    files: new Set([
      "renovate.json5",
      ".github/CODEOWNERS",
      "README.md",
      ".github/workflows/lint.yml",
      ".github/workflows/test.yml",
      ".github/workflows/release-please.yml",
      ".github/workflows/ci-cd.yml",
      ".github/workflows/config-sync.yml",
      ".devcontainer/devcontainer.json",
    ]),
    renovateExtends: ["github>DevSecNinja/.github"],
    hasDependencyDashboard: true,
    configSyncLatestRunAt: "2026-07-05T00:00:00Z", // 6 days ago
    devcontainerImage: "ghcr.io/devsecninja/dotfiles-devcontainer@sha256:deadbeef",
    branchProtected: true,
    openSecurityAlertCount: 0,
    ...overrides,
  };
}

const AUTH = { authenticated: true };
const OPTS = { now: NOW };

function resultFor(evaluation, checkId) {
  return evaluation.results.find((r) => r.checkId === checkId);
}

describe("evaluateRepository", () => {
  it("returns Compliant with all-pass for a fully compliant repo", () => {
    const evaluation = evaluateRepository(compliantRepo(), compliantEvidence(), AUTH, OPTS);
    expect(evaluation.status).toBe("Compliant");
    expect(evaluation.results.every((r) => r.status === "pass")).toBe(true);
  });

  it("short-circuits to Unmanaged for an unmanaged repo without scoring checks", () => {
    const evaluation = evaluateRepository(
      compliantRepo({ isUnmanaged: true, topics: ["unmanaged"] }),
      compliantEvidence(),
      AUTH,
      OPTS,
    );
    expect(evaluation.status).toBe("Unmanaged");
    expect(evaluation.results).toEqual([]);
  });

  it("fails renovate-config when config missing or not extending the shared config", () => {
    const noConfig = evaluateRepository(
      compliantRepo(),
      compliantEvidence({ files: new Set(["README.md"]) }),
      AUTH,
      OPTS,
    );
    expect(resultFor(noConfig, "renovate-config").status).toBe("fail");

    const wrongExtends = evaluateRepository(
      compliantRepo(),
      compliantEvidence({ renovateExtends: ["config:base"] }),
      AUTH,
      OPTS,
    );
    expect(resultFor(wrongExtends, "renovate-config").status).toBe("fail");
    expect(wrongExtends.status).toBe("Deviating");
  });

  it("fails config-sync when the latest run is older than 14 days", () => {
    const stale = evaluateRepository(
      compliantRepo(),
      compliantEvidence({ configSyncLatestRunAt: "2026-06-01T00:00:00Z" }),
      AUTH,
      OPTS,
    );
    const result = resultFor(stale, "config-sync");
    expect(result.status).toBe("fail");
    expect(result.detail).toMatch(/days ago/);
  });

  it("fails checks derived from repo fields (name, description, license, homepage)", () => {
    const bad = evaluateRepository(
      compliantRepo({ name: "Bad_Name", description: "", license: null, homepage: null }),
      compliantEvidence(),
      AUTH,
      OPTS,
    );
    expect(resultFor(bad, "repo-name-kebab").status).toBe("fail");
    expect(resultFor(bad, "description").status).toBe("fail");
    expect(resultFor(bad, "license").status).toBe("fail");
    expect(resultFor(bad, "homepage").status).toBe("fail");
  });

  it("applies ci-cd fail/warn rules", () => {
    const missingTest = evaluateRepository(
      compliantRepo(),
      compliantEvidence({
        files: new Set([
          "renovate.json5",
          ".github/CODEOWNERS",
          "README.md",
          ".github/workflows/lint.yml",
          ".github/workflows/config-sync.yml",
          ".devcontainer/devcontainer.json",
        ]),
      }),
      AUTH,
      OPTS,
    );
    expect(resultFor(missingTest, "ci-cd").status).toBe("fail");

    const warnCiCd = evaluateRepository(
      compliantRepo(),
      compliantEvidence({
        files: new Set([
          "renovate.json5",
          ".github/CODEOWNERS",
          "README.md",
          ".github/workflows/lint.yml",
          ".github/workflows/test.yml",
          ".github/workflows/config-sync.yml",
          ".devcontainer/devcontainer.json",
        ]),
      }),
      AUTH,
      OPTS,
    );
    // lint+test present, but no release-please/ci-cd.yml → warn
    expect(resultFor(warnCiCd, "ci-cd").status).toBe("warn");
    expect(warnCiCd.status).toBe("Warning");
  });

  it("applies devcontainer fail/warn rules", () => {
    const noDev = evaluateRepository(
      compliantRepo(),
      compliantEvidence({
        files: new Set([
          "renovate.json5",
          ".github/CODEOWNERS",
          "README.md",
          ".github/workflows/lint.yml",
          ".github/workflows/test.yml",
          ".github/workflows/release-please.yml",
          ".github/workflows/ci-cd.yml",
          ".github/workflows/config-sync.yml",
        ]),
      }),
      AUTH,
      OPTS,
    );
    expect(resultFor(noDev, "devcontainer").status).toBe("fail");

    const unpinned = evaluateRepository(
      compliantRepo(),
      compliantEvidence({ devcontainerImage: "mcr.microsoft.com/devcontainers/base:ubuntu" }),
      AUTH,
      OPTS,
    );
    expect(resultFor(unpinned, "devcontainer").status).toBe("warn");
  });

  it("returns unknown (requires sign-in) for auth-gated checks when unauthenticated", () => {
    const evaluation = evaluateRepository(compliantRepo(), compliantEvidence(), { authenticated: false }, OPTS);
    expect(resultFor(evaluation, "branch-protection").status).toBe("unknown");
    expect(resultFor(evaluation, "branch-protection").detail).toMatch(/requires sign-in/);
    expect(resultFor(evaluation, "security-alerts").status).toBe("unknown");
  });

  it("returns unknown (insufficient access) for auth-gated checks when data is null", () => {
    const evaluation = evaluateRepository(
      compliantRepo(),
      compliantEvidence({ branchProtected: null, openSecurityAlertCount: null }),
      AUTH,
      OPTS,
    );
    expect(resultFor(evaluation, "branch-protection").detail).toMatch(/insufficient access/);
    expect(resultFor(evaluation, "security-alerts").detail).toMatch(/insufficient access/);
  });

  it("never lets unknown results affect the badge (all pass + unknown → Compliant)", () => {
    const evaluation = evaluateRepository(compliantRepo(), compliantEvidence(), { authenticated: false }, OPTS);
    // Auth-gated checks are unknown; everything else passes → still Compliant.
    expect(evaluation.status).toBe("Compliant");
  });

  it("fails security-alerts when open alerts exist", () => {
    const evaluation = evaluateRepository(
      compliantRepo(),
      compliantEvidence({ openSecurityAlertCount: 3 }),
      AUTH,
      OPTS,
    );
    expect(resultFor(evaluation, "security-alerts").status).toBe("fail");
    expect(evaluation.status).toBe("Deviating");
  });

  it("rollUp honours precedence Deviating > Warning > Compliant", () => {
    expect(rollUp([{ status: "pass" }, { status: "warn" }, { status: "fail" }])).toBe("Deviating");
    expect(rollUp([{ status: "pass" }, { status: "warn" }, { status: "unknown" }])).toBe("Warning");
    expect(rollUp([{ status: "pass" }, { status: "unknown" }])).toBe("Compliant");
  });
});
